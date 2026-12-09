/** Marks <html> while the tab is hidden, so CSS can pause decorative motion. */
export function trackTabVisibility(): () => void {
  const sync = () => document.documentElement.classList.toggle("hidden-tab", document.hidden);
  sync();
  document.addEventListener("visibilitychange", sync);
  return () => document.removeEventListener("visibilitychange", sync);
}
