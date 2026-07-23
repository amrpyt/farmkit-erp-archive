import frappe
from frappe import _
from frappe.utils import flt, nowdate

SHARE_TYPES = ("Company Only", "Partner Only", "Shared")

def validate_percent(value, label):
    value = flt(value)
    if value < 0 or value > 100:
        frappe.throw(_("{0} must be between 0 and 100").format(label))
    return value

def validate_non_negative(value, label):
    if flt(value) < 0:
        frappe.throw(_("{0} cannot be negative").format(label))

def split_amount(amount, share_type, company_percent=None, partner_percent=None):
    amount = flt(amount)
    validate_non_negative(amount, _("Amount"))
    if share_type == "Company Only":
        return amount, 0
    if share_type == "Partner Only":
        return 0, amount
    company_percent = validate_percent(company_percent if company_percent is not None else 50, _("Company Percent"))
    partner_percent = validate_percent(partner_percent if partner_percent is not None else 50, _("Partner Percent"))
    if round(company_percent + partner_percent, 6) != 100:
        frappe.throw(_("Company Percent and Partner Percent must total 100"))
    return amount * company_percent / 100, amount * partner_percent / 100

def percent_loss(start, end):
    start = flt(start); end = flt(end)
    validate_non_negative(start, _("Input Weight"))
    validate_non_negative(end, _("Output Weight"))
    if end > start:
        frappe.throw(_("Output weight cannot be greater than input weight"))
    loss = start - end
    return loss, (loss / start * 100) if start else 0

def get_plot_partner(farm_plot):
    if not farm_plot:
        return None
    row = frappe.db.get_value("Farm Plot", farm_plot, ["ownership_type", "partner"], as_dict=True)
    return row.partner if row and row.ownership_type == "Partnership" else None

def batch_name(prefix):
    return frappe.model.naming.make_autoname(f"{prefix}-{nowdate().replace('-', '')}-.####")
