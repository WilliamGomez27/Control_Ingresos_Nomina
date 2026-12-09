/**
 * test_masivo.js - Suite de Pruebas Automatizadas para Transporte Masivo
 * Ejecutar con: node tests/test_masivo.js
 */

const assert = require('assert');
const Festivos = require('../js/festivos.js');
const Calculos = require('../js/calculos.js');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function it(desc, fn) {
    totalTests++;
    try {
        fn();
        passedTests++;
        console.log(`  ✓ ${desc}`);
    } catch (err) {
        failedTests++;
        console.error(`  ✗ ${desc}`);
        console.error(`    -> Error: ${err.message}`);
    }
}

function assertAlmostEqual(actual, expected, delta = 0.05, msg = '') {
    const diff = Math.abs(actual - expected);
    if (diff > delta) {
        throw new Error(`Esperado ~${expected}, recibido ${actual} (diff: ${diff.toFixed(4)}) ${msg}`);
    }
}

console.log('\n======================================================');
console.log('🚍 PRUEBAS AUTOMATIZADAS - TRANSPORTE MASIVO COLOMBIA');
console.log('======================================================\n');

// 1. Pruebas de Festivos de Colombia (Ley Emiliani)
console.log('📌 Grupo 1: Detección de Festivos y Ley Emiliani');

it('Identifica festivos fijos de Colombia', () => {
    assert.strictEqual(Festivos.esFestivo('2026-01-01'), 'Año Nuevo');
    assert.strictEqual(Festivos.esFestivo('2026-05-01'), 'Día del Trabajo');
    assert.strictEqual(Festivos.esFestivo('2026-07-20'), 'Día de la Independencia');
    assert.strictEqual(Festivos.esFestivo('2026-08-07'), 'Batalla de Boyacá');
    assert.strictEqual(Festivos.esFestivo('2026-12-25'), 'Navidad');
});

it('Identifica festivos de Pascua y Ley Emiliani', () => {
    assert.strictEqual(Festivos.esFestivo('2026-04-02'), 'Jueves Santo');
    assert.strictEqual(Festivos.esFestivo('2026-04-03'), 'Viernes Santo');
    assert.strictEqual(Festivos.esFestivo('2026-10-12'), 'Día de la Raza');
});

it('Detecta correctamente domingos como días especiales', () => {
    const dom = Festivos.esDominicalOFestivo('2026-10-11'); // 11 de oct de 2026 es Domingo
    assert.strictEqual(dom.esDominical, true);
    assert.strictEqual(dom.esEspecial, true);

    const mar = Festivos.esDominicalOFestivo('2026-10-06'); // 6 de oct de 2026 es Martes ordinario
    assert.strictEqual(mar.esDominical, false);
    assert.strictEqual(mar.esEspecial, false);
});

// 2. Pruebas de Clasificación de Bloques y Turno Partido (Pico y Valle)
console.log('\n📌 Grupo 2: Turno Partido ("Pico y Valle") y Alistamiento en Patio');

it('Calcula Bloque 1 con alistamiento de 15 min en madrugada', () => {
    // Conductor se presenta a las 04:15 para alistamiento, sale a ruta a las 04:30 y entrega a las 09:30 (+15 min entrega)
    // Tiempo efectivo: 04:15 a 09:45 = 5.5 horas (330 min)
    // De 04:15 a 06:00 son 1h 45m (1.75h) con recargo nocturno (antes de 06:00 AM)
    // De 06:00 a 09:45 son 3h 45m (3.75h) diurnas ordinarias
    const b1 = {
        e: '04:30',
        s: '09:30',
        alistamientoIni: 15,
        alistamientoFin: 15
    };
    const res = Calculos.clasificarBloque('2026-10-06', b1);
    assertAlmostEqual(res.duracionHoras, 5.5, 0.01, 'Duración Bloque 1');
    assertAlmostEqual(res.recargos.recargoNocturno, 1.75, 0.01, 'Recargo nocturno 04:15 a 06:00');
    assertAlmostEqual(res.recargos.horasOrdinariasDiurnas, 3.75, 0.01, 'Horas diurnas 06:00 a 09:45');
    assert.strictEqual(res.inicioEfectivo, '04:15');
    assert.strictEqual(res.finEfectivo, '09:45');
});

it('Calcula jornada completa en Turno Partido (Pico Mañana + Valle + Pico Tarde)', () => {
    const diaPartido = {
        fecha: '2026-10-06', // Martes
        tipo: 'turno',
        modalidad: 'partido',
        tablaId: 'T-B924-05',
        bloques: [
            { e: '04:30', s: '09:30', alistamientoIni: 15, alistamientoFin: 15 }, // Efectivo 04:15 a 09:45 = 5.5h
            { e: '14:30', s: '19:45', alistamientoIni: 10, alistamientoFin: 15 }  // Efectivo 14:20 a 20:00 = 5.667h
        ]
    };
    const res = Calculos.clasificarDiaTransporte(diaPartido);
    assert.strictEqual(res.modalidad, 'partido');
    assert.strictEqual(res.bloquesCalculados.length, 2);
    // Total horas = 5.5 + 5.6667 = 11.167 horas
    assertAlmostEqual(res.totalHoras, 11.167, 0.02, 'Total horas sumando ambos bloques');
    // Tiempo de valle = de 09:45 a 14:20 = 4 horas 35 minutos = 4.583 horas
    assertAlmostEqual(res.tiempoValleHoras, 4.583, 0.02, 'Tiempo de Valle (descanso intermedio)');
});

// 3. Pruebas de Turnos Dominicales y Cruce de Medianoche en Transporte Masivo
console.log('\n📌 Grupo 3: Turnos Dominicales y Cruce de Medianoche');

it('Calcula turno que inicia sábado por la noche y cruza a domingo madrugada (nocturno desde 19:00 - Ley 2466)', () => {
    // Sábado 2026-10-10: Entrada 20:00, Salida 04:00 (Domingo) con 15 min alistamiento inicial
    // Tiempo efectivo: 19:45 a 04:00 = 8.25 horas
    // Sábado 19:45 a 24:00 = 4.25h recargo nocturno ordinario (jornada nocturna inicia 19:00)
    // Domingo 00:00 a 04:00 = 4.0h recargo dominical nocturno (RFN)
    const diaCruce = {
        fecha: '2026-10-10',
        tipo: 'turno',
        bloques: [{ e: '20:00', s: '04:00', alistamientoIni: 15, alistamientoFin: 0 }]
    };
    const res = Calculos.clasificarDiaTransporte(diaCruce);
    assertAlmostEqual(res.totalHoras, 8.25, 0.01, 'Total horas');
    assertAlmostEqual(res.recargos.horasOrdinariasDiurnas, 0, 0.01, 'Sin horas diurnas: 19:45 ya es nocturno');
    assertAlmostEqual(res.recargos.recargoNocturno, 4.25, 0.01, 'Recargo nocturno sábado');
    assertAlmostEqual(res.recargos.recargoDominicalNocturno, 4.0, 0.01, 'Recargo festivo nocturno domingo');
});

it('Pico tarde 14:30-19:45 genera recargo nocturno desde las 19:00', () => {
    const dia = { fecha: '2026-10-27', tipo: 'turno', bloques: [{ e: '14:30', s: '19:45', alistamientoIni: 0, alistamientoFin: 0 }] };
    const res = Calculos.clasificarDiaTransporte(dia);
    assertAlmostEqual(res.recargos.recargoNocturno, 0.75, 0.01, '19:00 a 19:45 = 0.75h nocturnas');
});

// 4. Pruebas de Bolsa Semanal de Horas (42 horas Ley 2101)
console.log('\n📌 Grupo 4: Bolsa Semanal de Horas (Ley 2101 - 42 Horas)');

it('Calcula bolsa semanal con balance exacto de 42 horas en 5 días', () => {
    // Semana del 5 al 11 de Octubre de 2026:
    // Lun: 8.5h, Mar: 9.0h, Mie: 8.5h, Jue: 8.0h, Vie: 8.0h -> Total = 42.0h
    const diasSemana = [
        { fecha: '2026-10-05', bloques: [{ e: '06:00', s: '14:30', alistamientoIni: 0, alistamientoFin: 0 }] }, // 8.5h
        { fecha: '2026-10-06', bloques: [{ e: '06:00', s: '15:00', alistamientoIni: 0, alistamientoFin: 0 }] }, // 9.0h
        { fecha: '2026-10-07', bloques: [{ e: '06:00', s: '14:30', alistamientoIni: 0, alistamientoFin: 0 }] }, // 8.5h
        { fecha: '2026-10-08', bloques: [{ e: '06:00', s: '14:00', alistamientoIni: 0, alistamientoFin: 0 }] }, // 8.0h
        { fecha: '2026-10-09', bloques: [{ e: '06:00', s: '14:00', alistamientoIni: 0, alistamientoFin: 0 }] }  // 8.0h
    ];
    const bolsa = Calculos.calcularBolsaSemanal(diasSemana);
    assert.strictEqual(bolsa.length, 1);
    const sem = bolsa[0];
    assertAlmostEqual(sem.totalHoras, 42.0, 0.01, 'Total horas acumuladas en semana');
    assert.strictEqual(sem.cumplimientoPct, 100);
    assertAlmostEqual(sem.diferencia, 0, 0.05, 'Diferencia neutra respecto a 42h');
    assert.strictEqual(sem.estado, 'exacto');
});

it('Detecta superávit de horas extras semanales por encima de 42h', () => {
    // Semana con 46 horas realizadas (4 horas extra semanales)
    const dias = [
        { fecha: '2026-10-05', bloques: [{ e: '06:00', s: '15:12', alistamientoIni: 0, alistamientoFin: 0 }] }, // 9.2h
        { fecha: '2026-10-06', bloques: [{ e: '06:00', s: '15:12', alistamientoIni: 0, alistamientoFin: 0 }] }, // 9.2h
        { fecha: '2026-10-07', bloques: [{ e: '06:00', s: '15:12', alistamientoIni: 0, alistamientoFin: 0 }] }, // 9.2h
        { fecha: '2026-10-08', bloques: [{ e: '06:00', s: '15:12', alistamientoIni: 0, alistamientoFin: 0 }] }, // 9.2h
        { fecha: '2026-10-09', bloques: [{ e: '06:00', s: '15:12', alistamientoIni: 0, alistamientoFin: 0 }] }  // 9.2h -> Total = 46h
    ];
    const bolsa = Calculos.calcularBolsaSemanal(dias);
    const sem = bolsa[0];
    assertAlmostEqual(sem.totalHoras, 46.0, 0.05, 'Total 46 horas');
    assertAlmostEqual(sem.horasExtraSemanal, 4.0, 0.05, 'Genera 4 horas extras semanales');
    assert.strictEqual(sem.estado, 'superavit');
});

// 5. Pruebas de Liquidación Económica
console.log('\n📌 Grupo 5: Liquidación de Recargos y Valores Salariales');

it('Liquida correctamente recargos nocturnos y dominicales (90% Ley 2466) con divisor 210', () => {
    const cfg = {
        salarioBase: 2100000,
        divisorHora: 210, // Valor hora = $10.000
        porcentajeRecargoNocturno: 0.35,
        porcentajeDominical: 0.90
    };
    const recargos = {
        recargoNocturno: 10,         // 10h * $10.000 * 35% = $35.000
        recargoDominicalDiurno: 8,   // 8h * $10.000 * 90% = $72.000
        recargoDominicalNocturno: 4  // 4h * $10.000 * (90% + 35% = 125%) = $50.000
    };
    const liq = Calculos.liquidarRecargos(recargos, cfg);
    assert.strictEqual(liq.valorHoraOrdinaria, 10000);
    assertAlmostEqual(liq.totalRecargos, 157000, 1, 'Total recargos ($35.000 + $72.000 + $50.000 = $157.000)');
});

it('Normativa vigente oct-2026: SMMLV, auxilio de transporte y tope de 2 SMMLV', () => {
    const N = Calculos.NORMATIVA_VIGENTE;
    assert.strictEqual(N.smmlv, 1750905, 'SMMLV 2026 (Decreto 1469/2025)');
    assert.strictEqual(N.auxilioTransporte, 249095, 'Auxilio 2026 (Decreto 1470/2025)');
    assert.strictEqual(N.horaInicioNocturno, 19, 'Jornada nocturna desde 19:00');
    assert.strictEqual(N.porcentajeDominical, 0.90, 'Dominical 90% desde 1-jul-2026');
    assert.strictEqual(Calculos.calcularAuxilioTransporte(1950000), 249095, 'Salario < 2 SMMLV recibe auxilio');
    assert.strictEqual(Calculos.calcularAuxilioTransporte(3501810), 249095, 'Exactamente 2 SMMLV recibe auxilio');
    assert.strictEqual(Calculos.calcularAuxilioTransporte(3600000), 0, 'Salario > 2 SMMLV no recibe auxilio');
});

it('Configuración vieja guardada se corrige a la ley vigente', () => {
    const vieja = { salarioBase: 1950000, auxilioTransporte: 200000, horaInicioNocturno: 21, porcentajeDominical: 0.75 };
    const c = Calculos.aplicarNormativaVigente(vieja);
    assert.strictEqual(c.auxilioTransporte, 249095);
    assert.strictEqual(c.horaInicioNocturno, 19);
    assert.strictEqual(c.porcentajeDominical, 0.90);
    const empresaPagaMas = Calculos.aplicarNormativaVigente({ salarioBase: 1950000, porcentajeDominical: 1.0 });
    assert.strictEqual(empresaPagaMas.porcentajeDominical, 1.0, 'Se respeta un recargo superior al legal');
});

it('Configuración base incluye perfil de operadora y auxilio de transporte vigente', () => {
    assert.strictEqual(Calculos.CONFIG_DEFECTO.auxilioTransporte, 249095, 'Auxilio de transporte legal vigente $249.095');
    assert.strictEqual(Calculos.CONFIG_DEFECTO.nombreConductor, 'William Gómez');
    assert.strictEqual(Calculos.CONFIG_DEFECTO.empresaOperadora, 'Consorcio Express S.A.S.');
});

// 6. Pruebas del Agente Lector de Programación (OCR / Capturas)
console.log('\n📌 Grupo 6: Agente Lector de Programación (OCR y Extracción de Turnos)');
const Lector = require('../js/lector_programacion.js');

it('Corrige errores tipográficos comunes de OCR en horas', () => {
    assert.strictEqual(Lector.normalizarTextoOCR('04.30 a 09;30'), '04:30 a 09:30');
    assert.strictEqual(Lector.normalizarTextoOCR('14:3O a 19:45'), '14:30 a 19:45');
});

it('Extrae e interpreta correctamente turnos partidos (Pico y Valle) desde texto de rol', () => {
    const texto = `
        Programación Oficial Octubre 2026:
        Lun 26: Tabla 01 B924 Horario 04:30 a 09:30 y 14:30 a 19:45 Bus Z10-4052
    `;
    const res = Lector.parsearProgramacion(texto, { anio: 2026, mes: 10 });
    assert.strictEqual(res.length, 1);
    assert.strictEqual(res[0].fecha, '2026-10-26');
    assert.strictEqual(res[0].tipo, 'turno');
    assert.strictEqual(res[0].modalidad, 'partido');
    assert.strictEqual(res[0].bloques.length, 2);
    assert.strictEqual(res[0].bloques[0].e, '04:30');
    assert.strictEqual(res[0].bloques[0].s, '09:30');
    assert.strictEqual(res[0].bloques[1].e, '14:30');
    assert.strictEqual(res[0].bloques[1].s, '19:45');
    assert.strictEqual(res[0].codigoBus, 'Z10-4052');
});

it('Extrae turnos continuos y descansos programados', () => {
    const texto = `
        27/10/2026 - Turno Tarde 13:45 - 22:15 Móvil Z10-4052
        28/10/2026 - DESCANSO PROGRAMADO
    `;
    const res = Lector.parsearProgramacion(texto, { anio: 2026, mes: 10 });
    assert.strictEqual(res.length, 2);
    assert.strictEqual(res[0].fecha, '2026-10-27');
    assert.strictEqual(res[0].tipo, 'turno');
    assert.strictEqual(res[0].modalidad, 'continuo');
    assert.strictEqual(res[0].bloques[0].e, '13:45');
    assert.strictEqual(res[0].bloques[0].s, '22:15');

    assert.strictEqual(res[1].fecha, '2026-10-28');
    assert.strictEqual(res[1].tipo, 'descanso');
});

// 7. Pruebas de Retroalimentación de Tablas desde Programación (Variantes Consecutivas)
console.log('\n📌 Grupo 7: Retroalimentación de Catálogo desde Programación y Variantes');
const Tablas = require('../js/tablas.js');

it('Retroalimenta catálogo detectando variantes de horario cuando la misma tabla opera días seguidos', () => {
    // Escenario real: Tabla 01 opera lunes y martes seguidos, pero con horarios diferentes
    const turnosPrueba = {
        '2026-10-26': {
            fecha: '2026-10-26',
            tipo: 'turno',
            modalidad: 'partido',
            tablaId: 'T-ZONAL-01',
            codigoBus: 'Z10-4052',
            bloques: [
                { e: '04:30', s: '09:30', alistamientoIni: 15, alistamientoFin: 15 },
                { e: '14:30', s: '19:45', alistamientoIni: 10, alistamientoFin: 15 }
            ]
        },
        '2026-10-27': {
            fecha: '2026-10-27',
            tipo: 'turno',
            modalidad: 'partido',
            tablaId: 'T-ZONAL-01', // Misma tabla segundo día seguido!
            codigoBus: 'Z10-4052',
            bloques: [
                { e: '05:15', s: '10:15', alistamientoIni: 15, alistamientoFin: 15 }, // Horario diferente
                { e: '15:00', s: '19:30', alistamientoIni: 10, alistamientoFin: 15 }
            ]
        }
    };

    const resultado = Tablas.retroalimentarDesdeTurnos(turnosPrueba, { empresaDefecto: 'Consorcio Express S.A.S.' });
    assert.ok(resultado.tablasProcesadas >= 1);
    assert.ok(resultado.variantesRegistradas >= 1);

    const tablaActualizada = Tablas.buscarTablaPorId('T-ZONAL-01');
    assert.ok(tablaActualizada != null);
    assert.ok(Array.isArray(tablaActualizada.variantes));
    assert.strictEqual(tablaActualizada.variantes.length, 2, 'Debe registrar 2 variantes distintas para Tabla 01');

    // Variante 1: 04:30 a 09:30 / 14:30 a 19:45
    const var1 = tablaActualizada.variantes.find(v => v.bloques[0].e === '04:30');
    assert.ok(var1 != null, 'Existe variante del lunes');

    // Variante 2: 05:15 a 10:15 / 15:00 a 19:30
    const var2 = tablaActualizada.variantes.find(v => v.bloques[0].e === '05:15');
    assert.ok(var2 != null, 'Existe variante del martes con horarios modificados');
});

it('Crea automáticamente tablas nuevas a partir del rol si no existen en catálogo', () => {
    const rolConTablaNueva = {
        '2026-10-28': {
            fecha: '2026-10-28',
            tipo: 'turno',
            modalidad: 'continuo',
            tablaId: 'Tabla 99 - C115 Extra',
            codigoBus: 'Z10-5099',
            bloques: [
                { e: '12:00', s: '20:30', alistamientoIni: 15, alistamientoFin: 15 }
            ]
        }
    };

    const res = Tablas.retroalimentarDesdeTurnos(rolConTablaNueva, { empresaDefecto: 'Consorcio Express S.A.S.' });
    assert.ok(res.tablasNuevas >= 1 || res.tablasProcesadas >= 1);
    const todas = Tablas.obtenerTodasLasTablas();
    const encontrada = todas.find(t => t.alias.includes('99') || t.id.includes('99'));
    assert.ok(encontrada != null, 'La tabla nueva fue creada y agregada al catálogo');
});

it('Permite modificar cualquier tabla existente del catálogo adaptándola a la empresa u horario del operador', () => {
    // Tomamos una tabla existente (ej: T-TRON-01) y la editamos
    const modRes = Tablas.guardarTabla({
        id: 'T-TRON-01',
        alias: 'Tabla 04 - B27 Portal Norte (Modificada)',
        empresa: 'SI18 S.A.S.',
        ruta: 'B27 Portal Norte',
        patio: 'Patio Calle 80',
        modalidad: 'continuo',
        bloques: [
            { etiqueta: 'Turno SI18', e: '05:00', s: '13:30', alistamientoIni: 15, alistamientoFin: 15 }
        ]
    });
    assert.strictEqual(modRes.exito, true);
    const tablaMod = Tablas.buscarTablaPorId('T-TRON-01');
    assert.ok(tablaMod != null);
    assert.strictEqual(tablaMod.alias, 'Tabla 04 - B27 Portal Norte (Modificada)');
    assert.strictEqual(tablaMod.empresa, 'SI18 S.A.S.');
    assert.strictEqual(tablaMod.modalidad, 'continuo');
    assert.strictEqual(tablaMod.modificadaPorUsuario, true);
});

it('Permite eliminar cualquier tabla del catálogo (incluyendo plantillas iniciales) sin dejar ninguna fija', () => {
    const totalAntes = Tablas.obtenerTodasLasTablas().length;
    const eliminada = Tablas.eliminarTabla('T-ALIM-01');
    assert.strictEqual(eliminada, true);
    const despues = Tablas.buscarTablaPorId('T-ALIM-01');
    assert.strictEqual(despues, null, 'La tabla eliminada ya no debe existir en el catálogo');
    assert.strictEqual(Tablas.obtenerTodasLasTablas().length, totalAntes - 1);
});

it('Permite restablecer las plantillas de ejemplo iniciales cuando el usuario lo solicite', () => {
    const restauradas = Tablas.restablecerEjemplos();
    assert.ok(restauradas.length >= 4);
    const alim = Tablas.buscarTablaPorId('T-ALIM-01');
    assert.ok(alim != null, 'La plantilla de ejemplo fue restaurada con éxito');
    assert.strictEqual(alim.esEjemplo, true);
});

console.log('\n------------------------------------------------------');
console.log(`📊 RESULTADOS: ${passedTests}/${totalTests} pruebas superadas (${failedTests} fallidas)`);
console.log('------------------------------------------------------\n');

if (failedTests > 0) {
    process.exit(1);
}


