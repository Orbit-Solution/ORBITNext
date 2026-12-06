# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

app_name = "orbitnext"
app_title = "OrbitNext"
app_publisher = "OrbitNext (Pvt) Ltd."
app_description = "OrbitNext ERP platform extensions, branding, and enterprise modules"
app_email = "engineering@orbitnext.io"
app_license = "Proprietary"

app_logo_url = "/assets/orbitnext/branding/images/orbitnext-logo.svg"

app_include_css = "/assets/orbitnext/branding/css/orbitnext-dark.css"
app_include_js = "/assets/orbitnext/branding/js/orbitnext.js"
web_include_css = "/assets/orbitnext/branding/css/orbitnext-dark.css"
web_include_js = "/assets/orbitnext/branding/js/orbitnext.js"

extend_bootinfo = "orbitnext.branding.boot.boot_session"

override_whitelisted_methods = {
    "frappe.apps.get_apps": "orbitnext.branding.boot.get_apps",
}

after_install = "orbitnext.branding.install.set_branding"
after_migrate = ["orbitnext.branding.install.set_branding"]
