import { useEffect, useRef } from "react";

/**
 * Was gerade offen ist, das Oberste zuletzt. Im Verlauf des Browsers steht dafür je ein Eintrag. So schliessen die
 * Zurück-Taste und die Wischgeste am Handy zuerst das Offene und verlassen Maply erst danach.
 */
const stapel: (() => void)[] = [];
/** Der nächste Schritt im Verlauf kommt von Maply selbst. */
let selbst = false;

const tiefe = (): number => history.state?.tiefe ?? 0;

function gleicheAn() {
  if (selbst) return;
  if (tiefe() > stapel.length) {
    selbst = true;
    history.go(stapel.length - tiefe());
  }
  for (let t = tiefe() + 1; t <= stapel.length; t++) history.pushState({ tiefe: t }, "");
}

window.addEventListener("popstate", () => {
  if (selbst) selbst = false;
  else while (stapel.length > tiefe()) stapel.pop()!();
  gleicheAn();
});

// Nach dem Neuladen, etwa beim Wechsel des Landes, ist nichts mehr offen.
gleicheAn();

/** Für die Zurück-Taste der App: schliesst das Oberste, `false`, wenn nichts offen ist */
export function schliesseOberstes() {
  const zu = stapel.pop();
  zu?.();
  return Boolean(zu);
}

export function useEbene(offen: boolean, zu: () => void) {
  const aktuell = useRef(zu);
  aktuell.current = zu;
  useEffect(() => {
    if (!offen) return;
    const schliesse = () => aktuell.current();
    stapel.push(schliesse);
    // Erst wenn alles gezeichnet ist: Geht eines zu und ein anderes auf, bleibt der Verlauf, wie er ist.
    queueMicrotask(gleicheAn);
    return () => {
      const i = stapel.indexOf(schliesse);
      if (i >= 0) stapel.splice(i, 1);
      queueMicrotask(gleicheAn);
    };
  }, [offen]);
}
