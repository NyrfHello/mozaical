// Mobile metadata and download history drawer toggles
(() => {
  const form = document.getElementById("music-form");
  const toggle = document.getElementById("sidebar-toggle");
  const sidebar = document.getElementById("metadata-sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  const historyToggle = document.getElementById("history-toggle");
  const historySidebar = document.getElementById("history-sidebar");
  const historyBackdrop = document.getElementById("history-backdrop");
  const searchResults = document.getElementById("search-results");
  if (!form || !toggle || !sidebar || !backdrop) return;

  const focusableSelector =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

  function setSidebarOpen(open, restoreFocus = true) {
    if (open && historySidebar && form.classList.contains("history-open")) {
      setHistoryOpen(false, false);
    }
    const wasOpen = form.classList.contains("sidebar-open");
    form.classList.toggle("sidebar-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    backdrop.hidden = !open;
    if (open === wasOpen) return;

    if (open) {
      const first = sidebar.querySelector(focusableSelector);
      if (first) first.focus();
    } else if (restoreFocus) {
      toggle.focus();
    }
  }

  function setHistoryOpen(open, restoreFocus = true) {
    if (!historyToggle || !historySidebar || !historyBackdrop) return;
    if (open && form.classList.contains("sidebar-open")) {
      setSidebarOpen(false, false);
    }
    const wasOpen = form.classList.contains("history-open");
    form.classList.toggle("history-open", open);
    historyToggle.setAttribute("aria-expanded", open ? "true" : "false");
    historyBackdrop.hidden = !open;
    if (open === wasOpen) return;

    if (open) {
      historySidebar.focus();
    } else if (restoreFocus) {
      historyToggle.focus();
    }
  }

  toggle.addEventListener("click", () => {
    setSidebarOpen(!form.classList.contains("sidebar-open"));
  });

  backdrop.addEventListener("click", () => setSidebarOpen(false));

  if (historyToggle && historySidebar && historyBackdrop) {
    historyToggle.addEventListener("click", () => {
      setHistoryOpen(!form.classList.contains("history-open"));
    });
    historyBackdrop.addEventListener("click", () => setHistoryOpen(false));
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (form.classList.contains("sidebar-open")) {
      setSidebarOpen(false);
    } else if (form.classList.contains("history-open")) {
      setHistoryOpen(false);
    }
  });

  if (searchResults) {
    searchResults.addEventListener("click", (e) => {
      if (e.target.closest("button.search-result-item")) setSidebarOpen(false);
    });
  }
})();
