import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import { App } from "./app/app";
import "./shared/i18n";
import "./styles.css";
import "./shared/fancy-theme.css";

const root = document.getElementById("root");
if (!root) throw new Error("FitFood requires a root element.");
// Give unsaved editors a chance to pause navigation before HashRouter unmounts them.
window.addEventListener("popstate", (event) => {
  const attempt = new Event("fitfood:before-history-change", {
    cancelable: true,
  });
  if (!window.dispatchEvent(attempt)) event.stopImmediatePropagation();
});
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
