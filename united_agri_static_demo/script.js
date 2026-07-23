const state = {
  plots: [
    { name: "حوشة 1 - فرع النوبارية", partner: "أحمد المزارع", area: 8 },
    { name: "حوشة 2 - وادى النطرون", partner: "محمود المزارع", area: 5 },
    { name: "مزرعة الشركة 1", partner: "الشركة", area: 10 }
  ],
  documents: [
    { type: "عملية زراعية", plot: "حوشة 1 - فرع النوبارية", status: "مرحل", total: 21000, partnerShare: 10500, companyShare: 10500, details: "تسميد - موسم 2025" },
    { type: "استقبال وفحص خام", plot: "حوشة 1 - فرع النوبارية", status: "مرحل", total: 24360, accepted: 870, loss: 75, details: "Festival - مخزن الكميات المقبولة" },
    { type: "عملية زراعية", plot: "حوشة 2 - وادى النطرون", status: "مسودة", total: 16500, partnerShare: 8250, companyShare: 8250, details: "مكافحة - موسم 2025" }
  ],
  accounts: [
    { name: "الخزنة الرئيسية", type: "خزنة", balance: 250000 },
    { name: "مورد خدمة أرض", type: "مورد", balance: -45000 },
    { name: "مورد اسمدة", type: "مورد", balance: -72000 },
    { name: "عميل محلي", type: "عميل", balance: 38000 },
    { name: "عميل تصدير", type: "عميل", balance: 92000 },
    { name: "أحمد المزارع", type: "شريك", balance: 0 },
    { name: "محمود المزارع", type: "شريك", balance: 0 }
  ],
  ledger: [
    { date: "2026-06-25", account: "الخزنة الرئيسية", debit: 250000, credit: 0, memo: "رصيد افتتاحي" },
    { date: "2026-06-25", account: "مورد خدمة أرض", debit: 0, credit: 45000, memo: "رصيد مورد افتتاحي" },
    { date: "2026-06-25", account: "عميل تصدير", debit: 92000, credit: 0, memo: "رصيد عميل افتتاحي" }
  ],
  partnerships: [
    { plot: "حوشة 1 - فرع النوبارية", category: "عمالة", company: 10500, partner: 10500, partnerRevenue: 12180 },
    { plot: "حوشة 2 - وادى النطرون", category: "الشبكة", company: 30000, partner: 0, partnerRevenue: 0 }
  ]
};

const money = new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP", maximumFractionDigits: 0 });
const number = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 1 });

function asNumber(value) {
  return Math.max(Number(value || 0), 0);
}

function formatStatus(status) {
  return status === "مرحل" ? `<span class="status posted">مرحل</span>` : `<span class="status">مسودة</span>`;
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 1800);
}

function setView(viewId) {
  document.querySelectorAll(".view").forEach(view => view.classList.toggle("active", view.id === viewId));
  document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("active", item.dataset.view === viewId));
  const activeItem = document.querySelector(`.nav-item[data-view="${viewId}"]`);
  activeItem?.closest(".nav-group")?.classList.add("open");
  const titles = {
    dashboard: "لوحة التشغيل الزراعي",
    agri: "مستند عملية زراعية",
    accounting: "الحسابات العامة",
    inventory: "المخازن",
    receipt: "استقبال وفحص الخام",
    supply: "أمر توريد خام",
    shipping: "فاتورة شحن",
    sales: "المبيعات",
    purchase: "المشتريات",
    settlement: "تسوية الشركاء",
    documents: "سجل المستندات"
  };
  document.querySelector("#pageTitle").textContent = titles[viewId] || titles.dashboard;
}

function fillPlotSelects() {
  document.querySelectorAll("select[name='plot']").forEach(select => {
    select.innerHTML = state.plots.map(plot => `<option>${plot.name}</option>`).join("");
  });
}

function fillAccountSelects() {
  const select = document.querySelector("#treasuryForm select[name='account']");
  select.innerHTML = state.accounts
    .filter(account => account.name !== "الخزنة الرئيسية")
    .map(account => `<option>${account.name}</option>`)
    .join("");
}

function accountByName(name) {
  return state.accounts.find(account => account.name === name);
}

function postLedger(accountName, debit, credit, memo) {
  const account = accountByName(accountName);
  account.balance += debit - credit;
  state.ledger.push({ date: "2026-06-25", account: accountName, debit, credit, memo });
}

function renderAccounts() {
  const cash = accountByName("الخزنة الرئيسية").balance;
  const suppliers = state.accounts.filter(account => account.type === "مورد").reduce((sum, account) => sum + account.balance, 0);
  const customers = state.accounts.filter(account => account.type === "عميل").reduce((sum, account) => sum + account.balance, 0);
  const partners = state.accounts.filter(account => account.type === "شريك").reduce((sum, account) => sum + account.balance, 0);
  document.querySelector("#accountMetrics").innerHTML = [
    ["الخزنة", money.format(cash)],
    ["الموردين", money.format(suppliers)],
    ["العملاء", money.format(customers)],
    ["الشركاء", money.format(partners)]
  ].map(([label, value]) => `<article class="metric"><span>${label}</span><strong>${value}</strong></article>`).join("");
  document.querySelector("#accountRows").innerHTML = state.accounts.map(account => `
    <tr><td>${account.name}</td><td>${account.type}</td><td class="${account.balance < 0 ? "negative" : "positive"}">${money.format(account.balance)}</td></tr>
  `).join("");
  document.querySelector("#ledgerRows").innerHTML = state.ledger.slice(-12).reverse().map(row => `
    <tr><td>${row.date}</td><td>${row.account}</td><td>${money.format(row.debit)}</td><td>${money.format(row.credit)}</td><td>${row.memo}</td></tr>
  `).join("");
  document.querySelector("#partnershipRows").innerHTML = state.partnerships.map(row => `
    <tr><td>${row.plot}</td><td>${row.category}</td><td>${money.format(row.company)}</td><td>${money.format(row.partner)}</td><td>${money.format(row.partnerRevenue)}</td></tr>
  `).join("");
}

function agriFormData() {
  const form = document.querySelector("#agriForm");
  const total = asNumber(form.laborCost.value) + asNumber(form.materialCost.value);
  const partnerPercent = Math.min(asNumber(form.partnerPercent.value), 100);
  const partnerShare = total * partnerPercent / 100;
  return {
    type: "عملية زراعية",
    plot: form.plot.value,
    status: "مسودة",
    total,
    partnerShare,
    companyShare: total - partnerShare,
    details: `${form.operation.value} - ${form.crop.value} - ${form.season.value}`
  };
}

function receiptFormData() {
  const form = document.querySelector("#receiptForm");
  const fieldWeight = asNumber(form.fieldWeight.value);
  const factoryWeight = Math.min(asNumber(form.factoryWeight.value), fieldWeight);
  const accepted = Math.min(asNumber(form.acceptedWeight.value), factoryWeight);
  const rejected = Math.min(asNumber(form.rejectedWeight.value), factoryWeight);
  const loss = Math.max(fieldWeight - factoryWeight, 0);
  return {
    type: "استقبال وفحص خام",
    plot: form.plot.value,
    status: "مسودة",
    total: accepted * asNumber(form.estimatedPrice.value),
    accepted,
    rejected,
    loss,
    details: `${form.variety.value} - ${form.store.value}`
  };
}

function genericFormData(form) {
  const qty = asNumber(form.qty.value);
  const price = asNumber(form.price.value);
  const type = form.dataset.type;
  const docKind = form.docKind?.value || type;
  const total = type === "قيد محاسبى" ? Math.max(qty, price) : qty * price;
  return {
    type,
    plot: form.plot?.value || form.branch?.value || form.party?.value || "-",
    status: "مسودة",
    total,
    details: `${docKind} - ${form.item?.value || form.party?.value || ""}`,
    qty,
    price,
    party: form.party?.value || "",
    item: form.item?.value || "",
    notes: form.notes?.value || ""
  };
}

function renderAgriCalc() {
  const doc = agriFormData();
  document.querySelector("#agriCalcRows").innerHTML = [
    ["تكلفة المستند", money.format(doc.total), money.format(doc.companyShare), money.format(doc.partnerShare)],
    ["ملخص التكلفة", "جاهز للمراجعة", "-", "-"]
  ].map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("");
}

function renderReceiptCalc() {
  const doc = receiptFormData();
  const form = document.querySelector("#receiptForm");
  const fieldWeight = asNumber(form.fieldWeight.value);
  const lossPercent = fieldWeight ? doc.loss / fieldWeight * 100 : 0;
  const rejectPercent = doc.accepted + doc.rejected ? doc.rejected / (doc.accepted + doc.rejected) * 100 : 0;
  document.querySelector("#receiptCalcRows").innerHTML = [
    ["فاقد الوزن", `${number.format(doc.loss)} كجم`, `${number.format(lossPercent)}%`, "يخصم من المورد"],
    ["مقبول", `${number.format(doc.accepted)} كجم`, "-", money.format(doc.total)],
    ["مرفوض", `${number.format(doc.rejected)} كجم`, `${number.format(rejectPercent)}%`, "لا يدخل المخزون المقبول"]
  ].map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("");
}

function renderGenericCalc(form) {
  const doc = genericFormData(form);
  const tbody = document.querySelector(`[data-calc-for="${form.id}"]`);
  const effect = doc.type === "قيد محاسبى" && doc.qty !== doc.price ? "القيد غير متوازن" : "جاهز للمراجعة";
  tbody.innerHTML = `
    <tr>
      <td>${doc.item || doc.party || doc.type}</td>
      <td>${number.format(doc.qty)}</td>
      <td>${money.format(doc.total)}</td>
      <td>${effect}</td>
    </tr>
  `;
}

function postedDocuments() {
  return state.documents.filter(doc => doc.status === "مرحل");
}

function renderMetrics() {
  const posted = postedDocuments();
  const agriCosts = posted.filter(doc => doc.type === "عملية زراعية").reduce((sum, doc) => sum + doc.total, 0);
  const receiptValue = posted.filter(doc => doc.type === "استقبال وفحص خام").reduce((sum, doc) => sum + doc.total, 0);
  const salesValue = posted.filter(doc => ["فاتورة شحن", "مبيعات"].includes(doc.type)).reduce((sum, doc) => sum + doc.total, 0);
  document.querySelector("#metrics").innerHTML = [
    ["تكاليف زراعية مرحلة", money.format(agriCosts)],
    ["قيمة الخام المقبول", money.format(receiptValue)],
    ["مبيعات مرحلة", money.format(salesValue)],
    ["مستندات مسودة", state.documents.filter(doc => doc.status === "مسودة").length]
  ].map(([label, value]) => `<article class="metric"><span>${label}</span><strong>${value}</strong></article>`).join("");
}

function renderDashboard() {
  document.querySelector("#dashboardRows").innerHTML = state.documents.slice(-6).reverse().map(doc => `
    <tr>
      <td>${doc.type}</td>
      <td>${doc.plot}</td>
      <td>${formatStatus(doc.status)}</td>
      <td>${doc.type === "استقبال وفحص خام" ? `${number.format(doc.accepted || 0)} كجم` : money.format(doc.total)}</td>
      <td>${doc.details}</td>
    </tr>
  `).join("");
}

function renderDocuments() {
  document.querySelector("#documentRows").innerHTML = state.documents.map(doc => `
    <tr>
      <td>${doc.type}</td>
      <td>${doc.plot}</td>
      <td>${formatStatus(doc.status)}</td>
      <td>${money.format(doc.total)}</td>
      <td>${doc.details}</td>
    </tr>
  `).join("");
}

function renderSettlement() {
  document.querySelector("#settlementRows").innerHTML = state.plots.map(plot => {
    const docs = postedDocuments().filter(doc => doc.plot === plot.name);
    const costs = docs.filter(doc => doc.type === "عملية زراعية").reduce((sum, doc) => sum + doc.total, 0);
    const partnerCosts = docs.filter(doc => doc.type === "عملية زراعية").reduce((sum, doc) => sum + (doc.partnerShare || 0), 0);
    const revenue = docs.filter(doc => doc.type === "استقبال وفحص خام").reduce((sum, doc) => sum + doc.total, 0);
    const partnerRevenue = plot.partner === "الشركة" ? 0 : revenue / 2;
    const partnerBalance = partnerRevenue - partnerCosts;
    const companyResult = revenue - costs - partnerBalance;
    return `
      <tr>
        <td>${plot.partner} / ${plot.name}</td>
        <td>${money.format(costs)}</td>
        <td>${money.format(revenue)}</td>
        <td class="${partnerBalance < 0 ? "negative" : "positive"}">${money.format(partnerBalance)}</td>
        <td class="${companyResult < 0 ? "negative" : "positive"}">${money.format(companyResult)}</td>
      </tr>
    `;
  }).join("");
}

function updateStatuses() {
  const lastAgri = [...state.documents].reverse().find(doc => doc.type === "عملية زراعية");
  const lastReceipt = [...state.documents].reverse().find(doc => doc.type === "استقبال وفحص خام");
  document.querySelector("#agriStatus").textContent = lastAgri?.status || "مسودة";
  document.querySelector("#agriStatus").classList.toggle("posted", lastAgri?.status === "مرحل");
  document.querySelector("#receiptStatus").textContent = lastReceipt?.status || "مسودة";
  document.querySelector("#receiptStatus").classList.toggle("posted", lastReceipt?.status === "مرحل");
  document.querySelectorAll("[data-status-for]").forEach(badge => {
    const type = badge.dataset.statusFor;
    if (["عملية زراعية", "استقبال وفحص خام"].includes(type)) return;
    const last = [...state.documents].reverse().find(doc => doc.type === type);
    badge.textContent = last?.status || "مسودة";
    badge.classList.toggle("posted", last?.status === "مرحل");
  });
}

function rerender() {
  renderAgriCalc();
  renderReceiptCalc();
  document.querySelectorAll(".generic-form").forEach(renderGenericCalc);
  renderAccounts();
  renderMetrics();
  renderDashboard();
  renderDocuments();
  renderSettlement();
  updateStatuses();
}

function saveDocument(doc) {
  state.documents.push(doc);
  rerender();
  showToast("تم حفظ المستند كمسودة");
}

function postLatest(type) {
  const doc = [...state.documents].reverse().find(item => item.type === type && item.status === "مسودة");
  if (!doc) {
    showToast("لا يوجد مستند مسودة للترحيل");
    return;
  }
  doc.status = "مرحل";
  rerender();
  showToast("تم ترحيل المستند بنجاح");
}

document.querySelectorAll("[data-view]").forEach(button => {
  button.addEventListener("click", () => setView(button.dataset.view));
});

document.querySelectorAll(".nav-parent").forEach(button => {
  button.addEventListener("click", () => button.closest(".nav-group").classList.toggle("open"));
});

document.querySelector("#agriForm").addEventListener("input", renderAgriCalc);
document.querySelector("#agriForm").addEventListener("submit", event => {
  event.preventDefault();
  saveDocument(agriFormData());
});

document.querySelector("#receiptForm").addEventListener("input", renderReceiptCalc);
document.querySelector("#receiptForm").addEventListener("submit", event => {
  event.preventDefault();
  saveDocument(receiptFormData());
});

document.querySelectorAll(".generic-form").forEach(form => {
  form.addEventListener("input", () => renderGenericCalc(form));
  form.addEventListener("submit", event => {
    event.preventDefault();
    saveDocument(genericFormData(form));
  });
});

document.querySelector("#treasuryForm").addEventListener("submit", event => {
  event.preventDefault();
  const form = event.currentTarget;
  const amount = asNumber(form.amount.value);
  const other = form.account.value;
  if (form.direction.value === "out") {
    postLedger(other, amount, 0, form.memo.value);
    postLedger("الخزنة الرئيسية", 0, amount, form.memo.value);
  } else {
    postLedger("الخزنة الرئيسية", amount, 0, form.memo.value);
    postLedger(other, 0, amount, form.memo.value);
  }
  rerender();
  showToast("تم تسجيل حركة الخزنة والحساب المقابل");
});

document.querySelector("#partnershipForm").addEventListener("submit", event => {
  event.preventDefault();
  const form = event.currentTarget;
  const cost = asNumber(form.cost.value);
  const revenue = asNumber(form.revenue.value);
  const partnerName = state.plots.find(plot => plot.name === form.plot.value)?.partner;
  const shares = {
    shared: { company: cost / 2, partner: cost / 2 },
    company: { company: cost, partner: 0 },
    partner: { company: 0, partner: cost }
  }[form.bucket.value];
  const partnerRevenue = partnerName === "الشركة" ? 0 : revenue / 2;
  state.partnerships.push({ plot: form.plot.value, category: form.category.value, company: shares.company, partner: shares.partner, partnerRevenue });
  postLedger("الخزنة الرئيسية", 0, shares.company, `${form.category.value} - ${form.costCenter.value}`);
  if (partnerName && partnerName !== "الشركة") {
    postLedger(partnerName, shares.partner, partnerRevenue, `تسوية ${form.category.value} - ${form.costCenter.value}`);
  }
  rerender();
  showToast("تم تسجيل تسوية الشراكة");
});

document.querySelector("[data-action='post-agri']").addEventListener("click", () => postLatest("عملية زراعية"));
document.querySelector("[data-action='post-receipt']").addEventListener("click", () => postLatest("استقبال وفحص خام"));
document.querySelectorAll(".doc-toolbar").forEach(toolbar => {
  const form = document.querySelector(`#${toolbar.dataset.doc}`);
  toolbar.querySelector("[data-post]").addEventListener("click", () => postLatest(form.dataset.type));
  toolbar.querySelector("[data-new]").addEventListener("click", () => {
    form.reset();
    renderGenericCalc(form);
    showToast("تم فتح مستند جديد");
  });
});
document.querySelectorAll("[data-action='print']").forEach(button => {
  button.addEventListener("click", () => showToast("تم تجهيز الطباعة التجريبية"));
});
document.querySelector("[data-action='new-agri']").addEventListener("click", () => {
  document.querySelector("#agriForm").reset();
  renderAgriCalc();
  showToast("تم فتح مستند زراعي جديد");
});
document.querySelector("[data-action='new-receipt']").addEventListener("click", () => {
  document.querySelector("#receiptForm").reset();
  renderReceiptCalc();
  showToast("تم فتح مستند استقبال جديد");
});

fillPlotSelects();
fillAccountSelects();
rerender();
