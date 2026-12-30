try {
  var theme = localStorage.getItem("theme") || "light";
  var dark = window.location.pathname !== "/" && theme === "dark";
  var root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(dark ? "dark" : "light");
  root.style.colorScheme = dark ? "dark" : "light";
} catch (_) {}
