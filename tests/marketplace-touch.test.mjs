import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";

async function compile(path) {
  return ts.transpileModule(await readFile(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
}
const touch = await compile("../src/components/layout/TouchFeedback.tsx");
const products = await compile("../src/server/products/products.ts");

function mount() {
  const window = new EventTarget();
  class Element {
    dataset = {};
    closest() {
      return this;
    }
    matches() {
      return this.disabled;
    }
    removeAttribute(name) {
      assert.equal(name, "data-pressed");
      delete this.dataset.pressed;
    }
    click() {
      assert.fail("Feedback must not generate a click");
    }
  }
  const target = new Element();
  let cleanup;
  const exports = {};
  runInNewContext(touch, {
    window,
    Element,
    AbortController,
    exports,
    require: () => ({
      useEffect: (fn) => {
        cleanup = fn();
      },
    }),
  });
  exports.default();
  function send(type, extra = {}) {
    const e = new Event(type, { cancelable: true });
    Object.defineProperty(e, "target", { value: target });
    Object.assign(e, { isPrimary: true, pointerType: "touch", clientX: 5, clientY: 25 }, extra);
    assert.equal(window.dispatchEvent(e), true, "native events must not be cancelled");
  }
  return { send, target, cleanup };
}

test("touch feedback is synchronous and clears on release, cancel, scroll or leaving the page", () => {
  const { send, target, cleanup } = mount();
  for (const type of ["pointerup", "pointercancel", "blur", "pagehide", "pointermove"]) {
    send("pointerdown");
    assert.equal(target.dataset.pressed, "true");
    send("pointermove", { clientX: 7 });
    assert.equal(target.dataset.pressed, "true");
    send(type, { clientY: 60 });
    assert.equal(target.dataset.pressed, undefined);
  }
  send("pointerdown");
  cleanup();
  send("pointerdown");
  assert.equal(target.dataset.pressed, undefined);
});

test("secondary touches, mouse input and disabled actions do not trigger touch feedback", () => {
  const { send, target, cleanup } = mount();
  send("pointerdown", { isPrimary: false });
  assert.equal(target.dataset.pressed, undefined);
  send("pointerdown", { pointerType: "mouse" });
  assert.equal(target.dataset.pressed, undefined);
  target.disabled = true;
  send("pointerdown");
  assert.equal(target.dataset.pressed, undefined);
  cleanup();
});

test("product and shop are resolved together for an active listing, without exposing seller details in the product", async () => {
  const exports = {};
  runInNewContext(products, { exports, require: () => ({}) });
  const calls = [];
  const shop = { slug: "demo", name: "Atelier", owner_id: "seller" };
  const query = {
    from(table) {
      calls.push(table);
      return this;
    },
    select(fields) {
      assert.match(fields, /shops!products_shop_id_fkey\(slug,name,owner_id\)/);
      return this;
    },
    eq(field, value) {
      calls.push([field, value]);
      return this;
    },
    maybeSingle() {
      return this;
    },
    returns() {
      return { data: { id: "id", status: "active", shops: shop } };
    },
  };
  const result = await exports.getProductDetails(query, "id");
  assert.deepEqual(calls, ["products", ["id", "id"], ["status", "active"]]);
  assert.equal(result.shop, shop);
  assert.equal("shops" in result.product, false);
  query.returns = () => ({ data: null });
  assert.equal(await exports.getProductDetails(query, "id"), null);
  query.returns = () => ({ error: new Error("network") });
  await assert.rejects(exports.getProductDetails(query, "id"), /network/);
});
