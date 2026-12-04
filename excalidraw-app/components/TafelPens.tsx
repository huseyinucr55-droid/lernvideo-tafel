// Lernvideo-Tafel: Stiftleiste (immer sichtbar, Einstellungen direkt darunter) und leuchtender Punkt.
import { useEffect, useRef, useState } from "react";

import { useExcalidrawAPI } from "@excalidraw/excalidraw";
import { tafelPen, TAFEL_PAPERS, paperOfBackground } from "@excalidraw/element";

import type { TafelPenId, TafelPaperId } from "@excalidraw/element";

import { gestenSettings, saveGestenSettings, stiftTest } from "./TafelGesten";

import "./TafelPens.scss";

type WidthKey = "thin" | "medium" | "bold";
type PenMem = { color: string; width: WidthKey; opacity?: number };
type Settings = {
  pen: TafelPenId;
  pens: Record<TafelPenId, PenMem>;
  punkt: { on: boolean; color: string; size: number; arrow: boolean };
};

const PENS: [TafelPenId, string][] = [
  ["kuli", "Stift"],
  ["fueller", "Füller"],
  ["pinsel", "Pinselstift"],
  ["blei", "Bleistift"],
  ["kreide", "Kreide"],
  ["marker", "Textmarker"],
];
const INK = ["#1e1e1e", "#e03131", "#2f9e44", "#1971c2", "#f08c00", "#9c36b5"];
const CHALK = ["#1e1e1e", "#f4f2ea", "#e03131", "#2f9e44", "#1971c2", "#f08c00"];
const HL = ["#ffd43b", "#8ce99a", "#74c0fc", "#faa2c1", "#ffc078", "#b197fc"];
const paletteOf = (p: TafelPenId) =>
  p === "marker" ? HL : p === "kreide" ? CHALK : INK;
const PUNKT_COLORS = ["#ff8a3d", "#ff4d4d", "#ffc414", "#22b35e", "#3a86ff", "#8b5cf6", "#ec4899", "#ffffff"];
const WIDTHS: [WidthKey, string][] = [
  ["thin", "Dünn"],
  ["medium", "Mittel"],
  ["bold", "Dick"],
];

const KEY = "lernvideo-tafel-stifte";
const DEFAULTS: Settings = {
  pen: "kuli",
  pens: {
    kuli: { color: "#1e1e1e", width: "medium" },
    fueller: { color: "#1e1e1e", width: "medium" },
    pinsel: { color: "#1e1e1e", width: "medium" },
    blei: { color: "#1e1e1e", width: "medium" },
    kreide: { color: "#1e1e1e", width: "medium" },
    marker: { color: "#ffd43b", width: "medium" },
  },
  punkt: { on: true, color: "#ff8a3d", size: 44, arrow: true },
};
const load = (): Settings => {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || "null");
    if (d && typeof d === "object") {
      return {
        pen: PENS.some(([p]) => p === d.pen) ? d.pen : DEFAULTS.pen,
        pens: { ...DEFAULTS.pens, ...(d.pens || {}) },
        punkt: { ...DEFAULTS.punkt, ...(d.punkt || {}) },
      };
    }
  } catch {}
  return DEFAULTS;
};

export const TafelPens = () => {
  const api = useExcalidrawAPI();
  const [st, setSt] = useState<Settings>(load);
  const [active, setActive] = useState(false);
  const [punktOpen, setPunktOpen] = useState(false);
  const [papierOpen, setPapierOpen] = useState(false);
  const [paper, setPaper] = useState<TafelPaperId | null>(null);
  const [pressure, setPressure] = useState(true);
  const stRef = useRef(st);
  stRef.current = st;
  const applying = useRef(false);

  const save = (n: Settings) => {
    setSt(n);
    try {
      localStorage.setItem(KEY, JSON.stringify(n));
    } catch {}
  };

  // gewählten Stift an die Zeichen-Technik weitergeben
  useEffect(() => {
    tafelPen.current = st.pen === "kuli" ? null : st.pen;
  }, [st.pen]);

  // Werkzeug, Farbe und Stärke mitverfolgen (Farbe/Stärke merkt sich jeder Stift selbst)
  useEffect(() => {
    if (!api) {
      return;
    }
    setPressure(api.getAppState().currentItemStrokeVariability !== "constant");
    setPaper(paperOfBackground(api.getAppState().viewBackgroundColor));
    return api.onChange((_els, app) => {
      setPaper(paperOfBackground(app.viewBackgroundColor));
      const isPen = app.activeTool.type === "freedraw";
      setActive(isPen);
      setPressure(app.currentItemStrokeVariability !== "constant");
      // Excalidraws Seitenleiste beim Zeichnen ausblenden (alles ist in der Stiftleiste)
      document.documentElement.classList.toggle(
        "tafel-zeichnen",
        isPen && !Object.keys(app.selectedElementIds).length,
      );
      if (!isPen || applying.current) {
        return;
      }
      const s = stRef.current;
      const m = s.pens[s.pen];
      const color = app.currentItemStrokeColor;
      const width = app.currentItemStrokeWidthKey as WidthKey;
      const opacity = app.currentItemOpacity;
      if (m.color !== color || m.width !== width || (m.opacity ?? 100) !== opacity) {
        save({ ...s, pens: { ...s.pens, [s.pen]: { color, width, opacity } } });
      }
    });
  }, [api]);

  const apply = (pen: TafelPenId, mem: PenMem) => {
    if (!api) {
      return;
    }
    applying.current = true;
    tafelPen.current = pen === "kuli" ? null : pen;
    api.setActiveTool({ type: "freedraw" });
    api.updateScene({
      appState: {
        currentItemStrokeColor: mem.color,
        currentItemStrokeWidthKey: mem.width,
        currentItemOpacity: mem.opacity ?? 100,
      } as any,
    });
    applying.current = false;
  };
  const choosePen = (pen: TafelPenId) => {
    const n = { ...stRef.current, pen };
    save(n);
    apply(pen, n.pens[pen]);
  };
  useEffect(() => {
    const on = (e: Event) => choosePen((e as CustomEvent).detail);
    window.addEventListener("tafel-pen", on);
    return () => window.removeEventListener("tafel-pen", on);
  });
  const togglePressure = () =>
    api?.updateScene({
      appState: {
        currentItemStrokeVariability: pressure ? "constant" : "variable",
      } as any,
    });
  const setMem = (patch: Partial<PenMem>) => {
    const mem = { ...st.pens[st.pen], ...patch };
    save({ ...st, pens: { ...st.pens, [st.pen]: mem } });
    apply(st.pen, mem);
  };
  const setPunkt = (patch: Partial<Settings["punkt"]>) =>
    save({ ...st, punkt: { ...st.punkt, ...patch } });

  // Papier wählen; auf der Tafel wird schwarze Tinte zu Kreideweiß (und zurück)
  const choosePaper = (id: TafelPaperId) => {
    if (!api) {
      return;
    }
    const was = paperOfBackground(api.getAppState().viewBackgroundColor);
    const bg = TAFEL_PAPERS.find((p) => p[0] === id)![2];
    const swap = (from: string, to: string) => {
      const pens = { ...stRef.current.pens };
      for (const k of Object.keys(pens) as TafelPenId[]) {
        if (pens[k].color === from) {
          pens[k] = { ...pens[k], color: to };
        }
      }
      save({ ...stRef.current, pens });
    };
    if (id === "tafel" && was !== "tafel") {
      swap("#1e1e1e", "#f4f2ea");
    } else if (was === "tafel" && id !== "tafel") {
      swap("#f4f2ea", "#1e1e1e");
    }
    api.updateScene({ appState: { viewBackgroundColor: bg } as any });
    if (api.getAppState().activeTool.type === "freedraw") {
      apply(stRef.current.pen, stRef.current.pens[stRef.current.pen]);
    }
    setPapierOpen(false);
  };

  const mem = st.pens[st.pen];
  const pal = paletteOf(st.pen).map((c) =>
    paper === "tafel" && c === "#1e1e1e" ? "#f4f2ea" : c,
  ).filter((c, i, arr) => arr.indexOf(c) === i);

  return (
    <>
      <div
        className={"tafel-pens" + (active ? "" : " is-leise")}
        role="toolbar"
        aria-label="Stift-Einstellungen"
      >
        <div className="tafel-pens__props" aria-label="Stift-Einstellungen">
          {pal.map((c) => (
            <button
              key={c}
              type="button"
              className={"tafel-swatch" + (mem.color === c ? " is-on" : "")}
              style={{ background: c }}
              aria-label={"Farbe " + c}
              title={c}
              data-color={c}
              onClick={() => setMem({ color: c })}
            />
          ))}
          <label className="tafel-swatch tafel-swatch--custom" title="Eigene Farbe">
            <input
              type="color"
              aria-label="Eigene Farbe"
              value={/^#[0-9a-f]{6}$/i.test(mem.color) ? mem.color : "#000000"}
              onChange={(e) => setMem({ color: e.target.value })}
            />
          </label>
          <span className="tafel-sep" />
          {WIDTHS.map(([w, name], i) => (
            <button
              key={w}
              type="button"
              className={"tafel-width" + (mem.width === w ? " is-on" : "")}
              aria-label={"Stärke " + name}
              title={name}
              data-width={w}
              onClick={() => setMem({ width: w })}
            >
              <i style={{ width: 4 + i * 5, height: 4 + i * 5, background: mem.color }} />
            </button>
          ))}
          <span className="tafel-sep" />
          <button
            type="button"
            className={"tafel-toggle" + (pressure ? " is-on" : "")}
            aria-pressed={pressure}
            title={pressure ? "Druck an" : "Druck aus"}
            data-testid="tafel-druck"
            onClick={togglePressure}
          >
            Druck
          </button>
          <label className="tafel-opacity" title="Deckkraft">
            <span>Deckkraft</span>
            <input
              type="range"
              min={10}
              max={100}
              step={10}
              aria-label="Deckkraft"
              value={mem.opacity ?? 100}
              onChange={(e) => setMem({ opacity: +e.target.value })}
            />
          </label>
          <span className="tafel-sep" />
          <button
            type="button"
            className="tafel-punkt-btn"
            data-testid="tafel-punkt"
            aria-label="Punkt-Einstellungen"
            title="Punkt beim Schreiben"
            onClick={() => {
              setPunktOpen((o) => !o);
              setPapierOpen(false);
            }}
          >
            <span
              className="tafel-punkt-dot"
              style={{
                background: st.punkt.on ? st.punkt.color : "transparent",
              }}
            />
            Punkt
          </button>
          <button
            type="button"
            className="tafel-punkt-btn"
            data-testid="tafel-papier"
            aria-label="Papier wählen"
            title="Papier"
            onClick={() => {
              setPapierOpen((o) => !o);
              setPunktOpen(false);
            }}
          >
            <span className={"tafel-papier-mini papier-" + (paper || "eigen")} />
            Papier
          </button>
        </div>
        {papierOpen && (
          <div className="tafel-punkt-pop tafel-papier-pop" role="dialog" aria-label="Papier">
            <h4>Papier</h4>
            <div className="tafel-papier-grid">
              {TAFEL_PAPERS.map(([id, name]) => (
                <button
                  key={id}
                  type="button"
                  className={paper === id ? "is-on" : ""}
                  data-testid={"papier-" + id}
                  aria-pressed={paper === id}
                  onClick={() => choosePaper(id)}
                >
                  <i className={"papier-" + id} />
                  {name}
                </button>
              ))}
            </div>
          </div>
        )}
        {punktOpen && (
          <div className="tafel-punkt-pop" role="dialog" aria-label="Punkt beim Schreiben">
            <label>
              Punkt anzeigen
              <input
                type="checkbox"
                checked={st.punkt.on}
                onChange={(e) => setPunkt({ on: e.target.checked })}
              />
            </label>
            <div className="tafel-chips">
              {PUNKT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={"tafel-swatch" + (st.punkt.color === c ? " is-on" : "")}
                  style={{ background: c }}
                  aria-label={"Punktfarbe " + c}
                  onClick={() => setPunkt({ color: c })}
                />
              ))}
            </div>
            <div className="tafel-chips">
              {([[30, "Klein"], [44, "Mittel"], [64, "Groß"]] as [number, string][]).map(
                ([s, n]) => (
                  <button
                    key={s}
                    type="button"
                    className={"tafel-chip" + (st.punkt.size === s ? " is-on" : "")}
                    onClick={() => setPunkt({ size: s })}
                  >
                    {n}
                  </button>
                ),
              )}
            </div>
            <label>
              Mit Pfeil
              <input
                type="checkbox"
                checked={st.punkt.arrow}
                onChange={(e) => setPunkt({ arrow: e.target.checked })}
              />
            </label>
            <p>Erscheint, solange der Stift das Display berührt, und ist in der Bildschirmaufnahme zu sehen.</p>
            <h4>Gesten</h4>
            <label>
              2 Finger tippen = Rückgängig, 3 Finger = Wiederholen
              <input
                type="checkbox"
                defaultChecked={gestenSettings.tapUndo}
                onChange={(e) => {
                  gestenSettings.tapUndo = e.target.checked;
                  saveGestenSettings();
                }}
              />
            </label>
            <label>
              Durchkritzeln löscht
              <input
                type="checkbox"
                defaultChecked={gestenSettings.scribble}
                onChange={(e) => {
                  gestenSettings.scribble = e.target.checked;
                  saveGestenSettings();
                }}
              />
            </label>
            <button
              type="button"
              className="tafel-chip"
              data-testid="tafel-stifttest"
              onClick={() => stiftTest.set(!stiftTest.on)}
            >
              Stift-Test ein/aus
            </button>
          </div>
        )}
      </div>
      <TafelPunkt {...st.punkt} />
    </>
  );
};

/** Leuchtender Punkt, der dem Stift folgt (Maus, Trackpad, Apple Pencil). */
const TafelPunkt = ({
  on,
  color,
  size,
  arrow,
}: Settings["punkt"]) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !on) {
      return;
    }
    let hideT = 0;
    let down = false;
    const onCanvas = (e: PointerEvent) =>
      (e.target as HTMLElement)?.tagName === "CANVAS" &&
      !!(e.target as HTMLElement).closest(".excalidraw");
    const show = (e: PointerEvent) => {
      window.clearTimeout(hideT);
      el.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
      el.classList.add("on");
    };
    const hide = (ms: number) => {
      window.clearTimeout(hideT);
      hideT = window.setTimeout(() => el.classList.remove("on"), ms);
    };
    const pd = (e: PointerEvent) => {
      if (e.pointerType === "touch" || !onCanvas(e)) {
        return;
      }
      down = true;
      show(e);
    };
    const pm = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        return;
      }
      if (down) {
        show(e);
      } else if (onCanvas(e)) {
        show(e);
        hide(900);
      } else {
        hide(100);
      }
    };
    const pu = () => {
      if (down) {
        down = false;
        hide(450);
      }
    };
    window.addEventListener("pointerdown", pd, true);
    window.addEventListener("pointermove", pm, true);
    window.addEventListener("pointerup", pu, true);
    window.addEventListener("pointercancel", pu, true);
    return () => {
      window.removeEventListener("pointerdown", pd, true);
      window.removeEventListener("pointermove", pm, true);
      window.removeEventListener("pointerup", pu, true);
      window.removeEventListener("pointercancel", pu, true);
      window.clearTimeout(hideT);
      el.classList.remove("on");
    };
  }, [on]);
  return (
    <div
      ref={ref}
      className={"tafel-ptr" + (arrow ? "" : " noarrow")}
      data-testid="tafel-ptr"
      aria-hidden="true"
      style={{ ["--pc" as any]: color, ["--s" as any]: size + "px" }}
    >
      <i />
      <svg viewBox="0 0 24 24">
        <path
          d="M4 2l14 11-6 1 3 7-3 1.2-3-7-5 4z"
          fill="#fff"
          stroke="#111"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
