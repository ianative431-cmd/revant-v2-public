"use client";
import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";
export default function GuestSubmit({ disabled, label }: { disabled: boolean; label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      aria-busy={pending}
      disabled={disabled || pending}
      className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-brand-accent px-6 py-4 text-sm font-bold text-[var(--brand-accent-contrast)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending && <LoaderCircle className="motion-safe:animate-spin" size={18} aria-hidden />}
      {label}
    </button>
  );
}
