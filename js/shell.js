// Mobile metadata drawer toggle
(() => {
  const form = document.getElementById("music-form");
  const toggle = document.getElementById("sidebar-toggle");
  const sidebar = document.getElementById("metadata-sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  const searchResults = document.getElementById("search-results");
  if (!form || !toggle || !sidebar || !backdrop) return;

  const focusableSelector =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

  const setOpen = (open) => {
    const wasOpen = form.classList.contains("sidebar-open");
    form.classList.toggle("sidebar-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    backdrop.hidden = !open;
    if (open === wasOpen) return;

    if (open) {
      const first = sidebar.querySelector(focusableSelector);
      if (first) first.focus();
    } else {
      toggle.focus();
    }
  };

  toggle.addEventListener("click", () => {
    setOpen(!form.classList.contains("sidebar-open"));
  });

  backdrop.addEventListener("click", () => setOpen(false));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && form.classList.contains("sidebar-open")) {
      setOpen(false);
    }
  });

  if (searchResults) {
    searchResults.addEventListener("click", (e) => {
      if (e.target.closest("button.search-result-item")) setOpen(false);
    });
  }
})();
