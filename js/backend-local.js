// Base de datos local (vista previa): todo vive en este navegador. Misma interfaz que la de Firebase.
export function createLocalBackend({ storageKey = 'lamorita-vista-previa-v3', user } = {}) {
  const cols = {};
  const listeners = [];
  const col = n => (cols[n] ||= new Map());
  const copy = o => JSON.parse(JSON.stringify(o));
  let saveT = null;

  function load() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return false;
      for (const [k, arr] of Object.entries(JSON.parse(raw))) cols[k] = new Map(arr);
      return true;
    } catch { return false; }
  }
  function persist() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      try { localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(Object.entries(cols).map(([k, m]) => [k, [...m]])))); } catch { /* sin espacio o sin permiso */ }
    }, 250);
  }
  const snapshot = l => {
    let docs = [...col(l.col)].map(([id, d]) => ({ ...copy(d), id }));
    if (l.where) { const [f, , v] = l.where; docs = docs.filter(d => d[f] === v); }
    return docs;
  };
  const emit = name => listeners.filter(l => l.col === name).forEach(l => l.cb(snapshot(l), { pending: 0 }));

  return {
    mode: 'demo',
    tieneDatos: load,
    onAuth(cb) { setTimeout(() => cb(user), 0); return () => {}; },
    async signIn() {},
    async signOut() {},
    listen(name, opts = {}, cb) {
      const l = { col: name, where: opts.where, cb };
      listeners.push(l);
      setTimeout(() => cb(snapshot(l), { pending: 0 }), 0);
      return () => { const i = listeners.indexOf(l); if (i >= 0) listeners.splice(i, 1); };
    },
    async get(name, id) { const d = col(name).get(id); return d ? { ...copy(d), id } : null; },
    async set(name, id, data) { col(name).set(id, { ...copy(data), actualizado: Date.now() }); persist(); emit(name); },
    async update(name, id, patch) { col(name).set(id, { ...(col(name).get(id) || {}), ...copy(patch), actualizado: Date.now() }); persist(); emit(name); },
    async merge(name, id, data) { col(name).set(id, { ...(col(name).get(id) || {}), ...copy(data), actualizado: Date.now() }); persist(); emit(name); },
    async remove(name, id) { col(name).delete(id); persist(); emit(name); },
    async batchWrite(ops, onProgress) {
      const tocadas = new Set();
      for (const op of ops) {
        const cur = col(op.col).get(op.id) || {};
        if (op.type === 'delete') col(op.col).delete(op.id);
        else if (op.type === 'inc') col(op.col).set(op.id, { ...cur, [op.field]: Math.round(((+cur[op.field] || 0) + op.n) * 1e6) / 1e6, actualizado: Date.now() });
        else if (op.type === 'merge') {
          const sum = Object.fromEntries(Object.entries(op.inc || {}).map(([k, n]) => [k, Math.round(((+cur[k] || 0) + n) * 1e6) / 1e6]));
          col(op.col).set(op.id, { ...cur, ...copy(op.data || {}), ...sum, actualizado: Date.now() });
        }
        else col(op.col).set(op.id, { ...copy(op.data), actualizado: Date.now() });
        tocadas.add(op.col);
      }
      onProgress?.(ops.length, ops.length);
      persist();
      tocadas.forEach(emit);
    },
    vaciar() {
      try { localStorage.removeItem(storageKey); } catch { /* nada */ }
      Object.keys(cols).forEach(k => cols[k].clear());
      Object.keys(cols).forEach(emit);
    },
  };
}
