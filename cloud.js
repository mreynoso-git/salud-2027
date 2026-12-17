/* Salud 2027 — Sincronización en la nube con Firebase Auth + Cloud Firestore */
window.SALUD_CLOUD = (function () {
  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyB7C7INJlCNh2sSqD9oHgPWDeVkNj9w_UI",
    authDomain: "salud-2027.firebaseapp.com",
    projectId: "salud-2027",
    storageBucket: "salud-2027.firebasestorage.app",
    messagingSenderId: "505840699183",
    appId: "1:505840699183:web:b780008fd628970c0143da"
  };

  let auth = null;
  let db = null;
  let currentUser = null;
  let unsubUserDoc = null;
  let unsubPhotos = null;
  let pushTimer = null;
  let isApplyingRemote = false;
  let lastSyncedAt = null;
  let status = 'signed-out'; // signed-out | syncing | synced | error | unavailable
  let lastError = '';
  const listeners = new Set();

  function emit() {
    listeners.forEach((fn) => {
      try {
        fn({ status, user: currentUser, lastSyncedAt, lastError });
      } catch (e) {
        console.error(e);
      }
    });
  }

  function setStatus(nextStatus, errMsg = '') {
    status = nextStatus;
    lastError = errMsg;
    emit();
  }

  function initFirebase() {
    if (typeof window.firebase === 'undefined') {
      setStatus('unavailable', 'SDK de Firebase no cargado (modo sin conexión).');
      return false;
    }
    if (!window.firebase.apps.length) {
      window.firebase.initializeApp(FIREBASE_CONFIG);
    }
    auth = window.firebase.auth();
    db = window.firebase.firestore();

    auth.onAuthStateChanged(async (user) => {
      detachListeners();
      currentUser = user ? { uid: user.uid, email: user.email } : null;
      if (!user) {
        setStatus('signed-out');
        return;
      }
      setStatus('syncing');
      try {
        await initialSyncForUser(user.uid);
        attachRealtimeListeners(user.uid);
        lastSyncedAt = new Date().toISOString();
        setStatus('synced');
      } catch (err) {
        console.error('Error en sincronización inicial:', err);
        setStatus('error', err.message || 'Error al sincronizar con la nube');
      }
    });
    return true;
  }

  function detachListeners() {
    if (unsubUserDoc) { unsubUserDoc(); unsubUserDoc = null; }
    if (unsubPhotos) { unsubPhotos(); unsubPhotos = null; }
  }

  function buildUserStatePayload() {
    const S = window.SALUD_STORAGE;
    return {
      profile: S.getProfile(),
      workouts: S.getWorkouts(),
      nutrition: S.getNutritionAll(),
      bodyLogs: S.getBodyLogs(),
      groceryList: S.getGroceryList(),
      updatedAt: new Date().toISOString()
    };
  }

  function sanitizePhotoForCloud(photo) {
    return {
      id: String(photo.id),
      date: String(photo.date || new Date().toISOString().slice(0, 10)),
      pose: String(photo.pose || 'Frente').slice(0, 64),
      weightLb: photo.weightLb !== undefined && photo.weightLb !== '' ? String(photo.weightLb).slice(0, 20) : '',
      note: String(photo.note || '').slice(0, 500),
      dataUrl: String(photo.dataUrl || ''),
      createdAt: String(photo.createdAt || new Date().toISOString())
    };
  }

  async function initialSyncForUser(uid) {
    const S = window.SALUD_STORAGE;
    const userRef = db.collection('users').doc(uid);
    const snap = await userRef.get();

    if (!snap.exists) {
      // Primera vez en la nube: subir los datos locales actuales
      await userRef.set(buildUserStatePayload());
      const localPhotos = await S.getPhotos();
      for (const ph of localPhotos) {
        if (ph.dataUrl && ph.dataUrl.startsWith('data:image/') && ph.dataUrl.length <= 1000000) {
          await userRef.collection('photos').doc(ph.id).set(sanitizePhotoForCloud(ph));
        }
      }
    } else {
      // Ya existen datos en la nube: aplicarlos localmente
      const remoteData = snap.data();
      isApplyingRemote = true;
      try {
        S.applyCloudState(remoteData);
      } finally {
        isApplyingRemote = false;
      }

      // Sincronizar fotos bidireccionalmente (por id)
      const photosSnap = await userRef.collection('photos').get();
      const remotePhotos = [];
      const remoteIds = new Set();
      photosSnap.forEach((doc) => {
        const d = doc.data();
        remoteIds.add(doc.id);
        remotePhotos.push(d);
      });

      const localPhotos = await S.getPhotos();
      const localIds = new Set(localPhotos.map((p) => p.id));

      for (const rph of remotePhotos) {
        if (!localIds.has(rph.id)) {
          await S.addPhotoLocalOnly(rph);
        }
      }
      for (const lph of localPhotos) {
        if (!remoteIds.has(lph.id) && lph.dataUrl && lph.dataUrl.startsWith('data:image/') && lph.dataUrl.length <= 1000000) {
          await userRef.collection('photos').doc(lph.id).set(sanitizePhotoForCloud(lph));
        }
      }
    }

    if (typeof window.SALUD_REFRESH_UI === 'function') {
      window.SALUD_REFRESH_UI();
    }
  }

  function attachRealtimeListeners(uid) {
    const S = window.SALUD_STORAGE;
    const userRef = db.collection('users').doc(uid);

    unsubUserDoc = userRef.onSnapshot((doc) => {
      if (!doc.exists || doc.metadata.hasPendingWrites) return;
      isApplyingRemote = true;
      try {
        S.applyCloudState(doc.data());
        lastSyncedAt = new Date().toISOString();
        setStatus('synced');
        if (typeof window.SALUD_REFRESH_UI === 'function') {
          window.SALUD_REFRESH_UI();
        }
      } finally {
        isApplyingRemote = false;
      }
    }, (err) => {
      console.error('Error listener Firestore:', err);
      setStatus('error', err.message);
    });

    unsubPhotos = userRef.collection('photos').onSnapshot(async (snap) => {
      if (snap.metadata.hasPendingWrites) return;
      const remoteList = [];
      snap.forEach((d) => remoteList.push(d.data()));
      await S.replaceLocalPhotosFromCloud(remoteList);
      if (typeof window.SALUD_REFRESH_UI === 'function') {
        window.SALUD_REFRESH_UI();
      }
    }, (err) => {
      console.error('Error listener fotos:', err);
    });
  }

  function schedulePush() {
    if (!currentUser || !db || isApplyingRemote) return;
    clearTimeout(pushTimer);
    setStatus('syncing');
    pushTimer = setTimeout(async () => {
      try {
        await db.collection('users').doc(currentUser.uid).set(buildUserStatePayload());
        lastSyncedAt = new Date().toISOString();
        setStatus('synced');
      } catch (err) {
        console.error('Error subiendo estado a Firestore:', err);
        setStatus('error', err.message || 'No se pudo guardar en la nube');
      }
    }, 450);
  }

  async function pushPhoto(photoObj) {
    if (!currentUser || !db || isApplyingRemote) return;
    const clean = sanitizePhotoForCloud(photoObj);
    if (!clean.dataUrl.startsWith('data:image/') || clean.dataUrl.length > 1000000) {
      throw new Error('La foto comprimida supera el límite de 1 MB para Firestore.');
    }
    setStatus('syncing');
    try {
      await db.collection('users').doc(currentUser.uid).collection('photos').doc(clean.id).set(clean);
      lastSyncedAt = new Date().toISOString();
      setStatus('synced');
    } catch (err) {
      console.error('Error subiendo foto a Firestore:', err);
      setStatus('error', err.message);
    }
  }

  async function deleteCloudPhoto(photoId) {
    if (!currentUser || !db || isApplyingRemote) return;
    setStatus('syncing');
    try {
      await db.collection('users').doc(currentUser.uid).collection('photos').doc(photoId).delete();
      lastSyncedAt = new Date().toISOString();
      setStatus('synced');
    } catch (err) {
      console.error('Error borrando foto en Firestore:', err);
      setStatus('error', err.message);
    }
  }

  async function signUp(email, password) {
    if (!auth) throw new Error('Firebase no está disponible sin conexión.');
    const cred = await auth.createUserWithEmailAndPassword(email, password);
    return cred.user;
  }

  async function signIn(email, password) {
    if (!auth) throw new Error('Firebase no está disponible sin conexión.');
    const cred = await auth.signInWithEmailAndPassword(email, password);
    return cred.user;
  }

  async function signOut() {
    if (!auth) return;
    detachListeners();
    await auth.signOut();
    currentUser = null;
    setStatus('signed-out');
  }

  async function syncNow() {
    if (!currentUser || !db) return;
    setStatus('syncing');
    try {
      await db.collection('users').doc(currentUser.uid).set(buildUserStatePayload());
      lastSyncedAt = new Date().toISOString();
      setStatus('synced');
    } catch (err) {
      setStatus('error', err.message);
      throw err;
    }
  }

  function friendlyAuthError(err) {
    const code = (err && err.code) || '';
    if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
      return 'Correo o contraseña incorrectos.';
    }
    if (code.includes('email-already-in-use')) {
      return 'Ese correo ya tiene cuenta. Usa "Iniciar sesión".';
    }
    if (code.includes('weak-password')) {
      return 'La contraseña debe tener al menos 6 caracteres.';
    }
    if (code.includes('invalid-email')) {
      return 'Ingresa un correo electrónico válido.';
    }
    return (err && err.message) || 'Error de autenticación.';
  }

  function onStatusChange(fn) {
    listeners.add(fn);
    fn({ status, user: currentUser, lastSyncedAt, lastError });
    return () => listeners.delete(fn);
  }

  document.addEventListener('DOMContentLoaded', () => {
    initFirebase();
  });

  return {
    getUser: () => currentUser,
    getState: () => ({ status, user: currentUser, lastSyncedAt, lastError }),
    signUp,
    signIn,
    signOut,
    schedulePush,
    pushPhoto,
    deleteCloudPhoto,
    syncNow,
    friendlyAuthError,
    onStatusChange
  };
})();
