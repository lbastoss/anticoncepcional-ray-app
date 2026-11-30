// Camada de dados: Firebase (Auth Google + Firestore) ou modo demo (localStorage).
import { firebaseConfig } from './config.js';
import { DEFAULT_SETTINGS } from './cycle.js';

export const DEMO = !firebaseConfig.apiKey;
const FB = 'https://www.gstatic.com/firebasejs/10.12.2';

let api;

async function firebaseApi() {
  const [{ initializeApp }, auth, fs] = await Promise.all([
    import(`${FB}/firebase-app.js`),
    import(`${FB}/firebase-auth.js`),
    import(`${FB}/firebase-firestore.js`),
  ]);
  const app = initializeApp(firebaseConfig);
  const a = auth.getAuth(app);
  const db = fs.getFirestore(app);
  const provider = new auth.GoogleAuthProvider();
  let uid = null;

  return {
    onAuth(cb) {
      auth.getRedirectResult(a).catch(() => {});
      auth.onAuthStateChanged(a, (u) => { uid = u?.uid ?? null; cb(u ? { uid: u.uid, name: u.displayName } : null); });
    },
    async signIn() {
      try { await auth.signInWithPopup(a, provider); }
      catch (e) {
        if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(e.code)) {
          await auth.signInWithRedirect(a, provider);
        } else if (e.code !== 'auth/popup-closed-by-user') throw e;
      }
    },
    signOut: () => auth.signOut(a),
    async loadSettings() {
      const snap = await fs.getDoc(fs.doc(db, 'users', uid));
      return { ...DEFAULT_SETTINGS, ...(snap.exists() ? snap.data().settings : {}) };
    },
    saveSettings: (settings) =>
      fs.setDoc(fs.doc(db, 'users', uid), { settings }, { merge: true }),
    watchLogs(cb) {
      return fs.onSnapshot(fs.collection(db, 'users', uid, 'days'), (qs) => {
        const logs = {};
        qs.forEach((d) => { logs[d.id] = d.data(); });
        cb(logs);
      });
    },
    setTaken(key, taken) {
      const ref = fs.doc(db, 'users', uid, 'days', key);
      return taken ? fs.setDoc(ref, { at: fs.serverTimestamp() }) : fs.deleteDoc(ref);
    },
    savePushSub: (sub) =>
      fs.setDoc(fs.doc(db, 'users', uid), { pushSubs: fs.arrayUnion(JSON.stringify(sub)) }, { merge: true }),
  };
}

function demoApi() {
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  let listener = () => {};
  let authCb = () => {};
  const user = () => (read('demo.user', false) ? { uid: 'demo', name: 'Raiany' } : null);
  return {
    onAuth(cb) { authCb = cb; cb(user()); },
    async signIn() { write('demo.user', true); authCb(user()); },
    async signOut() { write('demo.user', false); authCb(null); },
    async loadSettings() { return { ...DEFAULT_SETTINGS, ...read('demo.settings', {}) }; },
    async saveSettings(s) { write('demo.settings', s); },
    watchLogs(cb) { listener = cb; cb(read('demo.logs', {})); return () => {}; },
    async setTaken(key, taken) {
      const logs = read('demo.logs', {});
      if (taken) logs[key] = { at: Date.now() }; else delete logs[key];
      write('demo.logs', logs);
      listener({ ...logs });
    },
    async savePushSub() {},
  };
}

export async function getStore() {
  api ??= DEMO ? demoApi() : await firebaseApi();
  return api;
}
