# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import frappe
from frappe.apps import get_apps as _frappe_get_apps

LOGO = "/assets/orbitnext/branding/images/orbitnext-logo.svg"
BRAND_TITLE = "OrbitNext"


def boot_session(bootinfo):
    """Extend Frappe bootinfo with OrbitNext branding across Apps screen & Desk."""
    bootinfo.app_name = BRAND_TITLE
    bootinfo.app_title = BRAND_TITLE
    bootinfo.app_logo_url = LOGO
    bootinfo.desk_theme = "Dark"

    # Frappe v16 Apps screen & Desk dock payload (list of dicts)
    if hasattr(bootinfo, "app_data") and isinstance(bootinfo.app_data, list):
        for app in bootinfo.app_data:
            if not isinstance(app, dict):
                continue
            if app.get("app_name") == "erpnext" or app.get("app_title") == "ERPNext":
                app["app_title"] = BRAND_TITLE
                app["app_logo_url"] = LOGO

    # Desktop icon grid (when desktop icons page is enabled)
    if hasattr(bootinfo, "desktop_icons") and isinstance(bootinfo.desktop_icons, list):
        for icon in bootinfo.desktop_icons:
            if not isinstance(icon, dict):
                continue
            if icon.get("app") == "erpnext" and icon.get("label") == "ERPNext":
                icon["label"] = BRAND_TITLE
                icon["logo_url"] = LOGO

    # Backward compatibility for older Frappe payloads
    if hasattr(bootinfo, "apps_data") and isinstance(bootinfo.apps_data, dict):
        for app in bootinfo.apps_data.get("apps", []):
            if isinstance(app, dict) and app.get("name") == "erpnext":
                app["title"] = BRAND_TITLE
                app["logo"] = LOGO


@frappe.whitelist()
def get_apps():
    """Override frappe.apps.get_apps to brand ERPNext as OrbitNext."""
    apps = _frappe_get_apps()
    for app in apps:
        if isinstance(app, dict) and (
            app.get("name") == "erpnext" or app.get("title") == "ERPNext"
        ):
            app["title"] = BRAND_TITLE
            app["logo"] = LOGO
    return apps
