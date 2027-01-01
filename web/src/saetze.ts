/** Trennt den Text in Sätze, aber nicht nach «14.» in einem Datum oder nach «St.». */
export const saetze = (text: string) => text.split(/(?<=[^\d\s][.!?]»?)(?<!\bSt\.)\s+(?=[A-ZÄÖÜ«\d])/);

/** Welcher Satz nach diesem Anteil des Schritts an der Reihe ist: Lange Sätze bleiben länger stehen. */
export function satzBei(text: string, anteil: number) {
  const alle = saetze(text);
  let rest = anteil * text.length;
  return alle.find((s) => (rest -= s.length + 1) < 0) ?? alle.at(-1)!;
}
