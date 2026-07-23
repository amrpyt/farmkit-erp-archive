# United Agri ERPNext Migration Map

Date: 2026-06-22

## Decision

Use **Windows as the evidence and planning workspace**.
Use a **separate Linux/Docker ERPNext server as the runtime workspace**.

Do **not** use the old ASP.NET ERP server as a development workspace. It is the source system and should stay read-only until we have backups and a controlled migration window.

## Why This Approach

- Current recon is already local and complete enough for planning: 643 menu items, 641 crawled pages, fields, buttons, workflow traces, reports, and module dependencies.
- Frappe/ERPNext development and production are Linux/container friendly. Windows should not be the main ERPNext runtime unless we use WSL/Docker.
- Server work must be Git-driven. Direct edits on the server will create drift and make rollback harder.

## Success Criteria

- ERPNext site runs on a clean dev/staging server.
- Installed apps include `frappe`, `erpnext`, `hrms`, and one custom app: `united_agri`.
- The first migration slice maps old Administration, Accounting, and Inventory setup into ERPNext native masters.
- No custom DocType is created when an ERPNext/Frappe DocType or Custom Field can cover the need.
- Source ERP remains read-only until write workflows are tested on a backup/sandbox.

## Architecture Design

### Requirements Summary

| # | Requirement | Existing Evidence | ERPNext/Frappe Mechanism |
|---|---|---|---|
| 1 | Migrate menu/module model | `menu.flat.json`, 643 items, 11 modules | ERPNext Workspaces + Role permissions |
| 2 | Migrate forms/documents | `field-map.json`, 10,729 fields | Native DocTypes, Custom Fields, child tables |
| 3 | Migrate reports | `module-report-trace-matrix.json`, 11 module samples | Query Reports, Script Reports, Print Formats |
| 4 | Migrate posting workflows | button map shows save/post/delete/approve controls | ERPNext submit/cancel lifecycle + Workflows |
| 5 | Keep auditability | old app has post/unpost/delete controls | Role restrictions, Version, Activity Log, explicit cancellation rules |
| 6 | Cover agriculture/packing/export gaps | old modules are domain-specific | Custom app `united_agri`, linked to ERPNext stock/accounts/selling |

### App Structure

```text
frappe
  -> erpnext
      -> hrms
      -> united_agri
```

Start with one custom app, `united_agri`.

Split later only if custom DocTypes become clearly large and separable. Do not split before we know the real custom count.

### App Inventory

| App | Purpose | Dependencies |
|---|---|---|
| `frappe` | Framework, users, roles, DocTypes, reports, workflows | none |
| `erpnext` | Accounting, Stock, Buying, Selling, Assets, Projects where useful | `frappe` |
| `hrms` | Employees, payroll, leaves, training | `frappe`, `erpnext` |
| `united_agri` | Agriculture, packing, export, legacy report bridges, migration helpers | `frappe`, `erpnext`, `hrms` |

### Module Mapping

| Old Module | Captured Pages | First ERPNext Target | Native First | Custom Needed |
|---|---:|---|---|---|
| Administration / الإعدادات | 14 | Setup, Users, Roles, Company, Currency, Fiscal Year | Company, Branch/Cost Center, Currency, Fiscal Year, Role, User | Scheduled reports, archive rules, hard-delete/unpost controls |
| Accounting / الحسابات | 116 | Accounts | Account, Cost Center, Journal Entry, Payment Entry, Bank Account, Bank Reconciliation, GL reports | Personal codes, sectors, job-order dimensions if native Accounting Dimensions do not fit |
| Inventory / المخازن | 60 | Stock | Item, Item Group, Warehouse, Stock Entry, Stock Reconciliation, Stock Ledger | Legacy stock document naming and extra grading attributes if not covered by Custom Fields |
| Sales / المبيعات | 69 | CRM, Selling, Accounts | Customer, Quotation, Sales Order, Sales Invoice, Sales Return, Payment Entry | Customer statement variants and old-specific settlement documents |
| Purchases / المشتريات | 47 | Buying, Accounts, Stock | Supplier, Material Request, Request for Quotation, Supplier Quotation, Purchase Order, Purchase Invoice, Purchase Receipt | Purchase committee workflow if not covered by Workflow |
| HR / الموارد البشرية | 70 | Frappe HR / HRMS | Employee, Department, Payroll Entry, Salary Structure, Leave Application, Training | Local payroll edge cases and incentives/penalties if HRMS does not cover them |
| Assets / الأصول | 21 | Assets | Asset, Asset Category, Asset Movement, Asset Maintenance, Depreciation | Legacy asset entry/exit wording and approval workflow |
| Budgets / الموازنات | 13 | Accounts, Budgeting | Budget, Cost Center, Account, variance reports | Inventory budget variance reports if native reports are not enough |
| Agriculture / الزراعة | 81 | Custom module linked to Stock | Item, Warehouse, Batch, Project/Task if useful | Farm, plot, crop plan, irrigation/fertilization, pesticide, inspection, daily farm labor |
| Packing / التعبئة | 96 | Custom module linked to Stock/Selling | Item, Warehouse, Batch, Stock Entry, Sales Order | Raw receiving, inspection, pallets, grading, packing line, production/packing workflow |
| Export / التصدير | 54 | Custom module linked to Selling/Stock/Accounts | Customer, Sales Order, Delivery Note, Sales Invoice, Shipment where fit | Export plan, shipment invoice details, certificates, season/customer export rules |

### Build Order

| Phase | Scope | Deliverable |
|---|---|---|
| 0 | Current repo | This migration map from captured recon evidence |
| 1 | Dev server foundation | Clean ERPNext site with `erpnext`, `hrms`, `united_agri` installed |
| 2 | Core masters | Company, branch/cost centers, currencies, fiscal years, users, roles |
| 3 | Accounting + inventory native fit | Chart of accounts, warehouses, items, opening balances, journal/stock flows |
| 4 | Commercial flows | Sales, purchases, customer/supplier accounts, invoices, returns |
| 5 | Operations custom slice | Agriculture -> packing -> export linked to ERPNext stock/accounts |
| 6 | Reports | Rebuild high-value reports as Query/Script Reports, starting with account/customer/supplier statements |
| 7 | Migration validation | Trial balances, stock balances, customer/supplier balances, payroll totals, report parity |

## First Slice To Apply On Server

Create a **dev/staging ERPNext site**, not production.

Minimum target:

```powershell
# Run from Windows only to connect/commit; run bench/docker commands on Linux server.
git status --short
```

On the Linux/Docker server:

```bash
bench new-site united-agri.local
bench get-app erpnext https://github.com/frappe/erpnext
bench get-app hrms https://github.com/frappe/hrms
bench new-app united_agri
bench --site united-agri.local install-app erpnext
bench --site united-agri.local install-app hrms
bench --site united-agri.local install-app united_agri
bench --site united-agri.local list-apps
```

If the server uses Frappe Docker, do the same inside the bench container instead of installing bare metal.

## What Not To Build Yet

- Do not rebuild 641 pages.
- Do not clone the ASP.NET WebForms UI.
- Do not create custom DocTypes for Customer, Supplier, Item, Warehouse, Account, Journal Entry, Sales Invoice, Purchase Invoice, Employee, Asset, or Budget.
- Do not test save/post/delete on the source ERP until we have backup/sandbox approval.

## Current Risks

| Risk | Mitigation |
|---|---|
| Browser evidence does not reveal exact SQL tables | Validate with controlled migration exports or DB access later |
| Old post/unpost/delete behavior may not match ERPNext submit/cancel | Model as ERPNext lifecycle first, add custom workflow only where needed |
| Agriculture/packing/export are domain-specific | Keep them in `united_agri`, linked to native stock/selling/accounts |
| Direct server editing can drift from Git | Treat server as runtime only; commit all code/config fixtures from repo |

## References Checked

- Frappe production setup currently recommends Docker over bare metal production installs.
- Frappe installation docs target Linux/macOS, with WSL suggested for Windows users.
- Frappe DocTypes are the core data model and generate database tables.
- Frappe bench supports `get-app` and `install-app`.
- Frappe HR is the current HR/payroll app for employee and payroll flows.
