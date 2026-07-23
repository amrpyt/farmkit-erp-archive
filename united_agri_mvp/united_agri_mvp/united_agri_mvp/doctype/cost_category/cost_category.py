from frappe.model.document import Document
from united_agri_mvp.utils import validate_percent

class CostCategory(Document):
    def validate(self):
        validate_percent(self.default_company_percent, "Default Company Percent")
        validate_percent(self.default_partner_percent, "Default Partner Percent")
