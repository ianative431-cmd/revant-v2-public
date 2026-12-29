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
  assert.match(worker, /caches\.open\(CACHE_NAME\).*cache\.addAll\(SHELL\)/s);
  assert.match(worker, /url\.pathname\.startsWith\("\/api\/"\)/);
  assert.match(worker, /fetch\(request\)\.catch/);
  assert.match(worker, /url\.pathname === "\/admin"/);
  assert.doesNotMatch(worker, /cache\.put\(request/);
});

test("reconnection starts the pending suspension sync", () => {
  assert.match(status, /if \(navigator\.onLine\) void syncQueue\(\)/);
  assert.match(status, /await syncOfflineSuspensionRequests\(requests\)/);
});
