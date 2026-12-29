"use client";

import { ClipboardPaste, Copy, Eye, EyeOff } from "lucide-react";
import { useId, useRef, useState } from "react";

export default function AccessKeyField({ mode }: { mode: "team" | "marketing" | "create" | "owner-setup" }) {
  const [visible, setVisible] = useState(false);
  const [notice, setNotice] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const uniqueId = useId();
  const owner = mode === "owner-setup";
  const setup = owner || mode === "create";
  const id = setup ? uniqueId : "admin-access-key";
  const marketing = mode === "marketing";

  async function copy(text: string) {
    if (!text) {
      field.current?.focus();
      setNotice("Saisis d’abord une clé à copier.");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setNotice("Copié dans le presse-papiers.");
    } catch {
      setNotice("Affiche la clé avec l’œil, puis sélectionne le texte et choisis « Copier ».");
    }
  }

  async function paste() {
    const input = field.current;
    if (!input) return;
    const previous = input.value;
    try {
      const text = await navigator.clipboard.readText();
      if (!input.isConnected || input.matches(":disabled") || input.value !== previous) return;
      // Use the same single-line behavior as a native paste into a password field.
      const value = text.replace(/[\r\n]/g, "");
      if (!value) {
        setNotice("Le presse-papiers ne contient pas de texte.");
        return;
      }
      if (owner && (value.length < 24 || value.length > 128)) {
        setNotice("La clé du Super Admin doit contenir de 24 à 128 caractères.");
        return;
      }
      input.value = value;
      input.focus();
      setNotice("Clé collée.");
    } catch {
      input.focus();
      setNotice("Utilise le raccourci de ton clavier ou un appui long sur le champ, puis « Coller ».");
    }
  }

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-2 block text-sm">
        {mode === "create" ? "Clé d’accès personnalisée" : "Clé d’accès personnelle"}
      </label>
      <div
        className="relative"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setVisible(false);
        }}
      >
        <input
          ref={field}
          id={id}
          name="accessKey"
          type={visible ? "text" : "password"}
          autoComplete={setup ? "new-password" : "current-password"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          minLength={marketing ? 64 : owner ? 24 : undefined}
          maxLength={marketing ? 64 : owner ? 128 : undefined}
          pattern={marketing ? "[a-fA-F0-9]{64}" : undefined}
          placeholder={setup ? "Saisir ou coller la clé" : undefined}
          required
          className="w-full select-text rounded-xl border py-3 pr-14 pl-4 font-mono text-sm"
          onInput={() => setNotice("")}
          onKeyDown={(event) => {
            // Browsers suppress native copying of masked passwords. Leave paste,
            // normal text selection and all other keyboard commands to the browser.
            if (marketing || visible || !(event.ctrlKey || event.metaKey) || event.altKey ||
                event.shiftKey || event.key.toLowerCase() !== "c") return;
            const { selectionStart, selectionEnd, value } = event.currentTarget;
            if (selectionStart === null || selectionEnd === null || selectionStart === selectionEnd) return;
            event.preventDefault();
            void copy(value.slice(selectionStart, selectionEnd));
          }}
        />
        <button
          type="button"
          aria-label={visible ? "Masquer la clé" : "Afficher la clé"}
          aria-controls={id}
          onClick={() => setVisible(!visible)}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-xl [@media(scripting:none)]:hidden"
        >
          {visible ? <EyeOff aria-hidden size={19} /> : <Eye aria-hidden size={19} />}
        </button>
      </div>
      {!marketing && (
        <>
          <div className="mt-1 flex justify-end gap-4 [@media(scripting:none)]:hidden">
            <button
              type="button"
              onClick={() => void copy(field.current?.value ?? "")}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium"
            >
              <Copy aria-hidden size={16} /> Copier
            </button>
            <button
              type="button"
              onClick={paste}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium"
            >
              <ClipboardPaste aria-hidden size={16} /> Coller
            </button>
          </div>
          <p role="status" className="text-xs empty:hidden">{notice}</p>
        </>
      )}
    </div>
  );
}
