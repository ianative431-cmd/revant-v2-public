import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = await readFile(
  new URL("../supabase/migrations/20261130210000_enforce_product_moderation.sql", import.meta.url),
  "utf8"
);
const productForm = await readFile(
  new URL("../src/app/compte/boutique/produits/nouveau/NewProductForm.tsx", import.meta.url),
  "utf8"
);

test("seller INSERT policy only accepts pending products", () => {
  assert.match(
    migration,
    /create policy "owners can insert pending products"[\s\S]*?for insert[\s\S]*?with check[\s\S]*?status = 'pending'::public\.product_status/i
  );
});

test("database trigger rejects seller attempts to insert active products", () => {
  assert.match(
    migration,
    /if new\.status is distinct from 'pending'::public\.product_status then[\s\S]*?raise exception 'product_status_forbidden'/i
  );
});

test("seller form inserts products as pending and requests server-side publication only for active shops", () => {
  assert.match(productForm, /status: "pending"/);
  assert.match(
    productForm,
    /if \(shopStatus === "active"\) \{[\s\S]*?publishNewProductAction\(product\.id, shopId\)/
  );
  assert.match(productForm, /Ton produit sera publié automatiquement dès son enregistrement/);
  assert.match(productForm, /shopStatus === "active" \? "Publier le produit" : "Enregistrer le produit"/);
  assert.doesNotMatch(productForm, /Envoyer pour validation/);
});
