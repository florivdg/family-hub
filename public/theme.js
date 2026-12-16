try {
  document.documentElement.dataset.theme =
    localStorage.getItem("kinly-theme") ??
    (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  if (document.documentElement.dataset.theme === "dark")
    document.querySelector('meta[name="theme-color"]').content = "#14121b";
} catch {
  /* The system theme remains available when storage is disabled. */
}
