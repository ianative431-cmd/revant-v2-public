// A registration does not prove that the device accepted a push.
export function pushReadiness(counts, android, apple) {
  const active = [],
    blocked = [];
  for (const [channel, count, ready] of [
    ["Android", counts.android, android],
    ["iOS", counts.apple, apple],
    ["navigateur", counts.web, true],
    ["Expo", counts.expo, true],
  ]) {
    if (count > 0) (ready ? active : blocked).push(channel);
  }
  const note = blocked.length ? " Configuration d’envoi à compléter pour " + blocked.join(", ") + "." : "";
  if (active.length)
    return {
      ok: true,
      message: "Test demandé pour " + active.join(", ") + ". Vérifie la réception sur tes appareils." + note,
    };
  if (blocked.length) return { ok: false, message: "Appareil enregistré." + note };
  if (Object.values(counts).some((v) => v === null))
    return { ok: false, message: "Vérification des appareils indisponible. Réessaie plus tard." };
  return {
    ok: false,
    message:
      "Aucun appareil enregistré. Autorise les notifications sur ce téléphone, puis active-les dans Revant.",
  };
}
