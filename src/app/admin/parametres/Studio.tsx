"use client";
import { useState } from "react";
import { Check, RotateCcw, RotateCw } from "lucide-react";
import { palettes } from "../palettes";
import SuperAdminThemeToggle from "../SuperAdminThemeToggle";

type Preferences = { palette: number; flat: number; compact: number };
function remember(key: keyof Preferences, value: number) {
  document.cookie =
    "revant-studio-" +
    key +
    "=" +
    value +
    "; Path=/admin; Max-Age=31536000; SameSite=Lax" +
    (location.protocol === "https:" ? "; Secure" : "");
}
export default function Studio({ initial, mode }: { initial: Preferences; mode: "light" | "dark" }) {
  const [prefs, set] = useState(initial);
  const [filter, select] = useState("");
  const [turn, rotate] = useState(0);
  function save(key: keyof Preferences, value: number) {
    const shell = document.querySelector<HTMLElement>(".revant-super-admin-theme");
    if (!shell) return;
    shell.dataset[key] = String(value);
    if (key === "palette")
      for (const [k, v] of Object.entries(palettes[value].vars)) shell.style.setProperty(k, v);
    set((old) => ({ ...old, [key]: value }));
    remember(key, value);
  }
  return (
    <section id="panel0" className="studio-panel">
      <div className="studio-row">
        <div>
          <h2>Apparence</h2>
          <small>Enregistrée sur ce navigateur</small>
        </div>
        <SuperAdminThemeToggle initialAppearance={mode} />
      </div>
      <div className="studio-grid">
        <div>
          <div className="studio-row">
            <strong aria-live="polite">{palettes[prefs.palette].name}</strong>
            <select aria-label="Famille de couleurs" value={filter} onChange={(e) => select(e.target.value)}>
              <option value="">70 palettes</option>
              {Array.from(new Set(palettes.map((p) => p.family))).map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </div>
          <div className="studio-swatches">
            {palettes.map((p, i) =>
              filter && filter !== p.family ? null : (
                <button
                  key={i}
                  aria-pressed={prefs.palette === i}
                  title={p.name}
                  aria-label={p.name}
                  onClick={() => save("palette", i)}
                >
                  <span style={{ background: p.swatch }}>{prefs.palette === i && <Check size={17} />}</span>
                </button>
              ),
            )}
          </div>
        </div>
        <div className="studio-options">
          <div className="studio-scene">
            {prefs.flat ? (
              <strong>Revant</strong>
            ) : (
              <>
                <button aria-label="Tourner à gauche" onClick={() => rotate((t) => t - 1)}>
                  <RotateCcw size={19} />
                </button>
                <div
                  className="studio-cube"
                  aria-hidden
                  style={{ transform: "rotateX(-18deg) rotateY(" + (turn * 90 - 32) + "deg)" }}
                >
                  {["R", "✳", "R", "✳", "", ""].map((v, i) => (
                    <span
                      key={i}
                      style={{
                        transform:
                          (i < 4
                            ? "rotateY(" + i * 90 + "deg)"
                            : "rotateX(" + (i === 4 ? 90 : -90) + "deg)") + " translateZ(37px)",
                      }}
                    >
                      {v}
                    </span>
                  ))}
                </div>
                <button aria-label="Tourner à droite" onClick={() => rotate((t) => t + 1)}>
                  <RotateCw size={19} />
                </button>
              </>
            )}
          </div>
          <label>
            Afficher la 3D
            <input
              type="checkbox"
              checked={!prefs.flat}
              onChange={(e) => save("flat", Number(!e.target.checked))}
            />
          </label>
          <label>
            Affichage compact
            <input
              type="checkbox"
              checked={!!prefs.compact}
              onChange={(e) => save("compact", Number(e.target.checked))}
            />
          </label>
          <button
            className="studio-action"
            onClick={() => {
              select("");
              save("palette", 0);
              save("compact", 0);
              save("flat", 0);
              rotate(0);
            }}
          >
            Restaurer le style initial
          </button>
        </div>
      </div>
    </section>
  );
}
