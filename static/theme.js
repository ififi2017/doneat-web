// Runs before first paint. Applies the saved appearance ("auto" leaves it to
// the system; same key and values as the classic app's "theme"), and marks a
// returning visitor so the prerendered first-run form stays hidden while
// their saved shift loads.
try {
  var t = localStorage.getItem("theme");
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
  if (localStorage.getItem("doneatSetupComplete") === "true") document.documentElement.dataset.returning = "";
} catch (e) {}
