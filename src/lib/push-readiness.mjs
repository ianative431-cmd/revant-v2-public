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

// An HTTP acceptance is not a delivery receipt.
export function describePushTest(result) {
  if (!result) return null;
  if (result.skipped) return "Test ignoré. Vérifie tes préférences de notification.";
  const channels = [
    ["web", "le navigateur"],
    ["android", "Android"],
    ["apple", "Apple"],
    ["expo", "Expo"],
  ]
    .filter(([key]) => Array.isArray(result.accepted) && result.accepted.includes(key))
    .map(([, label]) => label);
  if (channels.length) {
    const partial = result.expired || result.failed ? " Certains envois restent à vérifier." : "";
    return "Envoi accepté par " + channels.join(", ") + ". Vérifie la réception sur ton appareil." + partial;
  }
  if (result.expired) return "L’abonnement a expiré. Réactive les alertes sur cet appareil.";
  return result.failed
    ? "Aucun service n’a confirmé l’envoi. Vérifie ta connexion et réessaie."
    : "Aucun appareil disponible pour ce test. Réactive les alertes sur ton téléphone.";
}
