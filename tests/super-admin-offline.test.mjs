import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as react from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

const store = readFileSync(new URL("../public/admin/offline-store.js", import.meta.url), "utf8");
const worker = readFileSync(new URL("../public/admin/sw.js", import.meta.url), "utf8");
const page = readFileSync(new URL("../public/admin/offline.html", import.meta.url), "utf8");
const action = readFileSync(new URL("../src/app/admin/offline-actions.ts", import.meta.url), "utf8");
const status = readFileSync(new URL("../src/app/admin/AdminOfflineStatus.tsx", import.meta.url), "utf8");
const suspension = readFileSync(new URL("../src/app/admin/OfflineSuspensionButton.tsx", import.meta.url), "utf8");

test("admin connectivity renders the same initial markup in Node and the browser", () => {
  const js = ts.transpileModule(status, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const icon = () => null;
  const imports = {
    react, "react/jsx-runtime": jsx, "next/navigation": { useRouter: () => ({}) },
    "lucide-react": { Wifi: icon, WifiOff: icon, Lock: icon, LockOpen: icon, RefreshCw: icon },
  };
  function render(navigator) {
    const exports = {};
    runInNewContext(js, { exports, navigator, require: (name) => imports[name] });
    return renderToStaticMarkup(react.createElement(exports.default));
  }
  const server = render({});
  assert.equal(server, render({ onLine: true }));
  assert.equal(server, render({ onLine: false }));
});

test("offline vault encrypts local data with PBKDF2 and AES-GCM and does not persist plaintext in localStorage", () => {
  assert.match(store, /PBKDF2/);
  assert.match(store, /iterations: ITERATIONS/);
  assert.match(store, /AES-GCM/);
  assert.match(store, /indexedDB\.open/);
  assert.doesNotMatch(store, /localStorage|sessionStorage/);
  assert.match(store, /10 \* 60 \* 1000/);
});

test("offline news archive only stores information campaigns and remains encrypted", () => {
  assert.match(store, /item\.type === "system"/);
  assert.match(page, /Aucune nouvelle actualité ne peut être collectée sans Internet/);
  assert.match(worker, /offline-store\.js/);
  assert.match(worker, /offline-view\.js/);
  assert.match(worker, /caches\.match\(request\)/);
});

test("offline suspension requests remain local until trusted server confirmation", () => {
  assert.match(store, /pendingSuspensions/);
  assert.match(suspension, /Le compte n’est pas encore bloqué sur le serveur/);
  assert.match(action, /requireSuperAdmin\(\)/);
  assert.match(action, /requirePermission\("users\.manage"\)/);
  assert.match(action, /hasAal2\(supabase\)/);
  assert.match(action, /isTrustedSuperAdminDevice\(actor\.id\)/);
  assert.match(action, /admin_set_user_suspension/);
  assert.match(action, /already_applied/);
  assert.match(action, /expectedSuspended/);
  assert.match(action, /Conflit/);
});

test("offline shell never caches authenticated admin pages or API responses", () => {
  assert.match(worker, /caches\.open\(CACHE_NAME\).*cache\.addAll\(SHELL\.map\(/s);
  assert.match(worker, /url\.pathname\.startsWith\("\/api\/"\)/);
  assert.match(worker, /fetch\(request\)\.catch/);
  assert.match(worker, /url\.pathname === "\/admin"/);
  assert.doesNotMatch(worker, /cache\.put\(request/);
});

test("reconnection starts the pending suspension sync", () => {
  assert.match(status, /if \(navigator\.onLine\) void syncQueue\(\)/);
  assert.match(status, /await syncOfflineSuspensionRequests\(requests\)/);
});

test("the installed Super Admin boots on a cached public document, never the dashboard or credentials", async () => {
  const manifest = JSON.parse(readFileSync(new URL("../public/admin/manifest.webmanifest", import.meta.url), "utf8"));
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/admin/offline.html");
  assert.equal(manifest.id, "/admin");
  assert.match(page, /rel="manifest" href="\/admin\/manifest.webmanifest"/);
  assert.match(page, /rel="apple-touch-icon"/);
  for (const size of [192, 512]) {
    const icon = manifest.icons.find(entry => entry.sizes === size + "x" + size);
    const file = readFileSync(new URL("../public" + icon.src, import.meta.url));
    assert.equal(file.readUInt32BE(16), size);
    assert.equal(file.readUInt32BE(20), size);
  }

  const events = {};
  const origin = "https://example.invalid";
  const cached = new Map();
  runInNewContext(worker, {
    self: { location: { origin }, addEventListener: (key, cb) => { events[key] = cb; }, skipWaiting: () => {} },
    URL, Response, Request: class { constructor(path, options) { this.path = path; this.options = options; } },
    fetch: async () => { throw new Error("offline"); },
    caches: {
      open: async () => ({ addAll: async requests => {
        for (const { path, options } of requests) {
          assert.equal(options.credentials, "omit");
          assert.equal(options.redirect, "error");
          cached.set(path, readFileSync(new URL("../public" + path, import.meta.url)));
        }
      } }),
      match: async req => cached.get(typeof req === "string" ? req : new URL(req.url).pathname),
    },
  });
  let setup;
  events.install({ waitUntil: task => { setup = task; } });
  await setup;
  assert.ok(cached.has(manifest.start_url));
  for (const path of cached.keys()) {
    assert.match(path, /^\/(admin\/(offline(-store|-view)?\.(js|html|css)|manifest\.webmanifest)|images\/revant-box-mark-\d+\.png|fonts\/dm-sans-latin\.woff2)$/);
  }
  function request(path, method = "GET", mode = "navigate") {
    let result;
    events.fetch({ request: { url: origin + path, method, mode }, respondWith: value => { result = value; } });
    return result;
  }
  assert.equal((await request(manifest.start_url)).toString(), page);
  assert.equal((await request("/admin/securite")).toString(), page);
  assert.equal(request("/api/admin/messages"), undefined);
  assert.equal(request("/admin/messages", "POST"), undefined);
  assert.equal(request("/admin/messages", "GET", "cors"), undefined);
  assert.equal(request("/revant-maitre"), undefined);
  assert.equal(request("/verification-admin"), undefined);
});

// Two independent windows backed by the same in-memory IndexedDB record.
test("offline drafts persist encrypted, lock on backgrounding, and reject stale edits", async () => {
  let stored;
  function request(result) {
    const req = { result };
    queueMicrotask(() => req.onsuccess());
    return req;
  }
  const indexedDB = {
    open: () => request({
      close() {},
      transaction() {
        const tx = {
          abort: () => queueMicrotask(() => tx.onabort()),
          objectStore: () => ({
            get: () => request(stored),
            put: value => { stored = value; queueMicrotask(() => tx.oncomplete()); },
          }),
        };
        return tx;
      },
    }),
  };
  function device() {
    const window = new EventTarget();
    const document = new EventTarget();
    runInNewContext(store, {
      window, document, indexedDB, navigator: { onLine: false },
      crypto, TextEncoder, TextDecoder, Uint8Array, btoa, atob, CustomEvent,
      setTimeout: () => 1, clearTimeout: () => {},
    });
    return { document, vault: window.RevantOfflineStore };
  }
  const phrase = "test-only-local-vault";
  const first = device();
  await first.vault.createVault(phrase);
  const draft = { category: "promotion", title: "Offre de test", body: "Texte de test" };
  const id = await first.vault.saveDraft(draft);
  assert.doesNotMatch(JSON.stringify(stored), /Offre de test|Texte de test|test-only-local-vault/);
  assert.ok(stored.ciphertext);
  first.document.hidden = true;
  first.document.dispatchEvent(new Event("visibilitychange"));
  assert.throws(() => first.vault.getDrafts(), /verrouillé/);
  const second = device();
  await second.vault.unlockVault(phrase);
  assert.equal(second.vault.getDrafts()[0].category, "promotion");
  await first.vault.unlockVault(phrase);
  await second.vault.saveDraft({ ...draft, id, title: "Texte corrigé" });
  await assert.rejects(first.vault.deleteDraft(id), /changé/);
  assert.equal(first.vault.isUnlocked(), false);
  await first.vault.unlockVault(phrase);
  assert.equal(first.vault.getDrafts()[0].title, "Texte corrigé");
  await first.vault.deleteDraft(id);
  first.vault.lockVault();
  await first.vault.unlockVault(phrase);
  assert.equal(first.vault.getDrafts().length, 0);
});
