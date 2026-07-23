(() => {
  "use strict";

  const body = document.body;
  const menuToggle = document.querySelector("[data-menu-toggle]");
  const mobileMenu = document.querySelector("[data-mobile-menu]");

  function closeMenu() {
    if (!menuToggle || !mobileMenu) return;
    menuToggle.setAttribute("aria-expanded", "false");
    mobileMenu.classList.remove("open");
    body.classList.remove("menu-open");
  }

  if (menuToggle && mobileMenu) {
    menuToggle.addEventListener("click", () => {
      const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
      menuToggle.setAttribute("aria-expanded", String(!isOpen));
      mobileMenu.classList.toggle("open", !isOpen);
      body.classList.toggle("menu-open", !isOpen);
    });

    mobileMenu.addEventListener("click", (event) => {
      if (event.target.closest("a")) closeMenu();
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 900) closeMenu();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeMenu();
    });
  }

  document.querySelectorAll("[data-year]").forEach((node) => {
    node.textContent = String(new Date().getFullYear());
  });

  const reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.13, rootMargin: "0px 0px -35px" });
    reveals.forEach((element) => observer.observe(element));
  } else {
    reveals.forEach((element) => element.classList.add("visible"));
  }

  document.querySelectorAll("[data-faq-question]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = button.closest(".faq-item");
      const isOpen = item.classList.toggle("open");
      button.setAttribute("aria-expanded", String(isOpen));
    });
  });

  function trackEvent(name, metadata = {}) {
    const payload = {
      event: name,
      page: window.location.pathname || "index.html",
      timestamp: new Date().toISOString(),
      ...metadata,
    };

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(payload);

    if (window.location.hostname === "localhost" || window.location.protocol === "file:") {
      console.info("VActives analytics preview:", payload);
    }
  }

  document.querySelectorAll("[data-track]").forEach((element) => {
    element.addEventListener("click", () => {
      trackEvent(element.dataset.track, {
        label: element.dataset.trackLabel || element.textContent.trim().slice(0, 80),
      });
    });
  });

  window.VActivesTrack = trackEvent;

  const tabs = document.querySelectorAll("[data-form-tab]");

  function activateFormTab(target) {
    tabs.forEach((item) => {
      const active = item.dataset.formTab === target;
      item.classList.toggle("active", active);
      item.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll("[data-tab-panel]").forEach((panel) => {
      panel.classList.toggle("active", panel.dataset.tabPanel === target);
    });
  }

  const requestedForm = new URLSearchParams(window.location.search).get("form");
  if (requestedForm && [...tabs].some((item) => item.dataset.formTab === requestedForm)) {
    activateFormTab(requestedForm);
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.formTab;
      activateFormTab(target);
      const activePanel = document.querySelector(`[data-tab-panel="${target}"]`);
      activePanel?.querySelector("input, select, textarea")?.focus({ preventScroll: true });
    });
  });
})();
