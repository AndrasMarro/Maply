import { useLayoutEffect, useSyncExternalStore } from "react";

/** «auto» folgt der Einstellung des Geräts */
export const THEMEN = ["auto", "hell", "dunkel"] as const;
export type Thema = (typeof THEMEN)[number];

const geraet = window.matchMedia("(prefers-color-scheme: dark)");
const beobachte = (melde: () => void) => {
  geraet.addEventListener("change", melde);
  return () => geraet.removeEventListener("change", melde);
};

/** Ob gerade dunkel gilt und welche Einstellung der Umschalter als Nächstes setzt. Die Farben stehen in style.css. */
export function useThema(thema: Thema) {
  const geraetDunkel = useSyncExternalStore(beobachte, () => geraet.matches);
  const dunkel = thema === "auto" ? geraetDunkel : thema === "dunkel";
  useLayoutEffect(() => {
    document.documentElement.dataset.thema = thema;
  }, [thema]);
  const naechstes: Thema = !dunkel === geraetDunkel ? "auto" : dunkel ? "hell" : "dunkel";
  return { dunkel, naechstes };
}
