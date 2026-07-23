import frappe
from frappe import _

def execute(filters=None):
    filters = filters or {}
    return get_columns(), get_data(filters)

def get_columns():
    return [
        {"fieldname":"batch_no","label":_("Batch No"),"fieldtype":"Link","options":"Receiving Batch","width":180},
        {"fieldname":"date","label":_("Date"),"fieldtype":"Date","width":100},
        {"fieldname":"source_type","label":_("Source Type"),"fieldtype":"Data","width":120},
        {"fieldname":"farm_plot","label":_("Farm Plot"),"fieldtype":"Link","options":"Farm Plot","width":160},
        {"fieldname":"party","label":_("Partner/Supplier"),"fieldtype":"Data","width":160},
        {"fieldname":"variety","label":_("Variety"),"fieldtype":"Data","width":100},
        {"fieldname":"field_weight_kg","label":_("Field Weight KG"),"fieldtype":"Float","width":130},
        {"fieldname":"factory_weight_kg","label":_("Factory Weight KG"),"fieldtype":"Float","width":140},
        {"fieldname":"loss_kg","label":_("Loss KG"),"fieldtype":"Float","width":100},
        {"fieldname":"loss_percent","label":_("Loss Percent"),"fieldtype":"Percent","width":110},
        {"fieldname":"destination","label":_("Destination"),"fieldtype":"Data","width":120},
    ]

def get_data(filters):
    conditions = ["1=1"]
    if filters.get("season"):
        conditions.append("season = %(season)s")
    if filters.get("farm_plot"):
        conditions.append("farm_plot = %(farm_plot)s")
    if filters.get("from_date"):
        conditions.append("date >= %(from_date)s")
    if filters.get("to_date"):
        conditions.append("date <= %(to_date)s")
    where = " AND ".join(conditions)
    return frappe.db.sql(f"""
        SELECT name batch_no, date, source_type, farm_plot, COALESCE(partner, supplier) party,
            variety, field_weight_kg, factory_weight_kg, loss_kg, loss_percent, destination
        FROM `tabReceiving Batch`
        WHERE {where}
        ORDER BY date DESC, name DESC
    """, filters, as_dict=True)
