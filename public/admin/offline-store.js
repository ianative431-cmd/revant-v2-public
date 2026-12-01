(() => {
  const DB_NAME = "revant-super-admin-vault-v1";
  const STORE_NAME = "vault";
  const RECORD_KEY = "state";
  const ITERATIONS = 310000;
  let key = null;
  let payload = null;
  let lockTimer = null;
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
  async function writeRecord(record) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record, RECORD_KEY);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error("Écriture locale impossible.")); };
      tx.onabort = () => { db.close(); reject(tx.error || new Error("Écriture locale annulée.")); };
    });
  }
  const toBase64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const fromBase64 = (value) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  async function derive(passphrase, salt) {
    const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function encrypt(update) {
    const operation = async () => {
      if (!key || !payload) throw new Error("Le coffre local est verrouillé.");
      const nextPayload = typeof update === "function" ? update(payload) : update;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(nextPayload)));
      const record = await readRecord();
      if (!record) throw new Error("Coffre local introuvable.");
      await writeRecord({ version: 1, salt: record.salt, iv: toBase64(iv), ciphertext: toBase64(ciphertext), updatedAt: Date.now() });
      payload = nextPayload;
      touch();
    };
    writeQueue = writeQueue.then(operation, operation);
    await writeQueue;
  }
  async function createVault(passphrase) {
    if (typeof passphrase !== "string" || passphrase.length < 12 || passphrase.length > 128) throw new Error("La phrase secrète doit contenir entre 12 et 128 caractères.");
    if (await readRecord()) throw new Error("Un coffre local existe déjà sur cet appareil.");
    const salt = crypto.getRandomValues(new Uint8Array(16));
    key = await derive(passphrase, salt);
    payload = { news: [], pendingSuspensions: [] };
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(payload)));
    await writeRecord({ version: 1, salt: toBase64(salt), iv: toBase64(iv), ciphertext: toBase64(ciphertext), updatedAt: Date.now() });
    touch();
    return true;
  }
  async function unlockVault(passphrase) {
    const record = await readRecord();
    if (!record || record.version !== 1) throw new Error("Aucun coffre local compatible n’a été trouvé.");
    const candidate = await derive(passphrase, fromBase64(record.salt));
    try {
      const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(record.iv) }, candidate, fromBase64(record.ciphertext));
      const parsed = JSON.parse(new TextDecoder().decode(clear));
      if (!parsed || !Array.isArray(parsed.news) || !Array.isArray(parsed.pendingSuspensions)) throw new Error("Format de coffre invalide.");
      key = candidate;
      payload = parsed;
      touch();
      return true;
    } catch {
      key = null;
      payload = null;
      throw new Error("Phrase secrète incorrecte ou coffre illisible.");
    }
  }
  function lockVault() { if (lockTimer) clearTimeout(lockTimer); lockTimer = null; key = null; payload = null; }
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
  window.RevantOfflineStore = { createVault, unlockVault, lockVault, hasVault, isUnlocked, saveNews, getNews, enqueueSuspension, getPendingSuspensions, removePendingSuspensions };
  window.dispatchEvent(new CustomEvent("revant:offline-store-ready"));
})();
