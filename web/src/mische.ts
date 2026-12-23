/** Wann ein Eintrag auf diesem Gerät geändert oder gelöscht wurde, in Millisekunden */
export type Marken = Record<string, number>;
/** Ein Eintrag aus dem Konto. Ohne Wert wurde er gelöscht. */
export type Zeile = { id: string; wert: unknown; geaendert: string };

/** Holt Einträge aus dem Konto herein. Was hier später geändert wurde, bleibt und behält seine Marke. */
export function mische(werte: Record<string, unknown>, marken: Marken, zeilen: Zeile[]) {
  const w = { ...werte };
  const m = { ...marken };
  for (const { id, wert, geaendert } of zeilen) {
    if (m[id] > Date.parse(geaendert)) continue;
    delete m[id];
    if (wert === null) delete w[id];
    else w[id] = wert;
  }
  return { werte: w, marken: m };
}

/**
 * Marken für ein Konto, das dieses Gerät noch nicht kennt: Alles von hier geht hinein. Bei gleicher Kennung
 * gewinnt das Konto, ausser die Änderung hier ist nachweislich neuer. Gelöschtes zählt nicht, sonst
 * verschwänden Einträge im Konto, die dieses Gerät nie gesehen hat.
 */
export const markenFuerNeues = (werte: Record<string, unknown>, marken: Marken): Marken =>
  Object.fromEntries(Object.keys(werte).map((id) => [id, marken[id] ?? 0]));
