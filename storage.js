/* Salud 2027 — Almacenamiento persistente (localStorage + IndexedDB para fotos) */
window.SALUD_STORAGE = (function () {
  const KEY_PREFIX = 'salud2027_';
  const DB_NAME = 'Salud2027PhotosDB';
  const STORE_NAME = 'photos';

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(KEY_PREFIX + key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(KEY_PREFIX + key, JSON.stringify(value));
    } catch (e) {
      console.error('Error guardando en localStorage:', e);
    }
  }

  // Perfil
  function getProfile() {
    return Object.assign({}, window.SALUD_DATA.DEFAULT_PROFILE, loadJSON('profile', {}));
  }
  function saveProfile(profile) {
    saveJSON('profile', profile);
  }

  // Entrenamientos: mapa { "YYYY-MM-DD": { dayIndex, title, completed, warmupDone, exercises: { [exId]: { name, sets: [{weight, reps, done}] } }, customExercises: [...] } }
  function getWorkouts() {
    return loadJSON('workouts', {});
  }
  function getWorkoutByDate(dateStr) {
    return getWorkouts()[dateStr] || null;
  }
  function saveWorkoutByDate(dateStr, workoutObj) {
    const all = getWorkouts();
    all[dateStr] = workoutObj;
    saveJSON('workouts', all);
  }

  // Obtener último registro previo de un ejercicio para sobrecarga progresiva
  function getLastExerciseLog(exerciseId, beforeDateStr) {
    const all = getWorkouts();
    const dates = Object.keys(all).filter((d) => d < beforeDateStr).sort().reverse();
    for (const d of dates) {
      const w = all[d];
      if (w && w.exercises && w.exercises[exerciseId]) {
        const sets = w.exercises[exerciseId].sets || [];
        const valid = sets.filter((s) => Number(s.weight) > 0 || Number(s.reps) > 0);
        if (valid.length > 0) {
          const maxWeight = Math.max(...valid.map((s) => Number(s.weight) || 0));
          const bestSet = valid.find((s) => Number(s.weight) === maxWeight) || valid[0];
          return { date: d, maxWeight, bestSet, sets: valid };
        }
      }
    }
    return null;
  }

  // Historial completo de un ejercicio para gráfica
  function getExerciseHistory(exerciseId) {
    const all = getWorkouts();
    const dates = Object.keys(all).sort();
    const history = [];
    for (const d of dates) {
      const w = all[d];
      if (w && w.exercises && w.exercises[exerciseId]) {
        const sets = (w.exercises[exerciseId].sets || []).filter((s) => Number(s.weight) > 0 && Number(s.reps) > 0);
        if (sets.length > 0) {
          const maxWeight = Math.max(...sets.map((s) => Number(s.weight)));
          const totalVolume = sets.reduce((acc, s) => acc + Number(s.weight) * Number(s.reps), 0);
          history.push({ date: d, maxWeight, totalVolume, setsCount: sets.length });
        }
      }
    }
    return history;
  }

  // Comidas diarias: mapa { "YYYY-MM-DD": { slots: { desayuno: { optionId, done, custom: null|{name,kcal,p,c,f} } }, creatine: bool, whey: bool, water: number } }
  function getNutritionAll() {
    return loadJSON('nutrition', {});
  }
  function getNutritionByDate(dateStr) {
    const all = getNutritionAll();
    if (all[dateStr]) return all[dateStr];
    const defaultSlots = {};
    window.SALUD_DATA.MEAL_SLOTS.forEach((slot) => {
      defaultSlots[slot.id] = { optionId: slot.options[0].id, done: false, custom: null };
    });
    return { slots: defaultSlots, creatine: false, whey: false, water: 0 };
  }
  function saveNutritionByDate(dateStr, data) {
    const all = getNutritionAll();
    all[dateStr] = data;
    saveJSON('nutrition', all);
  }

  // Peso corporal y medidas: lista ordenada por fecha [{ date, weightLb, waistIn, chestIn, armIn, note }]
  function getBodyLogs() {
    const logs = loadJSON('bodyLogs', null);
    if (logs === null) {
      // Sembrar peso inicial del usuario para que la gráfica arranque en 180 lb
      const today = new Date().toISOString().slice(0, 10);
      const initial = [{ date: today, weightLb: 180, waistIn: '', chestIn: '', armIn: '', note: 'Peso inicial Salud 2027' }];
      saveJSON('bodyLogs', initial);
      return initial;
    }
    return logs.sort((a, b) => a.date.localeCompare(b.date));
  }
  function upsertBodyLog(entry) {
    const logs = getBodyLogs().filter((l) => l.date !== entry.date);
    logs.push(entry);
    logs.sort((a, b) => a.date.localeCompare(b.date));
    saveJSON('bodyLogs', logs);
    // Actualizar peso en perfil con el más reciente
    const latest = logs[logs.length - 1];
    if (latest && latest.weightLb) {
      const prof = getProfile();
      prof.weightLb = Number(latest.weightLb);
      saveProfile(prof);
    }
  }
  function deleteBodyLog(dateStr) {
    const logs = getBodyLogs().filter((l) => l.date !== dateStr);
    saveJSON('bodyLogs', logs);
  }

  // IndexedDB para fotos de progreso
  function openPhotosDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function addPhoto(photoObj) {
    const db = await openPhotosDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(photoObj);
      tx.oncomplete = () => resolve(photoObj);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getPhotos() {
    const db = await openPhotosDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = (req.result || []).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function deletePhoto(id) {
    const db = await openPhotosDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // Comprimir imagen antes de guardar (ahorra espacio y acelera la carga)
  function compressImageFile(file, maxWidth = 900, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxWidth / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // Lista de compra semanal
  function getGroceryList() {
    const saved = loadJSON('groceryList', null);
    if (saved === null) {
      const initial = window.SALUD_DATA.DEFAULT_GROCERY_LIST.map((i) => ({ ...i }));
      saveJSON('groceryList', initial);
      return initial;
    }
    return saved;
  }
  function saveGroceryList(list) {
    saveJSON('groceryList', list);
  }
  function resetGroceryChecks() {
    const list = getGroceryList().map((i) => ({ ...i, done: false }));
    saveGroceryList(list);
    return list;
  }
  function restoreDefaultGroceryList() {
    const fresh = window.SALUD_DATA.DEFAULT_GROCERY_LIST.map((i) => ({ ...i }));
    saveGroceryList(fresh);
    return fresh;
  }

  // Respaldo completo JSON (incluye fotos)
  async function exportAllData() {
    const photos = await getPhotos();
    return {
      app: 'Salud 2027',
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: getProfile(),
      workouts: getWorkouts(),
      nutrition: getNutritionAll(),
      bodyLogs: getBodyLogs(),
      groceryList: getGroceryList(),
      photos
    };
  }

  async function importAllData(payload) {
    if (!payload || payload.app !== 'Salud 2027') {
      throw new Error('Archivo de respaldo no válido.');
    }
    if (payload.profile) saveProfile(payload.profile);
    if (payload.workouts) saveJSON('workouts', payload.workouts);
    if (payload.nutrition) saveJSON('nutrition', payload.nutrition);
    if (payload.bodyLogs) saveJSON('bodyLogs', payload.bodyLogs);
    if (Array.isArray(payload.groceryList)) saveJSON('groceryList', payload.groceryList);
    if (Array.isArray(payload.photos)) {
      for (const photo of payload.photos) {
        await addPhoto(photo);
      }
    }
  }

  return {
    getProfile,
    saveProfile,
    getWorkouts,
    getWorkoutByDate,
    saveWorkoutByDate,
    getLastExerciseLog,
    getExerciseHistory,
    getNutritionAll,
    getNutritionByDate,
    saveNutritionByDate,
    getBodyLogs,
    upsertBodyLog,
    deleteBodyLog,
    getGroceryList,
    saveGroceryList,
    resetGroceryChecks,
    restoreDefaultGroceryList,
    addPhoto,
    getPhotos,
    deletePhoto,
    compressImageFile,
    exportAllData,
    importAllData
  };
})();
