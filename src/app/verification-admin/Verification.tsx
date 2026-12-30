"use client";

import Image from "next/image";
import { useActionState } from "react";
import { prepareFactor, verifyFactor, type Challenge } from "./actions";

export default function Verification({ ids, emergency }: { ids: string[]; emergency: boolean }) {
  const [setup, enroll, preparing] = useActionState<Challenge>(prepareFactor, {});
  const [state, verify, pending] = useActionState(verifyFactor, {});
  const button = "min-h-12 rounded-xl bg-violet-800 px-5 text-white font-semibold";
  return (
    <section className="mt-6 grid gap-5">
      {!ids.length && !setup.factorId ? (
        <form action={enroll} className="grid gap-4">
          <p>Associe ton application d’authentification. Une fois le premier code validé, elle sera nécessaire à chaque nouvelle connexion administrative. Prévois une sauvegarde sécurisée de ton application.</p>
          <button className={button} disabled={preparing}>{preparing ? "Préparation…" : "Configurer mon application"}</button>
          {setup.error && <p role="alert">{setup.error}</p>}
        </form>
      ) : (
        <form action={verify} className="grid gap-4">
          {setup.qr && <>
            <p>Scanne ce QR code avec ton application d’authentification. Garde-le confidentiel.</p>
            <Image unoptimized src={setup.qr} alt="QR code à scanner" width={224} height={224} className="mx-auto bg-white p-3" />
          </>}
          {ids.length > 1 ? (
            <label>Application
              <select name="factorId">{ids.map((id, i) => <option key={id} value={id}>Application {i+1}</option>)}</select>
            </label>
          ) : <input type="hidden" name="factorId" value={ids[0] ?? setup.factorId} />}
          <input type="hidden" name="purpose" value={emergency ? "emergency" : "login"} />
          <label htmlFor="code">Code à six chiffres de ton application</label>
          <input className="rounded-xl border p-3 text-center text-xl tracking-widest" name="code" id="code"
            inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
          {state.error && <p role="alert">{state.error}</p>}
          <button className={button} disabled={pending}>{pending ? "Vérification…" : "Vérifier le code"}</button>
          {emergency && <p>La vérification seule ne coupe aucun accès.</p>}
        </form>
      )}
    </section>
  );
}
