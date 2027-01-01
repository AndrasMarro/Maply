import { useState } from "react";
import { Fenster } from "./Fenster";
import { FESTUNGEN, type Festung, naechsterTag, STAND, tagName, WIE } from "./festungen";
import type { Land } from "./land";
import { SYMBOL } from "./orte";
import { alsDatum, heute } from "./speicher";
import { Zeichen } from "./Zeichen";

/** Wann und wie man hineinkommt, beim Ort */
export function Besichtigung({ f }: { f: Festung }) {
  const tag = naechsterTag(f, heute());
  return (
    <section className="besichtigung" aria-label="Besichtigung">
      <p className={f.wie === "zu" ? "zugang" : "zugang offen"}>
        {tag ? (
          <>
            {f.wie === "anmeldung" || f.wie === "fuehrung" ? "Nächste Führung" : "Nächster offener Tag"}: <strong>{tagName(tag, heute())}</strong>
            {f.uhr && `, ${f.uhr}`}
          </>
        ) : (
          <strong>{WIE[f.wie]}</strong>
        )}
      </p>
      <p>{f.wann}</p>
      <p>{[tag && WIE[f.wie], f.preis].filter(Boolean).join(", ")}</p>
      <p className="leise">
        Von Hand gesammelt, Stand {alsDatum(STAND)}. Schau vor der Anreise bei den{" "}
        <a href={f.web} target="_blank" rel="noopener">
          Betreibern
        </a>{" "}
        nach.
      </p>
    </section>
  );
}

/** Ein Knopf, der die ganze Liste in einem Fenster öffnet */
export function Festungsliste({ land, onFestung }: { land: Land; onFestung: (f: Festung) => void }) {
  const [offen, setOffen] = useState(false);
  const alle = FESTUNGEN.filter((f) => f.land === land).map((f) => ({ f, tag: naechsterTag(f, heute()) }));
  if (!alle.length) return null;
  const mitTag = alle.filter((a) => a.tag).sort((a, b) => a.tag!.localeCompare(b.tag!));
  const ohne = alle.filter((a) => !a.tag && a.f.wie !== "zu");
  const zu = alle.filter((a) => a.f.wie === "zu");
  const Liste = ({ liste }: { liste: typeof alle }) => (
    <ul className="liste">
      {liste.map(({ f, tag }) => (
        <li key={f.id}>
          <button
            type="button"
            onClick={() => {
              setOffen(false);
              onFestung(f);
            }}
          >
            <img src={SYMBOL.bunker} alt="" width="26" height="26" />
            <span>
              {f.name}
              <small>
                {f.ort}, {WIE[f.wie]}
              </small>
            </span>
            {tag && <span className="meter">{tagName(tag, heute()).replace(/^\S+, /, "")}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <button type="button" className="einladung festungen" aria-haspopup="dialog" onClick={() => setOffen(true)}>
        <img src={SYMBOL.bunker} alt="" width="34" height="34" />
        <strong>
          Festungen zum Besichtigen
          {mitTag[0] && (
            <small>
              Als Nächstes: {mitTag[0].f.name}, {tagName(mitTag[0].tag!, heute())}
            </small>
          )}
        </strong>
        <Zeichen name="weiter" gross={20} />
      </button>
      {offen && (
        <Fenster titel="Festungen zum Besichtigen" unter={`${alle.length - zu.length} Anlagen lassen dich hinein`} onZu={() => setOffen(false)}>
          {mitTag.length > 0 && (
            <section>
              <h3>Nach dem nächsten offenen Tag</h3>
              <Liste liste={mitTag} />
            </section>
          )}
          {ohne.length > 0 && (
            <section>
              <h3>Ohne festen Tag</h3>
              <Liste liste={ohne} />
            </section>
          )}
          {zu.length > 0 && (
            <section>
              <h3>Zurzeit geschlossen</h3>
              <Liste liste={zu} />
            </section>
          )}
          <p className="leise">Von Hand gesammelt bei den Betreibern, Stand {alsDatum(STAND)}. Militärmuseen ohne Festung fehlen.</p>
        </Fenster>
      )}
    </>
  );
}
