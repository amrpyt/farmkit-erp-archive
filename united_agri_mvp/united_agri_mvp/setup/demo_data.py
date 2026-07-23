import frappe

CATEGORIES = [
    ("Land Rent", "Company Only", 100, 0), ("Network", "Shared", 50, 50),
    ("Water / Electricity", "Shared", 50, 50), ("Service", "Shared", 50, 50),
    ("Seedlings", "Shared", 50, 50), ("Mechanization", "Shared", 50, 50),
    ("Labor", "Shared", 50, 50), ("Fertilization and Spraying", "Shared", 50, 50),
    ("Other", "Shared", 50, 50),
]

def upsert(doctype, name_field, values):
    name = values[name_field]
    if frappe.db.exists(doctype, name):
        return frappe.get_doc(doctype, name)
    doc = frappe.get_doc({"doctype": doctype, **values})
    doc.insert(ignore_permissions=True)
    return doc

def install_demo_data():
    for label, share, company, partner in CATEGORIES:
        upsert("Cost Category", "category_name", {"category_name": label, "default_share_type": share, "default_company_percent": company, "default_partner_percent": partner})

    season = upsert("Agriculture Season", "season_name", {"season_name": "Strawberry Season 2026", "start_date": "2026-01-01", "end_date": "2026-12-31", "crop": "Strawberry", "status": "Active"})
    ahmed = upsert("Partner", "partner_name", {"partner_name": "Ahmed Farmer", "phone": "01000000001"})
    mahmoud = upsert("Partner", "partner_name", {"partner_name": "Mahmoud Farmer", "phone": "01000000002"})

    plots = [
        {"plot_name":"Company Farm 1","season":season.name,"ownership_type":"Company Owned","area_feddan":10,"crop_variety":"Festival","status":"Active"},
        {"plot_name":"Partner Farm Ahmed","season":season.name,"ownership_type":"Partnership","partner":ahmed.name,"area_feddan":8,"crop_variety":"Sensation","status":"Active"},
        {"plot_name":"Partner Farm Mahmoud","season":season.name,"ownership_type":"Partnership","partner":mahmoud.name,"area_feddan":5,"crop_variety":"Mixed","status":"Active"},
    ]
    for plot in plots:
        upsert("Farm Plot", "plot_name", plot)

    if frappe.db.count("Farm Cost Entry"):
        frappe.db.commit(); return

    costs = [
        ("Company Farm 1","Land Rent",150000,"Company Only"), ("Partner Farm Ahmed","Labor",60000,"Shared"),
        ("Partner Farm Ahmed","Water / Electricity",20000,"Company Only"), ("Partner Farm Mahmoud","Network",30000,"Shared"),
        ("Partner Farm Mahmoud","Fertilization and Spraying",25000,"Shared"),
    ]
    for plot, cat, amount, share_type in costs:
        frappe.get_doc({"doctype":"Farm Cost Entry","date":"2026-02-01","season":season.name,"farm_plot":plot,"cost_category":cat,"amount":amount,"share_type":share_type,"company_percent":50,"partner_percent":50}).insert(ignore_permissions=True)

    revenues = [("Partner Farm Ahmed","Arabic Carton",4200,28,"Final Price"),("Partner Farm Ahmed","European Carton",3000,0,"Pending Final Price"),("Company Farm 1","Local Sale",2500,22,"Final Price"),("Partner Farm Mahmoud","United Company Internal Sale",1800,20,"Estimated Price")]
    for plot, channel, qty, price, status in revenues:
        frappe.get_doc({"doctype":"Farm Revenue Entry","date":"2026-03-01","season":season.name,"farm_plot":plot,"sales_channel":channel,"variety":"Festival","quantity_kg":qty,"unit_price":price,"price_status":status,"company_percent":50,"partner_percent":50}).insert(ignore_permissions=True)

    batch = frappe.get_doc({"doctype":"Receiving Batch","date":"2026-03-02","season":season.name,"source_type":"Partner Farm","farm_plot":"Partner Farm Ahmed","variety":"Festival","material_type":"Raw Strawberry","field_weight_kg":1000,"factory_weight_kg":920,"destination":"Preparation"}).insert(ignore_permissions=True)
    frappe.get_doc({"doctype":"Manufacturing Run","date":"2026-03-03","receiving_batch":batch.name,"process_type":"IQF","packaging_type":"Carton","output_kg":860,"processing_cost_per_kg":3,"packaging_cost_per_kg":2}).insert(ignore_permissions=True)
    frappe.db.commit()
