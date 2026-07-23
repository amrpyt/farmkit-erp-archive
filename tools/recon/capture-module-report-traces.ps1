param(
    [Parameter(Mandatory = $true)]
    [string]$Username,

    [Parameter(Mandatory = $true)]
    [string]$Password,

    [string]$BaseUrl = "http://194.163.172.42:7007",

    [string]$SessionName = "module-report-traces",

    [string[]]$Modules = @()
)

$ErrorActionPreference = "Stop"

function Invoke-AgentBrowser {
    param(
        [Parameter(Mandatory = $true)]
        [string[]]$Args
    )

    $output = & agent-browser --session $SessionName @Args 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) {
        throw "agent-browser failed: $($Args -join ' ')`n$output"
    }
    return $output.Trim()
}

function Sanitize-FileName {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Value
    )

    $safe = $Value -replace "[^A-Za-z0-9._-]", "-"
    $safe = $safe -replace "-{2,}", "-"
    return $safe.Trim("-")
}

$pages = @(
    @{ module = "accounting"; label = "Bank Statement"; path = "/Accounting/Reports/BankStatement.aspx" },
    @{ module = "agriculture"; label = "Farm Info"; path = "/Agriculture/Reports/FarmInfo.aspx" },
    @{ module = "inventory"; label = "Items Balance"; path = "/POS/Reports/ItemsBalance.aspx" },
    @{ module = "packing"; label = "Packhouse Vendor Statement"; path = "/Packing/Reports/PackhouseVendorStatement.aspx" },
    @{ module = "export"; label = "Shipments Details"; path = "/Export/Reports/ShipmentsDetails.aspx" },
    @{ module = "sales"; label = "Customer Statement"; path = "/POS/Reports/CustomerStatement.aspx" },
    @{ module = "purchases"; label = "Vendor Statement"; path = "/POS/Reports/VendorStatement.aspx" },
    @{ module = "hr"; label = "Payroll Sheet Bank"; path = "/Payroll/Reports/PayrollSheetBank.aspx" },
    @{ module = "assets"; label = "Asset Card"; path = "/Assets/Reports/AssetCard.aspx" },
    @{ module = "budgets"; label = "Budget Variations"; path = "/Budget/Reports/BudgetVariations.aspx" },
    @{ module = "administration"; label = "Scheduled Reports"; path = "/Administration/Company/ScheduledReports.aspx" }
)

if ($Modules.Count -gt 0) {
    $pages = @($pages | Where-Object { $Modules -contains $_.module })
}

$root = (Get-Location).Path
$capturesDir = Join-Path $root "recon\captures"
$shotsDir = Join-Path $root "recon\screenshots\module-report-traces"
$outJson = Join-Path $capturesDir "module-report-live-traces.json"

New-Item -ItemType Directory -Force -Path $capturesDir | Out-Null
New-Item -ItemType Directory -Force -Path $shotsDir | Out-Null

$resultsByModule = @{}
if (Test-Path -LiteralPath $outJson) {
    try {
        $existing = Get-Content -LiteralPath $outJson -Raw | ConvertFrom-Json
        foreach ($item in @($existing)) {
            $resultsByModule[$item.module] = $item
        }
    } catch {
        $resultsByModule = @{}
    }
}

Invoke-AgentBrowser @("close", "--all") | Out-Null
Invoke-AgentBrowser @("open", "$BaseUrl/") | Out-Null
Invoke-AgentBrowser @("fill", "#txtUserName", $Username) | Out-Null
Invoke-AgentBrowser @("fill", "#txtPassword", $Password) | Out-Null
Invoke-AgentBrowser @("click", "#btnLogin") | Out-Null
Start-Sleep -Milliseconds 1500

$loginUrl = Invoke-AgentBrowser @("get", "url")
if ($loginUrl -match "Login.aspx") {
    throw "Login did not complete. Current URL: $loginUrl"
}

$showReportEval = @'
(() => {
  const items = [...document.querySelectorAll('input,button,a')].map((el) => ({
    id: el.id || '',
    name: el.name || '',
    text: (el.innerText || el.value || '').trim(),
    onclick: el.getAttribute('onclick') || '',
    href: el.getAttribute('href') || ''
  }));
  return JSON.stringify(items.filter((item) => item.text.includes('عرض التقرير')).slice(0, 5));
})()
'@

foreach ($page in $pages) {
    try {
        Invoke-AgentBrowser @("network", "requests", "--clear") | Out-Null
        Invoke-AgentBrowser @("open", "$BaseUrl$($page.path)") | Out-Null
        Start-Sleep -Milliseconds 1500

        $finalUrl = Invoke-AgentBrowser @("get", "url")
        $title = Invoke-AgentBrowser @("get", "title")
        $snapshot = Invoke-AgentBrowser @("snapshot", "-i")
        $network = Invoke-AgentBrowser @("network", "requests")
        $showReportRaw = Invoke-AgentBrowser @("eval", $showReportEval)
        $showReport = @()

        try {
            $showReport = $showReportRaw | ConvertFrom-Json
        } catch {
            $showReport = @()
        }

        $rid = $null
        if ($finalUrl -match "RID=([0-9a-fA-F-]+)") {
            $rid = $Matches[1]
        }

        $shotName = "{0}-{1}.png" -f $page.module, (Sanitize-FileName -Value $page.label)
        $shotRel = "recon/screenshots/module-report-traces/$shotName"
        $shotAbs = Join-Path $shotsDir $shotName
        Invoke-AgentBrowser @("screenshot", $shotAbs) | Out-Null

        $interesting = $network -split "`r?`n" | Where-Object {
            $_ -match "ReportViewer.aspx" -or
            $_ -match "Reserved\.ReportViewerWebControl\.axd" -or
            $_ -match "KeepSessionAlive\.ashx" -or
            $_ -match "api/menu/" -or
            $_ -match "Login\.aspx"
        }

        $resultsByModule[$page.module] = [pscustomobject]@{
            module = $page.module
            label = $page.label
            path = $page.path
            title = $title
            finalUrl = $finalUrl
            reportId = $rid
            reportViewerSeen = [bool]($network -match "Reserved\.ReportViewerWebControl\.axd")
            keepAliveSeen = [bool]($network -match "KeepSessionAlive\.ashx")
            loginRedirectSeen = [bool]($network -match "Login\.aspx")
            showReport = @($showReport)
            interestingRequests = @($interesting)
            interactiveSnapshot = $snapshot
            screenshot = $shotRel
            error = $null
        }
    } catch {
        $resultsByModule[$page.module] = [pscustomobject]@{
            module = $page.module
            label = $page.label
            path = $page.path
            title = $null
            finalUrl = $null
            reportId = $null
            reportViewerSeen = $false
            keepAliveSeen = $false
            loginRedirectSeen = $false
            showReport = @()
            interestingRequests = @()
            interactiveSnapshot = $null
            screenshot = $null
            error = $_.Exception.Message
        }
    }

    $resultsByModule.Values |
        Sort-Object module |
        ConvertTo-Json -Depth 8 |
        Set-Content -LiteralPath $outJson -Encoding UTF8
}

Invoke-AgentBrowser @("close", "--all") | Out-Null

Write-Output "Saved $($resultsByModule.Count) traces to $outJson"
