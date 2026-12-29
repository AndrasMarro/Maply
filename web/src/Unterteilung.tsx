type Props<T extends string> = { name: string; teile: Partial<Record<T, string>>; gewaehlt: T; onWaehle: (teil: T) => void };

/** Die zweite Stufe unter den Reitern, überall gleich. Eine dritte gibt es nicht. */
export function Unterteilung<T extends string>({ name, teile, gewaehlt, onWaehle }: Props<T>) {
  return (
    <div className="unterteilung" role="group" aria-label={name}>
      {(Object.keys(teile) as T[]).map((t) => (
        <button key={t} type="button" aria-pressed={t === gewaehlt} onClick={() => onWaehle(t)}>
          {teile[t]}
        </button>
      ))}
    </div>
  );
}
