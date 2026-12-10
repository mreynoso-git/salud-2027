/* Salud 2027 — Datos personalizados y plan base */
window.SALUD_DATA = (function () {
  const GOAL_META = {
    volumen: {
      id: 'volumen',
      label: 'Volumen Limpio',
      badge: 'Ganar Músculo',
      surplusKcal: 250,
      weeklyRateLb: 0.5,
      tip: 'Superávit controlado (+250 kcal) para construir masa muscular minimizando grasa. Meta: subir ~0.5 lb/semana.'
    },
    recomposicion: {
      id: 'recomposicion',
      label: 'Recomposición Corporal',
      badge: 'Músculo + Definición',
      surplusKcal: 0,
      weeklyRateLb: 0,
      tip: 'Calorías de mantenimiento con proteína alta para ganar fuerza y mejorar composición corporal.'
    },
    definicion: {
      id: 'definicion',
      label: 'Definición',
      badge: 'Perder Grasa',
      surplusKcal: -400,
      weeklyRateLb: -0.8,
      tip: 'Déficit moderado (-400 kcal) manteniendo proteína alta y cargas pesadas para conservar músculo.'
    }
  };

  const DEFAULT_PROFILE = {
    name: 'Atleta 2027',
    age: 42,
    sex: 'M',
    heightFeet: 5,
    heightInches: 10,
    weightLb: 180,
    goal: 'volumen',
    daysPerWeek: 4,
    shoulderNote: 'Hombro derecho: lesión mínima. Calentar manguito rotador 5 min antes de torso; priorizar mancuernas y agarre neutro (codos a ~45°).'
  };

  function calculateTargets(profile) {
    const p = profile || DEFAULT_PROFILE;
    const weightKg = (Number(p.weightLb) || 180) * 0.453592;
    const totalInches = (Number(p.heightFeet) || 5) * 12 + (Number(p.heightInches) || 10);
    const heightCm = totalInches * 2.54;
    const age = Number(p.age) || 42;
    const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (p.sex === 'F' ? -161 : 5);
    const tdee = bmr * 1.55; // 4-5 días de entrenamiento moderado-intenso
    const goalInfo = GOAL_META[p.goal] || GOAL_META.volumen;

    // Redondear a múltiplos de 50 kcal
    const calories = Math.round((tdee + goalInfo.surplusKcal) / 50) * 50;
    const protein = Math.round((Number(p.weightLb) || 180) * 0.95 / 5) * 5; // ~170g para 180 lb
    const fat = Math.round((weightKg * 0.98) / 5) * 5; // ~80g para salud hormonal
    const carbs = Math.max(120, Math.round((calories - protein * 4 - fat * 9) / 4 / 5) * 5);

    return { calories, protein, carbs, fat, goalInfo };
  }

  // 0 = Domingo, 1 = Lunes ... 6 = Sábado
  const WEEKLY_ROUTINE = {
    1: {
      dayIndex: 1,
      dayName: 'Lunes',
      shortName: 'Lun',
      title: 'Torso A — Fuerza e Hipertrofia',
      shortTag: 'Torso A',
      type: 'upper',
      duration: '55 min',
      shoulderWarmup: true,
      exercises: [
        { id: 'press-inclinado-manc', name: 'Press inclinado con mancuernas (30°)', sets: 4, reps: '6-8', rest: 120, note: 'Codos a ~45° para proteger el hombro derecho.' },
        { id: 'remo-pecho-apoyado', name: 'Remo con pecho apoyado (máquina o banco)', sets: 4, reps: '8-10', rest: 90, note: 'Aprieta escápulas 1 seg arriba.' },
        { id: 'jalon-neutro', name: 'Jalón al pecho agarre neutro', sets: 3, reps: '8-10', rest: 90, note: 'Muy amigable para el hombro.' },
        { id: 'press-maquina-o-polea', name: 'Press de pecho en máquina o aperturas en polea', sets: 3, reps: '10-12', rest: 75, note: 'Controla la bajada en 2 segundos.' },
        { id: 'elevaciones-laterales', name: 'Elevaciones laterales (mancuernas o polea)', sets: 3, reps: '12-15', rest: 60, note: 'Eleva en plano escapular (~30° al frente).' },
        { id: 'face-pulls', name: 'Face pulls en polea con cuerda', sets: 3, reps: '15', rest: 60, note: 'Clave para salud del hombro y deltoide posterior.' }
      ]
    },
    2: {
      dayIndex: 2,
      dayName: 'Martes',
      shortName: 'Mar',
      title: 'Pierna A — Enfoque Cuádriceps',
      shortTag: 'Pierna A',
      type: 'lower',
      duration: '55 min',
      shoulderWarmup: false,
      exercises: [
        { id: 'sentadilla-hack-prensa', name: 'Sentadilla Hack, Prensa 45° o Sentadilla libre', sets: 4, reps: '6-8', rest: 120, note: 'Baja controlado y sube explosivo.' },
        { id: 'rdl', name: 'Peso muerto rumano (mancuernas o barra)', sets: 3, reps: '8-10', rest: 105, note: 'Cadera atrás, espalda neutra.' },
        { id: 'bulgaras-zancadas', name: 'Zancadas o Sentadilla búlgara', sets: 3, reps: '10 c/u', rest: 90, note: '10 repeticiones por pierna.' },
        { id: 'extension-cuadriceps', name: 'Extensión de cuádriceps en máquina', sets: 3, reps: '12-15', rest: 60, note: 'Pausa breve arriba.' },
        { id: 'gemelos-pie', name: 'Gemelos de pie o en prensa', sets: 4, reps: '12-15', rest: 60, note: 'Estira bien abajo y sube completo.' },
        { id: 'crunch-polea', name: 'Crunch en polea o elevación de piernas', sets: 3, reps: '12-15', rest: 60, note: 'Exhala al contraer el abdomen.' }
      ]
    },
    3: {
      dayIndex: 3,
      dayName: 'Miércoles',
      shortName: 'Mié',
      title: 'Descanso Activo y Recuperación',
      shortTag: 'Descanso',
      type: 'rest',
      duration: '20-30 min',
      shoulderWarmup: false,
      restTips: [
        'Caminata suave de 20 a 30 minutos para ayudar a la recuperación.',
        '5 minutos de movilidad de hombro y cadera.',
        'Mantén tu ingesta de proteína (170 g) y tus 5 g de creatina: el músculo crece cuando descansas.'
      ],
      exercises: []
    },
    4: {
      dayIndex: 4,
      dayName: 'Jueves',
      shortName: 'Jue',
      title: 'Torso B — Espalda y Hombro Seguro',
      shortTag: 'Torso B',
      type: 'upper',
      duration: '55 min',
      shoulderWarmup: true,
      exercises: [
        { id: 'dominadas-jalon', name: 'Dominadas asistidas o Jalón prono medio', sets: 4, reps: '8-10', rest: 90, note: 'Pecho arriba, lleva codos hacia la cintura.' },
        { id: 'press-hombro-manc', name: 'Press de hombro sentado con mancuernas', sets: 3, reps: '8-10', rest: 90, note: 'Agarre semi-neutro; si molesta, usa inclinación 75°.' },
        { id: 'remo-polea-baja', name: 'Remo en polea baja agarre neutro', sets: 4, reps: '10-12', rest: 90, note: 'Sin balancear la espalda baja.' },
        { id: 'press-plano-manc', name: 'Press plano con mancuernas', sets: 3, reps: '8-10', rest: 90, note: 'Codos a 45° para cuidar el hombro derecho.' },
        { id: 'curl-biceps-z', name: 'Curl de bíceps con barra Z o mancuernas', sets: 3, reps: '10-12', rest: 60, note: 'Codos fijos pegados al costado.' },
        { id: 'triceps-cuerda', name: 'Extensión de tríceps en polea con cuerda', sets: 3, reps: '10-12', rest: 60, note: 'Abre la cuerda al final de cada rep.' }
      ]
    },
    5: {
      dayIndex: 5,
      dayName: 'Viernes',
      shortName: 'Vie',
      title: 'Pierna B — Femoral y Glúteo',
      shortTag: 'Pierna B',
      type: 'lower',
      duration: '55 min',
      shoulderWarmup: false,
      exercises: [
        { id: 'curl-femoral', name: 'Curl femoral sentado o tumbado', sets: 4, reps: '10-12', rest: 75, note: 'Contracción firme en cada repetición.' },
        { id: 'prensa-pies-altos', name: 'Prensa de piernas (pies un poco más altos)', sets: 4, reps: '8-10', rest: 120, note: 'Mayor enfoque en glúteo y femoral.' },
        { id: 'hip-thrust', name: 'Hip Thrust en máquina o barra', sets: 3, reps: '8-10', rest: 105, note: 'Pausa de 1 segundo arriba apretando glúteos.' },
        { id: 'extension-cuadriceps-b', name: 'Extensión de cuádriceps o Sentadilla Goblet', sets: 3, reps: '12', rest: 75, note: 'Bombeo controlado.' },
        { id: 'gemelos-sentado', name: 'Gemelos sentado', sets: 4, reps: '12-15', rest: 60, note: 'Rango completo sin rebotar.' },
        { id: 'plancha-ab', name: 'Plancha abdominal (con o sin disco)', sets: 3, reps: '45-60s', rest: 60, note: 'Glúteos y abdomen firmes.' }
      ]
    },
    6: {
      dayIndex: 6,
      dayName: 'Sábado',
      shortName: 'Sáb',
      title: 'Día 5 Opcional — Brazos, Hombro y Core',
      shortTag: 'Brazos+',
      type: 'optional',
      duration: '45 min',
      shoulderWarmup: true,
      exercises: [
        { id: 'elevaciones-lat-polea', name: 'Elevaciones laterales en polea', sets: 4, reps: '12-15', rest: 60, note: 'Tensión constante en deltoide lateral.' },
        { id: 'pajaros-peckdeck', name: 'Pájaros / Peck Deck inverso', sets: 3, reps: '15', rest: 60, note: 'Refuerza postura y hombro posterior.' },
        { id: 'curl-inclinado', name: 'Curl inclinado con mancuernas', sets: 3, reps: '10-12', rest: 60, note: 'Gran estiramiento del bíceps.' },
        { id: 'triceps-sobre-cabeza', name: 'Extensión de tríceps sobre cabeza en polea', sets: 3, reps: '10-12', rest: 60, note: 'Trabaja cabeza larga del tríceps.' },
        { id: 'curl-martillo', name: 'Curl martillo con mancuernas', sets: 3, reps: '10-12', rest: 60, note: 'Bíceps braquial y antebrazo.' },
        { id: 'trapecio-core', name: 'Encogimientos de trapecio + Core', sets: 3, reps: '12-15', rest: 60, note: 'Sin rotar los hombros, sube recto.' }
      ]
    },
    0: {
      dayIndex: 0,
      dayName: 'Domingo',
      shortName: 'Dom',
      title: 'Descanso Total',
      shortTag: 'Descanso',
      type: 'rest',
      duration: 'Libre',
      shoulderWarmup: false,
      restTips: [
        'Día ideal para pesarte en ayunas y tomarte tu foto de progreso semanal/quincenal.',
        'Prepara tus proteínas y carbohidratos para arrancar el lunes con todo.',
        'No olvides tus 5 g de creatina.'
      ],
      exercises: []
    }
  };

  const SHOULDER_WARMUP_ITEMS = [
    'Rotaciones externas de hombro con banda o polea ligera (2 x 15)',
    'Elevaciones en Y-T sin peso o con mancuernas de 2-5 lb (1 x 12)',
    '2 series de aproximación ligeras en el primer ejercicio de empuje'
  ];

  // Plan de alimentación: 3 comidas + 1 merienda con opciones equivalentes
  const MEAL_SLOTS = [
    {
      id: 'desayuno',
      label: 'Desayuno',
      timeHint: 'Mañana',
      icon: '🍳',
      options: [
        {
          id: 'des-1',
          name: 'Huevos + Avena con guineo y mantequilla de maní',
          desc: '3 huevos enteros + 2 claras, 1 taza de avena cocida, 1 guineo/plátano y 1 cda de mantequilla de maní.',
          kcal: 710, p: 40, c: 90, f: 22
        },
        {
          id: 'des-2',
          name: 'Revuelto con jamón de pavo + Tostadas con aguacate',
          desc: '3 huevos + 3 lonjas de pavo, 2 rebanadas de pan integral, 1/2 aguacate y 1 fruta (manzana o mango).',
          kcal: 690, p: 42, c: 78, f: 24
        },
        {
          id: 'des-3',
          name: 'Panqueques de avena y proteína + Fruta',
          desc: '1 taza de avena molida, 3 huevos (o 1 scoop whey + 1 huevo), guineo y miel ligera.',
          kcal: 720, p: 41, c: 95, f: 18
        }
      ]
    },
    {
      id: 'almuerzo',
      label: 'Almuerzo',
      timeHint: 'Mediodía',
      icon: '🍛',
      options: [
        {
          id: 'alm-1',
          name: 'Pechuga de pollo + Arroz + Aguacate',
          desc: '7 oz (200 g) de pechuga a la plancha, 1.5–2 tazas de arroz cocido, vegetales y 1/2 aguacate.',
          kcal: 860, p: 52, c: 112, f: 22
        },
        {
          id: 'alm-2',
          name: 'Carne magra (res) + Pasta + Ensalada',
          desc: '6.5 oz (185 g) de carne magra molida o bistec, 2 tazas de pasta cocida con salsa tomate y 1 cda aceite de oliva.',
          kcal: 890, p: 50, c: 115, f: 25
        },
        {
          id: 'alm-3',
          name: 'Pescado blanco o salmón + Papas asadas',
          desc: '7 oz de pescado, 350 g de papas/batata al horno, brócoli salteado y 1 cda de aceite de oliva.',
          kcal: 840, p: 48, c: 108, f: 23
        }
      ]
    },
    {
      id: 'merienda',
      label: 'Merienda',
      timeHint: 'Pre o Post Entreno',
      icon: '🥤',
      options: [
        {
          id: 'mer-1',
          name: 'Yogur griego + Granola + Fruta',
          desc: '1.5 tazas de yogur griego alto en proteína, 1/2 taza de granola o avena y 1 guineo/fresas.',
          kcal: 540, p: 34, c: 74, f: 12
        },
        {
          id: 'mer-2',
          name: 'Sándwich de pavo o atún + Fruta',
          desc: '2 panes integrales (o tortilla grande) con 4 oz de pechuga de pavo o 1 lata grande de atún + fruta.',
          kcal: 550, p: 36, c: 72, f: 12
        },
        {
          id: 'mer-3',
          name: 'Batido Whey (opcional) + Avena + Guineo',
          desc: '1 scoop de Whey Protein, leche o agua, 1/2 taza de avena y 1 guineo (ideal si vas con prisa).',
          kcal: 560, p: 36, c: 78, f: 11
        }
      ]
    },
    {
      id: 'cena',
      label: 'Cena',
      timeHint: 'Noche',
      icon: '🍽️',
      options: [
        {
          id: 'cen-1',
          name: 'Pollo o carne + Batata/Yuca + Vegetales',
          desc: '6 oz (170 g) de pollo o res magra, 1.5 tazas de batata, yuca o arroz + ensalada con aceite de oliva.',
          kcal: 760, p: 45, c: 95, f: 21
        },
        {
          id: 'cen-2',
          name: 'Salmón al horno + Arroz + Espárragos/Brócoli',
          desc: '6 oz de salmón, 1.5 tazas de arroz blanco o integral y vegetales al vapor.',
          kcal: 790, p: 44, c: 92, f: 26
        },
        {
          id: 'cen-3',
          name: 'Bowl de huevos, pollo desmenuzado y papas',
          desc: '4 oz de pollo + 2 huevos, 300 g de papa/plátano maduro y vegetales salteados.',
          kcal: 770, p: 46, c: 96, f: 21
        }
      ]
    }
  ];

  const GROCERY_CATEGORIES = [
    { id: 'proteinas', label: '🥩 Proteínas' },
    { id: 'carbos', label: '🍚 Carbohidratos' },
    { id: 'frutas_veg', label: '🥦 Frutas y Vegetales' },
    { id: 'grasas', label: '🥑 Grasas Saludables' },
    { id: 'extras', label: '💊 Suplementos y Extras' }
  ];

  const DEFAULT_GROCERY_LIST = [
    { id: 'g-1', cat: 'proteinas', name: 'Huevos', qty: '2–3 docenas (24–30 u.)', done: false },
    { id: 'g-2', cat: 'proteinas', name: 'Pechuga de pollo', qty: '3–3.5 lb', done: false },
    { id: 'g-3', cat: 'proteinas', name: 'Carne magra de res (molida 90/10 o bistec)', qty: '2 lb', done: false },
    { id: 'g-4', cat: 'proteinas', name: 'Salmón o pescado blanco', qty: '1.5–2 lb (3–4 filetes)', done: false },
    { id: 'g-5', cat: 'proteinas', name: 'Pechuga de pavo en lonjas', qty: '1 paquete (12–16 oz)', done: false },
    { id: 'g-6', cat: 'proteinas', name: 'Atún en agua', qty: '2–3 latas', done: false },
    { id: 'g-7', cat: 'proteinas', name: 'Yogur griego alto en proteína (sin azúcar)', qty: '2 envases (32 oz c/u)', done: false },

    { id: 'g-8', cat: 'carbos', name: 'Avena en hojuelas', qty: '1 envase grande (42 oz)', done: false },
    { id: 'g-9', cat: 'carbos', name: 'Arroz (blanco o integral)', qty: '1 bolsa (3–5 lb)', done: false },
    { id: 'g-10', cat: 'carbos', name: 'Papas, batata o yuca', qty: '3–4 lb combinadas', done: false },
    { id: 'g-11', cat: 'carbos', name: 'Pasta + salsa de tomate', qty: '1 lb + 1 frasco', done: false },
    { id: 'g-12', cat: 'carbos', name: 'Pan integral o tortillas grandes', qty: '1 paquete', done: false },
    { id: 'g-13', cat: 'carbos', name: 'Granola (para la merienda)', qty: '1 bolsa (12–16 oz)', done: false },

    { id: 'g-14', cat: 'frutas_veg', name: 'Guineos / bananas', qty: '10–12 unidades', done: false },
    { id: 'g-15', cat: 'frutas_veg', name: 'Frutas variadas (manzana, fresas, mango)', qty: '5–7 porciones', done: false },
    { id: 'g-16', cat: 'frutas_veg', name: 'Vegetales (brócoli, espárragos, ensalada, tomate)', qty: '2–3 bolsas/bandejas', done: false },

    { id: 'g-17', cat: 'grasas', name: 'Aguacates', qty: '3–4 unidades', done: false },
    { id: 'g-18', cat: 'grasas', name: 'Mantequilla de maní natural', qty: '1 frasco', done: false },
    { id: 'g-19', cat: 'grasas', name: 'Aceite de oliva extra virgen', qty: '1 botella (si falta)', done: false },

    { id: 'g-20', cat: 'extras', name: 'Creatina monohidratada (5 g/día)', qty: 'Revisar reserva', done: false },
    { id: 'g-21', cat: 'extras', name: 'Condimentos (ajo, pimienta, limón, miel opcional)', qty: 'Al gusto', done: false }
  ];

  return {
    GOAL_META,
    DEFAULT_PROFILE,
    WEEKLY_ROUTINE,
    SHOULDER_WARMUP_ITEMS,
    MEAL_SLOTS,
    GROCERY_CATEGORIES,
    DEFAULT_GROCERY_LIST,
    calculateTargets
  };
})();
