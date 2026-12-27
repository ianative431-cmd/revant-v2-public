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

const publication = await readFile(
  new URL("../supabase/migrations/20261227111307_publish_submitted_listings.sql", import.meta.url),
  "utf8"
);
const action = await readFile(
  new URL("../src/server/products/publish-action.ts", import.meta.url),
  "utf8"
);

test("a completed photo upload publishes without an approval round trip", () => {
  assert.match(productForm, /status: "pending"/);
  assert.match(productForm, /from\("product_images"\)\.insert\(imageRows\)[\s\S]*publishNewProductAction\(product\.id, shopId\)/);
  assert.doesNotMatch(productForm, /if \(shopStatus === "active"\)|Envoyer pour validation/);
  assert.match(publication, /after insert or update of image_url, product_id on public\.product_images/i);
  assert.match(publication, /p\.id = new\.product_id and p\.status = 'pending'/i);
  assert.doesNotMatch(publication, /new\.moderation_required\s*:=\s*true/i);
});

test("a lost upload response never removes a listing that has already gone live", () => {
  assert.match(productForm, /\.delete\(\)[\s\S]*?\.eq\("status", "pending"\)[\s\S]*?if \(!removed\)[\s\S]*?return;/);
  assert.equal(productForm.match(/\.delete\(\)/g)?.length, 1);
});

test("retries are idempotent and use the owner's permissions", () => {
  assert.doesNotMatch(action, /createSupabaseAdminClient/);
  assert.match(action, /\.eq\("owner_id", user\.id\)/);
  assert.match(action, /product\.status === "pending"[\s\S]*?\.eq\("shop_id", shopId\)[\s\S]*?\.eq\("status", "pending"\)/);
  assert.match(action, /product\.status !== "active"[\s\S]*?revalidatePath\("\/"\)/);
});
