import frappe
from frappe import _
from frappe.utils import flt

def execute(filters=None):
    filters = filters or {}
    data = get_data(filters)
    for row in data:
        row.net_profit = flt(row.total_revenues) - flt(row.total_costs)
        row.cost_per_feddan = flt(row.total_costs) / flt(row.area_feddan) if flt(row.area_feddan) else 0
        row.revenue_per_feddan = flt(row.total_revenues) / flt(row.area_feddan) if flt(row.area_feddan) else 0
    return get_columns(), data

def get_columns():
    return [
        {"fieldname":"farm_plot","label":_("Farm Plot"),"fieldtype":"Link","options":"Farm Plot","width":180},
        {"fieldname":"ownership_type","label":_("Ownership Type"),"fieldtype":"Data","width":130},
        {"fieldname":"partner","label":_("Partner"),"fieldtype":"Link","options":"Partner","width":160},
        {"fieldname":"area_feddan","label":_("Area Feddan"),"fieldtype":"Float","width":100},
        {"fieldname":"total_costs","label":_("Total Costs"),"fieldtype":"Currency","width":120},
        {"fieldname":"total_revenues","label":_("Total Revenues"),"fieldtype":"Currency","width":130},
        {"fieldname":"net_profit","label":_("Net Profit"),"fieldtype":"Currency","width":120},
        {"fieldname":"cost_per_feddan","label":_("Cost Per Feddan"),"fieldtype":"Currency","width":130},
        {"fieldname":"revenue_per_feddan","label":_("Revenue Per Feddan"),"fieldtype":"Currency","width":150},
    ]

def get_data(filters):
    conditions = ["1=1"]
    if filters.get("season"):
        conditions.append("fp.season = %(season)s")
    if filters.get("farm_plot"):
        conditions.append("fp.name = %(farm_plot)s")
    where = " AND ".join(conditions)
    return frappe.db.sql(f"""
        SELECT fp.name farm_plot, fp.ownership_type, fp.partner, fp.area_feddan,
            COALESCE(c.total_costs, 0) total_costs,
            COALESCE(r.total_revenues, 0) total_revenues
        FROM `tabFarm Plot` fp
        LEFT JOIN (SELECT farm_plot, SUM(amount) total_costs FROM `tabFarm Cost Entry` GROUP BY farm_plot) c ON c.farm_plot = fp.name
        LEFT JOIN (SELECT farm_plot, SUM(total_amount) total_revenues FROM `tabFarm Revenue Entry` GROUP BY farm_plot) r ON r.farm_plot = fp.name
        WHERE {where}
        ORDER BY fp.name
    """, filters, as_dict=True)
