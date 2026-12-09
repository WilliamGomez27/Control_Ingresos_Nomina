/**
 * calculos.js - Motor de Cálculo Especializado para Transporte Masivo en Colombia
 * Proyecto: Control de Transporte Masivo Colombia (SITP / TransMilenio)
 * 
 * Especializado en:
 * - Turnos Partidos ("Pico y Valle" o Turno Cortado) con 2 bloques de conducción.
 * - Turnos Continuos con tiempos de patio y alistamiento preoperacional.
 * - Tiempos de Toma y Deje (Alistamiento de bus y entrega en patio computable).
 * - Bolsa Semanal de Horas (Ley 2101 de 2021 - 42 horas semanales).
 * - Liquidación exacta de recargos (CST, Ley Emiliani 51/1983, Ley 2466/2025).
 */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        const festivos = require('./festivos.js');
        module.exports = factory(festivos);
    } else {
        root.CalculosTransporte = factory(root.FestivosColombia);
    }
}(typeof self !== 'undefined' ? self : this, function (Festivos) {
    'use strict';

    const p2 = n => String(n).padStart(2, '0');

    // ==========================================================================
    // NORMATIVA LABORAL VIGENTE - COLOMBIA (OCTUBRE 2026)
    // Fuente única de verdad para toda la lógica legal de la aplicación.
    // ==========================================================================
    const NORMATIVA_VIGENTE = {
        fechaCorte: '2026-10',
        smmlv: 1750905,                    // Decreto 1469 del 29-dic-2025
        auxilioTransporte: 249095,         // Decreto 1470 del 29-dic-2025
        topeAuxilioSmmlv: 2,               // Aplica a quien devengue hasta 2 SMMLV (Ley 15/1959)
        horasSemanales: 42,                // Ley 2101/2021 - 42h desde el 15-jul-2026
        divisorHora: 210,                  // 42h semanales -> 210 horas mensuales
        horaInicioNocturno: 19,            // Ley 2466/2025 - jornada nocturna desde las 19:00 (vigente desde 25-dic-2025)
        horaFinNocturno: 6,                // Hasta las 06:00
        porcentajeRecargoNocturno: 0.35,   // Art. 168 CST
        porcentajeDominical: 0.90,         // Ley 2466/2025 - 90% desde el 1-jul-2026 (100% desde el 1-jul-2027)
        porcentajeExtraDiurna: 0.25,       // Art. 168 CST
        porcentajeExtraNocturna: 0.75      // Art. 168 CST
    };

    /**
     * Retorna el auxilio de transporte mensual que corresponde según el salario.
     * Solo aplica si el salario básico es menor o igual a 2 SMMLV.
     */
    function calcularAuxilioTransporte(salarioBase) {
        const tope = NORMATIVA_VIGENTE.smmlv * NORMATIVA_VIGENTE.topeAuxilioSmmlv;
        const salario = Number(salarioBase) || 0;
        return salario <= tope ? NORMATIVA_VIGENTE.auxilioTransporte : 0;
    }

    /**
     * Aplica sobre una configuración de usuario los valores legales obligatorios vigentes.
     * El recargo dominical puede ser superior si la empresa paga más, pero nunca inferior al legal.
     */
    function aplicarNormativaVigente(cfg) {
        const c = { ...cfg };
        c.smmlv = NORMATIVA_VIGENTE.smmlv;
        c.horaInicioNocturno = NORMATIVA_VIGENTE.horaInicioNocturno;
        c.horaFinNocturno = NORMATIVA_VIGENTE.horaFinNocturno;
        c.porcentajeRecargoNocturno = NORMATIVA_VIGENTE.porcentajeRecargoNocturno;
        c.porcentajeExtraDiurna = NORMATIVA_VIGENTE.porcentajeExtraDiurna;
        c.porcentajeExtraNocturna = NORMATIVA_VIGENTE.porcentajeExtraNocturna;
        const pDom = Number(c.porcentajeDominical);
        if (!(pDom >= NORMATIVA_VIGENTE.porcentajeDominical)) {
            c.porcentajeDominical = NORMATIVA_VIGENTE.porcentajeDominical;
        }
        c.auxilioTransporte = calcularAuxilioTransporte(c.salarioBase);
        return c;
    }

    // Configuración predeterminada adaptada al sector transporte en Colombia
    const CONFIG_DEFECTO = {
        nombreConductor: 'William Gómez',
        empresaOperadora: 'Consorcio Express S.A.S.',
        salarioBase: 1950000,                                          // Salario base promedio de operador masivo
        auxilioTransporte: NORMATIVA_VIGENTE.auxilioTransporte,        // $249.095 (Decreto 1470/2025)
        horasSemanales: NORMATIVA_VIGENTE.horasSemanales,              // 42h (Ley 2101)
        divisorHora: NORMATIVA_VIGENTE.divisorHora,                    // 210
        horaInicioNocturno: NORMATIVA_VIGENTE.horaInicioNocturno,      // 19:00 (Ley 2466)
        horaFinNocturno: NORMATIVA_VIGENTE.horaFinNocturno,            // 06:00
        porcentajeRecargoNocturno: NORMATIVA_VIGENTE.porcentajeRecargoNocturno, // 35%
        porcentajeDominical: NORMATIVA_VIGENTE.porcentajeDominical,    // 90% (Ley 2466, fase jul-2026)
        porcentajeExtraDiurna: NORMATIVA_VIGENTE.porcentajeExtraDiurna,     // 25%
        porcentajeExtraNocturna: NORMATIVA_VIGENTE.porcentajeExtraNocturna, // 75%
        alistamientoDefecto: 15,       // 15 min preoperacional
        entregaDefecto: 15,            // 15 min entrega de patio
        smmlv: NORMATIVA_VIGENTE.smmlv // $1.750.905 (Decreto 1469/2025)
    };

    /**
     * Convierte string "HH:MM" a minutos desde medianoche (0 a 1439).
     */
    function horaAMinutos(hhmm) {
        if (!hhmm || typeof hhmm !== 'string' || !hhmm.includes(':')) return 0;
        const [h, m] = hhmm.split(':').map(Number);
        return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
    }

    /**
     * Convierte minutos totales a string "HH:MM".
     */
    function minutosAHora(mins) {
        mins = Math.round(mins) % 1440;
        if (mins < 0) mins += 1440;
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return `${p2(h)}:${p2(m)}`;
    }

    /**
     * Convierte horas decimales a formato legible "Xh Ym" o "X.Xh"
     */
    function decimalAHrsMins(horasDec) {
        if (horasDec == null || isNaN(horasDec)) return '0h 00m';
        const minsTot = Math.round(horasDec * 60);
        const signo = minsTot < 0 ? '-' : '';
        const absMins = Math.abs(minsTot);
        const h = Math.floor(absMins / 60);
        const m = absMins % 60;
        return `${signo}${h}h ${p2(m)}m`;
    }

    /**
     * Clasifica un único bloque de conducción/alistamiento.
     * Calcula horas efectivas, recargos nocturnos, dominicales y festivos.
     */
    function clasificarBloque(fechaBase, bloque, cfg = CONFIG_DEFECTO) {
        if (!bloque || !bloque.e || !bloque.s) {
            return { duracionHoras: 0, recargos: {}, inicioEfectivo: null, finEfectivo: null };
        }

        const [y, mo, da] = fechaBase.split('-').map(Number);
        const eMin = horaAMinutos(bloque.e);
        const sMin = horaAMinutos(bloque.s);

        const alistIni = Number(bloque.alistamientoIni || 0);
        const alistFin = Number(bloque.alistamientoFin || 0);

        // Tiempo efectivo de servicio (incluye preoperacional y entrega)
        let tIni = eMin - alistIni;
        let tFin = sMin + alistFin;

        if (tFin <= tIni) {
            tFin += 1440; // Cruce de medianoche
        }

        const duracionMin = tFin - tIni;
        const duracionHoras = duracionMin / 60;

        const recargos = {
            horasOrdinariasDiurnas: 0,
            recargoNocturno: 0,
            recargoDominicalDiurno: 0,
            recargoDominicalNocturno: 0
        };

        const nocIni = (cfg.horaInicioNocturno != null ? cfg.horaInicioNocturno : NORMATIVA_VIGENTE.horaInicioNocturno) * 60;
        const nocFin = (cfg.horaFinNocturno != null ? cfg.horaFinNocturno : NORMATIVA_VIGENTE.horaFinNocturno) * 60;

        for (let t = tIni; t < tFin; t++) {
            const diasOffset = Math.floor(t / 1440);
            const mm = ((t % 1440) + 1440) % 1440;

            const fechaMin = new Date(y, mo - 1, da + diasOffset);
            const fechaMinStr = Festivos.formatDate(fechaMin);
            const infoFestivo = Festivos.esDominicalOFestivo(fechaMinStr);

            const esNocturno = mm >= nocIni || mm < nocFin;
            const esEspecial = infoFestivo.esEspecial;

            if (esNocturno) {
                if (esEspecial) {
                    recargos.recargoDominicalNocturno += 1 / 60;
                } else {
                    recargos.recargoNocturno += 1 / 60;
                }
            } else {
                if (esEspecial) {
                    recargos.recargoDominicalDiurno += 1 / 60;
                } else {
                    recargos.horasOrdinariasDiurnas += 1 / 60;
                }
            }
        }

        return {
            duracionHoras,
            recargos,
            inicioEfectivo: minutosAHora(tIni),
            finEfectivo: minutosAHora(tFin),
            tiempoAlistamientoTotal: (alistIni + alistFin) / 60
        };
    }

    /**
     * Clasifica un día operativo completo de transporte masivo:
     * Soporta: Turno Continuo (1 bloque) y Turno Partido ("Pico y Valle", 2 bloques).
     */
    function clasificarDiaTransporte(dia, cfg = CONFIG_DEFECTO) {
        if (!dia || !dia.fecha) {
            return { totalHoras: 0, recargos: {}, bloquesCalculados: [], tiempoValle: 0 };
        }

        if (dia.tipo && dia.tipo !== 'turno') {
            return {
                totalHoras: 0,
                recargos: {
                    horasOrdinariasDiurnas: 0,
                    recargoNocturno: 0,
                    recargoDominicalDiurno: 0,
                    recargoDominicalNocturno: 0,
                    horasExtraDiurna: 0,
                    horasExtraNocturna: 0,
                    horasExtraDominicalDiurna: 0,
                    horasExtraDominicalNocturna: 0
                },
                bloquesCalculados: [],
                tiempoValle: 0,
                esNovedad: true,
                tipoNovedad: dia.tipo
            };
        }

        const bloques = Array.isArray(dia.bloques) && dia.bloques.length > 0
            ? dia.bloques
            : (dia.e && dia.s ? [{
                e: dia.e,
                s: dia.s,
                alistamientoIni: dia.alistamientoIni != null ? dia.alistamientoIni : cfg.alistamientoDefecto,
                alistamientoFin: dia.alistamientoFin != null ? dia.alistamientoFin : cfg.entregaDefecto,
                patio: dia.patio || ''
            }] : []);

        const bloquesCalculados = [];
        let totalHoras = 0;
        let recargosTotales = {
            horasOrdinariasDiurnas: 0,
            recargoNocturno: 0,
            recargoDominicalDiurno: 0,
            recargoDominicalNocturno: 0,
            horasExtraDiurna: 0,
            horasExtraNocturna: 0,
            horasExtraDominicalDiurna: 0,
            horasExtraDominicalNocturna: 0
        };

        bloques.forEach((b, idx) => {
            const res = clasificarBloque(dia.fecha, b, cfg);
            bloquesCalculados.push({
                bloqueId: idx + 1,
                etiqueta: b.etiqueta || (idx === 0 ? 'Bloque 1 (Mañana)' : 'Bloque 2 (Tarde)'),
                e: b.e,
                s: b.s,
                alistamientoIni: b.alistamientoIni,
                alistamientoFin: b.alistamientoFin,
                patio: b.patio,
                inicioEfectivo: res.inicioEfectivo,
                finEfectivo: res.finEfectivo,
                duracionHoras: res.duracionHoras,
                recargos: res.recargos
            });

            totalHoras += res.duracionHoras;
            recargosTotales.horasOrdinariasDiurnas += res.recargos.horasOrdinariasDiurnas;
            recargosTotales.recargoNocturno += res.recargos.recargoNocturno;
            recargosTotales.recargoDominicalDiurno += res.recargos.recargoDominicalDiurno;
            recargosTotales.recargoDominicalNocturno += res.recargos.recargoDominicalNocturno;
        });

        // Cálculo del tiempo de valle (descanso intermedio entre bloque 1 y bloque 2)
        let tiempoValleMinutos = 0;
        if (bloquesCalculados.length >= 2) {
            const b1 = bloquesCalculados[0];
            const b2 = bloquesCalculados[1];
            const b1FinMin = horaAMinutos(b1.finEfectivo);
            let b2IniMin = horaAMinutos(b2.inicioEfectivo);
            if (b2IniMin < b1FinMin) b2IniMin += 1440;
            tiempoValleMinutos = Math.max(0, b2IniMin - b1FinMin);
        }

        // Si la jornada diaria supera el límite máximo legal diario pactado (ej. 8h o 10h)
        const topeDiarioHoras = (cfg.horasSemanales || 42) / (cfg.diasLaboralesPorSemana || 6); // Ej: 7h
        let horasExtrasDiarias = Math.max(0, totalHoras - (cfg.topeDiarioHoras || 8));

        return {
            fecha: dia.fecha,
            tablaId: dia.tablaId || null,
            codigoBus: dia.codigoBus || '',
            modalidad: bloques.length > 1 ? 'partido' : 'continuo',
            totalHoras,
            recargos: recargosTotales,
            bloquesCalculados,
            tiempoValleHoras: tiempoValleMinutos / 60,
            tiempoValleFormateado: decimalAHrsMins(tiempoValleMinutos / 60),
            horasExtrasDiarias
        };
    }

    /**
     * Calcula la Bolsa Semanal de Horas (Ley 2101 de 2021 - 42 horas).
     * Agrupa una lista de días por semanas ISO (Lunes a Domingo) y analiza:
     * - Horas acumuladas de la semana
     * - Meta semanal (42h)
     * - Horas faltantes (Déficit) vs Horas Extra Semanales (Superávit)
     */
    function calcularBolsaSemanal(dias, cfg = CONFIG_DEFECTO) {
        if (!Array.isArray(dias)) return [];

        const semanas = {};

        dias.forEach(d => {
            if (!d.fecha) return;
            const [y, mo, da] = d.fecha.split('-').map(Number);
            const dt = new Date(y, mo - 1, da);

            // Obtener número de semana ISO y año de la semana
            const dtSemana = new Date(dt.getTime());
            dtSemana.setDate(dtSemana.getDate() + 4 - (dtSemana.getDay() || 7));
            const yearStart = new Date(dtSemana.getFullYear(), 0, 1);
            const numSemana = Math.ceil((((dtSemana - yearStart) / 86400000) + 1) / 7);
            const claveSemana = `${dtSemana.getFullYear()}-W${p2(numSemana)}`;

            if (!semanas[claveSemana]) {
                // Calcular fecha inicio (lunes) y fin (domingo) de esta semana
                const diaSemana = dt.getDay() === 0 ? 7 : dt.getDay(); // 1=Lunes, 7=Domingo
                const lunes = new Date(dt.getTime());
                lunes.setDate(dt.getDate() - (diaSemana - 1));
                const domingo = new Date(lunes.getTime());
                domingo.setDate(lunes.getDate() + 6);

                semanas[claveSemana] = {
                    clave: claveSemana,
                    numSemana,
                    inicioSemana: Festivos.formatDate(lunes),
                    finSemana: Festivos.formatDate(domingo),
                    dias: [],
                    totalHoras: 0,
                    recargos: {
                        horasOrdinariasDiurnas: 0,
                        recargoNocturno: 0,
                        recargoDominicalDiurno: 0,
                        recargoDominicalNocturno: 0
                    }
                };
            }

            const calcDia = clasificarDiaTransporte(d, cfg);
            semanas[claveSemana].dias.push({ ...d, calculo: calcDia });
            semanas[claveSemana].totalHoras += calcDia.totalHoras;

            for (const k in calcDia.recargos) {
                if (semanas[claveSemana].recargos[k] != null) {
                    semanas[claveSemana].recargos[k] += calcDia.recargos[k];
                }
            }
        });

        const metaSemanal = cfg.horasSemanales || 42;

        return Object.values(semanas).map(sem => {
            const diferencia = sem.totalHoras - metaSemanal;
            const tieneSuperavit = diferencia > 0.05;
            const tieneDeficit = diferencia < -0.05;
            const cumplimientoPct = Math.min(150, Math.round((sem.totalHoras / metaSemanal) * 100));

            return {
                ...sem,
                metaSemanal,
                diferencia,
                horasExtraSemanal: tieneSuperavit ? diferencia : 0,
                deficitHorasSemanal: tieneDeficit ? Math.abs(diferencia) : 0,
                cumplimientoPct,
                estado: tieneSuperavit ? 'superavit' : (tieneDeficit ? 'deficit' : 'exacto'),
                totalHorasFormateado: decimalAHrsMins(sem.totalHoras),
                diferenciaFormateada: decimalAHrsMins(diferencia)
            };
        });
    }

    /**
     * Liquidación económica completa de recargos y horas trabajadas.
     */
    function liquidarRecargos(recargos, cfg = CONFIG_DEFECTO) {
        const vh = (cfg.salarioBase || CONFIG_DEFECTO.salarioBase) / (cfg.divisorHora || NORMATIVA_VIGENTE.divisorHora);
        const pRN = cfg.porcentajeRecargoNocturno != null ? cfg.porcentajeRecargoNocturno : NORMATIVA_VIGENTE.porcentajeRecargoNocturno;
        const pDom = cfg.porcentajeDominical != null ? cfg.porcentajeDominical : NORMATIVA_VIGENTE.porcentajeDominical;
        const pHED = cfg.porcentajeExtraDiurna != null ? cfg.porcentajeExtraDiurna : NORMATIVA_VIGENTE.porcentajeExtraDiurna;
        const pHEN = cfg.porcentajeExtraNocturna != null ? cfg.porcentajeExtraNocturna : NORMATIVA_VIGENTE.porcentajeExtraNocturna;
        const pRFN = pDom + pRN; // Recargo Festivo Nocturno = 90% + 35% = 125% (Ley 2466, oct-2026)

        const vRN = (recargos.recargoNocturno || 0) * vh * pRN;
        const vRFD = (recargos.recargoDominicalDiurno || 0) * vh * pDom;
        const vRFN = (recargos.recargoDominicalNocturno || 0) * vh * pRFN;

        // Horas extras (si se liquidan de forma directa)
        const vHED = (recargos.horasExtraDiurna || 0) * vh * (1 + pHED);
        const vHEN = (recargos.horasExtraNocturna || 0) * vh * (1 + pHEN);
        const vHEFD = (recargos.horasExtraDominicalDiurna || 0) * vh * (1 + pDom + pHED);
        const vHEFN = (recargos.horasExtraDominicalNocturna || 0) * vh * (1 + pDom + pHEN);

        const totalRecargos = vRN + vRFD + vRFN;
        const totalExtras = vHED + vHEN + vHEFD + vHEFN;
        const totalDevengadoVariable = totalRecargos + totalExtras;

        return {
            valorHoraOrdinaria: vh,
            desglose: [
                { concepto: `Recargo Nocturno 19:00-06:00 (${Math.round(pRN * 100)}%)`, horas: recargos.recargoNocturno || 0, porcentaje: pRN * 100, valor: vRN },
                { concepto: 'Recargo Dominical/Festivo Diurno', horas: recargos.recargoDominicalDiurno || 0, porcentaje: pDom * 100, valor: vRFD },
                { concepto: 'Recargo Dominical/Festivo Nocturno', horas: recargos.recargoDominicalNocturno || 0, porcentaje: pRFN * 100, valor: vRFN },
                { concepto: `Hora Extra Diurna (${Math.round(pHED * 100)}%)`, horas: recargos.horasExtraDiurna || 0, porcentaje: (1 + pHED) * 100, valor: vHED },
                { concepto: `Hora Extra Nocturna (${Math.round(pHEN * 100)}%)`, horas: recargos.horasExtraNocturna || 0, porcentaje: (1 + pHEN) * 100, valor: vHEN },
                { concepto: 'Hora Extra Dominical/Festiva Diurna', horas: recargos.horasExtraDominicalDiurna || 0, porcentaje: (1 + pDom + pHED) * 100, valor: vHEFD },
                { concepto: 'Hora Extra Dominical/Festiva Nocturna', horas: recargos.horasExtraDominicalNocturna || 0, porcentaje: (1 + pDom + pHEN) * 100, valor: vHEFN }
            ].filter(item => item.horas > 0 || item.valor > 0),
            totalRecargos,
            totalExtras,
            totalDevengadoVariable
        };
    }

    return {
        NORMATIVA_VIGENTE,
        CONFIG_DEFECTO,
        calcularAuxilioTransporte,
        aplicarNormativaVigente,
        horaAMinutos,
        minutosAHora,
        decimalAHrsMins,
        clasificarBloque,
        clasificarDiaTransporte,
        calcularBolsaSemanal,
        liquidarRecargos
    };
}));
