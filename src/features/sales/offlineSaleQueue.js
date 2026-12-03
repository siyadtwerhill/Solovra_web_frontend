const DB_NAME = "solvera-pos-recovery";
const STORE = "sales";
const CACHE = "pos-cache";
const DB_VERSION = 2;

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
      if (!db.objectStoreNames.contains(CACHE)) db.createObjectStore(CACHE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact(storeName, mode, action) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const request = action(store);
    tx.oncomplete = () => { db.close(); resolve(request?.result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

export const offlineSaleQueue = {
  list: () => transact(STORE, "readonly", (store) => store.getAll()),
  put: (sale) => transact(STORE, "readwrite", (store) => store.put(sale)),
  remove: (id) => transact(STORE, "readwrite", (store) => store.delete(id)),
  getCache: (id) => transact(CACHE, "readonly", (store) => store.get(id)),
  putCache: (value) => transact(CACHE, "readwrite", (store) => store.put(value)),
  listCache: () => transact(CACHE, "readonly", (store) => store.getAll()),
};
