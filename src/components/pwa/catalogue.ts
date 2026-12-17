import { putThumbnail, updateLibrary } from "../../../public/offline/library.js";

type Listing = {
  id: string;
  name: string;
  price: number;
  currency: string;
  categoryName: string | null;
  description: string | null;
  shopId: string;
  stockQuantity: number;
};
type Snapshot = ReturnType<typeof snapshot>;

function snapshot(
  product: Listing,
  image: string | null,
  sizes: Record<string, number>,
  rating?: number | null,
  count?: number,
) {
  // Whitelist fields: do not persist an owner flag, profile, browsing queries, tokens or HTML.
  return {
    id: product.id,
    name: product.name.slice(0, 180),
    price: product.price,
    currency: product.currency,
    category: product.categoryName,
    description: product.description?.slice(0, 1600),
    shopId: product.shopId,
    stock: product.stockQuantity,
    sizes,
    image: image?.split(/[?#]/, 1)[0] ?? null,
    rating,
    count,
    saved: Date.now(),
  };
}

const batch = new Map<string, Snapshot>();
const pendingPhotos = new Map<string, HTMLImageElement>();
const stored = new Map<string, string>();
let timer: number | undefined;

function flush() {
  window.clearTimeout(timer);
  timer = undefined;
  const incoming = [...batch.values()];
  batch.clear();
  if (!incoming.length) return;
  void updateLibrary(incoming)
    .then((rows) => {
      stored.clear();
      for (const row of rows) {
        if (row.photo) stored.set(row.id, row.image);
        const element = pendingPhotos.get(row.id);
        if (element) copyPhoto(row.id, row.image, element);
      }
      for (const item of incoming) pendingPhotos.delete(item.id);
    })
    .catch(() => pendingPhotos.clear());
}

export function remember(
  product: Listing,
  image: string | null,
  sizes: Record<string, number>,
  rating?: number | null,
  count?: number,
) {
  if (!("indexedDB" in window)) return;
  batch.set(product.id, snapshot(product, image, sizes, rating, count));
  if (timer === undefined) {
    timer = window.setTimeout(flush, 0);
  }
}

// Reuse decoded pixels rather than downloading the seller's original file again.
function copyPhoto(id: string, source: string, img: HTMLImageElement) {
  if (stored.get(id) === source || !img.naturalWidth) return;
  const src = img.currentSrc;
  const save = () => {
    if (img.currentSrc !== src || !img.naturalWidth || stored.get(id) === source) return;
    try {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 320 / Math.max(img.naturalHeight, img.naturalWidth));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size > 180000) return;
          void putThumbnail(id, source, blob).catch(() => {});
        },
        "image/webp",
        0.8,
      );
    } catch {
      /* A restricted image must not interrupt the live catalogue. */
    }
  };
  if (window.requestIdleCallback) window.requestIdleCallback(save, { timeout: 1800 });
  else window.setTimeout(save, 50);
}

export function rememberPhoto(id: string, source: string, img: HTMLImageElement) {
  if (batch.has(id)) pendingPhotos.set(id, img);
  else copyPhoto(id, source.split(/[?#]/, 1)[0], img);
}
