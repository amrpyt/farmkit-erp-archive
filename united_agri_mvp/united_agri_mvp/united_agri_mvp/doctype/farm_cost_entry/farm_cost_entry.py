from frappe.model.document import Document
from united_agri_mvp.utils import get_plot_partner, split_amount, validate_percent

class FarmCostEntry(Document):
    def validate(self):
        self.partner = get_plot_partner(self.farm_plot)
        self.company_percent = self.company_percent if self.company_percent is not None else 50
        self.partner_percent = self.partner_percent if self.partner_percent is not None else 50
        self.company_share_amount, self.partner_share_amount = split_amount(self.amount, self.share_type, self.company_percent, self.partner_percent)
        validate_percent(self.company_percent, "Company Percent")
        validate_percent(self.partner_percent, "Partner Percent")
