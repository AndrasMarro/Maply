import { ALLE_SAISONS, SAISONS } from "./jahreszeit";
import type { useMerkliste, Vorhaben } from "./merkliste";

export type Liste = ReturnType<typeof useMerkliste>;

export function SaisonFeld({ v, onChange }: { v: Vorhaben; onChange: (saison: Vorhaben["saison"]) => void }) {
  return (
    <label className="zeile">
      <span>Wann?</span>
      <select value={v.saison} onChange={(e) => onChange(e.target.value as Vorhaben["saison"])}>
        <option value="immer">Jederzeit</option>
        {ALLE_SAISONS.map((s) => (
          <option key={s} value={s}>
            {SAISONS[s]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Merken({ id, vorhaben, liste }: { id: string; vorhaben: Vorhaben; liste: Liste }) {
  const eintrag = liste.werte[id];
  return (
    <div className="merken">
      <button
        type="button"
        className="schalter stern"
        aria-pressed={Boolean(eintrag)}
        onClick={() => liste.setze(id, eintrag ? undefined : vorhaben)}
      >
        {eintrag ? "Auf der Merkliste" : "Merken"}
      </button>
      {eintrag && <SaisonFeld v={eintrag} onChange={(saison) => liste.setze(id, { ...eintrag, saison })} />}
      {liste.ungesichert && (
        <p role="alert" className="warnung">
          Dieser Browser speichert gerade nichts. Der Eintrag ist weg, sobald du die Seite schliesst.
        </p>
      )}
    </div>
  );
}
