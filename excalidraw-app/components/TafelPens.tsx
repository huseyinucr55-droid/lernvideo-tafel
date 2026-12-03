// Lernvideo-Tafel: Stiftleiste (immer sichtbar, Einstellungen direkt darunter) und leuchtender Punkt.
import { useEffect, useRef, useState } from "react";

import { useExcalidrawAPI } from "@excalidraw/excalidraw";
import { tafelPen } from "@excalidraw/element";

import type { TafelPenId } from "@excalidraw/element";

import "./TafelPens.scss";

type WidthKey = "thin" | "medium" | "bold";
type PenMem = { color: string; width: WidthKey };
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

const penSVG = (id: TafelPenId, c: string) => {
  const band = `<rect x="8" y="22" width="8" height="5" fill="${c}"/>`;
  const S: Record<TafelPenId, string> = {
    fueller: `<path d="M12 2l3.5 9h-7z" fill="#9aa0a8"/><path d="M12 5v5" stroke="#333" stroke-width="1"/><rect x="8" y="11" width="8" height="23" rx="2" style="fill:var(--tafel-penbody)"/>${band}`,
    pinsel: `<path d="M12 1.5c2 2.5 2.6 5.5 2 9.5h-4c-.6-4 0-7 2-9.5z" fill="${c}"/><rect x="9.5" y="10.5" width="5" height="2.5" fill="#b9bcc4"/><rect x="8" y="13" width="8" height="21" rx="2" style="fill:var(--tafel-penbody)"/>${band}`,
    kuli: `<path d="M12 2l3 9H9z" fill="#c9ccd2"/><circle cx="12" cy="3" r="1.2" fill="${c}"/><rect x="8" y="11" width="8" height="23" rx="2" fill="#f1f1f3" stroke="#d0d0d5"/>${band}`,
    blei: `<path d="M12 2l4 9H8z" fill="#e8c28a"/><path d="M12 2l1.4 3.2h-2.8z" fill="${c}"/><rect x="8" y="11" width="8" height="23" fill="#f3c33c"/><path d="M10.7 11v23M13.3 11v23" stroke="#d9a51e"/>`,
    marker: `<path d="M8 4l8-2v9H8z" fill="${c}" opacity=".85"/><rect x="7" y="11" width="10" height="23" rx="2" fill="#f4f4f6" stroke="#d0d0d5"/><rect x="7" y="22" width="10" height="5" fill="${c}" opacity=".85"/>`,
    kreide: `<rect x="8" y="3" width="8" height="31" rx="4" fill="${c === "#1e1e1e" ? "#f4f2ea" : c}" stroke="rgba(0,0,0,.18)"/><path d="M8 9h8" stroke="rgba(0,0,0,.12)"/>`,
  };
  return `<svg viewBox="0 0 24 36">${S[id]}</svg>`;
};

export const TafelPens = () => {
  const api = useExcalidrawAPI();
  const [st, setSt] = useState<Settings>(load);
  const [active, setActive] = useState(false);
  const [punktOpen, setPunktOpen] = useState(false);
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
    return api.onChange((_els, app) => {
      const isPen = app.activeTool.type === "freedraw";
      setActive(isPen);
      if (!isPen || applying.current) {
        return;
      }
      const s = stRef.current;
      const m = s.pens[s.pen];
      const color = app.currentItemStrokeColor;
      const width = app.currentItemStrokeWidthKey as WidthKey;
      if (m.color !== color || m.width !== width) {
        save({ ...s, pens: { ...s.pens, [s.pen]: { color, width } } });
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
        currentItemOpacity: 100,
      } as any,
    });
    applying.current = false;
  };
  const choosePen = (pen: TafelPenId) => {
    const n = { ...st, pen };
    save(n);
    apply(pen, n.pens[pen]);
  };
  const setMem = (patch: Partial<PenMem>) => {
    const mem = { ...st.pens[st.pen], ...patch };
    save({ ...st, pens: { ...st.pens, [st.pen]: mem } });
    apply(st.pen, mem);
  };
  const setPunkt = (patch: Partial<Settings["punkt"]>) =>
    save({ ...st, punkt: { ...st.punkt, ...patch } });

  const mem = st.pens[st.pen];
  const pal = paletteOf(st.pen);

  return (
    <>
      <div className="tafel-pens" role="toolbar" aria-label="Stifte">
        <div className="tafel-pens__row">
          {PENS.map(([id, name]) => (
            <button
              key={id}
              type="button"
              className={
                "tafel-pen" + (active && st.pen === id ? " is-on" : "")
              }
              data-pen={id}
              title={name}
              aria-label={name}
              aria-pressed={active && st.pen === id}
              onClick={() => choosePen(id)}
              dangerouslySetInnerHTML={{
                __html: penSVG(id, st.pens[id].color),
              }}
            />
          ))}
          <span className="tafel-sep" />
          <button
            type="button"
            className="tafel-punkt-btn"
            data-testid="tafel-punkt"
            aria-label="Punkt-Einstellungen"
            title="Punkt beim Schreiben"
            onClick={() => setPunktOpen((o) => !o)}
          >
            <span
              className="tafel-punkt-dot"
              style={{
                background: st.punkt.on ? st.punkt.color : "transparent",
              }}
            />
            Punkt
          </button>
        </div>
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
        </div>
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
