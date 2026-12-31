(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const store = window.RevantOfflineStore;
  const form = $("offline-unlock-form");
  const status = $("offline-status");
  const draftForm = $("draft-form");
  const draftStatus = $("draft-status");
  let editing = null;
  let creating = false;
  let installEvent = null;
  let installed = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const links = document.querySelectorAll("nav a");

  for (let i = 0; i < 32; i++) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M50 " + (215 - i) + " C195 " + (230 - 4 * i) +
      " 272 " + (20 + 4 * i) + " 355 " + (56 + 2 * i) + " S455 " + (67 - i) + " 540 5");
    path.setAttribute("opacity", String(.09 + i * .009));
    $("wave").append(path);
  }

  function network() {
    const online = navigator.onLine;
    $("network").classList.toggle("connected", online);
    $("network").textContent = online ? "En ligne" : "Hors ligne";
    $("availability").textContent = online
      ? "Accès sécurisé avec ta session Revant."
      : "Reconnecte-toi pour ouvrir le portail sécurisé.";
    for (const link of links) link.setAttribute("aria-disabled", String(!online));
  }
  for (const link of links) link.addEventListener("click", event => {
    if (!navigator.onLine || (!draftForm.hidden && !confirm("Quitter sans enregistrer les modifications ?"))) {
      event.preventDefault();
    }
  });
  network();
  window.addEventListener("online", network);
  window.addEventListener("offline", network);
  window.addEventListener("pageshow", network);

  $("installation").hidden = !!installed;
  $("ios").hidden = /Android/i.test(navigator.userAgent);
  $("android").hidden = /iPhone|iPad|iPod/.test(navigator.userAgent);
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installEvent = event;
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    $("installation").hidden = true;
    installEvent = null;
  });
  $("install-button").addEventListener("click", async () => {
    const prompt = installEvent;
    installEvent = null;
    if (prompt && !installed) {
      try {
        await prompt.prompt();
        if ((await prompt.userChoice).outcome === "accepted") return;
      } catch { /* Fall through to the platform instructions. */ }
    }
    $("install-help").hidden = !$("install-help").hidden;
    $("install-button").setAttribute("aria-expanded", String(!$("install-help").hidden));
  });

  async function prepare() {
    const ready = $("ready");
    try {
      if (!("serviceWorker" in navigator)) throw new Error();
      const existing = await navigator.serviceWorker.getRegistration("/admin/");
      if (!existing?.active || !existing.active.scriptURL.endsWith("/admin/sw.js")) {
        await navigator.serviceWorker.register("/admin/sw.js", { scope: "/admin", updateViaCache: "none" });
      } else if (navigator.onLine) {
        void existing.update().catch(() => {});
      }
      await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, reject) => setTimeout(reject, 20000)),
      ]);
      if (!await caches.match("/admin/offline.html")) throw new Error();
      ready.textContent = "Prêt hors ligne";
      ready.classList.add("connected");
    } catch {
      ready.textContent = "Mode hors ligne indisponible";
    }
  }
  void prepare();
  window.addEventListener("online", prepare);

  function closeEditor() {
    draftForm.reset();
    editing = null;
    $("length").textContent = "0 / 360";
    draftForm.hidden = true;
    $("add").hidden = false;
  }
  function clear() {
    form.reset();
    closeEditor();
    $("archives").open = false;
    $("workspace").hidden = true;
    $("offline-unlock").hidden = false;
    for (const id of ["drafts", "offline-news", "offline-pending", "total", "draft-status"]) $(id).replaceChildren();
  }
  async function showLock() {
    clear();
    status.textContent = "";
    try {
      if (!store || !window.indexedDB || !window.crypto?.subtle) throw new Error();
      creating = !await store.hasVault();
      $("show-setup").hidden = !creating;
      form.hidden = creating;
      $("repeat").hidden = !creating;
      $("confirmation").required = creating;
      $("offline-passphrase").autocomplete = creating ? "new-password" : "off";
      $("vault-title").textContent = creating ? "Coffre local" : "Coffre verrouillé";
      $("intro").textContent = creating
        ? "Prépare tes messages et garde tes archives chiffrées, même sans Internet."
        : "Utilise la phrase secrète choisie sur cet appareil.";
      form.querySelector("button").textContent = creating ? "Créer le coffre chiffré" : "Déverrouiller";
    } catch {
      form.hidden = true;
      $("show-setup").hidden = true;
      status.textContent = "Stockage chiffré indisponible. Utilise un navigateur récent en mode normal.";
    }
  }
  $("show-setup").addEventListener("click", () => {
    $("show-setup").hidden = true;
    form.hidden = false;
    $("intro").textContent = "Choisis une phrase de 12 à 128 caractères, différente de ta clé Revant. Si tu la perds ou effaces le stockage, les données locales seront perdues.";
    $("offline-passphrase").focus();
  });
  $("lock").addEventListener("click", () => store.lockVault());
  window.addEventListener("revant:offline-vault-locked", showLock);
  window.addEventListener("pageshow", event => { if (event.persisted) void showLock(); });

  function node(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }
  function render(items, list, editable) {
    list.replaceChildren();
    for (const item of items) {
      const card = document.createElement("article");
      const kind = item.category === "promotion" ? "Promotion" : "Information";
      const date = new Date(item.updatedAt || item.createdAt);
      card.append(node("small", kind + " · " + date.toLocaleString("fr-FR", {
        day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
      })), node("h4", item.title), node("p", item.body || ""));
      if (editable) {
        const edit = node("button", "Modifier");
        edit.className = "small";
        edit.onclick = () => openEditor(item);
        const remove = node("button", "Supprimer");
        remove.className = "remove";
        remove.onclick = async () => {
          if (!confirm("Supprimer ce brouillon de cet appareil ?")) return;
          remove.disabled = true;
          try {
            await store.deleteDraft(item.id);
            if (!store.isUnlocked()) return;
            if (editing === item.id) closeEditor();
            renderDrafts();
            feedback("Brouillon supprimé.");
          } catch { feedback("Suppression impossible.", true); }
          finally { remove.disabled = false; }
        };
        const actions = document.createElement("div");
        actions.className = "line";
        actions.append(edit, remove);
        card.append(actions);
      }
      list.append(card);
    }
  }
  function renderDrafts() { render(store.getDrafts(), $("drafts"), true); }
  function feedback(text, error = false) {
    draftStatus.textContent = text;
    draftStatus.classList.toggle("success", !error);
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const passphrase = $("offline-passphrase").value;
    if (creating && passphrase !== $("confirmation").value) {
      status.textContent = "Les deux phrases secrètes doivent être identiques.";
      return;
    }
    const submit = form.querySelector("button");
    submit.disabled = true;
    try {
      if (creating) await store.createVault(passphrase);
      else await store.unlockVault(passphrase);
      if (!store.isUnlocked()) return;
      form.reset();
      $("offline-unlock").hidden = true;
      $("workspace").hidden = false;
      renderDrafts();
      const news = store.getNews();
      $("total").textContent = "· " + news.length;
      render(news, $("offline-news"), false);
      if (!news.length) $("offline-news").append(node("p", "Pour conserver les informations, ouvre Notifications en ligne et déverrouille le coffre depuis le menu de connexion."));
      const count = store.getPendingSuspensions().length;
      $("offline-pending").textContent = count ? count + " demande(s) de suspension en attente de validation en ligne." : "";
    } catch (error) {
      form.reset();
      status.textContent = error instanceof Error && error.name === "Error" ? error.message : "Impossible d’ouvrir le coffre local.";
    } finally { submit.disabled = false; }
  });
  function length() { $("length").textContent = $("body").value.length + " / 360"; }
  function openEditor(item) {
    if (!draftForm.hidden && !confirm("Remplacer le texte en cours de rédaction ?")) return;
    editing = item?.id ?? null;
    $("title").value = item?.title ?? "";
    $("body").value = item?.body ?? "";
    $("kind").value = item?.category ?? "message";
    length();
    feedback("");
    $("add").hidden = true;
    draftForm.hidden = false;
    $("title").focus();
  }
  $("add").onclick = () => openEditor();
  $("cancel").onclick = closeEditor;
  $("body").oninput = length;
  draftForm.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = draftForm.querySelector("button");
    submit.disabled = true;
    try {
      await store.saveDraft({ id: editing, title: $("title").value, body: $("body").value, category: $("kind").value });
      if (!store.isUnlocked()) return;
      closeEditor();
      renderDrafts();
      feedback("Brouillon enregistré sur cet appareil.");
    } catch (error) {
      if (store.isUnlocked()) feedback(error.name === "Error" ? error.message : "Enregistrement impossible.", true);
    } finally { submit.disabled = false; }
  });
  void showLock();
})();
