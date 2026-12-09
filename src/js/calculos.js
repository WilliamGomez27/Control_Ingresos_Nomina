import { SMMLV, AUX, getTipos } from "./config.js";
import { state } from "./state.js";
import { p2, esPagoMensual, getRangoCorte, K } from "./utils.js";
import { esFestivoColombia } from "./festivos.js";

// -------------------------------------------------------------
// CÁLCULO LABORAL Y CLASIFICACIÓN DE TURNOS
// -------------------------------------------------------------
export function divisorActual() {
    return Number(state.S.cfg.div) || 210;
}

// Obtiene todos los turnos/novedades guardados que caen en un rango de fechas
export function obtenerDiasEnRango(fIni, fFin) {
    const dias = [];
    const keys = Object.keys(state.S.q || {});
    keys.forEach(k => {
        const ds = (state.S.q[k] && state.S.q[k].dias) || [];
        ds.forEach(d => {
            if (d.f >= fIni && d.f <= fFin) {
                dias.push(d);
            }
        });
    });
    const mapa = {};
    dias.forEach(d => { mapa[d.f] = d; });
    return Object.values(mapa).sort((a, b) => (a.f < b.f ? -1 : 1));
}

// Totaliza horas y recargos para un rango de corte sumando turnos y horas extra manuales
export function totRango(fIni, fFin, horasManuales = {}) {
    const o = { ...(horasManuales || {}) };
    const ds = obtenerDiasEnRango(fIni, fFin);
    ds.forEach(d => {
        const c = clasif(d).h;
        for (const k in c) o[k] = (o[k] || 0) + c[k];
    });
    return o;
}

export function ev(sal, h, periodo) {
    const vh = sal / divisorActual();
    let ex = 0, rc = 0, de = [], dr = [];
    const tipos = getTipos(periodo || state.M);
    tipos.forEach(t => {
        const n = h[t[0]] || 0;
        if (n <= 0) return;
        if (t[3]) {
            const v = n * vh * (1 + t[2]);
            ex += v;
            de.push([t[1], n, v]);
        } else {
            const v = n * vh * t[2];
            rc += v;
            dr.push([t[1], n, v]);
        }
    });
    return { vh, ex, rc, de, dr };
}

// Fondo de Solidaridad Pensional según IBC mensual (Ley 100/1993 art. 27, modificado por Ley 797/2003 art. 8)
export function tasaFSP(ibcMes) {
    const n = ibcMes / SMMLV;
    if (n < 4) return 0;
    if (n < 16) return 0.01;
    if (n < 17) return 0.012;
    if (n < 18) return 0.014;
    if (n < 19) return 0.016;
    if (n < 20) return 0.018;
    return 0.02;
}

// Cálculo de ajustes por novedades (Descansos, Ausencias e Incapacidades)
export function calcularAjustesNovedades(m, q, fIni, fFin) {
    const ds = (fIni && fFin) ? obtenerDiasEnRango(fIni, fFin) : ((state.S.q[K(m, q)] && state.S.q[K(m, q)].dias) || []);
    const sal = state.S.cfg.sal;
    const vDia = sal / 30; // valor diario de salario ordinario
    const vDiaMin = SMMLV / 30; // piso constitucional de 1 SMMLV diario
    const vDiaAux = AUX / 30; // valor diario de auxilio de transporte

    let nTurnos = 0;
    let nDescansos = 0;
    let nAusencias = 0;
    let nIncapacidades = 0;
    let descSalAusencia = 0;
    let descAuxAusencia = 0;
    let descSalIncapacidad = 0;
    let pagoIncapacidad = 0;
    let descAuxIncapacidad = 0;

    ds.forEach(d => {
        const tipo = d.tipo || "turno";
        if (tipo === "turno") {
            nTurnos++;
        } else if (tipo === "descanso") {
            nDescansos++;
        } else if (tipo === "ausencia") {
            nAusencias++;
            if (d.descSal !== false) descSalAusencia += vDia;
            if (d.descAux !== false) descAuxAusencia += vDiaAux;
        } else if (tipo === "incapacidad") {
            nIncapacidades++;
            const pct = Number(d.pct) || 66.67;
            let vDiaInc = 0;
            if (pct >= 100) {
                vDiaInc = vDia;
            } else {
                // 66.67% con piso de SMMLV diario (no puede ser inferior al mínimo legal ni mayor al salario real)
                vDiaInc = Math.max(vDia * (pct / 100), Math.min(vDia, vDiaMin));
            }
            pagoIncapacidad += vDiaInc;
            // El ajuste en salario base es la diferencia no remunerada
            const ajusteInc = Math.max(0, vDia - vDiaInc);
            descSalIncapacidad += ajusteInc;

            if (d.descAux !== false) descAuxIncapacidad += vDiaAux;
        }
    });

    return {
        nTurnos,
        nDescansos,
        nAusencias,
        nIncapacidades,
        vDia,
        vDiaMin,
        vDiaAux,
        descSalAusencia: Math.round(descSalAusencia),
        descAuxAusencia: Math.round(descAuxAusencia),
        descSalIncapacidad: Math.round(descSalIncapacidad),
        pagoIncapacidad: Math.round(pagoIncapacidad),
        descAuxIncapacidad: Math.round(descAuxIncapacidad),
        totalDescSalario: Math.round(descSalAusencia + descSalIncapacidad),
        totalDescAux: Math.round(descAuxAusencia + descAuxIncapacidad)
    };
}

// Obtiene los datos monetarios/manuales de un pago (en modo mensual consolida ambos registros del mes sin perder datos)
export function obtenerRegistroPago(m, q) {
    if (!esPagoMensual()) {
        return state.S.q[K(m, q)] || { h: {}, otras: 0, bono: 0, dedDetalle: {}, dias: [] };
    }
    const r1 = state.S.q[K(m, 1)] || {};
    const r2 = state.S.q[K(m, 2)] || {};
    const h = { ...(r1.h || {}) };
    Object.keys(r2.h || {}).forEach(k => { h[k] = (h[k] || 0) + (r2.h[k] || 0); });
    const d1 = r1.dedDetalle || (r1.otras ? { varias: r1.otras } : {});
    const d2 = r2.dedDetalle || (r2.otras ? { varias: r2.otras } : {});
    const dedDetalle = {
        fondo: (Number(d1.fondo) || 0) + (Number(d2.fondo) || 0),
        sindicato: (Number(d1.sindicato) || 0) + (Number(d2.sindicato) || 0),
        prestamo: (Number(d1.prestamo) || 0) + (Number(d2.prestamo) || 0),
        seguro: (Number(d1.seguro) || 0) + (Number(d2.seguro) || 0),
        retefuente: (Number(d1.retefuente) || 0) + (Number(d2.retefuente) || 0),
        varias: (Number(d1.varias) || 0) + (Number(d2.varias) || 0),
        notaVarias: d1.notaVarias || d2.notaVarias || ""
    };
    return {
        h,
        bono: (r1.bono || 0) + (r2.bono || 0),
        otras: (r1.otras || 0) + (r2.otras || 0),
        dedDetalle,
        dias: [...(r1.dias || []), ...(r2.dias || [])]
    };
}

// Devengado salarial de un pago (soporta Quincenal y Mensual, y rango de corte opcional para el desprendible)
export function devengo(m, q, rangoOverride = null, horasManualesOverride = null) {
    const sal = state.S.cfg.sal;
    const mensual = esPagoMensual();
    const rango = rangoOverride || getRangoCorte(m, q);
    const r = obtenerRegistroPago(m, q);
    const horasManuales = horasManualesOverride !== null ? horasManualesOverride : (r.h || {});
    const horasTotales = totRango(rango.fIni, rango.fFin, horasManuales);
    const e = ev(sal, horasTotales, m);
    const aj = calcularAjustesNovedades(m, q, rango.fIni, rango.fFin);
    const salNominal = mensual ? Math.floor(sal) : Math.floor(sal / 2);
    const salAjustado = Math.max(0, salNominal - aj.totalDescSalario);
    return {
        e,
        bono: r.bono || 0,
        aj,
        rango,
        horasTotales,
        otras: r.otras || 0,
        dedDetalle: r.dedDetalle || (r.otras ? { varias: r.otras } : {}),
        salNominal,
        salAjustado,
        diasBase: mensual ? 30 : 15,
        descPeriodoHoras: `Corte del ${rango.textoCorte}`,
        base: salAjustado + e.ex + e.rc + (r.bono || 0)
    };
}

// Liquidación completa del pago (m, q), con rango opcional para desprendible 1-15 / 16-30
export function liquidar(m, q, rangoOverride = null, horasManualesOverride = null) {
    const sal = state.S.cfg.sal;
    const mensual = esPagoMensual();
    const d = devengo(m, q, rangoOverride, horasManualesOverride);
    const ibcMes = mensual ? d.base : (devengo(m, 1).base + devengo(m, 2).base);
    const tfsp = tasaFSP(ibcMes);
    const ap = sal <= 2 * SMMLV;
    const axNominal = ap ? (mensual ? Math.round(AUX) : Math.round(AUX / 2)) : 0;
    const ax = ap ? Math.max(0, axNominal - d.aj.totalDescAux) : 0;
    const sa = Math.floor(d.base * 0.04);
    const pe = Math.floor(d.base * 0.04);
    const so = Math.floor(d.base * tfsp);
    const ded = sa + pe + so + d.otras;
    return {
        e: d.e,
        base: d.base,
        salNominal: d.salNominal,
        salAjustado: d.salAjustado,
        diasBase: d.diasBase,
        rango: d.rango,
        horasTotales: d.horasTotales,
        aj: d.aj,
        bono: d.bono,
        ax,
        axNominal,
        ap,
        sa,
        pe,
        so,
        tfsp,
        ibcMes,
        otras: d.otras,
        dedDetalle: d.dedDetalle,
        descPeriodoHoras: d.descPeriodoHoras,
        ded,
        neto: d.base + ax - ded
    };
}

export function clasif(d) {
    if (!d || (d.tipo && d.tipo !== "turno")) return { h: {}, total: 0 };
    if (!d.e || !d.s || d.e === d.s) return { h: {}, total: 0 };
    const [y, mo, da] = d.f.split("-").map(Number);
    const [eh, em] = d.e.split(":").map(Number);
    const [sh, sm] = d.s.split(":").map(Number);
    let a = eh * 60 + em;
    let b = sh * 60 + sm;
    if (b <= a) b += 1440; // cruce de medianoche

    const minsMap = {};
    const NS = Math.round((state.S.cfg.noc > 0 ? state.S.cfg.noc : 19) * 60);
    const TM = Math.round((state.S.cfg.turno > 0 ? state.S.cfg.turno : 9.15) * 60);
    let n = 0, odMins = 0;

    for (let t = a; t < b; t++) {
        const diaExtra = Math.floor(t / 1440);
        const mm = t % 1440;
        const curDate = new Date(y, mo - 1, da + diaExtra);
        const curDateStr = curDate.getFullYear() + "-" + p2(curDate.getMonth() + 1) + "-" + p2(curDate.getDate());

        // Es festivo si es domingo o festivo oficial de Colombia (detección automática)
        const esDom = curDate.getDay() === 0;
        const esFestivoAuto = Boolean(esFestivoColombia(curDateStr));
        const fe = esDom || esFestivoAuto;
        // Regla Talma: festivos oficiales se liquidan sin compensar (1.90 / 2.25) salvo anulación individual en d.sinComp
        const usarSinComp = d.sinComp === true
            ? true
            : (d.sinComp === false ? false : (esFestivoAuto && state.S.cfg.festivoSinComp !== false));

        const no = mm >= NS || mm < 360; // 360 min = 6:00 a.m.
        const ex = n >= TM;
        n++;

        let k = null;
        if (ex) {
            k = no ? (fe ? "he_nocturna_fest" : "he_nocturna") : (fe ? "he_diurna_fest" : "he_diurna");
        } else if (fe) {
            k = usarSinComp
                ? (no ? "rec_noct_fest_sc" : "rec_festivo_sc")
                : (no ? "rec_noct_fest" : "rec_festivo");
        } else if (no) {
            k = "rec_nocturno";
        }

        if (k) minsMap[k] = (minsMap[k] || 0) + 1;
        else odMins += 1;
    }

    // Descuento del break en minutos enteros para evitar residuos de punto flotante
    let rMins = Math.round(state.S.cfg.desc >= 0 ? state.S.cfg.desc : 30);
    rMins -= Math.min(odMins, rMins);
    ["rec_nocturno", "rec_festivo", "rec_noct_fest", "rec_festivo_sc", "rec_noct_fest_sc"].forEach(k => {
        if (rMins > 0 && minsMap[k]) {
            const z = Math.min(minsMap[k], rMins);
            minsMap[k] -= z;
            rMins -= z;
        }
    });

    const h = {};
    Object.keys(minsMap).forEach(k => {
        if (minsMap[k] > 0) h[k] = minsMap[k] / 60;
    });

    return { h, total: (b - a) / 60 };
}

export const tot = r => {
    const o = { ...((r && r.h) || {}) };
    ((r && r.dias) || []).forEach(d => {
        const c = clasif(d).h;
        for (const k in c) o[k] = (o[k] || 0) + c[k];
    });
    return o;
};
