from frappe.model.document import Document
from united_agri_mvp.utils import batch_name, get_plot_partner, percent_loss

class ReceivingBatch(Document):
    def autoname(self):
        self.name = self.batch_no = batch_name("BATCH")

    def validate(self):
        if self.farm_plot and not self.partner:
            self.partner = get_plot_partner(self.farm_plot)
        self.loss_kg, self.loss_percent = percent_loss(self.field_weight_kg, self.factory_weight_kg)
