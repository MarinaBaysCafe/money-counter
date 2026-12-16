import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-analytics.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager, doc, setDoc, deleteDoc, collection, onSnapshot, query, orderBy } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
isSupported().then(ok => ok && getAnalytics(app)).catch(() => {});
const auth = getAuth(app);
let db;
try { db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); }
catch { db = getFirestore(app); }

const draftRef = uid => doc(db, "users", uid, "draft", "current");
const entryRef = (uid, id) => doc(db, "users", uid, "counts", id);

export const cloud = {
  onAuth: cb => onAuthStateChanged(auth, cb),
  async signIn() {
    const p = new GoogleAuthProvider();
    try { await signInWithPopup(auth, p); }
    catch (e) {
      if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") return signInWithRedirect(auth, p);
      throw e;
    }
  },
  signOut: () => signOut(auth),
  watchDraft: (uid, cb) => onSnapshot(draftRef(uid), snap => cb({ exists: snap.exists(), data: snap.data(), pending: snap.metadata.hasPendingWrites }), () => {}),
  saveDraft: (uid, s) => setDoc(draftRef(uid), s),
  watchHistory: (uid, cb) => onSnapshot(query(collection(db, "users", uid, "counts"), orderBy("savedAt", "desc")),
    snap => cb({ entries: snap.docs.map(d => ({ id: d.id, ...d.data() })), fromCache: snap.metadata.fromCache }), () => {}),
  saveEntry: (uid, e) => { const { id, ...rest } = e; return setDoc(entryRef(uid, id), rest); },
  deleteEntry: (uid, id) => deleteDoc(entryRef(uid, id))
};
