/* ============================================================================
 * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is prohibited.
 * ============================================================================ */

(function () {
  "use strict";

  var LOGO_URL = "/assets/orbitnext/branding/images/orbitnext-logo.svg";
  var BRAND_TITLE = "OrbitNext";
  var STORAGE_KEY = "orbit-theme";

  var html = document.documentElement;
  var theme = "dark";
  try {
    theme = localStorage.getItem(STORAGE_KEY) === "light" ? "light" : "dark";
  } catch (error) {
    // Keep the default when browser storage is unavailable.
  }

  function applyTheme() {
    html.setAttribute("data-theme", theme);
    html.classList.add("orbit-theme");
    if (document.body) {
      document.body.setAttribute("data-theme", theme);
      document.body.classList.add("orbit-theme");
    }
    var button = document.querySelector(".orbit-theme-toggle");
    if (button) {
      var next = theme === "dark" ? "light" : "dark";
      button.setAttribute("aria-label", "Switch to " + next + " theme");
      button.setAttribute("title", "Switch to " + next + " theme");
      button.setAttribute("aria-pressed", String(theme === "light"));
      button.querySelector(".orbit-theme-icon").textContent =
        theme === "dark" ? "☀" : "☾";
      button.querySelector(".orbit-theme-label").textContent =
        next === "light" ? "Light" : "Dark";
    }
  }
  applyTheme();

  function injectThemeToggle() {
    if (document.querySelector(".orbit-theme-toggle")) return;
    var navbar =
      document.querySelector(".navbar .container") ||
      document.querySelector(".navbar");
    if (!navbar) return;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "orbit-theme-toggle";
    button.innerHTML =
      '<span class="orbit-theme-icon" aria-hidden="true"></span><span class="orbit-theme-label"></span>';
    button.addEventListener("click", function () {
      theme = theme === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(STORAGE_KEY, theme);
      } catch (error) {
        // Storage is optional.
      }
      applyTheme();
    });
    var item = document.createElement("div");
    item.className = "orbit-theme-toggle-item";
    item.appendChild(button);
    navbar.appendChild(item);
    applyTheme();
  }

  function injectMcpPortalLink() {
    if (document.querySelector(".orbit-mcp-portal-link")) return;
    var navbar =
      document.querySelector(".navbar .container") ||
      document.querySelector(".navbar");
    if (!navbar) return;
    var portalUrl =
      (window.frappe &&
        window.frappe.boot &&
        window.frappe.boot.orbitnext_mcp_portal_url) ||
      "/portal/";
    var link = document.createElement("a");
    link.href = portalUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.className = "orbit-mcp-portal-link";
    link.title = "Open OrbitNext MCP Developer Portal";
    link.innerHTML =
      '<span class="orbit-mcp-dot" aria-hidden="true"></span><span>MCP Portal</span>';
    var item = document.createElement("div");
    item.className = "orbit-mcp-portal-item";
    item.appendChild(link);
    var toggleItem = navbar.querySelector(".orbit-theme-toggle-item");
    if (toggleItem) {
      navbar.insertBefore(item, toggleItem);
    } else {
      navbar.appendChild(item);
    }
  }

  function patchTitle() {
    if (document.title && document.title.indexOf("ERPNext") !== -1) {
      document.title = document.title.replace(/ERPNext/g, BRAND_TITLE);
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
      existingImg.style.height = "32px";
      existingImg.style.width = "auto";
    } else if (!brand.querySelector(".orbit-wordmark")) {
      var logo = document.createElement("img");
      logo.className = "orbit-wordmark";
      logo.src = LOGO_URL;
      logo.alt = BRAND_TITLE;
      logo.style.height = "32px";
      logo.style.width = "auto";
      brand.replaceChildren(logo);
    }
  }

  function replaceFrappeLogos(root) {
    var selector =
      "img.header-logo, img#header-logo, " +
      ".header-logo img, #header-logo img, " +
      'img[src*="/assets/frappe/images/frappe"], ' +
      'img[src*="/assets/frappe/images/erpnext"], ' +
      'img[src*="/assets/erpnext/images/erpnext"], ' +
      'img[src*="erpnext-logo"]';
    var images = [];
    if (root.matches && root.matches(selector)) images.push(root);
    if (root.querySelectorAll) {
      images = images.concat(Array.from(root.querySelectorAll(selector)));
    }
    images.forEach(function (img) {
      if (img.getAttribute("src") !== LOGO_URL) img.src = LOGO_URL;
      img.removeAttribute("srcset");
      img.alt = BRAND_TITLE;
    });
  }

  function replaceErpnextLabels() {
    var selectors = [
      ".app-switcher-dropdown .app-title",
      ".app-item-title",
      ".app-title",
      ".desktop-icon-label",
      ".sidebar-header-title",
      ".sidebar-header-subtitle",
      ".desk-sidebar .app-switcher-menu .app-name",
      ".apps-container .app-title",
    ].join(", ");

    var nodes = document.querySelectorAll(selectors);
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (
        el.children.length === 0 &&
        el.textContent &&
        el.textContent.trim() === "ERPNext"
      ) {
        el.textContent = BRAND_TITLE;
      }
    }
  }

  function injectBuiltListBadge() {
    var footer = document.querySelector(".web-footer");
    if (!footer || footer.querySelector(".orbit-builtlist-badge")) return;

    var link = document.createElement("a");
    link.className = "orbit-builtlist-badge";
    link.href =
      "https://builtlist.space/products/orbitnext-erp?utm_source=badge&utm_medium=embed&utm_campaign=listed";
    link.target = "_blank";
    link.rel = "noopener";

    var image = document.createElement("img");
    image.src = "https://builtlist.space/badges/listed-dark.png";
    image.width = 250;
    image.height = 68;
    image.alt = "Listed on BuiltList";
    link.appendChild(image);
    footer.appendChild(link);
  }

  function injectSidebarBadge() {
    var sidebar = document.querySelector(".desk-sidebar, .layout-side-section");
    if (!sidebar) return;
    if (sidebar.querySelector(".orbit-sidebar-badge")) return;

    var badge = document.createElement("div");
    badge.className = "orbit-sidebar-badge";
    badge.style.cssText = [
      "position: static",
      "margin: 16px",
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

    sidebar.appendChild(badge);
  }

  function applyStatusBadgeIcons() {
    var pills = document.querySelectorAll(".indicator-pill");
    for (var i = 0; i < pills.length; i++) {
      pills[i].setAttribute("data-orbit-styled", "1");
    }
  }

  function observeNewLogos() {
    if (!window.MutationObserver || !document.body) return;
    var observer = new MutationObserver(function (mutations) {
      mutations.forEach(function (mutation) {
        if (mutation.type === "attributes") {
          replaceFrappeLogos(mutation.target);
        } else {
          mutation.addedNodes.forEach(function (node) {
            if (node.nodeType === 1) replaceFrappeLogos(node);
          });
        }
      });
      injectThemeToggle();
      injectMcpPortalLink();
      replaceErpnextLabels();
      if (
        html.getAttribute("data-theme") !== theme ||
        document.body.getAttribute("data-theme") !== theme
      ) {
        applyTheme();
      }
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["src", "data-theme"],
    });
  }

  function onReady() {
    applyTheme();
    patchTitle();
    injectNavbarBrand();
    injectThemeToggle();
    injectMcpPortalLink();
    injectSidebarBadge();
    injectBuiltListBadge();
    applyStatusBadgeIcons();
    replaceFrappeLogos(document);
    replaceErpnextLabels();
    observeNewLogos();

    if (
      window.frappe &&
      window.frappe.router &&
      typeof window.frappe.router.on === "function"
    ) {
      window.frappe.router.on("change", function () {
        setTimeout(function () {
          patchTitle();
          replaceFrappeLogos(document);
          replaceErpnextLabels();
        }, 100);
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", onReady);
  } else {
    onReady();
  }
})();
