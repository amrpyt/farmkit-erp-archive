# FarmKit / United Agri ERP Reverse Engineering Research

## Scope

Planning and reverse engineering only. No application rebuild code in this phase.

Source app: `http://194.163.172.42:7007/`

## Evidence Captured

- `recon/captures/menu.flat.json`: 643 menu items across 11 modules.
- `recon/captures/page-map.http.json`: 641 unique pages crawled by authenticated HTTP.
- `recon/captures/button-map.json`: 6,757 controls/actions extracted from page HTML.
- `recon/screenshots/manifest.json`: module sample screenshots.
- `recon/captures/workflow-traces.json`: Chrome DevTools workflow traces.
- `recon/captures/module-report-trace-matrix.json`: per-module report/workflow trace matrix built from authenticated HTTP capture.
- `recon/Module-Report-Trace-Matrix.html`: human-facing per-module report trace matrix.
- `recon/United-Agri-ERP-Rebuild-Dossier.html`: human-facing dossier.
- `states.yaml`: resume/progress state.

## Stack Evidence From Old App

- ASP.NET WebForms:
  - `__VIEWSTATE`
  - `__EVENTVALIDATION`
  - `__doPostBack`
  - `.aspx` pages
- IIS / ASP.NET:
  - `Microsoft-IIS/10.0`
  - `.NET Framework 4.0.30319`
  - `ASP.NET 4.8.9319.0`
- Frontend:
  - jQuery 1.7.2
  - Moment 2.10.6
  - FullCalendar 2.7.2
  - Font Awesome 4.7
  - custom `kit.js`
  - Arabic RTL CSS

## Modules

- Accounting: 116 menu items.
- Agriculture: 83 menu items.
- Inventory: 60 menu items.
- Packing: 96 menu items.
- Export: 54 menu items.
- Sales: 69 menu items.
- Purchases: 47 menu items.
- HR/Payroll: 70 menu items.
- Assets: 21 menu items.
- Budgets: 13 menu items.
- Administration: 14 menu items.

## Backend/API Observations

- Login posts to `Login.aspx?ReturnUrl=%2f`.
- Menu loads from `/api/menu/?userID=1`.
- Dashboard loads frames:
  - `/DefaultNotifications.aspx`
  - `/Calendar/Calendar.html?v=20251016`
  - `/Packing/Documents/PalletsBalance.aspx`
- Calendar events load from `/Calendar/CalendarSource.aspx?start=...&end=...`.
- Session is kept alive with empty POST to `/Handlers/KeepSessionAlive.ashx`.
- Most business screens are server-rendered `.aspx` pages with WebForms postbacks.
- A representative create page (`/Accounting/Documents/JournalEntries.aspx`) exposes the live toolbar wiring:
  - `حفظ` points to `ctl00$cContent$DocumentsToolbar1$btnSave` through `WebForm_DoPostBackWithOptions(...)`.
  - `جديد` points to `ctl00$cContent$DocumentsToolbar1$btnNew` through `__doPostBack(...)`.
  - `ترحيل` is guarded by `confirm('تأكيد الترحيل؟')`.
  - `حذف` is guarded by `confirm('تأكيد الحذف؟')`.
  - Excel export uses `kit.excel.showExcel()`.
  This is read-only browser evidence, not a write trace.

## Workflow Traces Captured

### login-dashboard

- Open `/`.
- Redirect to `/Login.aspx?ReturnUrl=%2f`.
- Submit login.
- Redirect to dashboard.
- Load menu, notification, calendar, pallet balance iframes.

### packing-pallets-balance-to-detail

- Dashboard pallet balance iframe.
- Click customer detail link.
- Open `/Packing/Documents/Pallets.aspx?CustomerID=1`.
- Click `Filter`.
- Observe same-page WebForms POST and HTML reload.

### customer-statement-report

- Open `/POS/Reports/CustomerStatement.aspx`.
- Server redirects to `/ReportViewer.aspx?RID=fffdc786-8a6c-4c77-9709-475d087f4c2e`.
- Report viewer loads `Reserved.ReportViewerWebControl.axd` resources plus `ScriptResource.axd`, `WebResource.axd`, and `KeepSessionAlive.ashx`.
- The page exposes a `عرض التقرير` button with postback target `ctl00$cContent$btnShowReport`.
- The page renders customer/farm/branch filters and date range controls, but browser-only evidence still does not reveal the actual SQL behind the statement.

### module-wide report trace matrix

- One representative report/workflow page was selected for each of the 11 modules.
- The matrix records for each module:
  - selected path
  - authenticated final URL
  - whether the page redirects into `ReportViewer.aspx`
  - whether `ctl00$cContent$btnShowReport` exists
  - whether report viewer config text appears in the page body
  - saved screenshot source for that module
- Current count:
  - 11 modules covered
  - 10 pages redirect to `ReportViewer.aspx`
  - 1 module (`Administration / ScheduledReports.aspx`) appears to render directly instead of using report viewer
  - 1 module currently live-validated in browser (`Sales / CustomerStatement.aspx`)

## Current Truth Boundaries

Proven:

- Page/menu inventory.
- Static button/postback controls.
- Dashboard and pallet workflow network requests.
- Representative toolbar postback targets on a document create page.
- Customer statement report-viewer redirect and report resource loading.
- Per-module report/workflow routing pattern from authenticated HTTP capture.
- Source app stack and many runtime dependencies.

Inferred:

- Database writes behind Save/Delete/Post/Approve controls.
- Posting and accounting effects.
- Permission model internals.

Not yet proven:

- Exact SQL tables and columns.
- Exact stored procedures/business service methods.
- Exact before/after DB mutations for each save/post/delete.

## Risk Notes

- Two source pages return server errors:
  - `/Packing/Documents/SortRecord.aspx`: `System.FormatException`.
  - `/Payroll/Documents/RewardsIncentives.aspx`: `System.NullReferenceException`.
- Button map has 4,432 possible write/post/delete controls; those need careful trace categories.
- Direct DB impact cannot be fully proven from browser-only evidence without DB access or controlled sample transactions.

## Rebuild Strategy Later

- Build metadata-driven ERP shell, not 641 hand-written pages.
- Implement:
  - menu/module registry
  - permission registry
  - form metadata engine
  - document header/lines engine
  - post/review workflow engine
  - report/filter/grid engine
  - audit trail
  - attachments
  - print/export
- Implement domain modules by dependency:
  1. Administration/security/core masters.
  2. Accounting.
  3. Inventory.
  4. Packing.
  5. Export.
  6. Sales/Purchases.
  7. Agriculture.
  8. HR/Payroll.
  9. Assets/Budgets.
