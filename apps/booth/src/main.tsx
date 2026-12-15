import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./App";
import { log } from "./lib/log";

window.addEventListener("error", (e) => log("error", "window", e.error ?? e.message));
window.addEventListener("unhandledrejection", (e) => log("error", "promise", e.reason));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
