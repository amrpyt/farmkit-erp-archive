frappe.ui.form.on("Farm Revenue Entry", {
    refresh(frm) {
        frm.add_custom_button(__("Recalculate Shares"), () => frm.call("recalculate_shares").then(() => frm.refresh_fields()));
    }
});
