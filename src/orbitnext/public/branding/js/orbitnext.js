/* ============================================================================
 * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is prohibited.
 * ============================================================================ */

(function () {
  "use strict";

  var LOGO_URL = "/assets/orbitnext/branding/images/orbitnext-logo.svg";
  var BRAND_TITLE = "OrbitNext";

  var html = document.documentElement;
  html.setAttribute("data-theme", "dark");
  html.classList.add("orbit-theme");

  function applyBranding() {
    if (document.body) {
      document.body.setAttribute("data-theme", "dark");
      document.body.classList.add("orbit-theme");
    }

    patchTitle();
    replaceErpnextLogos();
    replaceErpnextLabels();
    injectNavbarBrand();
    injectSidebarBadge();
    applyStatusBadgeIcons();
  }

  function patchTitle() {
    if (document.title && document.title.indexOf("ERPNext") !== -1) {
      document.title = document.title.replace(/ERPNext/g, BRAND_TITLE);
    }
  }

  function replaceErpnextLogos() {
    var imgs = document.querySelectorAll("img");
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      var src = img.getAttribute("src") || "";
      var alt = img.getAttribute("alt") || "";
      if (
        src.indexOf("erpnext-logo") !== -1 ||
        src.indexOf("/assets/erpnext/images/") !== -1 ||
        alt.toLowerCase() === "erpnext"
      ) {
        img.src = LOGO_URL;
        img.alt = BRAND_TITLE;
      }
    }
  }

  function replaceErpnextLabels() {
    var selectors = [
      ".app-switcher-dropdown .app-title",
      ".app-item-title",
      ".app-title",
      ".desktop-icon-label",
      ".sidebar-header-title",
      ".sidebar-header-subtitle",
      ".navbar-brand",
      ".desk-sidebar .app-switcher-menu .app-name",
      ".apps-container .app-title",
    ].join(", ");

    var nodes = document.querySelectorAll(selectors);
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.children.length === 0 && el.textContent && el.textContent.trim() === "ERPNext") {
        el.textContent = BRAND_TITLE;
      }
    }
  }

  function injectNavbarBrand() {
    var brand = document.querySelector(
      ".navbar-brand, .navbar .brand, .desk-brand, .site-name",
    );
    if (!brand) return;

    var existingImg = brand.querySelector("img");
    if (existingImg) {
      existingImg.src = LOGO_URL;
      existingImg.alt = BRAND_TITLE;
      existingImg.style.height = "28px";
      existingImg.style.width = "auto";
    }

    if (brand.querySelector(".orbit-wordmark")) return;

    var wordmark = document.createElement("span");
    wordmark.className = "orbit-wordmark";
    wordmark.style.cssText = [
      "font-family: 'Poppins', system-ui, sans-serif",
      "font-weight: 700",
      "font-size: 15px",
      "letter-spacing: -0.025em",
      "color: #ffffff",
      "display: inline-flex",
      "align-items: center",
      "gap: 2px",
      existingImg ? "display:none" : "",
    ].join(";");
    wordmark.innerHTML =
      'Orbit<span style="color:#32d7fe;margin-left:2px">Next</span>';

    brand.appendChild(wordmark);
  }

  function injectSidebarBadge() {
    var sidebar = document.querySelector(".desk-sidebar, .layout-side-section");
    if (!sidebar) return;
    if (sidebar.querySelector(".orbit-sidebar-badge")) return;

    var badge = document.createElement("div");
    badge.className = "orbit-sidebar-badge";
    badge.style.cssText = [
      "position: absolute",
      "bottom: 16px",
      "left: 50%",
      "transform: translateX(-50%)",
      "white-space: nowrap",
      "display: inline-flex",
      "align-items: center",
      "gap: 6px",
      "padding: 5px 12px 5px 10px",
      "border-radius: 99px",
      "background: rgba(25,85,253,0.10)",
      "border: 1px solid rgba(25,85,253,0.28)",
      "color: rgba(50,215,254,0.80)",
      "font-size: 10px",
      "font-weight: 700",
      "letter-spacing: 0.06em",
      "text-transform: uppercase",
      "font-family: 'Poppins', system-ui, sans-serif",
      "cursor: default",
      "user-select: none",
    ].join(";");
    badge.innerHTML =
      '<span style="width:6px;height:6px;border-radius:50%;' +
      "background:rgba(25,85,253,0.9);display:inline-block;" +
      'box-shadow:0 0 6px 2px rgba(25,85,253,0.5)"></span>' +
      BRAND_TITLE;

    sidebar.style.position = "relative";
    sidebar.appendChild(badge);
  }

  function applyStatusBadgeIcons() {
    var pills = document.querySelectorAll(".indicator-pill");
    for (var i = 0; i < pills.length; i++) {
      pills[i].setAttribute("data-orbit-styled", "1");
    }
  }

  function bindSpaHooks() {
    applyBranding();
    // Re-apply shortly after SPA desk/apps screen finishes mounting
    setTimeout(applyBranding, 300);
    setTimeout(applyBranding, 1000);

    if (window.frappe && window.frappe.router && typeof window.frappe.router.on === "function") {
      window.frappe.router.on("change", function () {
        setTimeout(applyBranding, 100);
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindSpaHooks);
  } else {
    bindSpaHooks();
  }
})();
