import frappe
from frappe.model.document import Document
from frappe.utils import flt
from united_agri_mvp.utils import batch_name, percent_loss, validate_non_negative

class ManufacturingRun(Document):
    def autoname(self):
        self.name = self.run_no = batch_name("RUN")

    def validate(self):
        if self.receiving_batch:
            self.input_kg = frappe.db.get_value("Receiving Batch", self.receiving_batch, "factory_weight_kg")
        self.waste_kg, self.waste_percent = percent_loss(self.input_kg, self.output_kg)
        validate_non_negative(self.processing_cost_per_kg, "Processing Cost Per KG")
        validate_non_negative(self.packaging_cost_per_kg, "Packaging Cost Per KG")
        self.total_processing_cost = flt(self.output_kg) * (flt(self.processing_cost_per_kg) + flt(self.packaging_cost_per_kg))
        self.final_cost_per_kg = self.total_processing_cost / flt(self.output_kg) if flt(self.output_kg) else 0
