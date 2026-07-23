from frappe.model.document import Document
from united_agri_mvp.utils import validate_non_negative

class FarmPlot(Document):
    def validate(self):
        validate_non_negative(self.area_feddan, "Area Feddan")
        if self.ownership_type != "Partnership":
            self.partner = None
