# United Agri MVP

Minimal ERPNext/Frappe demo app for strawberry farming costs, revenues, receiving loss, partner settlement, and simple manufacturing.

## Built

- 9 DocTypes for seasons, plots, partners, costs, revenues, receiving, manufacturing, cash, and cost categories.
- Server-side calculations for shares, totals, loss %, and waste %.
- 3 Script Reports: Partner Settlement, Farm Profitability, Loss Tracking.
- United Agri MVP workspace with shortcuts.
- Demo data patch for Strawberry Season 2026.

## Install

From a real Frappe bench:

```bash
cd frappe-bench
cp -r "C:/Users/Amrem/Documents/ERP for United AGRI/united_agri_mvp" apps/united_agri_mvp
bench --site YOUR_SITE install-app united_agri_mvp
bench --site YOUR_SITE migrate
```

If the app is already installed and you only want to reload demo data:

```bash
bench --site YOUR_SITE execute united_agri_mvp.setup.demo_data.install_demo_data
```

## Demo Flow

1. Open the **United Agri MVP** workspace.
2. Open **Partner Farm Ahmed**.
3. Add a shared **Labor** cost.
4. Add a company-only **Water / Electricity** cost.
5. Add an **Arabic Carton** revenue entry.
6. Add a **Receiving Batch** and show loss percentage.
7. Add a **Manufacturing Run** and show waste percentage.
8. Open **Partner Settlement Report**.
9. Open **Farm Profitability Report**.

## Notes

This is intentionally not full accounting, inventory, HR, compliance, mobile, barcode, or AI automation. It is only enough to ask the client: is this workflow close?
