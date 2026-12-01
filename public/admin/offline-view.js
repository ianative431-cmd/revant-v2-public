(() => {
  const form = document.getElementById("offline-unlock-form");
  const input = document.getElementById("offline-passphrase");
  const status = document.getElementById("offline-status");
  const news = document.getElementById("offline-news");
  const pending = document.getElementById("offline-pending");
  const unlock = document.getElementById("offline-unlock");
  function showMessage(message) { status.textContent = message; }
  function render(items) {
    news.replaceChildren();
    if (!items.length) { const p = document.createElement("p"); p.textContent = "Aucune actualité n’a encore été enregistrée sur cet appareil."; news.append(p); return; }
    for (const item of items) {
      const article = document.createElement("article"); article.className = "news-item";
      const h2 = document.createElement("h2"); h2.textContent = item.title;
      const p = document.createElement("p"); p.textContent = item.body || "";
      const small = document.createElement("small"); small.textContent = `${item.type === "promotion" ? "Promotion" : "Information"} · ${item.createdAt ? new Date(item.createdAt).toLocaleString("fr-FR") : "Date inconnue"}`;
      article.append(h2, p, small); news.append(article);
    }
  }
  async function openVault(event) {
    event.preventDefault();
    try {
      if (!window.RevantOfflineStore) throw new Error("Le coffre local n’est pas disponible.");
      await window.RevantOfflineStore.unlockVault(input.value);
      input.value = ""; unlock.hidden = true;
      const items = window.RevantOfflineStore.getNews();
      render(items);
      pending.textContent = `${window.RevantOfflineStore.getPendingSuspensions().length} demande(s) de suspension attendent la reconnexion.`;
      showMessage("Coffre déverrouillé. Ces informations sont une copie locale ; le serveur reste la source de vérité.");
    } catch (error) { showMessage(error instanceof Error ? error.message : "Déverrouillage impossible."); }
  }
  if (form) form.addEventListener("submit", openVault);
  if (!window.indexedDB || !window.crypto?.subtle) showMessage("Ce navigateur ne prend pas en charge le coffre chiffré.");
})();
