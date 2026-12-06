import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const origin = "https://revant.example";
const sw = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
function setup() {
  const handlers = {};
  const added = [], deleted = [];
  const self = {
    location: { origin },
    addEventListener: (name, fn) => { handlers[name] = fn; },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  const caches = {
    open: async () => ({ addAll: async urls => added.push(...urls) }),
    keys: async () => ["revant-shell-v10", "revant-shell-v11", "revant-public-catalogue-v1", "admin-shell"],
    delete: async key => deleted.push(key),
  };
  runInNewContext(sw, { self, caches, URL });
  return { handlers, added, deleted };
}

test("marketplace navigations are not intercepted, including authentication and notifications", () => {
  const { handlers } = setup();
  for (const path of ["/", "/?source=android-app", "/compte", "/compte/notifications", "/connexion", "/inscription", "/auth/callback", "/offline.html"]) {
    let intercepted = false;
    handlers.fetch({ request: { url: origin + path, method: "GET", mode: "navigate" }, respondWith: () => { intercepted = true; } });
    assert.equal(intercepted, false, path);
  }
});

test("new worker no longer precaches the offline page and removes obsolete shell cache", async () => {
  const { handlers, added, deleted } = setup();
  let work;
  handlers.install({ waitUntil: promise => { work = promise; } });
  await work;
  assert.deepEqual(added, ["/media/revant-launch.mp4"]);
  handlers.activate({ waitUntil: promise => { work = promise; } });
  await work;
  assert.deepEqual(deleted, ["revant-shell-v10"]);
});

test("notification handlers remain registered", () => {
  const { handlers } = setup();
  assert.equal(typeof handlers.push, "function");
  assert.equal(typeof handlers.notificationclick, "function");
});
