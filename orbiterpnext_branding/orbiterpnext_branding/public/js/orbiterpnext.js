/**
 * OrbitERPNext Branding Script v2.0
 * Orbit Solution (https://www.orbitsolution.site/)
 *
 * Responsibilities:
 *  1. Apply dark theme token immediately (before first paint)
 *  2. Inject Orbit branded navbar logo / wordmark
 *  3. Add sidebar "Powered by Orbit" badge
 *  4. Patch document title
 *  5. Add CSS custom property overrides for feature flags
 *
 * Framework logo images added after initial page load are replaced as they appear.
 */
(function () {
  "use strict";

  /* ── 1. Immediate theme attribute (runs before first paint) ── */
  var html = document.documentElement;
  var storageKey = "orbit-theme";
  var theme = "dark";
  try {
    theme = localStorage.getItem(storageKey) === "light" ? "light" : "dark";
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
        localStorage.setItem(storageKey, theme);
      } catch (error) {
        /* Storage is optional. */
      }
      applyTheme();
    });
    var item = document.createElement("div");
    item.className = "orbit-theme-toggle-item";
    item.appendChild(button);
    navbar.appendChild(item);
    applyTheme();
  }

  /* ── 2. After DOM is ready ─────────────────────────────────── */
  function onReady() {
    applyTheme();

    patchTitle();
    injectNavbarBrand();
    injectThemeToggle();
    injectSidebarBadge();
    injectBuiltListBadge();
    applyStatusBadgeIcons();
    replaceFrappeLogos(document);
    observeNewLogos();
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

  /* ── 3. Title patch ─────────────────────────────────────────── */
  function patchTitle() {
    if (
      document.title &&
      document.title.indexOf("ERPNext") !== -1 &&
      document.title.indexOf("Orbit") === -1
    ) {
      document.title = document.title.replace(/ERPNext/g, "OrbitERPNext");
    }
  }

  /* ── 4. Navbar brand injection ──────────────────────────────── */
  function injectNavbarBrand() {
    var brand = document.querySelector(
      ".navbar-brand, .navbar .brand, .desk-brand, .site-name",
    );
    if (!brand) return;

    var logoUrl = "/assets/orbiterpnext_branding/images/orbiterpnext-logo.svg";
    var existingImg = brand.querySelector("img");
    if (existingImg) {
      existingImg.src = logoUrl;
      existingImg.alt = "OrbitERPNext";
      existingImg.style.height = "32px";
      existingImg.style.width = "auto";
    } else if (!brand.querySelector(".orbit-wordmark")) {
      var logo = document.createElement("img");
      logo.className = "orbit-wordmark";
      logo.src = logoUrl;
      logo.alt = "OrbitERPNext";
      logo.style.height = "32px";
      logo.style.width = "auto";
      brand.replaceChildren(logo);
    }
  }

  /* Replace framework logos as pages and dialogs are rendered by Frappe. */
  function replaceFrappeLogos(root) {
    var selector =
      "img.header-logo, img#header-logo, " +
      ".header-logo img, #header-logo img, " +
      'img[src*="/assets/frappe/images/frappe"], ' +
      'img[src*="/assets/frappe/images/erpnext"], ' +
      'img[src*="/assets/erpnext/images/erpnext"]';
    var images = [];
    if (root.matches && root.matches(selector)) images.push(root);
    if (root.querySelectorAll)
      images = images.concat(Array.from(root.querySelectorAll(selector)));
    images.forEach(function (img) {
      var logoUrl =
        "/assets/orbiterpnext_branding/images/orbiterpnext-logo.svg";
      if (img.getAttribute("src") !== logoUrl) img.src = logoUrl;
      img.removeAttribute("srcset");
      img.alt = "OrbitERPNext";
    });
  }

  function observeNewLogos() {
    if (!window.MutationObserver || !document.body) return;
    var observer = new MutationObserver(function (mutations) {
      mutations.forEach(function (mutation) {
        if (mutation.type === "attributes") replaceFrappeLogos(mutation.target);
        else
          mutation.addedNodes.forEach(function (node) {
            if (node.nodeType === 1) replaceFrappeLogos(node);
          });
      });
      injectThemeToggle();
      if (
        html.getAttribute("data-theme") !== theme ||
        document.body.getAttribute("data-theme") !== theme
      )
        applyTheme();
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["src", "data-theme"],
    });
  }

  /* ── 5. Sidebar Orbit badge ─────────────────────────────────── */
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
      "Orbit Solution";

    sidebar.appendChild(badge);
  }

  /* ── 6. Status / indicator colour normalization ─────────────── */
  function applyStatusBadgeIcons() {
    /* Frappe uses inline dot-colours; ensure our CSS vars apply correctly.
       This is a no-op DOM pass — just lets CSS handle colouring. */
    var pills = document.querySelectorAll(".indicator-pill");
    for (var i = 0; i < pills.length; i++) {
      pills[i].setAttribute("data-orbit-styled", "1");
    }
  }

  /* ── Entry point ────────────────────────────────────────────── */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", onReady);
  } else {
    onReady();
  }
})();
