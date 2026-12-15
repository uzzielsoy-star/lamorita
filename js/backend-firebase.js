// Conexión con Firebase: inicio de sesión con Google y Firestore con caché en el teléfono (funciona sin señal).
import {
  initializeApp, getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  onAuthStateChanged, signOut, connectAuthEmulator,
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache,
  collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, getDoc, query, where, writeBatch,
  serverTimestamp, connectFirestoreEmulator, increment,
} from '../vendor/firebase.js';

export function createFirebaseBackend(config, { emulador = null } = {}) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  let db;
  try {
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch {
    db = initializeFirestore(app, { localCache: memoryLocalCache() });
  }
  if (emulador) {
    connectAuthEmulator(auth, `http://${emulador.host}:${emulador.authPort}`, { disableWarnings: true });
    connectFirestoreEmulator(db, emulador.host, emulador.firestorePort);
  }
  getRedirectResult(auth).catch(e => console.warn('redirect', e));
  const conFecha = data => ({ ...data, actualizado: serverTimestamp() });

  return {
    mode: 'firebase',
    auth,
    onAuth(cb) {
      return onAuthStateChanged(auth, u => cb(u ? { email: (u.email || '').toLowerCase(), nombre: u.displayName || '', foto: u.photoURL || '' } : null));
    },
    async signIn() {
      const p = new GoogleAuthProvider();
      p.setCustomParameters({ prompt: 'select_account' });
      try {
        await signInWithPopup(auth, p);
      } catch (e) {
        if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(e.code)) await signInWithRedirect(auth, p);
        else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') throw e;
      }
    },
    signOut: () => signOut(auth),
    listen(name, opts = {}, cb, onErr) {
      const ref = opts.where ? query(collection(db, name), where(...opts.where)) : collection(db, name);
      return onSnapshot(ref, { includeMetadataChanges: true }, snap => {
        let pending = 0;
        const docs = snap.docs.map(d => { if (d.metadata.hasPendingWrites) pending++; return { ...d.data(), id: d.id }; });
        cb(docs, { pending, fromCache: snap.metadata.fromCache });
      }, onErr);
    },
    async get(name, id) {
      const s = await getDoc(doc(db, name, id));
      return s.exists() ? { ...s.data(), id: s.id } : null;
    },
    // Sin "await" en la interfaz: Firestore guarda primero en el teléfono y sube cuando hay señal.
    set: (name, id, data) => setDoc(doc(db, name, id), conFecha(data)),
    update: (name, id, patch) => updateDoc(doc(db, name, id), conFecha(patch)),
    merge: (name, id, data) => setDoc(doc(db, name, id), conFecha(data), { merge: true }),
    remove: (name, id) => deleteDoc(doc(db, name, id)),
    async batchWrite(ops, onProgress) {
      const N = 200;
      for (let i = 0; i < ops.length; i += N) {
        const b = writeBatch(db);
        for (const op of ops.slice(i, i + N)) {
          const ref = doc(db, op.col, op.id);
          if (op.type === 'delete') b.delete(ref);
          else if (op.type === 'inc') b.set(ref, { [op.field]: increment(op.n), actualizado: serverTimestamp() }, { merge: true }); // suma/resta segura aunque dos teléfonos cambien a la vez
          else if (op.type === 'merge') b.set(ref, { ...conFecha(op.data || {}), ...Object.fromEntries(Object.entries(op.inc || {}).map(([k, n]) => [k, increment(n)])) }, { merge: true });
          else b.set(ref, conFecha(op.data));
        }
        await b.commit();
        onProgress?.(Math.min(i + N, ops.length), ops.length);
      }
    },
  };
}
