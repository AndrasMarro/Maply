import { useState } from "react";
import type { Besuche } from "./besucht";
import { ALLE_SAISONS, type Saison, SAISONS } from "./jahreszeit";
import { type Liste, SaisonFeld } from "./Merken";
import type { Vorhaben } from "./merkliste";
import { SYMBOL } from "./orte";
import { alsDatum, heute } from "./speicher";

type Props = {
  liste: Liste;
  besuche: Besuche;
  saison: Saison;
  onOeffne: (v: Vorhaben) => void;
  onBesuch: (v: Vorhaben) => void;
};

/** Ein Ort gilt als erledigt, sobald er besucht ist, ausser man will nochmals hin. */
const datumVon = (v: Vorhaben, besuche: Besuche) => (v.ort && !v.wieder ? besuche[v.ort.id]?.datum : v.erledigt);

export function Vorhabenliste({ liste, besuche, saison, onOeffne, onBesuch }: Props) {
  const [text, setText] = useState("");
  const alle = Object.entries(liste.werte);
  const offen = alle.filter(([, v]) => !datumVon(v, besuche));
  const fertig = alle.filter(([, v]) => datumVon(v, besuche));
  // Was jetzt passt, steht zuoberst, danach die Jahreszeiten in der Reihenfolge, in der sie kommen.
  const ab = ALLE_SAISONS.indexOf(saison);
  const spaeter = [...ALLE_SAISONS.slice(ab + 1), ...ALLE_SAISONS.slice(0, ab)];
  const gruppen = [
    { titel: `Passt jetzt (${SAISONS[saison]})`, teil: offen.filter(([, v]) => v.saison === saison || v.saison === "immer") },
    ...spaeter.map((s) => ({ titel: SAISONS[s], teil: offen.filter(([, v]) => v.saison === s) })),
  ].filter((g) => g.teil.length);

  const eintrag = ([id, v]: [string, Vorhaben]) => {
    const datum = datumVon(v, besuche);
    const schalte = () => (v.ort && !v.wieder ? onBesuch(v) : liste.setze(id, { ...v, erledigt: datum ? undefined : heute() }));
    return (
      <li key={id} className="vorhaben">
        <input type="checkbox" aria-label={`${v.name}: erledigt`} checked={Boolean(datum)} onChange={schalte} />
        <div>
          {v.ort || v.wanderung || v.idee ? (
            <button type="button" className="textknopf" onClick={() => onOeffne(v)}>
              {v.name}
            </button>
          ) : (
            <strong>{v.name}</strong>
          )}
          <small>{[datum && `Erledigt am ${alsDatum(datum)}`, v.detail, v.notiz].filter(Boolean).join(". ")}</small>
          <details>
            <summary aria-label={`${v.name} ändern`}>Ändern</summary>
            <SaisonFeld v={v} onChange={(s) => liste.setze(id, { ...v, saison: s })} />
            <label className="zeile">
              <span>Notiz</span>
              <input
                type="text"
                maxLength={200}
                defaultValue={v.notiz}
                onBlur={(e) => {
                  const notiz = e.target.value.trim() || undefined;
                  if (notiz !== v.notiz) liste.setze(id, { ...v, notiz });
                }}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              />
            </label>
            <button type="button" className="textknopf" onClick={() => liste.setze(id)}>
              Von der Liste entfernen
            </button>
          </details>
        </div>
        {v.ort && <img src={SYMBOL[v.ort.art]} alt="" width="26" height="26" />}
      </li>
    );
  };

  return (
    <section aria-labelledby="merkliste">
      <h2 id="merkliste">Merkliste</h2>
      {offen.length === 0 && (
        <p>Tippe bei einem Ort, einer Wanderung oder einer Ausflugsidee auf «Merken», oder schreib selbst etwas auf.</p>
      )}
      <form
        className="zeile"
        onSubmit={(e) => {
          e.preventDefault();
          const name = text.trim();
          if (!name) return;
          liste.setze(`eigen:${Date.now()}`, { name, saison: "immer" });
          setText("");
        }}
      >
        <input
          type="text"
          aria-label="Eigener Eintrag"
          placeholder="Eigener Eintrag"
          maxLength={120}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit">Eintragen</button>
      </form>
      {liste.ungesichert && (
        <p role="alert" className="warnung">
          Dieser Browser speichert gerade nichts. Deine Liste ist weg, sobald du die Seite schliesst.
        </p>
      )}
      {gruppen.map((g) => (
        <div key={g.titel}>
          <h3>{g.titel}</h3>
          <ul>{g.teil.map(eintrag)}</ul>
        </div>
      ))}
      {fertig.length > 0 && (
        <details>
          <summary>{fertig.length} erledigt</summary>
          <ul>{fertig.map(eintrag)}</ul>
        </details>
      )}
    </section>
  );
}
