/* Thin promise wrapper over IndexedDB. Everything stays on this device. */
(function (D) {
  const NAME = 'daybook', VERSION = 1;
  const STORES = ['entries', 'notes', 'snapshots', 'types', 'kv'];
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        STORES.forEach(s => {
          if (!db.objectStoreNames.contains(s)) {
            const st = db.createObjectStore(s, { keyPath: s === 'kv' ? 'key' : 'id' });
            if (s === 'entries') st.createIndex('date', 'date');
          }
        });
      };
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    return dbp;
  }

  function tx(store, mode, fn) {
    return open().then(db => new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      const st = t.objectStore(store);
      let out;
      Promise.resolve(fn(st)).then(v => { out = v; });
      t.oncomplete = () => res(out && out.result !== undefined && out instanceof IDBRequest ? out.result : out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('Transaction aborted'));
    }));
  }

  D.db = {
    STORES,
    all: store => tx(store, 'readonly', st => st.getAll()),
    put: (store, obj) => tx(store, 'readwrite', st => { st.put(obj); }),
    putMany: (store, list) => tx(store, 'readwrite', st => { list.forEach(o => st.put(o)); }),
    del: (store, id) => tx(store, 'readwrite', st => { st.delete(id); }),
    delMany: (store, ids) => tx(store, 'readwrite', st => { ids.forEach(id => st.delete(id)); }),
    clear: store => tx(store, 'readwrite', st => { st.clear(); }),
  };
})(window.D);
