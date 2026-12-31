(() => {
  const DB_NAME = "revant-super-admin-vault-v1";
  const STORE_NAME = "vault";
  const RECORD_KEY = "state";
  const ITERATIONS = 310000;
  let key = null;
  let payload = null;
  let lockTimer = null;
  let revision = null;
  let epoch = 0;
  let writeQueue = Promise.resolve();
  function touch() { if (lockTimer) clearTimeout(lockTimer); lockTimer = setTimeout(lockVault, 10 * 60 * 1000); }

  function openDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("IndexedDB indisponible."));
    });
  }
  async function readRecord() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const request = tx.objectStore(STORE_NAME).get(RECORD_KEY);
      request.onsuccess = () => { db.close(); resolve(request.result || null); };
      request.onerror = () => { db.close(); reject(request.error); };
    });
  }
  async function writeRecord(record, previous, generation) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const read = store.get(RECORD_KEY);
      read.onsuccess = () => {
        // A second tab or an installed app may have updated the same vault.
        if (generation !== epoch || (read.result?.iv ?? null) !== previous) {
          tx.abort();
          lockVault();
          reject(new Error("Le coffre a changé. Déverrouille-le à nouveau."));
          return;
        }
        store.put(record, RECORD_KEY);
      };
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error("Écriture locale impossible.")); };
      tx.onabort = () => { db.close(); reject(tx.error || new Error("Écriture locale annulée.")); };
    });
  }
  function toBase64(bytes) {
    const data = new Uint8Array(bytes);
    let binary = "";
    for (let offset = 0; offset < data.length; offset += 8192) {
      binary += String.fromCharCode(...data.subarray(offset, offset + 8192));
    }
    return btoa(binary);
  }
  const fromBase64 = (value) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  async function derive(passphrase, salt) {
    const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function encrypt(update) {
    const generation = epoch;
    const operation = async () => {
      if (generation !== epoch || !key || !payload) throw new Error("Le coffre local est verrouillé.");
      const previous = revision;
      const nextPayload = typeof update === "function" ? update(payload) : update;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(nextPayload)));
      const record = await readRecord();
      if (!record) throw new Error("Coffre local introuvable.");
      await writeRecord({ version: 1, salt: record.salt, iv: toBase64(iv), ciphertext: toBase64(ciphertext), updatedAt: Date.now() }, previous, generation);
      if (generation !== epoch) return;
      revision = toBase64(iv);
      payload = nextPayload;
      touch();
    };
    writeQueue = writeQueue.then(operation, operation);
    await writeQueue;
  }
  async function createVault(passphrase) {
    if (typeof passphrase !== "string" || passphrase.length < 12 || passphrase.length > 128) throw new Error("La phrase secrète doit contenir entre 12 et 128 caractères.");
    const generation = ++epoch;
    if (await readRecord()) throw new Error("Un coffre local existe déjà sur cet appareil.");
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const candidate = await derive(passphrase, salt);
    const initial = { news: [], pendingSuspensions: [], drafts: [] };
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, candidate, new TextEncoder().encode(JSON.stringify(initial)));
    await writeRecord({ version: 1, salt: toBase64(salt), iv: toBase64(iv), ciphertext: toBase64(ciphertext), updatedAt: Date.now() }, null, generation);
    if (generation !== epoch) throw new Error("Coffre verrouillé.");
    key = candidate;
    payload = initial;
    revision = toBase64(iv);
    touch();
    return true;
  }
  async function unlockVault(passphrase) {
    const generation = ++epoch;
    const record = await readRecord();
    if (!record || record.version !== 1) throw new Error("Aucun coffre local compatible n’a été trouvé.");
    const candidate = await derive(passphrase, fromBase64(record.salt));
    try {
      const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(record.iv) }, candidate, fromBase64(record.ciphertext));
      const parsed = JSON.parse(new TextDecoder().decode(clear));
      if (!parsed || !Array.isArray(parsed.news) || !Array.isArray(parsed.pendingSuspensions)) throw new Error("Format de coffre invalide.");
      if (generation !== epoch) throw new Error("Coffre verrouillé.");
      key = candidate;
      payload = { drafts: [], ...parsed };
      revision = record.iv;
      touch();
      return true;
    } catch {
      if (generation === epoch) lockVault();
      throw new Error("Phrase secrète incorrecte ou coffre illisible.");
    }
  }
  function lockVault() {
    epoch++;
    if (lockTimer) clearTimeout(lockTimer);
    lockTimer = null;
    key = null;
    payload = null;
    revision = null;
    window.dispatchEvent(new CustomEvent("revant:offline-vault-locked"));
  }
  window.addEventListener("pagehide", lockVault);
  for (const event of ["input", "pointerdown", "keydown"]) {
    document.addEventListener(event, () => { if (isUnlocked()) touch(); }, { passive: true });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) lockVault();
  });
  function getDrafts() {
    if (!isUnlocked()) throw new Error("Coffre local verrouillé.");
    touch();
    return payload.drafts.map(item => ({ ...item }));
  }
  async function saveDraft({ id, title, body, category }) {
    if (typeof title !== "string" || typeof body !== "string" ||
        !title.trim() || title.length > 90 || !body.trim() || body.length > 360 ||
        !["promotion", "message"].includes(category)) {
      throw new Error("Vérifie l’objet et le texte du brouillon.");
    }
    const entry = { id: id || crypto.randomUUID(), title: title.trim(), body: body.trim(), category, updatedAt: Date.now() };
    await encrypt(current => {
      if (id && !current.drafts.some(d => d.id === id)) throw new Error("Brouillon introuvable.");
      if (!id && current.drafts.length >= 100) throw new Error("Supprime un ancien brouillon pour libérer une place.");
      return { ...current, drafts: [entry, ...current.drafts.filter(d => d.id !== id)] };
    });
    return entry.id;
  }
  async function deleteDraft(id) {
    await encrypt(current => ({ ...current, drafts: current.drafts.filter(d => d.id !== id) }));
  }
  async function hasVault() { return Boolean(await readRecord()); }
  function isUnlocked() { return Boolean(key && payload); }
  async function saveNews(items) {
    if (!key || !payload) return false;
    if (!navigator.onLine) return false;
    const safe = (Array.isArray(items) ? items : []).slice(0, 40).map((item) => ({
      id: String(item.id || "").slice(0, 64),
      title: String(item.title || "").slice(0, 90),
      body: String(item.body || "").slice(0, 360),
      type: String(item.notification_type || item.type || "system").slice(0, 24),
      audience: String(item.audience || "all").slice(0, 24),
      status: String(item.status || "").slice(0, 24),
      recipientCount: Number.isFinite(Number(item.recipient_count)) ? Number(item.recipient_count) : 0,
      createdAt: String(item.created_at || item.createdAt || "").slice(0, 40),
      imageUrl: typeof item.image_url === "string" && /^https:\/\//i.test(item.image_url) ? item.image_url.slice(0, 1000) : null,
      accentColor: /^#[0-9a-f]{6}$/i.test(item.accent_color || "") ? item.accent_color : "#68755B",
    })).filter((item) => item.id && item.title && item.type === "system");
    await encrypt((current) => ({ ...current, news: safe, newsSavedAt: Date.now() }));
    return true;
  }
  function getNews() { if (!key || !payload) throw new Error("Déverrouille le coffre local pour consulter les actualités."); touch(); return payload.news || []; }
  async function enqueueSuspension(input) {
    if (!key || !payload) throw new Error("Déverrouille le coffre local avant d’enregistrer une demande.");
    const userId = String(input.userId || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) throw new Error("Compte cible invalide.");
    const suspended = input.suspended === true;
    if (typeof input.expectedSuspended !== "boolean") throw new Error("État de départ invalide.");
    let result;
    await encrypt((current) => {
      const existing = current.pendingSuspensions.find((item) => item.userId === userId && item.suspended === suspended);
      if (existing) { result = existing; return current; }
      const action = { id: crypto.randomUUID(), userId, suspended, expectedSuspended: input.expectedSuspended, reason: String(input.reason || "Décision administrative préparée hors ligne").slice(0, 300), createdAt: new Date().toISOString() };
      result = action;
      return { ...current, pendingSuspensions: [...current.pendingSuspensions.filter((item) => item.userId !== userId), action].slice(-50) };
    });
    return result;
  }
  function getPendingSuspensions() { if (!key || !payload) throw new Error("Coffre local verrouillé."); touch(); return payload.pendingSuspensions || []; }
  async function removePendingSuspensions(ids) {
    if (!key || !payload) throw new Error("Coffre local verrouillé.");
    const remove = new Set(ids);
    await encrypt((current) => ({ ...current, pendingSuspensions: current.pendingSuspensions.filter((item) => !remove.has(item.id)) }));
  }
  window.RevantOfflineStore = { createVault, unlockVault, lockVault, hasVault, isUnlocked, getDrafts, saveDraft, deleteDraft, saveNews, getNews, enqueueSuspension, getPendingSuspensions, removePendingSuspensions };
  window.dispatchEvent(new CustomEvent("revant:offline-store-ready"));
})();
