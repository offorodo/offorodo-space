/** Shared by the public site and the dashboard; stored per browser. */
export const themeScript = `try{var t=localStorage.getItem("theme");if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export function toggleTheme() {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  const apply = () => { root.dataset.theme = dark ? "light" : "dark"; };
  if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(apply);
  else apply();
  try { localStorage.setItem("theme", dark ? "light" : "dark"); } catch { /* storage blocked */ }
}
