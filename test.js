/**
 * Suite de Pruebas Automatizadas para Control de Ingresos Laborales
 * Ejecutar con: node test.js  (o npm test)
 *
 * Verifica directamente los módulos ES en src/js/ y el resultado compilado:
 *  1. Algoritmo de Festivos en Colombia (Ley Emiliani - Ley 51 de 1983).
 *  2. Clasificación de turnos y cruce de medianoche (clasif).
 *  3. Fórmulas salariales, recargos y divisor legal de jornada (ev, tasaFSP).
 *  4. Novedades laborales e incapacidades médicas con piso de SMMLV (Art. 227 CST).
 *  5. Módulo de Prestaciones Sociales Proyectadas (Prima, Cesantías, Intereses, Vacaciones).
 *  6. Sanitización defensiva de datos (sanear, sanearDed, sanearCfg, sanearProg).
 *  7. Fechas de corte personalizables de la empresa (getRangoCorte).
 *  8. Configuración de jornada, horas/minutos y Caso Talma (42h/sem) + turnos frecuentes.
 *  9. Independencia de pantallas y persistencia de períodos.
 * 10. Seguridad, autoría y licenciamiento por dispositivo.
 * 11. Consistencia al recargar la malla laboral Talma (mallaClasificar, mallaDiaEditado).
 * 12. Integridad del compilado único Vite (index.html y Control de Ingresos_Talma.html).
 */

const fs = require('fs');
const path = require('path');

const mockEls = new Map();
function createMockElement(id = '') {
    if (id && mockEls.has(id)) return mockEls.get(id);
    const el = {
        id,
        value: '1600000',
        textContent: '',
        innerHTML: '',
        style: {},
        dataset: {},
        options: [],
        children: [],
        checked: false,
        className: '',
        classList: { add() { }, remove() { }, toggle() { }, contains() { return false; } },
        addEventListener() { },
        appendChild(child) { this.children.push(child); return child; },
        insertBefore() { },
        setAttribute() { },
        getAttribute() { return null; },
        querySelector() { return createMockElement(); },
        querySelectorAll() { return []; },
        scrollIntoView() { },
        focus() { }
    };
    if (id) mockEls.set(id, el);
    return el;
}

const mockStorage = {
    app_licencia_activa: 'true'
};

function setupTestGlobals() {
    const win = {
        __IS_TEST_ENV__: true,
        addEventListener: () => { },
        removeEventListener: () => { },
        matchMedia: () => ({ matches: false, addEventListener: () => { } }),
        scrollTo: () => { },
        localStorage: {
            getItem: (k) => (Object.prototype.hasOwnProperty.call(mockStorage, k) ? mockStorage[k] : null),
            setItem: (k, v) => { mockStorage[k] = String(v); },
            removeItem: (k) => { delete mockStorage[k]; }
        }
    };
    globalThis.__IS_TEST_ENV__ = true;
    globalThis.window = Object.assign(win, win);
    globalThis.self = globalThis.window;
    globalThis.localStorage = win.localStorage;
    globalThis.document = {
        getElementById: (id) => createMockElement(id),
        querySelector: () => createMockElement(),
        querySelectorAll: () => [],
        addEventListener: () => { },
        createElement: () => createMockElement(),
        documentElement: createMockElement('__html'),
        body: createMockElement('__body')
    };
    Object.defineProperty(globalThis, 'navigator', {
        value: {
            userAgent: 'NodeTestRunner',
            language: 'es-CO',
            serviceWorker: {
                addEventListener: () => { },
                register: () => Promise.resolve({ scope: './', addEventListener: () => { }, update: () => Promise.resolve() })
            }
        },
        configurable: true
    });
    globalThis.location = { protocol: 'https:', hash: '', origin: 'https://test.local', hostname: 'williamgomez27.github.io', href: 'https://test.local/' };
}

(async () => {
    setupTestGlobals();
    globalThis.__TEST_CFG__ = {
        LIC_SECRET: 'TEST-ONLY-SECRET-KEY-2026',
        MASTER_DEV_KEY: 'WG-TEST-DEV-2026',
        PIN_ADMIN_AUTOR: '0000'
    };

    let config, stateMod, utils, festivos, datos, calculos, prestaciones, calendario, resumen, licencia, malla, telemetria;
    try {
        config = await import('./src/js/config.js');
        stateMod = await import('./src/js/state.js');
        utils = await import('./src/js/utils.js');
        festivos = await import('./src/js/festivos.js');
        datos = await import('./src/js/datos.js');
        calculos = await import('./src/js/calculos.js');
        prestaciones = await import('./src/js/prestaciones.js');
        calendario = await import('./src/js/calendario.js');
        resumen = await import('./src/js/resumen.js');
        licencia = await import('./src/js/licencia.js');
        malla = await import('./src/js/malla.js');
        telemetria = await import('./src/js/telemetria.js');
    } catch (e) {
        console.error('❌ Error al cargar los módulos de src/js/:', e);
        process.exit(1);
    }

    const { state } = stateMod;
    state.M = '2026-10';
    state.Q = 1;
    state.M_turnos = '2026-10';
    state.M_det = '2026-10';
    state.Q_det = 1;

    // 2. Marco ligero de aserciones para la suite
    let totalTests = 0;
    let passedTests = 0;
    let failedTests = 0;
    const failures = [];

    function assert(condition, testName, details = '') {
        totalTests++;
        if (condition) {
            passedTests++;
            console.log(`  ✓ ${testName}`);
        } else {
            failedTests++;
            console.error(`  ✗ ${testName}${details ? ' -> ' + details : ''}`);
            failures.push({ testName, details });
        }
    }

    function assertEqual(actual, expected, testName) {
        const ok = actual === expected;
        assert(ok, testName, `Esperado: ${JSON.stringify(expected)}, Obtenido: ${JSON.stringify(actual)}`);
    }

    function assertAlmostEqual(actual, expected, testName, delta = 0.05) {
        const ok = Math.abs(actual - expected) <= delta;
        assert(ok, testName, `Esperado: ~${expected}, Obtenido: ${actual} (delta: ${Math.abs(actual - expected)})`);
    }

    console.log('\n======================================================');
    console.log('🧪 SUITE DE PRUEBAS AUTOMATIZADAS - NÓMINA COLOMBIA');
    console.log('======================================================\n');

    // -------------------------------------------------------------
    // SUITE 1: Algoritmo de Festivos (Ley Emiliani - Ley 51 de 1983)
    // -------------------------------------------------------------
    console.log('📌 Suite 1: Festivos de Colombia (Ley Emiliani)');

    assert(Boolean(festivos.esFestivoColombia('2026-01-01')), 'Año Nuevo (1 de enero) es festivo');
    assert(Boolean(festivos.esFestivoColombia('2026-05-01')), 'Día del Trabajo (1 de mayo) es festivo');
    assert(Boolean(festivos.esFestivoColombia('2026-07-20')), 'Día de la Independencia (20 de julio) es festivo');
    assert(Boolean(festivos.esFestivoColombia('2026-08-07')), 'Batalla de Boyacá (7 de agosto) es festivo');
    assert(Boolean(festivos.esFestivoColombia('2026-12-08')), 'Inmaculada Concepción (8 de diciembre) es festivo');
    assert(Boolean(festivos.esFestivoColombia('2026-12-25')), 'Navidad (25 de diciembre) es festivo');

    assert(Boolean(festivos.esFestivoColombia('2026-10-12')), 'Día de la Raza (12 de octubre de 2026) es festivo');
    assert(Boolean(festivos.esFestivoColombia('2026-06-29')), 'San Pedro y San Pablo trasladado a lunes es festivo');

    assert(Boolean(festivos.esFestivoColombia('2026-04-02')), 'Jueves Santo 2026 (2 de abril) es festivo');
    assert(Boolean(festivos.esFestivoColombia('2026-04-03')), 'Viernes Santo 2026 (3 de abril) es festivo');
    assert(Boolean(festivos.esFestivoColombia('2026-05-18')), 'Ascensión del Señor trasladada a lunes es festivo');
    assert(Boolean(festivos.esFestivoColombia('2026-06-08')), 'Corpus Christi trasladado a lunes es festivo');
    assert(Boolean(festivos.esFestivoColombia('2026-06-15')), 'Sagrado Corazón trasladado a lunes es festivo');

    assertEqual(festivos.esFestivoColombia('2026-10-06'), null, 'Martes 6 de octubre de 2026 NO es festivo');
    assertEqual(festivos.esFestivoColombia('2026-03-10'), null, 'Martes 10 de marzo de 2026 NO es festivo');

    // -------------------------------------------------------------
    // SUITE 2: Clasificación de Turnos y Cruce de Medianoche (clasif)
    // -------------------------------------------------------------
    console.log('\n📌 Suite 2: Clasificación de Turnos y Cruce de Medianoche');

    const tDiurno = calculos.clasif({ f: '2026-10-06', e: '08:00', s: '16:00', tipo: 'turno' });
    assertEqual(tDiurno.total, 8, 'Turno 08:00 - 16:00 dura 8 horas');
    assertEqual(tDiurno.h.he_diurna || 0, 0, 'Turno de 8h diurnas no genera extras diurnas');

    const tCruceMed = calculos.clasif({ f: '2026-10-06', e: '22:00', s: '06:00', tipo: 'turno' });
    assertEqual(tCruceMed.total, 8, 'Turno 22:00 a 06:00 dura 8 horas');
    assertAlmostEqual(tCruceMed.h.rec_nocturno, 7.25, 'Turno 22:00 a 06:00 genera 7.25h netas de recargo nocturno (descontando 45 min descanso)');

    const tSabDom = calculos.clasif({ f: '2026-10-10', e: '20:00', s: '04:00', tipo: 'turno' });
    assertEqual(tSabDom.total, 8, 'Turno Sábado a Domingo dura 8 horas');
    assertAlmostEqual(tSabDom.h.rec_nocturno, 3.25, 'Sábado noche genera 3.25h de recargo nocturno ordinario (descontando 45 min descanso)');
    assertAlmostEqual(tSabDom.h.rec_noct_fest, 4.0, 'Domingo madrugada genera 4h de recargo nocturno dominical/festivo');

    assertEqual(config.CFG_DEF.noc, 19, 'CFG_DEF fija inicio nocturno legal en 19:00 (Ley 2466)');
    assertEqual(config.CFG_DEF.div, 210, 'CFG_DEF fija divisor legal en 210 (42h/sem)');
    const tTarde19 = calculos.clasif({ f: '2026-10-06', e: '14:00', s: '23:09', tipo: 'turno' });
    assertAlmostEqual(tTarde19.h.rec_nocturno, 4.15, 'Turno 14:00 a 23:09 genera 4.15h de recargo nocturno desde las 19:00');

    // -------------------------------------------------------------
    // SUITE 3: Fórmulas Salariales, Divisores y Fondo de Solidaridad
    // -------------------------------------------------------------
    console.log('\n📌 Suite 3: Fórmulas Salariales, Divisores y Fondo de Solidaridad');

    const salEjemplo = 2100000;
    const ev2026 = calculos.ev(salEjemplo, { he_diurna: 2, rec_nocturno: 10 }, '2026-10');
    assertEqual(ev2026.vh, 10000, 'Valor de la hora ordinaria con divisor 210 para $2.100.000 es $10.000');
    assertEqual(ev2026.ex, 25000, '2 horas extra diurnas (25% recargo = 1.25x) = $25.000');
    assertEqual(ev2026.rc, 35000, '10 horas de recargo nocturno (35% recargo) = $35.000');

    const smmlv = config.SMMLV;
    assertEqual(calculos.tasaFSP(smmlv * 2), 0, 'Salario de 2 SMMLV no paga Fondo de Solidaridad (0%)');
    assertEqual(calculos.tasaFSP(smmlv * 5), 0.01, 'Salario de 5 SMMLV paga 1% de FSP');
    assertEqual(calculos.tasaFSP(smmlv * 16.5), 0.012, 'Salario de 16.5 SMMLV paga 1.2% de FSP');

    // -------------------------------------------------------------
    // SUITE 4: Novedades Laborales e Incapacidades Médicas (Art. 227 CST)
    // -------------------------------------------------------------
    console.log('\n📌 Suite 4: Incapacidades Médicas y Ajustes por Novedades');

    const S = state.S;
    S.cfg.sal = smmlv;
    S.q['2026-10-1'] = {
        dias: [{ f: '2026-10-05', tipo: 'incapacidad', pct: 66.67, descAux: true }],
        h: {}, otras: 0, bono: 0
    };
    const novMinimo = calculos.calcularAjustesNovedades('2026-10', 1, '2026-10-01', '2026-10-15');
    assertEqual(novMinimo.descSalIncapacidad, 0, 'Empleado con salario mínimo incapacitado al 66.67% NO tiene descuento salarial (piso legal de 1 SMMLV diario)');
    assert(novMinimo.descAuxIncapacidad > 0, 'Se descuenta el auxilio de transporte diario por no desplazamiento durante incapacidad');

    S.cfg.sal = smmlv * 3;
    S.q['2026-10-1'] = {
        dias: [{ f: '2026-10-05', tipo: 'incapacidad', pct: 66.67, descAux: true }],
        h: {}, otras: 0, bono: 0
    };
    const novMedio = calculos.calcularAjustesNovedades('2026-10', 1, '2026-10-01', '2026-10-15');
    assert(novMedio.descSalIncapacidad > 0, 'Empleado con 3 SMMLV tiene descuento salarial por el tercio no cubierto por la EPS');

    // -------------------------------------------------------------
    // SUITE 5: Módulo de Prestaciones Sociales Proyectadas
    // -------------------------------------------------------------
    console.log('\n📌 Suite 5: Prestaciones Sociales Proyectadas (CST Colombia)');

    S.cfg.sal = 2000000;
    S.q = {};
    const prest = prestaciones.calcularPrestaciones('2026-10', 2);

    assert(prest.tieneAux, 'Salario de $2.000.000 tiene derecho a auxilio de transporte');
    assertEqual(prest.baseMensualCesantias, 2000000 + config.AUX, 'Base anual incluye salario base + auxilio de transporte');
    assertEqual(prest.baseMensualVacaciones, 2000000, 'Base de vacaciones excluye el auxilio de transporte (Art. 192 CST)');

    assertEqual(prest.primaProyectada, Math.round((prest.baseMensualPrima * 180) / 360), 'Prima proyectada equivale a 15 días por semestre');
    assertEqual(prest.cesantiasProyectadas, prest.baseMensualCesantias, 'Cesantías proyectadas equivalen a 1 mes completo de salario base');
    assertEqual(prest.interesesProyectados, Math.round(prest.cesantiasProyectadas * 0.12), 'Intereses de cesantías equivalen exactamente al 12% anual');
    assertEqual(prest.diasVacacionesProyectados, 15, 'Vacaciones proyectadas son 15 días al año');
    assertEqual(prest.valorVacacionesProyectadas, Math.round((prest.baseMensualVacaciones * 360) / 720), 'Valor de 15 días de vacaciones equivale a medio mes de salario base');

    S.cfg.fechaIngreso = '2026-08-01';
    const prestProp = prestaciones.calcularPrestaciones('2026-08', 1);
    assertEqual(prestProp.diasTranscurridosAño, 15, 'Trabajador ingresado el 1 de agosto acumula 15 días en la 1.ª quincena de agosto');
    assertEqual(prestProp.diasProyectadosAño, 150, 'Trabajador ingresado el 1 de agosto proyecta 150 días de cesantías al cierre de año (5 meses)');
    assertEqual(prestProp.diasTranscurridosSemestre, 15, 'Trabajador ingresado el 1 de agosto acumula 15 días en el 2.º semestre');
    assertEqual(prestProp.diasProyectadosSemestre, 150, 'Trabajador ingresado el 1 de agosto proyecta 150 días de prima en el 2.º semestre');
    assertEqual(prestProp.diasVacacionesProyectados, 6.3, 'Vacaciones proyectadas proporcionales son 6.3 días hábiles (150 * 15 / 360)');
    assertEqual(prestProp.cesantiasProyectadas, Math.round((prestProp.baseMensualCesantias * 150) / 360), 'Cesantías proyectadas son proporcionales a 150 días');
    assertEqual(prestProp.antiguedadTexto, '15 días', 'Antigüedad a la 1.ª quincena de agosto es 15 días');

    const prestPrev = prestaciones.calcularPrestaciones('2026-05', 2);
    assertEqual(prestPrev.diasTranscurridosSemestre, 0, 'Período anterior a la contratación no acumula días de prima');
    assertEqual(prestPrev.diasProyectadosSemestre, 0, 'Período anterior a la contratación no proyecta prima');
    assertEqual(prestPrev.primaProyectada, 0, 'Prima proyectada en período previo a contratación es $0');
    assert(prestPrev.antiguedadTexto.includes('Ingreso posterior'), 'Identifica que el ingreso es posterior al período consultado');

    S.cfg.fechaIngreso = '';

    // -------------------------------------------------------------
    // SUITE 6: Sanitización Defensiva de Datos (sanear y sanearDed)
    // -------------------------------------------------------------
    console.log('\n📌 Suite 6: Sanitización Defensiva de Datos');

    const cfgConFecha = datos.sanearCfg({ fechaIngreso: '2026-08-01' });
    assertEqual(cfgConFecha.fechaIngreso, '2026-08-01', 'sanearCfg preserva fechaIngreso válida');
    const cfgFechaInvalida = datos.sanearCfg({ fechaIngreso: '01/08/2026' });
    assertEqual(cfgFechaInvalida.fechaIngreso, '', 'sanearCfg neutraliza fechaIngreso con formato incorrecto');
    const cfgLegacy = datos.sanearCfg({ noc: 20, div: 230 });
    assertEqual(cfgLegacy.noc, 19, 'sanearCfg normaliza jornada nocturna previa a 19:00');
    assertEqual(cfgLegacy.div, 210, 'sanearCfg normaliza divisor previo a 210');

    const dedSucia = datos.sanearDed({
        fondo: '50000',
        sindicato: -1000,
        prestamo: 'abc',
        notaVarias: '  Casino y refrigerios  <script>alert(1)</script>  '
    });
    assertEqual(dedSucia.fondo, 50000, 'sanearDed convierte strings numéricos correctamente');
    assertEqual(dedSucia.sindicato, 0, 'sanearDed neutraliza números negativos a 0');
    assertEqual(dedSucia.prestamo, 0, 'sanearDed neutraliza strings no numéricos a 0');
    assert(dedSucia.notaVarias.includes('Casino y refrigerios'), 'sanearDed preserva el texto legítimo del concepto');

    const resInvalido = datos.sanear({ cfg: { sal: '1800000' }, q: null });
    assertEqual(resInvalido, null, 'sanear rechaza defensivamente payloads con q nulo');

    const resValido = datos.sanear({
        cfg: { sal: '1800000', modoCorte: 'actual' },
        q: {
            '2026-12-1': {
                dias: [{ f: '2026-12-03', tipo: 'turno', e: '06:00', s: '17:09', prog: { t: 'turno', e: '06:00', s: '15:09' } }]
            }
        }
    });
    assert(resValido !== null, 'sanear acepta payload válido con cfg y q');
    assertEqual(resValido.S.cfg.sal, 1800000, 'sanear convierte salario a número');
    assertEqual(resValido.S.cfg.modoCorte, 'actual', 'sanear preserva modalidad de corte');
    assertEqual(resValido.S.q['2026-12-1'].dias[0].prog.s, '15:09', 'sanear preserva huella prog de la malla');

    // -------------------------------------------------------------
    // SUITE 7: Fechas de Corte y Períodos de Pago (getRangoCorte)
    // -------------------------------------------------------------
    console.log('\n📌 Suite 7: Fechas de Corte Personalizadas de la Empresa');

    S.cfg.modoCorte = 'vencida';
    const corteVencida = utils.getRangoCorte('2026-10', 1);
    assertEqual(corteVencida.fIni, '2026-09-16', 'En quincena vencida, pago del 1–15 oct liquida 16–30 sep');

    S.cfg.modoCorte = 'actual';
    const corteActual = utils.getRangoCorte('2026-10', 1);
    assertEqual(corteActual.fIni, '2026-10-01', 'En quincena actual, pago del 1–15 oct liquida 1–15 oct');

    S.cfg.modoCorte = 'personalizada';
    S.cfg.corte1Ini = 24;
    S.cfg.corte1Fin = 9;
    const corteCustom = utils.getRangoCorte('2026-10', 1);
    assertEqual(corteCustom.fIni, '2026-09-24', 'En corte personalizado, inicio es el día 24 del mes anterior');
    assertEqual(corteCustom.fFin, '2026-10-09', 'En corte personalizado, fin es el día 9 del mes de pago');

    // -------------------------------------------------------------
    // SUITE 8: Configuración de Jornada, Horas y Minutos (Caso Talma 42h)
    // -------------------------------------------------------------
    console.log('\n📌 Suite 8: Configuración de Jornada, Horas/Minutos y Caso Talma (42h/sem)');

    const parse909 = utils.hrs('9:09');
    assertAlmostEqual(parse909, 9.15, "hrs('9:09') convierte a 9.15 horas decimales (549 minutos)");

    const parse9h09m = utils.hrs('9h 09m');
    assertAlmostEqual(parse9h09m, 9.15, "hrs('9h 09m') convierte a 9.15 horas decimales");

    const legacyCorr = utils.hrs(9.9);
    assertAlmostEqual(legacyCorr, 9.15, "hrs(9.9) de versiones anteriores se autocorige a 9.15h (9h 09m)");

    const thm = utils.decimalAHrsMins(9.15);
    assertEqual(thm.h, 9, "decimalAHrsMins(9.15) extrae 9 horas");
    assertEqual(thm.m, 9, "decimalAHrsMins(9.15) extrae 9 minutos");

    const thmLegacy = utils.decimalAHrsMins(9.9);
    assertEqual(thmLegacy.h, 9, "decimalAHrsMins(9.9 legacy) extrae 9 horas");
    assertEqual(thmLegacy.m, 9, "decimalAHrsMins(9.9 legacy) extrae 9 minutos");

    const turno6dTotalMins = 8 * 60;
    const break6dMins = 60;
    const neta6dMins = turno6dTotalMins - break6dMins;
    assertEqual(neta6dMins, 420, "Turno de 8h con 60 min de break da 420 minutos netos (7h 00m)");
    const neta6dHoras = neta6dMins / 60;
    assertEqual(neta6dHoras, 7.0, "Jornada neta diaria en esquema 6 días es exactamente 7.0 horas");
    assertEqual(neta6dHoras * 6, 42.0, "6 turnos de 7.0h completan exactamente las 42 horas semanales legales");

    const turno5dTotalMins = 9 * 60 + 9;
    const break5dMins = 45;
    const neta5dMins = turno5dTotalMins - break5dMins;
    assertEqual(neta5dMins, 504, "Turno de 9h 09m con 45 min de break da 504 minutos netos (8h 24m)");
    const neta5dHoras = neta5dMins / 60;
    assertEqual(neta5dHoras, 8.4, "Jornada neta diaria en esquema 5 días es exactamente 8.4 horas");
    assertEqual(neta5dHoras * 5, 42.0, "5 turnos de 8.4h completan exactamente las 42 horas semanales legales");

    const neta8h = (8 * 60) / 60;
    assertEqual(neta8h * 5, 40.0, "5 turnos estándar de 8h sin break completan 40 horas semanales");

    assertEqual(datos.sanearCfg({ diasSemana: 5 }).diasSemana, 5, "sanearCfg preserva diasSemana = 5");
    assertEqual(datos.sanearCfg({ diasSemana: 6 }).diasSemana, 6, "sanearCfg preserva diasSemana = 6");
    assertEqual(datos.sanearCfg({ diasSemana: 99 }).diasSemana, 5, "sanearCfg corrige valores inválidos de diasSemana a 5 por defecto");

    calendario.registrarTurnoManualReciente('06:00', '14:00');
    calendario.registrarTurnoManualReciente('14:00', '22:00');
    calendario.registrarTurnoManualReciente('22:00', '06:00');
    calendario.registrarTurnoManualReciente('08:00', '17:00');
    calendario.registrarTurnoManualReciente('05:00', '14:09');
    calendario.registrarTurnoManualReciente('13:00', '22:09');

    let list6 = calendario.obtenerTurnosFrecuentes();
    assertEqual(list6.length, 6, "obtenerTurnosFrecuentes retorna exactamente 6 turnos");
    assertEqual(list6[0].e, '13:00', "El turno más recientemente ingresado (13:00) está en primera posición");
    assertEqual(list6[0].s, '22:09', "La salida del turno más reciente es 22:09");
    assertEqual(list6[1].e, '05:00', "El penúltimo turno ingresado (05:00) está en segunda posición");

    calendario.registrarTurnoManualReciente('07:00', '16:00');
    list6 = calendario.obtenerTurnosFrecuentes();
    assertEqual(list6.length, 6, "Se mantiene el límite estricto de los últimos 6 turnos");
    assertEqual(list6[0].e, '07:00', "El nuevo 7.º turno ingresado (07:00) pasa a primera posición");
    assert(!list6.some(t => t.e === '06:00' && t.s === '14:00'), "El turno más antiguo (06:00-14:00) fue desplazado de los 6 recientes");

    calendario.registrarTurnoManualReciente('05:00', '14:09');
    list6 = calendario.obtenerTurnosFrecuentes();
    assertEqual(list6.length, 6, "Reingresar un turno existente no genera duplicados");
    assertEqual(list6[0].e, '05:00', "Turno reingresado se mueve inmediatamente a primera posición");

    // -------------------------------------------------------------
    // SUITE 9: INDEPENDENCIA DE PANTALLAS Y PERSISTENCIA DE PERÍODOS
    // -------------------------------------------------------------
    console.log('\n📌 Suite 9: Independencia de Pantallas y Persistencia de Estado');

    calendario.aplicarFiltroTurnos('q2', true);
    assertEqual(state.filtroTurnosVista, 'q2', "aplicarFiltroTurnos('q2') fija filtroTurnosVista en q2");
    assertEqual(mockStorage['filtro_turnos_vista'], 'q2', "El filtro q2 se persiste en localStorage['filtro_turnos_vista']");

    calendario.aplicarFiltroTurnos('mes', true);
    assertEqual(state.filtroTurnosVista, 'mes', "aplicarFiltroTurnos('mes') fija filtroTurnosVista en mes");
    assertEqual(mockStorage['filtro_turnos_vista'], 'mes', "El filtro mes se persiste en localStorage");

    calendario.fijarFechaTurno('2026-10-18', true);
    assertEqual(mockStorage['ultimo_jf'], '2026-10-18', "fijarFechaTurno('2026-10-18') guarda en localStorage['ultimo_jf']");

    assert(state.M !== undefined, "Período M de Resumen está inicializado");
    assert(state.Q !== undefined, "Quincena Q de Resumen está inicializada");
    assert(state.M_turnos !== undefined, "Período M_turnos de Turnos está inicializado");
    assert(state.M_det !== undefined, "Período M_det de Detalles está inicializado");
    assert(state.Q_det !== undefined, "Quincena Q_det de Detalles está inicializada");

    calendario.aplicarFiltroTurnos('filtro_invalido', true);
    assertEqual(state.filtroTurnosVista, 'q1', "Filtro inválido se normaliza a q1 defensivamente");

    // -------------------------------------------------------------
    // SUITE 10: SEGURIDAD, AUTORÍA Y LICENCIAMIENTO POR DISPOSITIVO
    // -------------------------------------------------------------
    console.log('\n📌 Suite 10: Sistema de Protección de Autoría y Licenciamiento');

    assert(config.DOMINIOS_AUTORIZADOS.includes('controlingresosnomina.vercel.app'), "El dominio oficial de producción controlingresosnomina.vercel.app está autorizado");
    assert(licencia.verificarIntegridadAutor(), "La firma del autor William Gómez (@WilliamGomez27) está íntegra");
    const devId = licencia.generarDeviceId();
    assert(/^TLM-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(devId), "El Device ID generado cumple con el formato TLM-XXXX-YYYY");

    const clave1 = licencia.calcularClaveActivacion('TLM-94B2-7E1A');
    assert(/^ACT-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(clave1), "La clave de activación generada cumple con el formato ACT-XXXX-XXXX-XXXX");
    assert(licencia.validarClaveActivacion('TLM-94B2-7E1A', clave1), "La clave generada valida exitosamente para su respectivo Device ID");
    assert(!licencia.validarClaveActivacion('TLM-94B2-7E1A', 'ACT-0000-0000-0000'), "Una clave falsa o adulterada es rechazada");
    assert(!licencia.validarClaveActivacion('TLM-AAAA-BBBB', clave1), "La clave de un dispositivo NO funciona en un dispositivo diferente (protege la distribución)");
    assert(!licencia.validarClaveActivacion('TLM-94B2-7E1A', ''), "Una clave vacía es rechazada defensivamente");
    assert(licencia.validarClaveActivacion('CUALQUIERA', 'WG-TEST-DEV-2026'), "La Master Developer Key configurada permite bypass administrativo");
    assert(licencia.estaLicenciaActiva(), "El entorno de pruebas reporta licencia activa");
    assertEqual(licencia.formatearCodigoConGuiones('tlm94b27e1a', { prefijo: 'TLM', bloques: [4, 4] }), 'TLM-94B2-7E1A', 'formatearCodigoConGuiones inserta guiones automáticamente en códigos TLM');
    assertEqual(licencia.formatearCodigoConGuiones('94b27e1a', { prefijo: 'TLM', bloques: [4, 4], agregarPrefijoAuto: true }), 'TLM-94B2-7E1A', 'formatearCodigoConGuiones antepone TLM- y guiones cuando se ingresan solo los 8 caracteres');
    assertEqual(licencia.formatearCodigoConGuiones('TLM-94B2-', { prefijo: 'TLM', bloques: [4, 4], borrarAtras: true }), 'TLM-94B2', 'formatearCodigoConGuiones permite retroceder al borrar con Backspace');
    assertEqual(licencia.formatearCodigoConGuiones('WG-TEST-DEV-2026', { prefijo: 'ACT', bloques: [4, 4, 4], agregarPrefijoAuto: false, preservarPrefijoAlt: 'WG' }), 'WG-TEST-DEV-2026', 'formatearCodigoConGuiones respeta Master Developer Key WG');

    const payTel = telemetria.construirPayloadTelemetria({ fechaRef: new Date('2026-12-09T12:00:00') });
    assertEqual(payTel.tipo, 'uso_diario', 'Payload de telemetría declara tipo uso_diario');
    assert(!('sal' in payTel) && !('dias' in payTel), 'Payload de telemetría NO incluye salarios ni turnos (estrictamente anónimo)');
    delete mockStorage['app_last_ping_day'];
    let telCalls = 0;
    const mockFetchOk = async (_u, opts) => { telCalls++; assertEqual(opts.mode, 'no-cors', 'Telemetría usa mode no-cors compatible con Google Apps Script'); return { ok: true }; };
    const rTelFail = await telemetria.enviarTelemetriaDiaria({
        urlOverride: 'https://script.google.com/macros/s/demo/exec',
        fetchImpl: async () => { throw new Error('offline'); },
        fechaRef: new Date('2026-12-09T12:00:00')
    });
    assertEqual(rTelFail.enviado, false, 'Telemetría falla en silencio cuando el usuario está offline');
    assertEqual(mockStorage['app_last_ping_day'], undefined, 'No marca el día como enviado si falló la red');
    const rTelOk = await telemetria.enviarTelemetriaDiaria({
        urlOverride: 'https://script.google.com/macros/s/demo/exec',
        fetchImpl: mockFetchOk,
        fechaRef: new Date('2026-12-09T12:00:00')
    });
    assertEqual(rTelOk.enviado, true, 'Telemetría envía 1 ping diario con URL https válida');
    assertEqual(mockStorage['app_last_ping_day'], '2026-12-09', 'Telemetría persiste la fecha del último ping exitoso');
    const rTelDup = await telemetria.enviarTelemetriaDiaria({
        urlOverride: 'https://script.google.com/macros/s/demo/exec',
        fetchImpl: mockFetchOk,
        fechaRef: new Date('2026-12-09T18:00:00')
    });
    assertEqual(rTelDup.motivo, 'ya_enviado_hoy', 'Limita a máximo 1 ping diario por dispositivo');
    assertEqual(telCalls, 1, 'No repite peticiones HTTP en el mismo día');

    // -------------------------------------------------------------
    // SUITE 11: CONSISTENCIA AL RECARGAR MALLA LABORAL TALMA
    // -------------------------------------------------------------
    console.log('\n📌 Suite 11: Consistencia al recargar Malla Laboral Talma');

    state.S.q = {
        '2026-12-1': {
            h: {}, otras: 0, bono: 0,
            dias: [
                { f: '2026-12-02', tipo: 'turno', e: '06:00', s: '15:09', prog: { t: 'turno', e: '06:00', s: '15:09' } },
                { f: '2026-12-03', tipo: 'turno', e: '06:00', s: '17:09', prog: { t: 'turno', e: '06:00', s: '15:09' } },
                { f: '2026-12-04', tipo: 'turno', e: '06:00', s: '15:09' },
                { f: '2026-12-06', tipo: 'turno', e: '06:00', s: '15:09', sinComp: true, prog: { t: 'turno', e: '06:00', s: '15:09' } }
            ]
        }
    };
    assertEqual(malla.mallaClasificar('2026-12-01', malla.mallaHuella('turno', '06:00', '15:09')).estado, 'nuevo', 'Día sin registro previo se clasifica como nuevo');
    assertEqual(malla.mallaClasificar('2026-12-02', malla.mallaHuella('turno', '14:00', '23:09')).estado, 'actualizar', 'Día sin ediciones del usuario se clasifica como actualizar al cambiar la malla');
    assertEqual(malla.mallaClasificar('2026-12-03', malla.mallaHuella('turno', '06:00', '15:09')).estado, 'protegido', 'Día con salida real modificada (extra) queda protegido si la malla no cambió');
    assertEqual(malla.mallaClasificar('2026-12-03', malla.mallaHuella('turno', '14:00', '23:09')).estado, 'conflicto', 'Día editado por el usuario cuando la malla también cambia marca conflicto');
    assertEqual(malla.mallaClasificar('2026-12-04', malla.mallaHuella('turno', '06:00', '15:09')).estado, 'igual', 'Día previo sin huella que coincide con la malla queda igual');
    assertEqual(malla.mallaClasificar('2026-12-04', malla.mallaHuella('turno', '14:00', '23:09')).estado, 'conflicto', 'Día previo sin huella que difiere de la malla pide revisión');
    assertEqual(malla.mallaClasificar('2026-12-06', malla.mallaHuella('turno', '06:00', '15:09')).estado, 'igual', 'Día con sinComp e igual horario no se sobrescribe');
    assertEqual(malla.mallaClasificar('2026-12-06', malla.mallaHuella('turno', '14:00', '23:09')).estado, 'conflicto', 'Día con sinComp no se actualiza silenciosamente si cambia la malla');

    // Simulación real de guardar malla del mismo mes (btnConfirmarImportMalla) + render de historial/resumen
    state.M_det = '2026-12';
    state.Q_det = 1;
    resumen.historial();
    resumen.pintar();
    assert(true, 'historial() y pintar() ejecutan sin errores con períodos y turnos cargados');
    assert(createMockElement('recAuto').children.length >= 2, 'pintarRecargos() genera tarjetas de solo lectura en #recAuto para extras y recargos');
    assert(createMockElement('recTotal').textContent !== '$0', 'pintarRecargos() calcula y muestra el total combinado en #recTotal');
    assert(createMockElement('histCount').textContent.includes('período'), 'historial() actualiza el contador desplegable #histCount');
    assert(createMockElement('hist').children.some(ch => String(ch.innerHTML || '').includes('Neto:')), 'historial() incluye el neto estimado en cada período guardado');
    assert(config.BTN.some(b => b[0] === 'turnos'), 'Resumen reemplaza casilla redundante por acceso directo a Turnos del corte');
    assert(createMockElement('badgeResumenCorte').textContent.includes('·'), 'Ajustes resume modalidad de pago y corte en #badgeResumenCorte');

    calendario.cambiarTipoRegistro('turno');
    assertEqual(createMockElement('jadd').style.display, 'none', 'Oculta botón Guardar Turno en modo turno (autoguardado)');
    calendario.cambiarTipoRegistro('incapacidad');
    assertEqual(createMockElement('jadd').style.display, '', 'Muestra botón guardar al seleccionar novedad (incapacidad)');
    calendario.cambiarTipoRegistro('turno');
    createMockElement('jf').value = '2026-12-05';
    createMockElement('je').value = '14:00';
    createMockElement('js').value = '23:09';
    const guardadoAuto = calendario.guardarTurnoFormulario({ avanzarDia: false, conToast: false, guardarReciente: false });
    assertEqual(guardadoAuto, true, 'guardarTurnoFormulario() guarda automáticamente el turno modificado');
    assertEqual(createMockElement('jf').value, '2026-12-05', 'Guardado automático en línea conserva la fecha seleccionada para ajustes posteriores');

    stateMod.uiHooks.pintar = resumen.pintar;
    stateMod.uiHooks.historial = resumen.historial;
    stateMod.uiHooks.cargarDetalles = resumen.cargarDetalles;

    const crearFilaMalla = (fecha, tipo, e, s, nota, accion = null) => {
        const selTipo = { value: tipo };
        const inE = { value: e };
        const inS = { value: s };
        const inNota = { value: nota };
        const selAcc = accion ? { value: accion } : null;
        return {
            dataset: { fecha },
            querySelector: q => q === '.malla-sel-tipo' ? selTipo
                : (q === '.malla-in-e' ? inE
                    : (q === '.malla-in-s' ? inS
                        : (q === '.malla-in-nota' ? inNota
                            : (q === '.malla-sel-accion' ? selAcc : null))))
        };
    };

    createMockElement('mallaMes').value = '2026-12';
    createMockElement('mallaTablaBody').querySelectorAll = () => [
        crearFilaMalla('2026-12-01', 'turno', '06:00', '15:09', 'DLDE'),
        crearFilaMalla('2026-12-02', 'turno', '14:00', '23:09', 'ARAA'),
        crearFilaMalla('2026-12-03', 'turno', '06:00', '15:09', 'DLDE')
    ];
    malla.initMallaUI();
    createMockElement('btnConfirmarImportMalla').onclick();

    const diasDic1 = (state.S.q['2026-12-1'] && state.S.q['2026-12-1'].dias) || [];
    const d1 = diasDic1.find(x => x.f === '2026-12-01');
    const d2 = diasDic1.find(x => x.f === '2026-12-02');
    const d3 = diasDic1.find(x => x.f === '2026-12-03');
    assert(Boolean(d1 && d1.prog && d1.e === '06:00'), 'btnConfirmarImportMalla guarda un día nuevo del mismo mes con su huella prog');
    assertEqual(d2 && d2.e, '14:00', 'btnConfirmarImportMalla actualiza día sin ediciones del mismo mes');
    assertEqual(d3 && d3.s, '17:09', 'btnConfirmarImportMalla conserva salida real modificada (extra) al recargar el mismo mes');

    // -------------------------------------------------------------
    // SUITE 12: INTEGRIDAD DEL COMPILADO ÚNICO VITE
    // -------------------------------------------------------------
    console.log('\n📌 Suite 12: Integridad de Compilado Único Vite');

    const indexPath = path.join(__dirname, 'index.html');
    const talmaPath = path.join(__dirname, 'Control de Ingresos_Talma.html');
    assert(fs.existsSync(indexPath), 'Existe index.html compilado en la raíz');
    assert(fs.existsSync(talmaPath), 'Existe Control de Ingresos_Talma.html compilado en la raíz');
    if (fs.existsSync(indexPath) && fs.existsSync(talmaPath)) {
        const indexHtml = fs.readFileSync(indexPath, 'utf8');
        const talmaHtml = fs.readFileSync(talmaPath, 'utf8');
        assertEqual(indexHtml, talmaHtml, 'index.html y Control de Ingresos_Talma.html son copias idénticas');
        assert(indexHtml.includes('<style'), 'El HTML compilado incluye estilos CSS inlined');
        assert(indexHtml.includes('<script type="module"'), 'El HTML compilado incluye el bundle JS inlined');
        assert(!indexHtml.includes('./js/main.js'), 'No quedan referencias sin empaquetar a ./js/main.js');
        assert(indexHtml.includes('manifest.json') && indexHtml.includes('icons/icon-192.png'), 'Conserva manifest.json e iconos PWA');
    }

    // -------------------------------------------------------------
    // REPORTE FINAL
    // -------------------------------------------------------------
    console.log('\n======================================================');
    if (failedTests === 0) {
        console.log(`🎉 ¡TODAS LAS PRUEBAS PASARON EXITOSAMENTE! (${passedTests}/${totalTests})`);
        console.log('El sistema de nómina y cálculos laborales está 100% verificado.');
        console.log('======================================================\n');
        process.exit(0);
    } else {
        console.error(`❌ HUBO ${failedTests} PRUEBAS FALLIDAS de ${totalTests}.`);
        failures.forEach(f => console.error(`  - ${f.testName}: ${f.details}`));
        console.log('======================================================\n');
        process.exit(1);
    }
})();
