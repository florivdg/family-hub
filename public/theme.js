{
  let theme;
  try {
    theme = localStorage.getItem("kinly-theme");
  } catch {
    /* A wall display can run with storage disabled. */
  }
  document.documentElement.dataset.theme =
    theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  if (document.documentElement.dataset.theme === "dark")
    document.querySelector('meta[name="theme-color"]').content = "#14121b";
}
