"use client";

import { useEffect, useRef, useState } from "react";
import { FolderLock } from "lucide-react";
import { loadStore } from "../load-offline-store";

type Props = { disabled: boolean; onChoose: (draft: RevantLocalDraft) => boolean };

export default function LocalDrafts({ disabled, onChoose }: Props) {
  const panel = useRef<HTMLDetailsElement>(null);
  const [stage, setStage] = useState<"loading" | "missing" | "locked" | "ready" | "error">("loading");
  const [items, setItems] = useState<RevantLocalDraft[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function read() {
    try {
      const store = await loadStore();
      if (!await store.hasVault()) return setStage("missing");
      if (!store.isUnlocked()) return setStage("locked");
      setItems(store.getDrafts());
      setStage("ready");
    } catch { setStage("error"); }
  }

  useEffect(() => {
    const lock = () => {
      panel.current?.querySelector("form")?.reset();
      setItems([]);
      setStage("locked");
    };
    const unlock = () => { if (panel.current?.open) void read(); };
    window.addEventListener("revant:offline-vault-locked", lock);
    window.addEventListener("revant:offline-vault-unlocked", unlock);
    return () => {
      window.removeEventListener("revant:offline-vault-locked", lock);
      window.removeEventListener("revant:offline-vault-unlocked", unlock);
    };
  }, []);

  // Separate form, with no named credentials. Only the chosen text enters the send form.
  return (
    <details ref={panel} className="local-drafts" onToggle={event => {
      setError("");
      if (event.currentTarget.open) void read();
      else {
        event.currentTarget.querySelector("form")?.reset();
        setItems([]);
        setStage("loading");
      }
    }}>
      <summary><FolderLock size={17} />Reprendre un brouillon</summary>
      {stage === "loading" && <p role="status">Ouverture…</p>}
      {stage === "missing" && <p>Il n’y a pas encore de coffre sur cet appareil.</p>}
      {stage === "error" && <p role="alert">Le coffre est indisponible. Rouvre l’application à jour.</p>}
      {stage === "locked" && (
        <form onSubmit={async event => {
          event.preventDefault();
          const form = event.currentTarget;
          const field = form.querySelector("input")!;
          const passphrase = field.value;
          form.reset();
          setError("");
          setBusy(true);
          try {
            const store = await loadStore();
            await store.unlockVault(passphrase);
            window.dispatchEvent(new Event("revant:offline-vault-unlocked"));
          } catch { setError("Déverrouillage impossible. Vérifie la phrase secrète locale."); }
          finally { setBusy(false); }
        }}>
          <label>Phrase secrète locale
            <input type="password" autoComplete="off" required disabled={busy} />
          </label>
          <button type="submit" disabled={busy || disabled}>Déverrouiller</button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {stage === "ready" && (
        <>
          <p>{items.length ? "Choisis un brouillon. Relis-le et confirme l’envoi dans le formulaire." : "Aucun brouillon enregistré."}</p>
          {items.map(item => (
            <button key={item.id} type="button" disabled={disabled} onClick={() => {
              if (window.RevantOfflineStore?.isUnlocked() && onChoose(item) && panel.current) panel.current.open = false;
            }}>
              {item.title} · {item.category === "promotion" ? "Promotion" : "Information"}
            </button>
          ))}
        </>
      )}
      <a href="/admin/offline.html">Ouvrir l’espace local</a>
    </details>
  );
}
