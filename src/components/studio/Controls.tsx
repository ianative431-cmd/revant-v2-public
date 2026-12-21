"use client";
import { useFormStatus } from "react-dom";
import { useState } from "react";
import css from "./studio.module.css";
export function Submit({
  op,
  children,
  secondary = false,
}: {
  op: string;
  children: React.ReactNode;
  secondary?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} name="operation" value={op} className={secondary ? css.ghost : css.button}>
      {children}
    </button>
  );
}
export function ShareId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={css.row}>
      <label>
        Mon identifiant Revant
        <input readOnly value={id} onFocus={(e) => e.target.select()} />
      </label>
      <button
        type="button"
        className={css.ghost}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(id);
            setCopied(true);
          } catch {
            document.querySelector<HTMLInputElement>("input[readonly]")?.select();
          }
        }}
      >
        {copied ? "Copié" : "Copier"}
      </button>
    </div>
  );
}
