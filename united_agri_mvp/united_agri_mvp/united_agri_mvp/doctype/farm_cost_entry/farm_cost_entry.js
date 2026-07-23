frappe.ui.form.on("Farm Cost Entry", {
    farm_plot(frm) {
        if (frm.doc.farm_plot) frappe.db.get_value("Farm Plot", frm.doc.farm_plot, ["ownership_type", "partner"]).then(r => frm.set_value("partner", r.message.ownership_type === "Partnership" ? r.message.partner : null));
    },
    cost_category(frm) {
        if (!frm.doc.cost_category) return;
        frappe.db.get_value("Cost Category", frm.doc.cost_category, ["default_share_type", "default_company_percent", "default_partner_percent"]).then(r => {
            frm.set_value("share_type", r.message.default_share_type);
            frm.set_value("company_percent", r.message.default_company_percent || 50);
            frm.set_value("partner_percent", r.message.default_partner_percent || 50);
        });
    }
});
