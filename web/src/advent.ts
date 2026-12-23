/** Gehört die Adventszeit noch dazu? Ausserhalb davon kommen die Märkte in Maply nicht vor. */
export const imAdvent = (tag = new Date()) => {
  const wann = (tag.getMonth() + 1) * 100 + tag.getDate();
  return wann >= 1025 || wann <= 110;
};

const alsTag = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const lang = (tag: string) => {
  const [jahr, monat, t] = tag.split("-").map(Number);
  return new Date(jahr, monat - 1, t).toLocaleDateString("de-CH", { day: "numeric", month: "long" });
};

/** Dauer im Format «2026-11-13/2026-12-23». `vorbei` heisst: heute steht der Markt nicht mehr. */
export function marktzeit(dauer: string | undefined, heute = new Date()) {
  if (!dauer) return { text: "Ob und wann er dieses Jahr stattfindet, steht beim Veranstalter.", vorbei: false };
  const [von, bis] = dauer.split("/");
  const tag = alsTag(heute);
  // Im Januar läuft noch die Saison vom Vorjahr.
  const saison = heute.getMonth() < 6 ? heute.getFullYear() - 1 : heute.getFullYear();
  if (Number(von.slice(0, 4)) !== saison) {
    return { text: `${von.slice(0, 4)} war der Markt vom ${lang(von)} bis ${lang(bis)} offen. Die neuen Daten stehen beim Veranstalter.`, vorbei: false };
  }
  if (tag > bis) return { text: `Diese Saison schon vorbei, er war bis ${lang(bis)} offen.`, vorbei: true };
  if (tag === bis) return { text: "Heute ist der letzte Tag.", vorbei: false };
  if (tag < von) return { text: `Ab ${lang(von)} bis ${lang(bis)}.`, vorbei: false };
  return { text: `Offen bis ${lang(bis)}.`, vorbei: false };
}
