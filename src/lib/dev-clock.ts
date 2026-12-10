/**
 * Development only: `?at=14:59:50` starts the page's clock at that time today
 * and lets it run from there, so the full-day moment and overtime can be
 * watched without changing the system clock. Imported only under
 * `import.meta.env.DEV`, so production builds never contain it.
 */
export function startDevClock(search: string) {
  const at = new URLSearchParams(search).get("at")?.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!at) return;
  const target = new Date();
  target.setHours(Number(at[1]), Number(at[2]), Number(at[3] ?? 0), 0);
  const offset = target.getTime() - Date.now();
  const realNow = Date.now.bind(Date);
  Date.now = () => realNow() + offset;
  console.info(`[dev] clock starts at ${target.toLocaleTimeString()}`);
}
