import type { HistoryEntry } from "./types.js";

const THEME_KEY = "mozaical.theme";
const COLLAPSE_KEY = "mozaical.sidebarCollapsed";
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

export function initShell(): void {
  const form = document.getElementById("music-form");
  const toggle = document.getElementById("sidebar-toggle");
  const sidebar = document.getElementById("metadata-sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  const collapseBtn = document.getElementById("sidebar-collapse") as HTMLButtonElement | null;
  const railMetadata = document.getElementById("rail-metadata");
  const railHistory = document.getElementById("rail-history");
  const metadataOptions = document.getElementById("metadata-options") as HTMLDetailsElement | null;
  const historySection = document.getElementById("history-section");
  const searchResults = document.getElementById("search-results");
  const themeToggle = document.getElementById("theme-toggle") as HTMLButtonElement | null;
  const lightThemeLink = document.getElementById("theme-light") as HTMLLinkElement | null;

  const setTheme = (theme: "light" | "dark", persist = true): void => {
    const isLight = theme === "light";
    if (lightThemeLink) {
      lightThemeLink.media = isLight ? "all" : "not all";
    }
    if (themeToggle) {
      const label = isLight ? "Switch to dark mode" : "Switch to light mode";
      themeToggle.setAttribute("aria-pressed", isLight ? "true" : "false");
      themeToggle.setAttribute("aria-label", label);
      themeToggle.title = label;
      themeToggle.classList.toggle("is-light", isLight);
    }
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, isLight ? "light" : "dark");
      } catch {
        // Ignore storage errors.
      }
    }
  };

  if (themeToggle && lightThemeLink) {
    let storedTheme = "";
    try {
      storedTheme = localStorage.getItem(THEME_KEY) || "";
    } catch {
      // Ignore storage errors.
    }
    setTheme(storedTheme === "light" ? "light" : "dark", false);

    themeToggle.addEventListener("click", () => {
      setTheme(lightThemeLink.media === "all" ? "dark" : "light");
    });

    window.addEventListener("storage", (e: StorageEvent) => {
      if (e.key !== THEME_KEY) return;
      setTheme(e.newValue === "light" ? "light" : "dark", false);
    });
  }

  if (!form || !toggle || !sidebar || !backdrop) return;

  const setOpen = (open: boolean): void => {
    const wasOpen = form.classList.contains("sidebar-open");
    form.classList.toggle("sidebar-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    backdrop.hidden = !open;
    if (open === wasOpen) return;

    if (open) {
      const candidates = sidebar.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      for (const candidate of candidates) {
        const rect = candidate.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          candidate.focus();
          break;
        }
      }
    } else {
      toggle.focus();
    }
  };

  const setCollapsed = (collapsed: boolean, persist = true): void => {
    if (!collapseBtn) return;
    form.classList.toggle("sidebar-collapsed", collapsed);
    collapseBtn.setAttribute("aria-expanded", collapsed ? "false" : "true");
    const label = collapsed ? "Expand sidebar" : "Collapse sidebar";
    collapseBtn.setAttribute("aria-label", label);
    collapseBtn.title = label;
    if (persist) {
      try {
        localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
      } catch {
        // Ignore storage errors.
      }
    }
  };

  toggle.addEventListener("click", () => {
    setOpen(!form.classList.contains("sidebar-open"));
  });

  backdrop.addEventListener("click", () => setOpen(false));

  document.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Escape" && form.classList.contains("sidebar-open")) {
      setOpen(false);
    }
  });

  searchResults?.addEventListener("click", (e: Event) => {
    const target = e.target as Element | null;
    if (target?.closest("button.search-result-item")) setOpen(false);
  });

  document.addEventListener("mozaical:history-select", (e: Event) => {
    const entry = (e as CustomEvent<Partial<HistoryEntry>>).detail || {};
    if (entry.source !== "local" && form.classList.contains("sidebar-open")) {
      setOpen(false);
    }
  });

  if (collapseBtn) {
    let stored = "";
    try {
      stored = localStorage.getItem(COLLAPSE_KEY) || "";
    } catch {
      // Ignore storage errors.
    }
    setCollapsed(stored === "1", false);

    collapseBtn.addEventListener("click", () => {
      setCollapsed(!form.classList.contains("sidebar-collapsed"));
    });
  }

  railMetadata?.addEventListener("click", () => {
    setCollapsed(false);
    if (metadataOptions) {
      metadataOptions.open = true;
      metadataOptions.querySelector("summary")?.focus();
    }
  });

  railHistory?.addEventListener("click", () => {
    setCollapsed(false);
    if (historySection) {
      historySection.scrollIntoView({ block: "nearest" });
      historySection.focus({ preventScroll: true });
    }
  });
}
