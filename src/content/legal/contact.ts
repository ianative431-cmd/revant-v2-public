export const CONTACT_EMAIL = "ianative431@gmail.com";
const ERASURE_DAYS = 14;
export const PRIVACY_TIMING = `Revant traite ta demande manuellement sous ${ERASURE_DAYS} jours après vérification de ton identité. L’équipe confirme la fin du traitement par e-mail ou par téléphone, selon les coordonnées du compte.`;

export function erasureDeadline(verifiedAt: string) {
  const end = new Date(verifiedAt);
  end.setUTCDate(end.getUTCDate() + ERASURE_DAYS);
  return end.toLocaleDateString("fr-FR", {
    timeZone: "Africa/Niamey",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
