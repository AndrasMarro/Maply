import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// GitHub Pages liefert unter dem Repo-Namen aus, Gross-/Kleinschreibung zählt.
export default defineConfig({ base: "/Maply/", plugins: [react()], worker: { format: "es" } });
