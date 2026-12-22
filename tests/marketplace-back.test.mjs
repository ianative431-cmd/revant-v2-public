import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = ts.transpileModule(
  await readFile(new URL("../src/components/layout/pageBack.ts", import.meta.url), "utf8"),
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
).outputText;

function browser(previous) {
  const actions = [];
  const history = {
    length: 5,
    state: { existing: 1 },
    replaceState(state) {
      this.state = state;
    },
    back() {
      actions.push("back");
    },
  };
  const window = {
    history,
    setTimeout() {},
    clearTimeout() {},
    navigation: previous && { currentEntry: { index: 1 }, entries: () => [previous] },
  };
  const api = {};
  runInNewContext(source, { exports: api, URL, window, location: new URL("https://example.test/wallet") });
  return {
    history,
    actions,
    record: api.recordPage,
    tap: () => api.pageBack(() => actions.push("replace")),
  };
}

test("a double tap consumes a single in-app history entry and never pushes the previous route", () => {
  const b = browser({ sameDocument: true, url: "https://example.test/parametres" });
  b.tap();
  b.tap();
  assert.deepEqual(b.actions, ["back"]);
});

test("opening a page directly, from sign-in or another site uses a replacement", () => {
  for (const previous of [
    undefined,
    { sameDocument: false, url: "https://example.test/compte" },
    { sameDocument: true, url: "https://example.test/connexion?next=/wallet" },
    { sameDocument: true, url: "https://elsewhere.test/" },
  ]) {
    const b = browser(previous);
    b.record("/wallet");
    b.tap();
    assert.deepEqual(b.actions, ["replace"]);
  }
});

test("legacy history remembers the Wallet origin after a segment replacement and a new branch", () => {
  const b = browser();
  b.record("/parametres");
  const settings = b.history.state;
  assert.equal(settings.existing, 1);
  b.history.length++;
  b.history.state = {};
  b.record("/wallet");
  b.history.state = {};
  b.record("/wallet"); // buyer/seller switch
  b.tap();
  b.history.state = settings;
  b.record("/parametres");
  b.history.state = {};
  b.record("/parametres/apparence/theme"); // length unchanged after Back
  b.tap();
  b.history.state = settings;
  b.record("/parametres");
  b.tap();
  assert.deepEqual(b.actions, ["back", "back", "replace"]);
});
