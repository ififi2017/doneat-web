// Applies the saved appearance before first paint (no flash). "auto" leaves
// it to the system. Same key and values as the classic app's "theme".
try {
  var t = localStorage.getItem("theme");
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
} catch (e) {}
