# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

LOGO = "/assets/orbitnext/branding/images/orbitnext-logo.svg"


def boot_session(bootinfo):
    """Extend Frappe bootinfo with OrbitNext branding."""
    bootinfo.app_name = "OrbitNext"
    bootinfo.app_title = "OrbitNext"
    bootinfo.app_logo_url = LOGO
    bootinfo.desk_theme = "Dark"

    if hasattr(bootinfo, "apps_data") and isinstance(bootinfo.apps_data, dict):
        apps = bootinfo.apps_data.get("apps", [])
        for app in apps:
            if app.get("name") == "erpnext":
                app["title"] = "OrbitNext"
                app["logo"] = LOGO
