import frappe
from frappe.model.document import Document
from frappe.utils import flt
from united_agri_mvp.utils import get_plot_partner, split_amount, validate_non_negative, validate_percent

class FarmRevenueEntry(Document):
    def validate(self):
        self.recalculate_shares()

    @frappe.whitelist()
    def recalculate_shares(self):
        validate_non_negative(self.quantity_kg, "Quantity KG")
        validate_non_negative(self.unit_price, "Unit Price")
        self.total_amount = flt(self.quantity_kg) * flt(self.unit_price)
        self.partner = get_plot_partner(self.farm_plot)
        self.company_percent = self.company_percent if self.company_percent is not None else 50
        self.partner_percent = self.partner_percent if self.partner_percent is not None else 50
        validate_percent(self.company_percent, "Company Percent")
        validate_percent(self.partner_percent, "Partner Percent")
        self.company_share_amount, self.partner_share_amount = split_amount(self.total_amount, "Shared", self.company_percent, self.partner_percent)
