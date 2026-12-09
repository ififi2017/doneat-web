/** Asks for notification permission; call only from a user's tap. */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  return (await Notification.requestPermission()) === "granted";
}

/** Shows the reminder through the service worker when there is one, as classic does. */
export async function showNotification(title: string, body: string): Promise<void> {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const options: NotificationOptions = { body, icon: "/icon-192x192.png", badge: "/icon-192x192.png", tag: "off-work-reminder" };
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) return await registration.showNotification(title, options);
  } catch {
    // Fall through to a page notification.
  }
  new Notification(title, options);
}
