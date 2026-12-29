import { schalteTon, setzeLautstaerke, useLautstaerke } from "./klang";
import { Zeichen } from "./Zeichen";

/** Ein Knopf für stumm und ein Regler, überall derselbe und für alles, was in Maply klingt */
export function Lautstaerke() {
  const laut = useLautstaerke();
  return (
    <span className="lautstaerke">
      <button type="button" className="rund" aria-label="Ton" aria-pressed={laut > 0} title={laut ? "Ton aus" : "Ton an"} onClick={schalteTon}>
        <Zeichen name={laut ? "ton" : "stumm"} />
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={laut}
        aria-label="Lautstärke"
        aria-valuetext={`${Math.round(laut * 100)} %`}
        onChange={(e) => setzeLautstaerke(e.target.valueAsNumber)}
      />
    </span>
  );
}
