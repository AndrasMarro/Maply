import { useEffect, useRef } from "react";
import { BREIT, figur, HOCH, ladeFiguren } from "./figuren";

/** Eine Zinnfigur für Listen und Legende, sie schaut schräg nach vorne zum Gegner */
export function Figurbild({ name, seite, bemalt = true }: { name: string; seite: number; bemalt?: boolean }) {
  const flaeche = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let weg = false;
    ladeFiguren([name]).then(
      () => {
        const bild = figur(name, seite, seite ? Math.PI * 0.72 : Math.PI * 0.28, bemalt);
        if (weg || !bild) return;
        const f = flaeche.current!;
        [f.width, f.height] = [bild.width, bild.height];
        f.getContext("2d")!.drawImage(bild, 0, 0);
      },
      (e) => console.error("Figur", name, e),
    );
    return () => {
      weg = true;
    };
  }, [name, seite, bemalt]);
  return <canvas ref={flaeche} className="figurbild" width={BREIT} height={HOCH} aria-hidden="true" />;
}
