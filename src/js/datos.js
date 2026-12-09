import { CFG_DEF, TIPOS, EXT, MAX_PESOS, MAX_HORAS, RX_HORA, RX_CLAVE, VER } from "./config.js";
import { state, LS, $, uiHooks } from "./state.js";
import { num, fechaValida, clave, K, mostrarToast } from "./utils.js";

// -------------------------------------------------------------
// VALIDACIÓN Y SANEAMIENTO DE DATOS (localStorage y respaldos)
// -------------------------------------------------------------

// Huella de la malla: lo que la programación dijo para el día (para no pisar ajustes del usuario al recargar)
export function sanearProg(p) {
    if (!p || typeof p !== "object") return null;
    if (p.t === "turno") return (RX_HORA.test(p.e) && RX_HORA.test(p.s) && p.e !== p.s) ? { t: "turno", e: p.e, s: p.s } : null;
    return ["descanso", "ausencia", "incapacidad"].includes(p.t) ? { t: p.t } : null;
}

export function sanearDed(d) {
    d = d && typeof d === "object" ? d : {};
    return {
        fondo: Math.round(num(d.fondo, 0, MAX_PESOS, 0)),
        sindicato: Math.round(num(d.sindicato, 0, MAX_PESOS, 0)),
        prestamo: Math.round(num(d.prestamo, 0, MAX_PESOS, 0)),
        seguro: Math.round(num(d.seguro, 0, MAX_PESOS, 0)),
        retefuente: Math.round(num(d.retefuente, 0, MAX_PESOS, 0)),
        varias: Math.round(num(d.varias, 0, MAX_PESOS, 0)),
        notaVarias: typeof d.notaVarias === "string" ? d.notaVarias.slice(0, 100) : ""
    };
}

export function sanearCfg(c) {
    c = c && typeof c === "object" ? c : {};
    const modo = ["vencida", "actual", "personalizada"].includes(c.modoCorte) ? c.modoCorte : CFG_DEF.modoCorte;
    const fechaIng = (typeof c.fechaIngreso === "string" && fechaValida(c.fechaIngreso)) ? c.fechaIngreso : "";
    return {
        sal: Math.round(num(c.sal, 0, MAX_PESOS, CFG_DEF.sal)),
        fechaIngreso: fechaIng,
        turno: num(c.turno, 1, 24, CFG_DEF.turno),
        desc: Math.round(num(c.desc, 0, 240, CFG_DEF.desc)),
        diasSemana: [5, 6].includes(Number(c.diasSemana)) ? Number(c.diasSemana) : (CFG_DEF.diasSemana || 5),
        noc: 19,
        div: 210,
        frecuenciaPago: c.frecuenciaPago === "mensual" ? "mensual" : "quincenal",
        festivoSinComp: c.festivoSinComp !== false,
        modoCorte: modo,
        corte1Ini: Math.round(num(c.corte1Ini, 1, 31, CFG_DEF.corte1Ini)),
        corte1Fin: Math.round(num(c.corte1Fin, 1, 31, CFG_DEF.corte1Fin)),
        corte2Ini: Math.round(num(c.corte2Ini, 1, 31, CFG_DEF.corte2Ini)),
        corte2Fin: Math.round(num(c.corte2Fin, 1, 31, CFG_DEF.corte2Fin)),
        dedFijas: c.dedFijas && typeof c.dedFijas === "object" ? sanearDed(c.dedFijas) : {},
        v: VER
    };
}

export const periodoVacio = r => !r || (!(r.dias && r.dias.length) && !r.otras && !r.bono
    && !Object.values(r.h || {}).some(v => v > 0));

// Valida y normaliza datos externos. Devuelve { S, bonoLegado, omitidos } o null si la estructura no es válida.
export function sanear(raw) {
    if (!raw || typeof raw !== "object" || !raw.cfg || typeof raw.cfg !== "object"
        || !raw.q || typeof raw.q !== "object" || Array.isArray(raw.q)) return null;

    const q = {};
    let omitidos = 0;
    const reg = k => q[k] || (q[k] = { h: {}, otras: 0, bono: 0, dias: [] });

    Object.keys(raw.q).forEach(k => {
        const r = raw.q[k];
        if (!RX_CLAVE.test(k) || !r || typeof r !== "object") { omitidos++; return; }
        const p = reg(k);
        if (r.h && typeof r.h === "object") {
            TIPOS.forEach(t => {
                const n = num(r.h[t[0]], 0, MAX_HORAS, 0);
                if (n > 0) p.h[t[0]] = n;
            });
        }
        p.otras = Math.round(num(r.otras, 0, MAX_PESOS, 0));
        p.dedDetalle = r.dedDetalle && typeof r.dedDetalle === "object"
            ? sanearDed(r.dedDetalle)
            : (p.otras ? { varias: p.otras } : {});
        p.bono = Math.round(num(r.bono, 0, MAX_PESOS, 0));
        (Array.isArray(r.dias) ? r.dias : []).forEach(d => {
            if (!d || typeof d !== "object" || !fechaValida(d.f)) { omitidos++; return; }
            const tipo = d.tipo || "turno";
            const prog = sanearProg(d.prog);
            const destino = reg(clave(d.f));
            destino.dias = destino.dias.filter(x => x.f !== d.f);
            if (tipo === "turno") {
                if (!RX_HORA.test(d.e) || !RX_HORA.test(d.s) || d.e === d.s) { omitidos++; return; }
                destino.dias.push({ f: d.f, tipo: "turno", e: d.e, s: d.s, ...(typeof d.nota === "string" && d.nota.trim() ? { nota: d.nota.trim().slice(0, 60) } : {}), ...(typeof d.sinComp === "boolean" ? { sinComp: d.sinComp } : {}), ...(prog ? { prog } : {}) });
            } else if (tipo === "descanso") {
                destino.dias.push({ f: d.f, tipo: "descanso", nota: typeof d.nota === "string" ? d.nota.slice(0, 100) : "", ...(prog ? { prog } : {}) });
            } else if (tipo === "ausencia") {
                destino.dias.push({
                    f: d.f,
                    tipo: "ausencia",
                    nota: typeof d.nota === "string" ? d.nota.slice(0, 100) : "",
                    descSal: d.descSal !== false,
                    descAux: d.descAux !== false,
                    ...(prog ? { prog } : {})
                });
            } else if (tipo === "incapacidad") {
                const pct = d.pct === 100 || d.pct === "100" ? 100 : 66.67;
                destino.dias.push({
                    f: d.f,
                    tipo: "incapacidad",
                    pct,
                    subtipo: d.subtipo === "laboral" ? "laboral" : "general",
                    nota: typeof d.nota === "string" ? d.nota.slice(0, 100) : "",
                    descAux: d.descAux !== false,
                    ...(prog ? { prog } : {})
                });
            }
        });
    });

    Object.keys(q).forEach(k => {
        q[k].dias.sort((a, b) => (a.f < b.f ? -1 : 1));
        if (periodoVacio(q[k])) delete q[k];
    });

    const vAnt = Number(raw.cfg.v) || 0;
    return {
        S: { cfg: sanearCfg(raw.cfg), q },
        bonoLegado: vAnt < 5 ? Math.round(num(raw.cfg.bono, 0, MAX_PESOS, 0)) : 0,
        omitidos
    };
}

// La bonificación antes era fija en la configuración; ahora es ocasional por pago
export function migrarBono(b) {
    if (!(b > 0)) return;
    const k = K(state.M, state.Q);
    const r = state.S.q[k] || (state.S.q[k] = { h: {}, otras: 0, bono: 0, dias: [] });
    if (!r.bono) r.bono = b;
}

export function leer() {
    let txt = null;
    try {
        txt = LS.getItem("ingresos_q");
        if (!txt) return;
        const res = sanear(JSON.parse(txt));
        if (!res) throw new Error("estructura no válida");
        state.S = res.S;
        state.bonoLegado = res.bonoLegado;
        if (res.omitidos) console.warn("Registros no válidos omitidos:", res.omitidos);
    } catch (e) {
        console.error("Error al leer localStorage", e);
        // Conserva una copia de los datos dañados para no perderlos al volver a guardar
        try { if (txt) LS.setItem("ingresos_q_respaldo_danado", txt); } catch (_) { }
        mostrarToast("Datos guardados dañados: se conservó una copia interna");
    }
}

export function guardar(silent = false) {
    try {
        LS.setItem("ingresos_q", JSON.stringify(state.S));
        if (state.M) LS.setItem("ultimo_M", state.M);
        if (state.Q) LS.setItem("ultimo_Q", String(state.Q));
        if (!silent) mostrarToast("Guardado en este dispositivo");
        uiHooks.autoSyncCheck();
        return true;
    } catch (e) {
        mostrarToast("No se pudo guardar en el navegador");
        return false;
    }
}

// Preserva horas heredadas si existen registros previos en almacenamiento
export function horasAct() {
    const h = {};
    const targetM = (typeof document !== "undefined" && document.querySelector("#view-horas.active") && state.M_det) ? state.M_det : state.M;
    const targetQ = (typeof document !== "undefined" && document.querySelector("#view-horas.active") && state.Q_det) ? state.Q_det : state.Q;
    const regH = (targetM && state.S.q && state.S.q[K(targetM, targetQ)] && state.S.q[K(targetM, targetQ)].h) || {};
    EXT.forEach(t => {
        const el = $("h_" + t[0]);
        const n = el ? num(el.value, 0, MAX_HORAS, 0) : num(regH[t[0]], 0, MAX_HORAS, 0);
        if (n > 0) h[t[0]] = n;
    });
    return h;
}
