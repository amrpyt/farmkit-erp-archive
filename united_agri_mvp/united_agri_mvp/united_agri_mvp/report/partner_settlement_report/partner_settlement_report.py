import frappe
from frappe import _

def execute(filters=None):
    filters = filters or {}
    return get_columns(), get_data(filters)

def get_columns():
    return [
        {"fieldname":"partner","label":_("Partner"),"fieldtype":"Link","options":"Partner","width":160},
        {"fieldname":"farm_plot","label":_("Farm Plot"),"fieldtype":"Link","options":"Farm Plot","width":180},
        {"fieldname":"area_feddan","label":_("Area Feddan"),"fieldtype":"Float","width":100},
        {"fieldname":"total_cost","label":_("Total Cost"),"fieldtype":"Currency","width":120},
        {"fieldname":"company_cost_share","label":_("Company Cost Share"),"fieldtype":"Currency","width":150},
        {"fieldname":"partner_cost_share","label":_("Partner Cost Share"),"fieldtype":"Currency","width":150},
        {"fieldname":"total_revenue","label":_("Total Revenue"),"fieldtype":"Currency","width":130},
        {"fieldname":"company_revenue_share","label":_("Company Revenue Share"),"fieldtype":"Currency","width":160},
        {"fieldname":"partner_revenue_share","label":_("Partner Revenue Share"),"fieldtype":"Currency","width":160},
        {"fieldname":"partner_net_balance","label":_("Partner Net Balance"),"fieldtype":"Currency","width":150},
        {"fieldname":"company_net_result","label":_("Company Net Result"),"fieldtype":"Currency","width":150},
    ]

def get_data(filters):
    conditions = ["1=1"]
    if filters.get("season"):
        conditions.append("fp.season = %(season)s")
    if filters.get("partner"):
        conditions.append("fp.partner = %(partner)s")
    if filters.get("farm_plot"):
        conditions.append("fp.name = %(farm_plot)s")
    where = " AND ".join(conditions)
    return frappe.db.sql(f"""
        SELECT fp.partner, fp.name farm_plot, fp.area_feddan,
            COALESCE(c.total_cost, 0) total_cost,
            COALESCE(c.company_cost_share, 0) company_cost_share,
            COALESCE(c.partner_cost_share, 0) partner_cost_share,
            COALESCE(r.total_revenue, 0) total_revenue,
            COALESCE(r.company_revenue_share, 0) company_revenue_share,
            COALESCE(r.partner_revenue_share, 0) partner_revenue_share,
            COALESCE(r.partner_revenue_share, 0) - COALESCE(c.partner_cost_share, 0) partner_net_balance,
            COALESCE(r.company_revenue_share, 0) - COALESCE(c.company_cost_share, 0) company_net_result
        FROM `tabFarm Plot` fp
        LEFT JOIN (
            SELECT farm_plot, SUM(amount) total_cost, SUM(company_share_amount) company_cost_share, SUM(partner_share_amount) partner_cost_share
            FROM `tabFarm Cost Entry` GROUP BY farm_plot
        ) c ON c.farm_plot = fp.name
        LEFT JOIN (
            SELECT farm_plot, SUM(total_amount) total_revenue, SUM(company_share_amount) company_revenue_share, SUM(partner_share_amount) partner_revenue_share
            FROM `tabFarm Revenue Entry` GROUP BY farm_plot
        ) r ON r.farm_plot = fp.name
        WHERE {where}
        ORDER BY fp.partner, fp.name
    """, filters, as_dict=True)
