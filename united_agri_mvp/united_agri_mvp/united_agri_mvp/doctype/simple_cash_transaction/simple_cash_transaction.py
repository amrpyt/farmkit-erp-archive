from frappe.model.document import Document
from united_agri_mvp.utils import validate_non_negative

class SimpleCashTransaction(Document):
    def validate(self):
        validate_non_negative(self.amount, "Amount")
