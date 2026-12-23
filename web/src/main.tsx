import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { APP, richteAppEin } from "./geraet";
import { schliesseOberstes } from "./stapel";
import "./style.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (APP) richteAppEin(schliesseOberstes);
// Nur in der veröffentlichten Fassung, beim Entwickeln würde es alte Dateien zeigen. Die App hat alles dabei.
else if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).then(
    async () => {
      const { active } = await navigator.serviceWorker.ready;
      active?.postMessage([location.href.split(/[?#]/)[0], ...performance.getEntriesByType("resource").map((r) => r.name)]);
    },
    (e) => console.error("Offline-Speicher", e),
  );
}
