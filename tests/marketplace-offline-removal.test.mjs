import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const origin = "https://revant.example";
const sw = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
function setup() {
  const handlers = {};
  const added = [],
    deleted = [];
  const self = {
    location: { origin },
    addEventListener: (name, fn) => {
      handlers[name] = fn;
    },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  const caches = {
    open: async () => ({ addAll: async (urls) => added.push(...urls) }),
    keys: async () => ["revant-shell-v10", "revant-shell-v11", "revant-public-catalogue-v1", "admin-shell"],
    delete: async (key) => deleted.push(key),
  };
  runInNewContext(sw, { self, caches, URL });
  return { handlers, added, deleted, self };
}

test("marketplace navigations are not intercepted, including authentication and notifications", () => {
  const { handlers } = setup();
  assert.equal(handlers.fetch, undefined);
});

test("new worker no longer precaches the offline page and removes obsolete shell cache", async () => {
  const { handlers, added, deleted } = setup();
  let work;
  handlers.install({
    waitUntil: (promise) => {
      work = promise;
    },
  });
  await work;
  assert.deepEqual(added, []);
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
