import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

import { retained } from "../public/offline/library.js";

const origin = "https://revant.example";
const sw = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
function setup(online = true, network = async () => "live", privateCache = null) {
  const handlers = {};
  const added = [],
    deleted = [];
  const self = {
    location: { origin },
    navigator: { onLine: online },
    addEventListener: (name, fn) => {
      handlers[name] = fn;
    },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  const caches = {
    open: async (name) => name === "revant-private-notifications-v1" ? privateCache : ({
      match: async (path) => "cache:" + path,
      addAll: async (urls) => added.push(...urls),
    }),
    keys: async () => ["revant-shell-v10", "revant-shell-v11", "revant-public-catalogue-v1", "admin-shell"],
    delete: async (key) => deleted.push(key),
  };
  runInNewContext(sw, { self, caches, URL, Request, Response, fetch: network });
  return { handlers, added, deleted, self };
}

function dispatch(handlers, path, opts = {}) {
  let answer;
  handlers.fetch({
    request: {
      url: new URL(path, origin).href,
      method: "GET",
      mode: "navigate",
      headers: new Headers(),
      ...opts,
    },
    respondWith: (promise) => {
      answer = promise;
    },
  });
  return answer;
}

test("private, authenticated, server, and cross-origin requests always bypass the reader", () => {
  const { handlers } = setup(false);
  for (const path of [
    "/connexion",
    "/admin",
    "/admin/sw.js",
    "/auth/callback",
    "/?code=abc",
    "/?token=private",
    "/messages",
    "/compte",
    "/wallet",
    "/api/version",
    "/api/products/stock",
    "/compte/notifications",
    "/commande/panier",
    "/compte/commandes/1/recu",
    "https://outside.example/",
  ]) {
    assert.equal(dispatch(handlers, path), undefined, path);
  }
  for (const opts of [
    { method: "POST" },
    { mode: "cors" },
    ...["authorization", "RSC", "next-action"].map((name) => ({ headers: new Headers({ [name]: "1" }) })),
  ]) {
    assert.equal(dispatch(handlers, "/", opts), undefined);
  }
});

test("only a public document gets the local reader on network failure", async () => {
  const failure = setup(true, async () => {
    throw new Error("no network");
  });
  const unavailable = new Response("not found", { status: 404 });
  for (const path of [
    "/",
    "/?source=android-app",
    "/?source=pwa",
    "/?q=chaussures",
    "/panier",
    "/favoris",
    "/categories",
    "/produit/0168b172-52f5-491e-8204-000000000001",
  ]) {
    assert.equal(await dispatch(setup().handlers, path), "live");
    assert.equal(await dispatch(setup(false).handlers, path), "cache:/offline/index.html");
    assert.equal(await dispatch(failure.handlers, path), "cache:/offline/index.html");
    assert.equal(await dispatch(setup(true, async () => unavailable).handlers, path), unavailable);
  }
});

test("recent listings are bounded and older records expire", () => {
  const now = 8 * 86400000;
  const items = Array.from({ length: 70 }, (_, index) => ({ id: index, saved: now - index }));
  assert.deepEqual(
    retained(items.reverse(), now).map((row) => row.id),
    Array.from({ length: 60 }, (_, id) => id),
  );
  assert.deepEqual(retained([{ saved: 86400000 }, { saved: now + 20 }], now), []);
});

test("installation saves only static files without credentials, keeps admin cache separate", async () => {
  const { handlers, added, deleted } = setup();
  let work;
  handlers.install({
    waitUntil: (promise) => {
      work = promise;
    },
  });
  await work;
  assert.deepEqual(
    added.map((request) => new URL(request.url).pathname),
    [
      "/offline/index.html",
      "/offline/style.css",
      "/offline/app.js",
      "/offline/library.js",
      "/offline/region.js",
      "/offline/translations.js",
      "/fonts/dm-sans-latin.woff2",
    ],
  );
  assert.ok(added.every((request) => request.credentials === "omit" && request.redirect === "error"));
  handlers.activate({
    waitUntil: (promise) => {
      work = promise;
    },
  });
  await work;
  assert.deepEqual(deleted, ["revant-shell-v10", "revant-shell-v11", "revant-public-catalogue-v1"]);
});

test("notification handlers remain registered", () => {
  const { handlers } = setup();
  assert.equal(typeof handlers.push, "function");
  assert.equal(typeof handlers.notificationclick, "function");
});

test("a silent push has no vibration and opening it cannot leave the marketplace", async () => {
  const { handlers, self } = setup();
  let options, opened, work;
  self.registration = {
    showNotification: async (_title, value) => {
      options = value;
    },
  };
  self.clients.matchAll = async () => [];
  self.clients.openWindow = async (url) => {
    opened = url;
  };
  const waitUntil = (promise) => {
    work = promise;
  };
  handlers.push({
    waitUntil,
    data: { json: () => ({ silent: true, tag: "revant-test", data: { url: "//other.example/" } }) },
  });
  await work;
  assert.equal(options.silent, true);
  assert.equal(options.tag, "revant-test");
  assert.equal("vibrate" in options, false);
  handlers.notificationclick({ waitUntil, notification: { ...options, close() {} } });
  await work;
  assert.equal(opened, origin + "/compte/notifications");
});

test("the browser confirms a personal test only after showing it, without forwarding contents", async () => {
  const { handlers, self } = setup();
  const sent = [];
  self.clients.matchAll = async () => [{ postMessage: event => sent.push(event) }];
  let work;
  const waitUntil = promise => { work = promise; };
  const dispatchTest = (test) => {
    handlers.push({ waitUntil, data: { json: () => ({
      title: "Test Revant", body: "private", data: { test, notificationId: "example-id" }
    }) } });
    return work;
  };
  self.registration = { showNotification: async () => { throw new Error("blocked"); } };
  await assert.rejects(dispatchTest(true), /blocked/);
  self.registration.showNotification = async () => {};
  await dispatchTest(false);
  assert.equal(sent.length, 0);
  await dispatchTest(true);
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [{ type: "revant-test-shown", id: "example-id" }]);
});

test("an alert test leaves a single content-free receipt even when every tab is closed", async () => {
  const store = new Map();
  const { handlers, self } = setup(true, undefined, {put:(key,value)=>store.set(key,value)});
  self.clients.matchAll = async () => [];
  self.registration = {showNotification:async()=>{}};
  const push = (notificationId, test) => {
    let work;
    handlers.push({
      waitUntil(job) {work = job;},
      data: {json:()=>({title:"test",body:"private message",data:{test, notificationId}})}
    });
    return work;
  };
  await push("ordinary",false);
  assert.equal(store.size,0);
  await push("first",true);
  await push("second",true);
  assert.equal(store.size,1);
  const saved = await store.get(origin+"/__revant_local_push_test__").json();
  assert.deepEqual(Object.keys(saved).sort(),["at","id"]);
  assert.equal(saved.id,"second");
  assert.ok(saved.at>0);
});
