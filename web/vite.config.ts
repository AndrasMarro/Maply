import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// GitHub Pages liefert unter dem Repo-Namen aus, Gross-/Kleinschreibung zählt.
export default defineConfig(({ mode }) => {
  // Was mit VITE_ beginnt, landet lesbar in der Seite. Ein geheimer Schlüssel würde alle Konten öffnen.
  const schluessel = loadEnv(mode, ".").VITE_SUPABASE_PUBLISHABLE_KEY;
  if (schluessel && !schluessel.startsWith("sb_publishable_")) {
    throw new Error("VITE_SUPABASE_PUBLISHABLE_KEY muss mit sb_publishable_ beginnen, siehe docs/SUPABASE.md");
  }
  return { base: "/Maply/", plugins: [react()], worker: { format: "es" }, server: { fs: { allow: [".", "../models"] } } };
});
