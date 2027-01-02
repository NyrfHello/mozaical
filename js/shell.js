// Mobile metadata drawer toggle
(() => {
  const form = document.getElementById("music-form");
  const toggle = document.getElementById("sidebar-toggle");
  const backdrop = document.getElementById("sidebar-backdrop");
  const searchResults = document.getElementById("search-results");
  if (!form || !toggle || !backdrop) return;

  const setOpen = (open) => {
    form.classList.toggle("sidebar-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    backdrop.hidden = !open;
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
