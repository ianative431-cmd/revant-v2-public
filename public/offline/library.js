// Shared by the live catalogue and its offline reader. This database never holds a session.
export const CAPACITY = 60;
const TTL = 7 * 86400000;
const TABLE = "products";

export function retained(rows, now) {
  return rows
    .filter((row) => row.saved > now - TTL && row.saved <= now)
    .sort((a, b) => b.saved - a.saved)
    .slice(0, CAPACITY);
}

function change(callback) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("revant-public", 1);
    open.onupgradeneeded = () => open.result.createObjectStore(TABLE, { keyPath: "id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(TABLE, "readwrite");
      db.close();
      const table = tx.objectStore(TABLE);
      const result = callback(table);
      tx.oncomplete = () => resolve(result?.());
      tx.onabort = () => reject(tx.error);
    };
  });
}

export function clearLibrary() {
  return change((table) => {
    table.clear();
  });
}

// One transaction serializes writes between tabs. Trim before saving new photos.
export function updateLibrary(incoming = []) {
  return change((table) => {
    const read = table.getAll();
    let visible = [];
    read.onsuccess = () => {
      const old = new Map(read.result.map((row) => [row.id, row]));
      const fresh = incoming.map((item) => {
        const prev = old.get(item.id);
        const same = prev && item.image === prev.image;
        return {
          ...item,
          photo: same ? prev.photo : undefined,
          rating: item.rating === undefined && prev ? prev.rating : item.rating,
          count: item.count === undefined && prev ? prev.count : item.count,
        };
      });
      const ids = new Set(fresh.map((row) => row.id));
      visible = retained([...fresh, ...read.result.filter((row) => !ids.has(row.id))], Date.now());
      const keep = new Set(visible.map((row) => row.id));
      for (const key of old.keys()) if (!keep.has(key)) table.delete(key);
      for (const item of fresh) if (keep.has(item.id)) table.put(item);
    };
    return () => visible;
  });
}

export function putThumbnail(id, image, photo) {
  return change((table) => {
    const read = table.get(id);
    read.onsuccess = () => {
      const item = read.result;
      if (item && item.image === image && !item.photo) table.put({ ...item, photo });
    };
  });
}
