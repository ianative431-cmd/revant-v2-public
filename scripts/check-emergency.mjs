// Read-only external check from a trusted monitoring host. No credentials, no redirects.
const [expected, ...sites] = process.argv.slice(2);
if (!["open","stopped"].includes(expected) || sites.length !== 3) {
  throw new Error("Usage: node scripts/check-emergency.mjs open|stopped URL_BOUTIQUE URL_ADMIN URL_SUPER_ADMIN");
}
const origins = sites.map(value => {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Utiliser trois origines HTTPS simples.");
  }
  return url.origin;
});
if (new Set(origins).size !== 3) throw new Error("Trois origines distinctes sont nécessaires.");
const surfaces = ["Boutique", "Admin", "Super Admin"];
const paths = ["/legal", "/admin-connexion", "/super-admin-connexion"];
await Promise.all(origins.map(async (origin, index) => {
  try {
    for (const path of ["/legal/disponibilite", paths[index]]) {
      const response = await fetch(origin + path, {
        method: "HEAD", redirect: "error", signal: AbortSignal.timeout(10000), cache: "no-store",
      });
      const stopped = response.headers.get("x-revant-maintenance") === "active";
      const target = expected === "stopped" ? 503 : path === paths[index] ? 200 : 204;
      if (response.status !== target || stopped !== (expected === "stopped")) throw new Error();
    }
    console.log(surfaces[index], expected, "OK");
  } catch {
    process.exitCode = 1;
    console.error(surfaces[index], "état non confirmé");
  }
}));
