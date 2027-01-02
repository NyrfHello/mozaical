import type { ToastType } from "./types.js";

const MAX_TOASTS = 4;

export function showToast(message: string, type: ToastType = "info"): void {
  const toastRegion = document.getElementById("toast-region");
  if (!toastRegion || !message) return;

  while (toastRegion.children.length >= MAX_TOASTS) {
    toastRegion.firstElementChild?.remove();
  }

  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.setAttribute("role", type === "error" ? "alert" : "status");

  const msg = document.createElement("span");
  msg.className = "toast-msg";
  msg.textContent = String(message);

  const close = document.createElement("button");
  close.type = "button";
  close.className = "toast-close";
  close.setAttribute("aria-label", "Dismiss notification");
  close.textContent = "×";

  const timer = setTimeout(() => toast.remove(), type === "error" ? 6000 : 4000);
  close.addEventListener("click", () => {
    clearTimeout(timer);
    toast.remove();
  });

  toast.append(msg, close);
  toastRegion.appendChild(toast);
}
