/* Salud 2027 — Controlador principal de la aplicación */
(function () {
  const DATA = window.SALUD_DATA;
  const STORE = window.SALUD_STORAGE;
  const CHARTS = window.SALUD_CHARTS;

  const state = {
    view: 'today',
    nutritionTab: 'plan',
    activeDate: getTodayStr(),
    selectedExerciseChartId: 'press-inclinado-manc',
    timerRemaining: 0,
    timerInterval: null
  };

  function getTodayStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseDateLocal(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function formatDateShort(dateStr) {
    const dt = parseDateLocal(dateStr);
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return `${dt.getDate()} ${months[dt.getMonth()]}`;
  }

  function shiftDate(dateStr, deltaDays) {
    const dt = parseDateLocal(dateStr);
    dt.setDate(dt.getDate() + deltaDays);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getMondayOfWeek(dateStr) {
    const dt = parseDateLocal(dateStr);
    const day = dt.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    dt.setDate(dt.getDate() + diff);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let toastTimeout = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  const REST_TIMER_KEY = 'salud2027_restTimerEnd';

  function getSavedTimerEnd() {
    try {
      const raw = localStorage.getItem(REST_TIMER_KEY);
      const ts = Number(raw);
      return Number.isFinite(ts) && ts > 0 ? ts : 0;
    } catch {
      return 0;
    }
  }

  function setSavedTimerEnd(ts) {
    try {
      if (ts > 0) localStorage.setItem(REST_TIMER_KEY, String(ts));
      else localStorage.removeItem(REST_TIMER_KEY);
    } catch {}
  }

  function syncRestTimer() {
    const endTs = getSavedTimerEnd();
    if (!endTs) {
      stopRestTimer();
      return;
    }
    const diffMs = endTs - Date.now();
    if (diffMs <= 0) {
      const expiredRecently = Math.abs(diffMs) < 10 * 60 * 1000;
      stopRestTimer();
      if (expiredRecently) {
        showToast('⏱️ ¡Descanso terminado! Siguiente serie.');
      }
      return;
    }
    state.timerRemaining = Math.ceil(diffMs / 1000);
    document.getElementById('restTimerPill').classList.remove('hidden');
    updateTimerDisplay();
  }

  function startRestTimer(seconds) {
    stopRestTimer();
    const endTs = Date.now() + seconds * 1000;
    setSavedTimerEnd(endTs);
    syncRestTimer();
    state.timerInterval = setInterval(syncRestTimer, 250);
  }

  function resumeRestTimerIfActive() {
    const endTs = getSavedTimerEnd();
    if (!endTs) return;
    syncRestTimer();
    if (getSavedTimerEnd() > Date.now() && !state.timerInterval) {
      state.timerInterval = setInterval(syncRestTimer, 250);
    }
  }

  function updateTimerDisplay() {
    const m = Math.floor(state.timerRemaining / 60);
    const s = state.timerRemaining % 60;
    document.getElementById('restTimerDisplay').textContent =
      `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function stopRestTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
    state.timerRemaining = 0;
    setSavedTimerEnd(0);
    const pill = document.getElementById('restTimerPill');
    if (pill) pill.classList.add('hidden');
  }

  function ensureWorkoutState(dateStr) {
    const existing = STORE.getWorkoutByDate(dateStr);
    const dayIndex = parseDateLocal(dateStr).getDay();
    const template = DATA.WEEKLY_ROUTINE[dayIndex];

    if (existing) {
      existing.exercises = existing.exercises || {};
      existing.customExercises = existing.customExercises || [];
      return { workout: existing, template };
    }

    const exercisesMap = {};
    template.exercises.forEach((ex) => {
      const prev = STORE.getLastExerciseLog(ex.id, dateStr);
      const defaultWeight = prev && prev.bestSet ? prev.bestSet.weight : '';
      const setsArr = [];
      for (let i = 0; i < ex.sets; i++) {
        setsArr.push({ weight: defaultWeight, reps: '', done: false });
      }
      exercisesMap[ex.id] = { name: ex.name, sets: setsArr };
    });

    const fresh = {
      dayIndex,
      title: template.title,
      completed: false,
      warmupDone: false,
      exercises: exercisesMap,
      customExercises: []
    };
    return { workout: fresh, template };
  }

  function computeNutritionTotals(dateStr) {
    const log = STORE.getNutritionByDate(dateStr);
    let kcal = 0, p = 0, c = 0, f = 0, doneCount = 0;

    DATA.MEAL_SLOTS.forEach((slot) => {
      const entry = log.slots[slot.id] || { optionId: slot.options[0].id, done: false, custom: null };
      if (entry.done) {
        doneCount += 1;
        if (entry.custom) {
          kcal += Number(entry.custom.kcal) || 0;
          p += Number(entry.custom.p) || 0;
          c += Number(entry.custom.c) || 0;
          f += Number(entry.custom.f) || 0;
        } else {
          const opt = slot.options.find((o) => o.id === entry.optionId) || slot.options[0];
          kcal += opt.kcal;
          p += opt.p;
          c += opt.c;
          f += opt.f;
        }
      }
    });

    if (log.whey) {
      kcal += 120;
      p += 25;
      c += 3;
      f += 1;
    }

    return { kcal, p, c, f, doneCount, totalSlots: DATA.MEAL_SLOTS.length, log };
  }

  const PAGE_TITLES = {
    today: 'Resumen de Hoy',
    workout: 'Rutina y Registro de Pesos',
    nutrition: 'Plan de Alimentación',
    progress: 'Progreso Corporal y Fotos'
  };

  function switchView(viewName) {
    state.view = viewName;
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });
    document.querySelectorAll('.view').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${viewName}`);
    });
    document.getElementById('pageTitle').textContent = PAGE_TITLES[viewName] || 'Salud 2027';
    renderActiveView();
  }

  function renderActiveView() {
    const profile = STORE.getProfile();
    const targets = DATA.calculateTargets(profile);
    const goalLabelEl = document.getElementById('sidebarGoalLabel');
    if (goalLabelEl) goalLabelEl.textContent = `${targets.goalInfo.label} · ${targets.calories} kcal`;

    document.getElementById('activeDateInput').value = state.activeDate;

    if (state.view === 'today') renderTodayView();
    if (state.view === 'workout') renderWorkoutView();
    if (state.view === 'nutrition') renderNutritionView();
    if (state.view === 'progress') renderProgressView();
  }

  // VISTA 1: HOY
  function renderTodayView() {
    const container = document.getElementById('view-today');
    const profile = STORE.getProfile();
    const targets = DATA.calculateTargets(profile);
    const { workout, template } = ensureWorkoutState(state.activeDate);
    const nut = computeNutritionTotals(state.activeDate);
    const bodyLogs = STORE.getBodyLogs();
    const latestWeight = bodyLogs.length ? bodyLogs[bodyLogs.length - 1].weightLb : profile.weightLb;

    let totalSets = 0, doneSets = 0;
    Object.values(workout.exercises || {}).forEach((ex) => {
      (ex.sets || []).forEach((s) => {
        totalSets += 1;
        if (s.done) doneSets += 1;
      });
    });

    const mondayStr = getMondayOfWeek(state.activeDate);
    const allWorkouts = STORE.getWorkouts();
    let weekStripHtml = '';
    for (let i = 0; i < 7; i++) {
      const dStr = shiftDate(mondayStr, i);
      const dIdx = parseDateLocal(dStr).getDay();
      const r = DATA.WEEKLY_ROUTINE[dIdx];
      const wLog = allWorkouts[dStr];
      const isSelected = dStr === state.activeDate;
      let statusIcon = r.type === 'rest' ? '🧘' : '⚪';
      if (wLog && wLog.completed) statusIcon = '✅';
      else if (wLog && Object.values(wLog.exercises || {}).some((e) => (e.sets || []).some((s) => s.done))) statusIcon = '🔥';

      weekStripHtml += `
        <div class="week-day ${isSelected ? 'selected' : ''}" data-pick-date="${dStr}">
          <div class="wd-name">${r.shortName}</div>
          <div class="wd-tag">${r.shortTag}</div>
          <div class="wd-status">${statusIcon}</div>
        </div>
      `;
    }

    const kcalPct = Math.min(100, Math.round((nut.kcal / targets.calories) * 100));
    const pPct = Math.min(100, Math.round((nut.p / targets.protein) * 100));
    const cPct = Math.min(100, Math.round((nut.c / targets.carbs) * 100));
    const fPct = Math.min(100, Math.round((nut.f / targets.fat) * 100));

    container.innerHTML = `
      <div class="stack">
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Tu Semana · ${template.dayName} ${formatDateShort(state.activeDate)}</div>
              <div class="card-sub">Meta activa: <strong>${targets.goalInfo.label}</strong> (${latestWeight} lb actuales)</div>
            </div>
            <span class="badge badge-green">${targets.goalInfo.badge}</span>
          </div>
          <div class="week-strip">${weekStripHtml}</div>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">🏋️ Entrenamiento de Hoy</div>
                <div class="card-sub">${escapeHtml(template.title)}</div>
              </div>
              <span class="badge ${workout.completed ? 'badge-green' : template.type === 'rest' ? 'badge-muted' : 'badge-blue'}">
                ${workout.completed ? 'Completado ✓' : template.duration}
              </span>
            </div>

            ${template.shoulderWarmup ? `
              <div class="alert-banner" style="margin-bottom:12px;">
                <span>🛡️</span>
                <div><strong>Cuidado hombro derecho:</strong> 5 min de rotaciones externas antes de iniciar.</div>
              </div>
            ` : ''}

            ${template.type === 'rest' ? `
              <ul style="padding-left:18px; color:var(--text-muted); font-size:0.88rem; display:flex; flex-direction:column; gap:6px; margin-bottom:14px;">
                ${template.restTips.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
              </ul>
            ` : `
              <div style="margin-bottom:14px;">
                <div style="display:flex; justify-content:space-between; font-size:0.84rem; margin-bottom:6px;">
                  <span style="color:var(--text-muted);">Series registradas hoy</span>
                  <strong>${doneSets} / ${totalSets}</strong>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${totalSets ? Math.round((doneSets / totalSets) * 100) : 0}%"></div>
                </div>
                <div style="margin-top:10px; font-size:0.82rem; color:var(--text-muted);">
                  ${template.exercises.slice(0, 3).map((e) => `• ${escapeHtml(e.name)} (${e.sets}x${e.reps})`).join('<br/>')}
                  ${template.exercises.length > 3 ? `<br/><em>+ ${template.exercises.length - 3} ejercicios más...</em>` : ''}
                </div>
              </div>
            `}

            <button class="btn btn-primary btn-block" id="btnTodayGoWorkout">
              ${template.type === 'rest' ? 'Ver rutina semanal' : workout.completed ? 'Ver o editar registro' : 'Abrir rutina y registrar pesos'}
            </button>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">🍽️ Alimentación de Hoy</div>
                <div class="card-sub">${nut.doneCount} de ${nut.totalSlots} comidas marcadas</div>
              </div>
              <span class="badge badge-amber">${nut.kcal} / ${targets.calories} kcal</span>
            </div>

            <div style="margin-bottom:12px;">
              <div class="progress-track">
                <div class="progress-fill" style="width:${kcalPct}%"></div>
              </div>
            </div>

            <div class="grid-3" style="margin-bottom:14px; gap:10px;">
              <div class="stat-box" style="padding:10px;">
                <div class="stat-label">Proteína</div>
                <div style="font-weight:800; font-size:1rem; margin:2px 0 6px;">${nut.p} / ${targets.protein}g</div>
                <div class="progress-track"><div class="progress-fill blue" style="width:${pPct}%"></div></div>
              </div>
              <div class="stat-box" style="padding:10px;">
                <div class="stat-label">Carbos</div>
                <div style="font-weight:800; font-size:1rem; margin:2px 0 6px;">${nut.c} / ${targets.carbs}g</div>
                <div class="progress-track"><div class="progress-fill amber" style="width:${cPct}%"></div></div>
              </div>
              <div class="stat-box" style="padding:10px;">
                <div class="stat-label">Grasas</div>
                <div style="font-weight:800; font-size:1rem; margin:2px 0 6px;">${nut.f} / ${targets.fat}g</div>
                <div class="progress-track"><div class="progress-fill purple" style="width:${fPct}%"></div></div>
              </div>
            </div>

            <button class="btn btn-secondary btn-block" id="btnTodayGoNutrition">
              Gestionar comidas de hoy
            </button>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">⚡ Suplementos y Hábitos Diarios</div>
              <div class="card-sub">Constancia simple que marca la diferencia en volumen</div>
            </div>
          </div>
          <div class="grid-3">
            <div class="stat-box" style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
              <div>
                <div class="stat-label">Creatina (5 g)</div>
                <div style="font-size:0.86rem; font-weight:700; margin-top:2px;">${nut.log.creatine ? 'Tomada ✓' : 'Pendiente'}</div>
              </div>
              <button class="btn btn-sm ${nut.log.creatine ? 'btn-primary' : 'btn-secondary'}" id="btnToggleCreatineToday">
                ${nut.log.creatine ? 'Lista' : 'Marcar'}
              </button>
            </div>

            <div class="stat-box" style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
              <div>
                <div class="stat-label">Whey Protein (Opcional)</div>
                <div style="font-size:0.86rem; font-weight:700; margin-top:2px;">${nut.log.whey ? '+25g proteína ✓' : 'No usada hoy'}</div>
              </div>
              <button class="btn btn-sm ${nut.log.whey ? 'btn-primary' : 'btn-secondary'}" id="btnToggleWheyToday">
                ${nut.log.whey ? 'Quitar' : '+1 Scoop'}
              </button>
            </div>

            <div class="stat-box" style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
              <div>
                <div class="stat-label">Agua (Meta: 10 vasos)</div>
                <div style="font-size:0.98rem; font-weight:800; margin-top:2px;">💧 ${nut.log.water || 0} vasos</div>
              </div>
              <div style="display:flex; gap:6px;">
                <button class="icon-btn" id="btnWaterMinus">−</button>
                <button class="icon-btn" id="btnWaterPlus">+</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-pick-date]').forEach((el) => {
      el.addEventListener('click', () => {
        state.activeDate = el.dataset.pickDate;
        renderActiveView();
      });
    });

    document.getElementById('btnTodayGoWorkout').addEventListener('click', () => switchView('workout'));
    document.getElementById('btnTodayGoNutrition').addEventListener('click', () => switchView('nutrition'));

    document.getElementById('btnToggleCreatineToday').addEventListener('click', () => {
      const log = STORE.getNutritionByDate(state.activeDate);
      log.creatine = !log.creatine;
      STORE.saveNutritionByDate(state.activeDate, log);
      showToast(log.creatine ? '✅ Creatina 5g registrada' : 'Creatina desmarcada');
      renderTodayView();
    });

    document.getElementById('btnToggleWheyToday').addEventListener('click', () => {
      const log = STORE.getNutritionByDate(state.activeDate);
      log.whey = !log.whey;
      STORE.saveNutritionByDate(state.activeDate, log);
      showToast(log.whey ? '🥤 +1 Scoop Whey sumado (+25g proteína)' : 'Whey quitado');
      renderTodayView();
    });

    document.getElementById('btnWaterPlus').addEventListener('click', () => {
      const log = STORE.getNutritionByDate(state.activeDate);
      log.water = (log.water || 0) + 1;
      STORE.saveNutritionByDate(state.activeDate, log);
      renderTodayView();
    });

    document.getElementById('btnWaterMinus').addEventListener('click', () => {
      const log = STORE.getNutritionByDate(state.activeDate);
      log.water = Math.max(0, (log.water || 0) - 1);
      STORE.saveNutritionByDate(state.activeDate, log);
      renderTodayView();
    });
  }

  // VISTA 2: ENTRENO
  function renderWorkoutView() {
    const container = document.getElementById('view-workout');
    const { workout, template } = ensureWorkoutState(state.activeDate);

    const mondayStr = getMondayOfWeek(state.activeDate);
    let weekButtons = '';
    for (let i = 0; i < 7; i++) {
      const dStr = shiftDate(mondayStr, i);
      const dIdx = parseDateLocal(dStr).getDay();
      const r = DATA.WEEKLY_ROUTINE[dIdx];
      weekButtons += `
        <button class="chip-btn ${dStr === state.activeDate ? 'active' : ''}" data-wdate="${dStr}">
          ${r.shortName} · ${r.shortTag}
        </button>
      `;
    }

    const allExercises = [
      ...template.exercises,
      ...(workout.customExercises || [])
    ];

    let exercisesHtml = '';
    if (allExercises.length === 0) {
      exercisesHtml = `
        <div class="card">
          <div class="card-title">🧘 ${escapeHtml(template.title)}</div>
          <p class="card-sub" style="margin:6px 0 12px;">Hoy no tienes pesas programadas, pero puedes descansar activo o añadir ejercicios si decides entrenar.</p>
          <ul style="padding-left:18px; color:var(--text-muted); font-size:0.9rem; display:flex; flex-direction:column; gap:6px;">
            ${(template.restTips || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
          </ul>
        </div>
      `;
    } else {
      exercisesHtml = allExercises.map((ex) => {
        const logEntry = workout.exercises[ex.id] || {
          name: ex.name,
          sets: Array.from({ length: ex.sets || 3 }, () => ({ weight: '', reps: '', done: false }))
        };
        workout.exercises[ex.id] = logEntry;

        const prev = STORE.getLastExerciseLog(ex.id, state.activeDate);
        const prevText = prev
          ? `Última vez (${formatDateShort(prev.date)}): Prom. ${prev.avgWeight} lb`
          : 'Sin registro previo';

        const rowsHtml = logEntry.sets.map((s, idx) => `
          <tr>
            <td style="font-weight:700; color:var(--text-muted); width:46px;">#${idx + 1}</td>
            <td>
              <input type="number" step="2.5" min="0" placeholder="lb" class="num-input"
                data-ex="${ex.id}" data-set="${idx}" data-field="weight" value="${escapeHtml(s.weight)}" />
            </td>
            <td>
              <input type="number" min="0" placeholder="reps" class="num-input"
                data-ex="${ex.id}" data-set="${idx}" data-field="reps" value="${escapeHtml(s.reps)}" />
            </td>
            <td style="text-align:right;">
              <button class="set-check ${s.done ? 'done' : ''}" data-toggle-set="${ex.id}" data-set-idx="${idx}" data-rest="${ex.rest || 90}" title="Marcar serie">
                ✓
              </button>
            </td>
          </tr>
        `).join('');

        return `
          <div class="exercise-card">
            <div class="exercise-head">
              <div>
                <div class="exercise-name">${escapeHtml(ex.name)}</div>
                <div class="exercise-meta">Meta: <strong>${ex.sets || logEntry.sets.length} × ${escapeHtml(ex.reps || '8-12')}</strong> · ${escapeHtml(ex.note || '')}</div>
              </div>
              <div class="prev-best">${prevText}</div>
            </div>

            <table class="sets-table">
              <thead>
                <tr>
                  <th>Serie</th>
                  <th>Peso (lb)</th>
                  <th>Reps</th>
                  <th style="text-align:right;">Hecha</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>

            <div class="timer-row" style="justify-content:space-between; align-items:center;">
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="chip-btn" data-start-timer="60">⏱️ 60s</button>
                <button class="chip-btn" data-start-timer="90">⏱️ 90s</button>
                <button class="chip-btn" data-start-timer="120">⏱️ 2 min</button>
              </div>
              <div style="display:flex; gap:6px; align-items:center;">
                ${logEntry.sets.length > 1 ? `<button class="btn btn-danger btn-sm" data-remove-set="${ex.id}" title="Borrar última serie">− Serie</button>` : ''}
                <button class="btn btn-ghost btn-sm" data-add-set="${ex.id}">+ Serie</button>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }

    const chartExerciseOptions = [];
    const seenIds = new Set();
    Object.values(DATA.WEEKLY_ROUTINE).forEach((day) => {
      day.exercises.forEach((ex) => {
        if (!seenIds.has(ex.id)) {
          seenIds.add(ex.id);
          chartExerciseOptions.push({ id: ex.id, name: `${day.shortTag}: ${ex.name}` });
        }
      });
    });

    container.innerHTML = `
      <div class="stack">
        <div class="card">
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">${weekButtons}</div>
          <div class="card-header" style="margin-bottom:0;">
            <div>
              <div class="card-title">${escapeHtml(template.dayName)} · ${escapeHtml(template.title)}</div>
              <div class="card-sub">Duración estimada: ${escapeHtml(template.duration)} · Registra tu peso en libras (lb) para subir cargas cada semana.</div>
            </div>
            <button class="btn ${workout.completed ? 'btn-primary' : 'btn-secondary'}" id="btnFinishWorkout">
              ${workout.completed ? '✅ Entreno Completado' : 'Marcar como Completado'}
            </button>
          </div>
        </div>

        ${template.shoulderWarmup ? `
          <div class="alert-banner" style="justify-content:space-between; align-items:center; flex-wrap:wrap;">
            <div>
              <strong>🛡️ Calentamiento obligatorio de hombro derecho (5 min):</strong>
              <ul style="padding-left:18px; margin-top:4px;">
                ${DATA.SHOULDER_WARMUP_ITEMS.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
              </ul>
            </div>
            <button class="btn btn-sm ${workout.warmupDone ? 'btn-primary' : 'btn-secondary'}" id="btnToggleWarmup">
              ${workout.warmupDone ? 'Calentamiento listo ✓' : 'Marcar calentamiento'}
            </button>
          </div>
        ` : ''}

        <div class="stack">${exercisesHtml}</div>

        <div>
          <button class="btn btn-secondary" id="btnAddCustomExercise">+ Agregar ejercicio extra hoy</button>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">📊 Progreso de Cargas por Ejercicio</div>
              <div class="card-sub">Peso promedio levantado (lb) en cada sesión registrada</div>
            </div>
          </div>
          <div class="form-row">
            <select class="select-input" id="selectExerciseChart">
              ${chartExerciseOptions.map((o) => `<option value="${o.id}" ${o.id === state.selectedExerciseChartId ? 'selected' : ''}>${escapeHtml(o.name)}</option>`).join('')}
            </select>
          </div>
          <div class="chart-wrap" id="exerciseProgressChart"></div>
        </div>
      </div>
    `;

    const history = STORE.getExerciseHistory(state.selectedExerciseChartId);
    CHARTS.renderLineChart(
      document.getElementById('exerciseProgressChart'),
      history.map((h) => ({ label: formatDateShort(h.date), value: h.avgWeight })),
      { color: '#38bdf8', unit: 'lb', emptyText: 'Registra peso en tus series de este ejercicio para ver tu promedio de carga.' }
    );

    container.querySelectorAll('[data-wdate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeDate = btn.dataset.wdate;
        renderActiveView();
      });
    });

    const saveCurrentWorkout = () => STORE.saveWorkoutByDate(state.activeDate, workout);

    container.querySelectorAll('.num-input[data-ex]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const exId = inp.dataset.ex;
        const setIdx = Number(inp.dataset.set);
        const field = inp.dataset.field;
        workout.exercises[exId].sets[setIdx][field] = inp.value;
        saveCurrentWorkout();
      });
    });

    container.querySelectorAll('[data-toggle-set]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const exId = btn.dataset.toggleSet;
        const idx = Number(btn.dataset.setIdx);
        const setObj = workout.exercises[exId].sets[idx];
        setObj.done = !setObj.done;
        saveCurrentWorkout();
        if (setObj.done) {
          startRestTimer(Number(btn.dataset.rest) || 90);
        }
        renderWorkoutView();
      });
    });

    container.querySelectorAll('[data-start-timer]').forEach((btn) => {
      btn.addEventListener('click', () => startRestTimer(Number(btn.dataset.startTimer)));
    });

    container.querySelectorAll('[data-add-set]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const exId = btn.dataset.addSet;
        const sets = workout.exercises[exId].sets;
        const last = sets[sets.length - 1] || { weight: '', reps: '' };
        sets.push({ weight: last.weight, reps: '', done: false });
        saveCurrentWorkout();
        renderWorkoutView();
      });
    });

    container.querySelectorAll('[data-remove-set]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const exId = btn.dataset.removeSet;
        const sets = workout.exercises[exId].sets;
        if (sets.length > 1) {
          sets.pop();
          saveCurrentWorkout();
          renderWorkoutView();
        }
      });
    });

    const warmupBtn = document.getElementById('btnToggleWarmup');
    if (warmupBtn) {
      warmupBtn.addEventListener('click', () => {
        workout.warmupDone = !workout.warmupDone;
        saveCurrentWorkout();
        renderWorkoutView();
      });
    }

    document.getElementById('btnFinishWorkout').addEventListener('click', () => {
      workout.completed = !workout.completed;
      saveCurrentWorkout();
      showToast(workout.completed ? '🏆 ¡Entrenamiento completado y guardado!' : 'Entrenamiento marcado como pendiente');
      renderWorkoutView();
    });

    document.getElementById('btnAddCustomExercise').addEventListener('click', () => {
      openModal('Agregar ejercicio extra', `
        <div class="form-row">
          <label>Nombre del ejercicio</label>
          <input type="text" id="customExName" class="text-input" placeholder="Ej. Curl concentrado con mancuerna" />
        </div>
        <div class="grid-2">
          <div class="form-row">
            <label>Series</label>
            <input type="number" id="customExSets" class="text-input" value="3" min="1" max="10" />
          </div>
          <div class="form-row">
            <label>Reps objetivo</label>
            <input type="text" id="customExReps" class="text-input" value="10-12" />
          </div>
        </div>
        <button class="btn btn-primary btn-block" id="btnSaveCustomEx">Agregar a hoy</button>
      `);
      document.getElementById('btnSaveCustomEx').addEventListener('click', () => {
        const name = document.getElementById('customExName').value.trim();
        if (!name) return showToast('Escribe el nombre del ejercicio');
        const setsCount = Math.max(1, Number(document.getElementById('customExSets').value) || 3);
        const reps = document.getElementById('customExReps').value.trim() || '10-12';
        const id = 'custom-' + Date.now();
        workout.customExercises.push({ id, name, sets: setsCount, reps, rest: 60, note: 'Ejercicio extra' });
        workout.exercises[id] = {
          name,
          sets: Array.from({ length: setsCount }, () => ({ weight: '', reps: '', done: false }))
        };
        saveCurrentWorkout();
        closeModal();
        showToast('Ejercicio agregado');
        renderWorkoutView();
      });
    });

    document.getElementById('selectExerciseChart').addEventListener('change', (e) => {
      state.selectedExerciseChartId = e.target.value;
      renderWorkoutView();
    });
  }

  // VISTA 3: COMIDAS + LISTA DE COMPRA
  function renderNutritionView() {
    const container = document.getElementById('view-nutrition');

    const subTabsHtml = `
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn ${state.nutritionTab === 'plan' ? 'btn-primary' : 'btn-secondary'}" id="btnSubTabPlan">
          🍽️ Plan Diario
        </button>
        <button class="btn ${state.nutritionTab === 'grocery' ? 'btn-primary' : 'btn-secondary'}" id="btnSubTabGrocery">
          🛒 Lista de Compra
        </button>
      </div>
    `;

    if (state.nutritionTab === 'grocery') {
      renderGrocerySubView(container, subTabsHtml);
      return;
    }

    const profile = STORE.getProfile();
    const targets = DATA.calculateTargets(profile);
    const nut = computeNutritionTotals(state.activeDate);
    const log = nut.log;

    const kcalPct = Math.min(100, Math.round((nut.kcal / targets.calories) * 100));
    const pPct = Math.min(100, Math.round((nut.p / targets.protein) * 100));
    const cPct = Math.min(100, Math.round((nut.c / targets.carbs) * 100));
    const fPct = Math.min(100, Math.round((nut.f / targets.fat) * 100));

    const mealsHtml = DATA.MEAL_SLOTS.map((slot) => {
      const entry = log.slots[slot.id] || { optionId: slot.options[0].id, done: false, custom: null };
      const selectedOpt = slot.options.find((o) => o.id === entry.optionId) || slot.options[0];
      const activeMeal = entry.custom
        ? { name: entry.custom.name, desc: 'Comida personalizada registrada por ti.', kcal: entry.custom.kcal, p: entry.custom.p, c: entry.custom.c, f: entry.custom.f }
        : selectedOpt;

      return `
        <div class="meal-card ${entry.done ? 'completed' : ''}">
          <div class="card-header" style="margin-bottom:6px;">
            <div>
              <div class="card-title">${slot.icon} ${slot.label} <span style="font-weight:500; color:var(--text-dim); font-size:0.82rem;">· ${slot.timeHint}</span></div>
              <div style="font-weight:700; margin-top:4px; color:var(--text);">${escapeHtml(activeMeal.name)}</div>
            </div>
            <button class="btn btn-sm ${entry.done ? 'btn-primary' : 'btn-secondary'}" data-toggle-meal="${slot.id}">
              ${entry.done ? '✓ Hecha' : 'Marcar'}
            </button>
          </div>
          <div class="meal-desc">${escapeHtml(activeMeal.desc)}</div>
          <div class="meal-macros">
            <span class="badge badge-green">${activeMeal.kcal} kcal</span>
            <span class="badge badge-blue">P: ${activeMeal.p}g</span>
            <span class="badge badge-amber">C: ${activeMeal.c}g</span>
            <span class="badge badge-purple">G: ${activeMeal.f}g</span>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">
            <button class="chip-btn" data-swap-meal="${slot.id}">🔄 Cambiar opción</button>
            <button class="chip-btn" data-custom-meal="${slot.id}">✏️ Comida personalizada</button>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="stack">
        ${subTabsHtml}
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">🎯 Meta Diaria: ${targets.goalInfo.label}</div>
              <div class="card-sub">${escapeHtml(targets.goalInfo.tip)}</div>
            </div>
            <span class="badge badge-green">${nut.kcal} / ${targets.calories} kcal</span>
          </div>

          <div class="progress-track" style="height:12px; margin-bottom:14px;">
            <div class="progress-fill" style="width:${kcalPct}%"></div>
          </div>

          <div class="grid-3">
            <div class="stat-box">
              <div class="stat-label">Proteína</div>
              <div class="stat-val" style="color:var(--blue);">${nut.p}g <span style="font-size:0.85rem; color:var(--text-muted);">/ ${targets.protein}g</span></div>
              <div class="progress-track" style="margin-top:8px;"><div class="progress-fill blue" style="width:${pPct}%"></div></div>
            </div>
            <div class="stat-box">
              <div class="stat-label">Carbohidratos</div>
              <div class="stat-val" style="color:#fbbf24;">${nut.c}g <span style="font-size:0.85rem; color:var(--text-muted);">/ ${targets.carbs}g</span></div>
              <div class="progress-track" style="margin-top:8px;"><div class="progress-fill amber" style="width:${cPct}%"></div></div>
            </div>
            <div class="stat-box">
              <div class="stat-label">Grasas</div>
              <div class="stat-val" style="color:var(--purple);">${nut.f}g <span style="font-size:0.85rem; color:var(--text-muted);">/ ${targets.fat}g</span></div>
              <div class="progress-track" style="margin-top:8px;"><div class="progress-fill purple" style="width:${fPct}%"></div></div>
            </div>
          </div>
        </div>

        <div class="grid-2">${mealsHtml}</div>

        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">💊 Suplementación e Hidratación</div>
              <div class="card-sub">Creatina diaria fija · Whey solo si necesitas reforzar proteína</div>
            </div>
          </div>
          <div class="grid-3">
            <button class="btn ${log.creatine ? 'btn-primary' : 'btn-secondary'}" id="btnNutCreatine">
              ${log.creatine ? '✅ Creatina 5g tomada' : 'Marcar Creatina (5g)'}
            </button>
            <button class="btn ${log.whey ? 'btn-primary' : 'btn-secondary'}" id="btnNutWhey">
              ${log.whey ? '✅ +1 Scoop Whey (+25g P)' : 'Agregar Whey opcional (+25g P)'}
            </button>
            <div style="display:flex; align-items:center; justify-content:space-between; background:var(--bg-elev); border:1px solid var(--border); border-radius:10px; padding:6px 12px;">
              <span style="font-weight:700;">💧 ${log.water || 0} / 10 vasos</span>
              <div style="display:flex; gap:6px;">
                <button class="icon-btn" id="btnNutWaterM">−</button>
                <button class="icon-btn" id="btnNutWaterP">+</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btnSubTabPlan').addEventListener('click', () => {
      state.nutritionTab = 'plan';
      renderNutritionView();
    });
    document.getElementById('btnSubTabGrocery').addEventListener('click', () => {
      state.nutritionTab = 'grocery';
      renderNutritionView();
    });

    container.querySelectorAll('[data-toggle-meal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slotId = btn.dataset.toggleMeal;
        log.slots[slotId].done = !log.slots[slotId].done;
        STORE.saveNutritionByDate(state.activeDate, log);
        renderNutritionView();
      });
    });

    container.querySelectorAll('[data-swap-meal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slotId = btn.dataset.swapMeal;
        const slot = DATA.MEAL_SLOTS.find((s) => s.id === slotId);
        const optionsHtml = slot.options.map((opt) => `
          <div class="meal-card" style="margin-bottom:10px; cursor:pointer;" data-pick-opt="${opt.id}">
            <div style="font-weight:700;">${escapeHtml(opt.name)}</div>
            <div class="meal-desc">${escapeHtml(opt.desc)}</div>
            <div class="meal-macros" style="margin-bottom:0;">
              <span class="badge badge-green">${opt.kcal} kcal</span>
              <span class="badge badge-blue">P: ${opt.p}g</span>
              <span class="badge badge-amber">C: ${opt.c}g</span>
              <span class="badge badge-purple">G: ${opt.f}g</span>
            </div>
          </div>
        `).join('');

        openModal(`Opciones para ${slot.label}`, optionsHtml);
        document.querySelectorAll('[data-pick-opt]').forEach((card) => {
          card.addEventListener('click', () => {
            log.slots[slotId].optionId = card.dataset.pickOpt;
            log.slots[slotId].custom = null;
            STORE.saveNutritionByDate(state.activeDate, log);
            closeModal();
            showToast(`${slot.label} actualizado`);
            renderNutritionView();
          });
        });
      });
    });

    container.querySelectorAll('[data-custom-meal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slotId = btn.dataset.customMeal;
        const slot = DATA.MEAL_SLOTS.find((s) => s.id === slotId);
        const existing = log.slots[slotId].custom || { name: '', kcal: 700, p: 40, c: 85, f: 20 };

        openModal(`Registrar ${slot.label} personalizado`, `
          <div class="form-row">
            <label>¿Qué comiste?</label>
            <input type="text" id="cmName" class="text-input" value="${escapeHtml(existing.name)}" placeholder="Ej. Pollo guisado con arroz y habichuelas" />
          </div>
          <div class="grid-2">
            <div class="form-row"><label>Calorías (kcal)</label><input type="number" id="cmKcal" class="text-input" value="${existing.kcal}" /></div>
            <div class="form-row"><label>Proteína (g)</label><input type="number" id="cmP" class="text-input" value="${existing.p}" /></div>
            <div class="form-row"><label>Carbos (g)</label><input type="number" id="cmC" class="text-input" value="${existing.c}" /></div>
            <div class="form-row"><label>Grasas (g)</label><input type="number" id="cmF" class="text-input" value="${existing.f}" /></div>
          </div>
          <button class="btn btn-primary btn-block" id="btnSaveCustomMeal">Guardar comida</button>
        `);

        document.getElementById('btnSaveCustomMeal').addEventListener('click', () => {
          const name = document.getElementById('cmName').value.trim();
          if (!name) return showToast('Escribe qué comiste');
          log.slots[slotId].custom = {
            name,
            kcal: Number(document.getElementById('cmKcal').value) || 0,
            p: Number(document.getElementById('cmP').value) || 0,
            c: Number(document.getElementById('cmC').value) || 0,
            f: Number(document.getElementById('cmF').value) || 0
          };
          log.slots[slotId].done = true;
          STORE.saveNutritionByDate(state.activeDate, log);
          closeModal();
          showToast('Comida personalizada guardada');
          renderNutritionView();
        });
      });
    });

    document.getElementById('btnNutCreatine').addEventListener('click', () => {
      log.creatine = !log.creatine;
      STORE.saveNutritionByDate(state.activeDate, log);
      renderNutritionView();
    });
    document.getElementById('btnNutWhey').addEventListener('click', () => {
      log.whey = !log.whey;
      STORE.saveNutritionByDate(state.activeDate, log);
      renderNutritionView();
    });
    document.getElementById('btnNutWaterP').addEventListener('click', () => {
      log.water = (log.water || 0) + 1;
      STORE.saveNutritionByDate(state.activeDate, log);
      renderNutritionView();
    });
    document.getElementById('btnNutWaterM').addEventListener('click', () => {
      log.water = Math.max(0, (log.water || 0) - 1);
      STORE.saveNutritionByDate(state.activeDate, log);
      renderNutritionView();
    });
  }

  function renderGrocerySubView(container, subTabsHtml) {
    const list = STORE.getGroceryList();
    const total = list.length;
    const doneCount = list.filter((i) => i.done).length;
    const pct = total ? Math.round((doneCount / total) * 100) : 0;

    const categoriesHtml = DATA.GROCERY_CATEGORIES.map((cat) => {
      const items = list.filter((i) => i.cat === cat.id);
      if (items.length === 0) return '';
      const rows = items.map((item) => `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 0; border-bottom:1px solid var(--border);">
          <div style="display:flex; align-items:center; gap:10px; flex:1; cursor:pointer;" data-toggle-grocery="${item.id}">
            <button class="set-check ${item.done ? 'done' : ''}" type="button" style="flex-shrink:0;">✓</button>
            <div style="${item.done ? 'text-decoration:line-through; opacity:0.55;' : ''}">
              <div style="font-weight:700; font-size:0.92rem;">${escapeHtml(item.name)}</div>
              ${item.qty ? `<div style="font-size:0.8rem; color:var(--text-muted);">${escapeHtml(item.qty)}</div>` : ''}
            </div>
          </div>
          <button class="chip-btn" data-del-grocery="${item.id}" title="Eliminar" style="padding:4px 8px;">✕</button>
        </div>
      `).join('');

      return `
        <div class="card">
          <div class="card-title" style="margin-bottom:6px;">${cat.label}</div>
          <div>${rows}</div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="stack">
        ${subTabsHtml}

        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">🛒 Lista de Compra Semanal (Volumen Limpio)</div>
              <div class="card-sub">${doneCount} de ${total} artículos en el carrito</div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" id="btnAddGrocery">+ Agregar</button>
              <button class="btn btn-secondary btn-sm" id="btnResetGrocery">🔄 Reiniciar semana</button>
            </div>
          </div>
          <div class="progress-track" style="height:10px;">
            <div class="progress-fill" style="width:${pct}%"></div>
          </div>
        </div>

        <div class="grid-2">${categoriesHtml}</div>
      </div>
    `;

    document.getElementById('btnSubTabPlan').addEventListener('click', () => {
      state.nutritionTab = 'plan';
      renderNutritionView();
    });
    document.getElementById('btnSubTabGrocery').addEventListener('click', () => {
      state.nutritionTab = 'grocery';
      renderNutritionView();
    });

    container.querySelectorAll('[data-toggle-grocery]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.dataset.toggleGrocery;
        const next = STORE.getGroceryList().map((i) => (i.id === id ? { ...i, done: !i.done } : i));
        STORE.saveGroceryList(next);
        renderNutritionView();
      });
    });

    container.querySelectorAll('[data-del-grocery]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.delGrocery;
        const next = STORE.getGroceryList().filter((i) => i.id !== id);
        STORE.saveGroceryList(next);
        showToast('Artículo eliminado');
        renderNutritionView();
      });
    });

    document.getElementById('btnResetGrocery').addEventListener('click', () => {
      STORE.resetGroceryChecks();
      showToast('🔄 Lista reiniciada para esta semana');
      renderNutritionView();
    });

    document.getElementById('btnAddGrocery').addEventListener('click', () => {
      openModal('Agregar a la Lista de Compra', `
        <div class="form-row">
          <label>Artículo</label>
          <input type="text" id="gAddName" class="text-input" placeholder="Ej. Queso cottage o almendras" />
        </div>
        <div class="form-row">
          <label>Cantidad (opcional)</label>
          <input type="text" id="gAddQty" class="text-input" placeholder="Ej. 1 paquete" />
        </div>
        <div class="form-row">
          <label>Categoría</label>
          <select id="gAddCat" class="select-input">
            ${DATA.GROCERY_CATEGORIES.map((c) => `<option value="${c.id}">${c.label}</option>`).join('')}
          </select>
        </div>
        <button class="btn btn-primary btn-block" id="btnSaveGroceryItem">Agregar a la lista</button>
      `);
      document.getElementById('btnSaveGroceryItem').addEventListener('click', () => {
        const name = document.getElementById('gAddName').value.trim();
        if (!name) return showToast('Escribe el nombre del artículo');
        const next = STORE.getGroceryList();
        next.push({
          id: 'g-' + Date.now(),
          cat: document.getElementById('gAddCat').value,
          name,
          qty: document.getElementById('gAddQty').value.trim(),
          done: false
        });
        STORE.saveGroceryList(next);
        closeModal();
        showToast('🛒 Artículo agregado');
        renderNutritionView();
      });
    });
  }

  // VISTA 4: PROGRESO CORPORAL Y GALERÍA DE FOTOS
  async function renderProgressView() {
    const container = document.getElementById('view-progress');
    const bodyLogs = STORE.getBodyLogs();
    const photos = await STORE.getPhotos();
    const latest = bodyLogs[bodyLogs.length - 1] || { weightLb: 180 };
    const first = bodyLogs[0] || { weightLb: 180 };
    const deltaLb = (Number(latest.weightLb) - Number(first.weightLb)).toFixed(1);

    const existingToday = bodyLogs.find((l) => l.date === state.activeDate) || {
      weightLb: latest.weightLb, waistIn: '', chestIn: '', armIn: '', note: ''
    };

    const photosHtml = photos.length === 0
      ? `<div class="chart-empty">Aún no has subido fotos de progreso. Sube tu primera foto "Día 1" para comparar tu evolución en 2027.</div>`
      : `<div class="photo-grid">${photos.map((ph) => `
          <div class="photo-card">
            <img src="${ph.dataUrl}" alt="${escapeHtml(ph.pose)}" class="photo-thumb" data-view-photo="${ph.id}" />
            <div class="photo-info">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <strong>${formatDateShort(ph.date)}</strong>
                <span class="badge badge-muted">${escapeHtml(ph.pose)}</span>
              </div>
              <div style="color:var(--text-muted); margin-top:4px;">
                ${ph.weightLb ? `${ph.weightLb} lb` : ''} ${ph.note ? `· ${escapeHtml(ph.note)}` : ''}
              </div>
              <button class="btn btn-danger btn-sm btn-block" style="margin-top:8px;" data-del-photo="${ph.id}">Eliminar</button>
            </div>
          </div>
        `).join('')}</div>`;

    container.innerHTML = `
      <div class="stack">
        <div class="grid-3">
          <div class="stat-box">
            <div class="stat-label">Peso Actual</div>
            <div class="stat-val">${latest.weightLb} lb</div>
            <div class="stat-sub">Inicio: ${first.weightLb} lb</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Cambio Total</div>
            <div class="stat-val" style="color:${Number(deltaLb) >= 0 ? 'var(--primary-bright)' : 'var(--blue)'};">
              ${Number(deltaLb) >= 0 ? '+' : ''}${deltaLb} lb
            </div>
            <div class="stat-sub">Ritmo ideal volumen: +0.5 lb/sem</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Fotos de Progreso</div>
            <div class="stat-val">${photos.length}</div>
            <div class="stat-sub">Guardadas en tu dispositivo</div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">⚖️ Registrar Peso y Medidas (${formatDateShort(state.activeDate)})</div>
                <div class="card-sub">Pésate en ayunas 1 o 2 veces por semana</div>
              </div>
            </div>
            <div class="grid-2">
              <div class="form-row">
                <label>Peso (lb) *</label>
                <input type="number" step="0.1" id="inpBodyWeight" class="text-input" value="${escapeHtml(existingToday.weightLb)}" />
              </div>
              <div class="form-row">
                <label>Cintura (pulgadas, opcional)</label>
                <input type="number" step="0.1" id="inpBodyWaist" class="text-input" value="${escapeHtml(existingToday.waistIn)}" placeholder="Ej. 33.5" />
              </div>
              <div class="form-row">
                <label>Pecho (pulgadas, opcional)</label>
                <input type="number" step="0.1" id="inpBodyChest" class="text-input" value="${escapeHtml(existingToday.chestIn)}" placeholder="Ej. 41" />
              </div>
              <div class="form-row">
                <label>Brazo (pulgadas, opcional)</label>
                <input type="number" step="0.1" id="inpBodyArm" class="text-input" value="${escapeHtml(existingToday.armIn)}" placeholder="Ej. 15" />
              </div>
            </div>
            <div class="form-row">
              <label>Nota (opcional)</label>
              <input type="text" id="inpBodyNote" class="text-input" value="${escapeHtml(existingToday.note)}" placeholder="Ej. Buena energía, hombro sin dolor" />
            </div>
            <button class="btn btn-primary btn-block" id="btnSaveBodyLog">Guardar registro</button>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">📈 Evolución de Peso Corporal (lb)</div>
                <div class="card-sub">Tendencia a lo largo del año</div>
              </div>
            </div>
            <div class="chart-wrap" id="bodyWeightChart"></div>
            <div style="margin-top:12px; max-height:140px; overflow-y:auto; font-size:0.82rem;">
              ${[...bodyLogs].reverse().slice(0, 6).map((l) => `
                <div style="display:flex; justify-content:space-between; padding:6px 0; border-bottom:1px solid var(--border);">
                  <span><strong>${formatDateShort(l.date)}</strong> · ${l.weightLb} lb ${l.waistIn ? `· Cintura ${l.waistIn}"` : ''}</span>
                  <button class="chip-btn" data-del-body="${l.date}" style="padding:2px 8px;">✕</button>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">📸 Galería de Fotos de Progreso</div>
              <div class="card-sub">Sube fotos con luz similar cada 2–4 semanas para ver tu transformación</div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              ${photos.length >= 2 ? `<button class="btn btn-secondary btn-sm" id="btnComparePhotos">🔍 Comparar Antes / Después</button>` : ''}
              <button class="btn btn-primary btn-sm" id="btnOpenUploadPhoto">+ Subir Foto</button>
            </div>
          </div>
          ${photosHtml}
        </div>
      </div>
    `;

    CHARTS.renderLineChart(
      document.getElementById('bodyWeightChart'),
      bodyLogs.map((l) => ({ label: formatDateShort(l.date), value: l.weightLb })),
      { color: '#10b981', unit: 'lb', emptyText: 'Registra tu peso para comenzar la gráfica.' }
    );

    document.getElementById('btnSaveBodyLog').addEventListener('click', () => {
      const w = Number(document.getElementById('inpBodyWeight').value);
      if (!w || w < 60) return showToast('Ingresa un peso válido en libras');
      STORE.upsertBodyLog({
        date: state.activeDate,
        weightLb: w,
        waistIn: document.getElementById('inpBodyWaist').value,
        chestIn: document.getElementById('inpBodyChest').value,
        armIn: document.getElementById('inpBodyArm').value,
        note: document.getElementById('inpBodyNote').value.trim()
      });
      showToast('✅ Peso y medidas guardados');
      renderProgressView();
    });

    container.querySelectorAll('[data-del-body]').forEach((btn) => {
      btn.addEventListener('click', () => {
        STORE.deleteBodyLog(btn.dataset.delBody);
        showToast('Registro eliminado');
        renderProgressView();
      });
    });

    document.getElementById('btnOpenUploadPhoto').addEventListener('click', () => {
      openModal('Subir foto de progreso', `
        <div class="form-row">
          <label>Selecciona o toma una foto</label>
          <input type="file" id="photoFileInput" accept="image/*" class="text-input" />
        </div>
        <div class="grid-2">
          <div class="form-row">
            <label>Pose</label>
            <select id="photoPoseInput" class="select-input">
              <option value="Frente">Frente</option>
              <option value="Perfil">Perfil</option>
              <option value="Espalda">Espalda</option>
              <option value="Gym">En el Gym</option>
            </select>
          </div>
          <div class="form-row">
            <label>Peso ese día (lb)</label>
            <input type="number" step="0.1" id="photoWeightInput" class="text-input" value="${latest.weightLb}" />
          </div>
        </div>
        <div class="form-row">
          <label>Nota (opcional)</label>
          <input type="text" id="photoNoteInput" class="text-input" placeholder="Ej. Inicio de volumen 2027" />
        </div>
        <button class="btn btn-primary btn-block" id="btnConfirmUploadPhoto">Guardar foto</button>
      `);

      document.getElementById('btnConfirmUploadPhoto').addEventListener('click', async () => {
        const fileInput = document.getElementById('photoFileInput');
        if (!fileInput.files || !fileInput.files[0]) {
          return showToast('Selecciona una imagen primero');
        }
        try {
          const dataUrl = await STORE.compressImageFile(fileInput.files[0]);
          await STORE.addPhoto({
            id: 'ph-' + Date.now(),
            date: state.activeDate,
            pose: document.getElementById('photoPoseInput').value,
            weightLb: document.getElementById('photoWeightInput').value,
            note: document.getElementById('photoNoteInput').value.trim(),
            dataUrl
          });
          closeModal();
          showToast('📸 Foto guardada en tu galería');
          renderProgressView();
        } catch (err) {
          console.error(err);
          showToast('No se pudo procesar la imagen');
        }
      });
    });

    container.querySelectorAll('[data-view-photo]').forEach((img) => {
      img.addEventListener('click', () => {
        const ph = photos.find((p) => p.id === img.dataset.viewPhoto);
        if (!ph) return;
        openModal(`${formatDateShort(ph.date)} · ${ph.pose}`, `
          <img src="${ph.dataUrl}" style="width:100%; max-height:65vh; object-fit:contain; border-radius:12px; background:#090d12;" />
          <p style="margin-top:10px; color:var(--text-muted); font-size:0.88rem;">
            ${ph.weightLb ? `<strong>${ph.weightLb} lb</strong>` : ''} ${ph.note ? `· ${escapeHtml(ph.note)}` : ''}
          </p>
        `);
      });
    });

    container.querySelectorAll('[data-del-photo]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await STORE.deletePhoto(btn.dataset.delPhoto);
        showToast('Foto eliminada');
        renderProgressView();
      });
    });

    const compareBtn = document.getElementById('btnComparePhotos');
    if (compareBtn) {
      compareBtn.addEventListener('click', () => {
        const opts = photos.map((p) => `<option value="${p.id}">${formatDateShort(p.date)} — ${p.pose} (${p.weightLb || '?'} lb)</option>`).join('');
        openModal('Comparar Antes / Después', `
          <div class="grid-2" style="margin-bottom:12px;">
            <div class="form-row">
              <label>Foto Antes</label>
              <select id="cmpBefore" class="select-input">${opts}</select>
            </div>
            <div class="form-row">
              <label>Foto Después</label>
              <select id="cmpAfter" class="select-input">${opts}</select>
            </div>
          </div>
          <div class="compare-grid">
            <div class="compare-box"><img id="cmpBeforeImg" /></div>
            <div class="compare-box"><img id="cmpAfterImg" /></div>
          </div>
        `);
        const selA = document.getElementById('cmpBefore');
        const selB = document.getElementById('cmpAfter');
        selA.value = photos[photos.length - 1].id;
        selB.value = photos[0].id;
        const updateCmp = () => {
          const pA = photos.find((p) => p.id === selA.value);
          const pB = photos.find((p) => p.id === selB.value);
          document.getElementById('cmpBeforeImg').src = pA ? pA.dataUrl : '';
          document.getElementById('cmpAfterImg').src = pB ? pB.dataUrl : '';
        };
        selA.addEventListener('change', updateCmp);
        selB.addEventListener('change', updateCmp);
        updateCmp();
      });
    }
  }

  // MODAL DE PERFIL, META Y RESPALDO JSON
  function openSettingsModal() {
    const p = STORE.getProfile();
    openModal('Perfil, Meta 2027 y Respaldo', `
      <div class="form-row">
        <label>Meta del año (recalcula tus calorías y macros)</label>
        <select id="setGoal" class="select-input">
          <option value="volumen" ${p.goal === 'volumen' ? 'selected' : ''}>Volumen Limpio (Ganar músculo)</option>
          <option value="recomposicion" ${p.goal === 'recomposicion' ? 'selected' : ''}>Recomposición Corporal</option>
          <option value="definicion" ${p.goal === 'definicion' ? 'selected' : ''}>Definición (Perder grasa)</option>
        </select>
      </div>
      <div class="grid-3">
        <div class="form-row"><label>Edad</label><input type="number" id="setAge" class="text-input" value="${p.age}" /></div>
        <div class="form-row"><label>Estatura (pies)</label><input type="number" id="setFt" class="text-input" value="${p.heightFeet}" /></div>
        <div class="form-row"><label>Pulgadas</label><input type="number" id="setIn" class="text-input" value="${p.heightInches}" /></div>
      </div>
      <div class="form-row">
        <label>Peso actual (lb)</label>
        <input type="number" step="0.1" id="setWeight" class="text-input" value="${p.weightLb}" />
      </div>
      <button class="btn btn-primary btn-block" id="btnSaveProfile" style="margin-bottom:18px;">Guardar perfil y recalcular metas</button>

      <div style="border-top:1px solid var(--border); padding-top:16px;">
        <div class="card-title" style="margin-bottom:6px;">💾 Respaldo de datos y fotos</div>
        <p class="card-sub" style="margin-bottom:12px;">Exporta un archivo JSON para respaldar tu progreso o pasarlo entre tu computadora y tu celular.</p>
        <div class="grid-2">
          <button class="btn btn-secondary" id="btnExportBackup">⬇️ Exportar Respaldo</button>
          <label class="btn btn-secondary" style="cursor:pointer;">
            ⬆️ Importar Respaldo
            <input type="file" id="inpImportBackup" accept="application/json" class="hidden" />
          </label>
        </div>
      </div>
    `);

    document.getElementById('btnSaveProfile').addEventListener('click', () => {
      const updated = {
        ...p,
        goal: document.getElementById('setGoal').value,
        age: Number(document.getElementById('setAge').value) || 42,
        heightFeet: Number(document.getElementById('setFt').value) || 5,
        heightInches: Number(document.getElementById('setIn').value) || 10,
        weightLb: Number(document.getElementById('setWeight').value) || 180
      };
      STORE.saveProfile(updated);
      closeModal();
      showToast('✅ Perfil y metas actualizados');
      renderActiveView();
    });

    document.getElementById('btnExportBackup').addEventListener('click', async () => {
      const data = await STORE.exportAllData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `salud-2027-respaldo-${getTodayStr()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('💾 Respaldo descargado');
    });

    document.getElementById('inpImportBackup').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        await STORE.importAllData(JSON.parse(text));
        closeModal();
        showToast('✅ Respaldo importado con éxito');
        renderActiveView();
      } catch (err) {
        showToast('❌ Archivo de respaldo inválido');
      }
    });
  }

  function openCloudModal() {
    const C = window.SALUD_CLOUD;
    const st = C ? C.getState() : { status: 'unavailable', user: null };

    if (st.user) {
      const syncedLabel = st.lastSyncedAt
        ? new Date(st.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        : 'Ahora';
      openModal('☁️ Sincronización en la Nube', `
        <div class="stat-box" style="margin-bottom:14px;">
          <div class="stat-label">Cuenta conectada</div>
          <div style="font-weight:800; font-size:1rem; margin-top:4px;">${escapeHtml(st.user.email)}</div>
          <div style="font-size:0.82rem; color:var(--primary-bright); margin-top:4px;">
            ${st.status === 'syncing' ? '🔄 Sincronizando...' : st.status === 'error' ? '⚠️ ' + escapeHtml(st.lastError) : '✅ Conectado a Firebase Firestore · Última sync: ' + syncedLabel}
          </div>
        </div>
        <p class="card-sub" style="margin-bottom:14px;">
          Todos tus entrenos, pesos, comidas, lista de compra y fotos se guardan y sincronizan automáticamente entre tu celular y tu PC.
        </p>
        <div class="grid-2">
          <button class="btn btn-primary" id="btnCloudSyncNow">🔄 Sincronizar ahora</button>
          <button class="btn btn-danger" id="btnCloudSignOut">Cerrar sesión</button>
        </div>
      `);

      document.getElementById('btnCloudSyncNow').addEventListener('click', async () => {
        try {
          await C.syncNow();
          showToast('✅ Datos sincronizados con la nube');
          openCloudModal();
        } catch (err) {
          showToast('❌ Error al sincronizar');
        }
      });

      document.getElementById('btnCloudSignOut').addEventListener('click', async () => {
        await C.signOut();
        closeModal();
        showToast('Sesión cerrada (tus datos locales siguen en este dispositivo)');
      });
      return;
    }

    openModal('☁️ Conectar Sincronización en la Nube', `
      <p class="card-sub" style="margin-bottom:14px;">
        Crea una cuenta o inicia sesión con el mismo correo en tu celular y tu PC para sincronizar tus entrenos, comidas, pesos y fotos en tiempo real con Firebase.
      </p>
      <div class="form-row">
        <label>Correo electrónico</label>
        <input type="email" id="cloudEmail" class="text-input" placeholder="tu@correo.com" autocomplete="email" />
      </div>
      <div class="form-row">
        <label>Contraseña (mínimo 6 caracteres)</label>
        <input type="password" id="cloudPass" class="text-input" placeholder="••••••••" autocomplete="current-password" />
      </div>
      <div id="cloudAuthErr" style="color:#fda4af; font-size:0.84rem; margin-bottom:10px;"></div>
      <div class="grid-2">
        <button class="btn btn-primary" id="btnCloudSignIn">Iniciar sesión</button>
        <button class="btn btn-secondary" id="btnCloudSignUp">Crear cuenta nueva</button>
      </div>
    `);

    const handleAuth = async (mode) => {
      const email = document.getElementById('cloudEmail').value.trim();
      const pass = document.getElementById('cloudPass').value;
      const errEl = document.getElementById('cloudAuthErr');
      errEl.textContent = '';
      if (!email || !pass) {
        errEl.textContent = 'Ingresa tu correo y contraseña.';
        return;
      }
      try {
        if (mode === 'signup') {
          await C.signUp(email, pass);
          showToast('✅ Cuenta creada y datos subidos a la nube');
        } else {
          await C.signIn(email, pass);
          showToast('✅ Sesión iniciada y sincronizada');
        }
        closeModal();
      } catch (err) {
        errEl.textContent = C.friendlyAuthError(err);
      }
    };

    document.getElementById('btnCloudSignIn').addEventListener('click', () => handleAuth('signin'));
    document.getElementById('btnCloudSignUp').addEventListener('click', () => handleAuth('signup'));
  }

  function updateCloudPill(st) {
    const btn = document.getElementById('btnCloudStatus');
    if (!btn) return;
    if (st.status === 'synced') {
      btn.textContent = '☁️ Sincronizado';
      btn.classList.add('active');
    } else if (st.status === 'syncing') {
      btn.textContent = '🔄 Guardando...';
      btn.classList.add('active');
    } else if (st.status === 'error') {
      btn.textContent = '⚠️ Error nube';
      btn.classList.remove('active');
    } else {
      btn.textContent = '☁️ Conectar';
      btn.classList.remove('active');
    }
  }

  function openModal(title, bodyHtml) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalBackdrop').classList.remove('hidden');
  }
  function closeModal() {
    document.getElementById('modalBackdrop').classList.add('hidden');
  }

  function init() {
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    document.getElementById('btnPrevDay').addEventListener('click', () => {
      state.activeDate = shiftDate(state.activeDate, -1);
      renderActiveView();
    });
    document.getElementById('btnNextDay').addEventListener('click', () => {
      state.activeDate = shiftDate(state.activeDate, 1);
      renderActiveView();
    });
    document.getElementById('btnGoToday').addEventListener('click', () => {
      state.activeDate = getTodayStr();
      renderActiveView();
    });
    document.getElementById('activeDateInput').addEventListener('change', (e) => {
      if (e.target.value) {
        state.activeDate = e.target.value;
        renderActiveView();
      }
    });

    document.getElementById('btnOpenSettingsDesktop').addEventListener('click', openSettingsModal);
    document.getElementById('btnOpenSettingsMobile').addEventListener('click', openSettingsModal);
    const cloudBtn = document.getElementById('btnCloudStatus');
    if (cloudBtn) cloudBtn.addEventListener('click', openCloudModal);
    document.getElementById('btnCloseModal').addEventListener('click', closeModal);
    document.getElementById('modalBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modalBackdrop') closeModal();
    });
    document.getElementById('btnStopTimer').addEventListener('click', stopRestTimer);

    window.SALUD_REFRESH_UI = renderActiveView;
    if (window.SALUD_CLOUD && typeof window.SALUD_CLOUD.onStatusChange === 'function') {
      window.SALUD_CLOUD.onStatusChange(updateCloudPill);
    }

    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    resumeRestTimerIfActive();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) resumeRestTimerIfActive();
    });
    window.addEventListener('focus', resumeRestTimerIfActive);

    renderActiveView();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
