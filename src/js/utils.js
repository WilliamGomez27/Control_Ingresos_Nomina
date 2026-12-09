import { MES, RX_FECHA } from "./config.js";
import { state, $ } from "./state.js";

// Convierte decimal de horas a { h, m }
export function decimalAHrsMins(dec) {
    if (!dec || dec <= 0) return { h: 9, m: 9 };
    // Si viene 9.9 de versiones anteriores, se corrige a 9h 9m
    if (Math.abs(dec - 9.9) < 0.001) return { h: 9, m: 9 };
    const totalMins = Math.round(dec * 60);
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    return { h, m };
}

// Formateadores y utilidades
export const cop = v => (v < 0 ? "-$" : "$") + Math.abs(Math.round(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export const fmtPct = v => (v * 100).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + "%";
export const monto = t => {
    const d = String(t).replace(/\D/g, "");
    return d ? Number(d) : 0;
};

// Convierte string o valor de horas a decimal exacto soportando formato '9:09', '9h 9m', o decimal
export const hrs = t => {
    if (typeof t === "number") {
        if (Math.abs(t - 9.9) < 0.001) return 9.15;
        return t > 0 ? t : 0;
    }
    const s = String(t || "").trim();
    if (s.includes(":")) {
        const [h, m] = s.split(":").map(Number);
        return (h || 0) + (m || 0) / 60;
    }
    if (/(\d+)\s*h\s*(\d+)?/i.test(s)) {
        const m = s.match(/(\d+)\s*h\s*(\d+)?/i);
        return (Number(m[1]) || 0) + (Number(m[2]) || 0) / 60;
    }
    const n = parseFloat(s.replace(",", "."));
    if (Math.abs(n - 9.9) < 0.001) return 9.15;
    return n > 0 ? n : 0;
};

export const rd = v => Math.round(v * 100) / 100;
export const p2 = n => String(n).padStart(2, "0");
export const hm = d => p2(d.getHours()) + ":" + p2(d.getMinutes());

export const ym = m => m.split("-").map(Number);
export const mover = (m, d) => {
    let [y, n] = ym(m);
    n += d;
    if (n < 1) { n = 12; y--; }
    if (n > 12) { n = 1; y++; }
    return y + "-" + p2(n);
};
export const prev = (m, q) => (q === 2 ? [m, 1] : [mover(m, -1), 2]);
export const sig = (m, q) => (q === 1 ? [m, 2] : [mover(m, 1), 1]);
export const ult = (y, n) => (n === 2 ? new Date(y, 2, 0).getDate() : 30);
export const esPagoMensual = () => Boolean(state.S && state.S.cfg && state.S.cfg.frecuenciaPago === "mensual");
export const etiqPago = (m, q) => esPagoMensual()
    ? ("Mes de " + MES[ym(m)[1] - 1])
    : ((q === 1 ? "1.ª Quincena" : "2.ª Quincena") + " de " + MES[ym(m)[1] - 1]);

// Rango calendario natural exacto: 1 al 15, 16 al 30/31, o 1 al 30/31 en pago mensual
export function getRangoNatural(m, q, forzarMensual = null) {
    const [y, n] = ym(m);
    const u = new Date(y, n, 0).getDate();
    const mensual = forzarMensual !== null ? forzarMensual : esPagoMensual();
    if (mensual) {
        return { fIni: m + "-01", fFin: m + "-" + p2(u), textoCorte: `1 al ${u} de ${MES[n - 1]}` };
    }
    if (q === 1) {
        return { fIni: m + "-01", fFin: m + "-15", textoCorte: `1 al 15 de ${MES[n - 1]}` };
    }
    return { fIni: m + "-16", fFin: m + "-" + p2(u), textoCorte: `16 al ${u} de ${MES[n - 1]}` };
}

export const etiq = (m, q) => etiqPago(m, q);
export const fecha = (m, q) => etiqPago(m, q);
export const K = (m, q) => m + "-" + q;
export const clave = f => K(f.slice(0, 7), Number(f.slice(8)) <= 15 ? 1 : 2); // quincena a la que pertenece una fecha

// Cálculo de fechas de corte según los parámetros de la empresa
export function getRangoCorte(m, q) {
    const [y, n] = ym(m);
    const cfg = state.S.cfg || {};
    const modo = cfg.modoCorte || "vencida";
    let fIni, fFin, textoCorte;

    if (esPagoMensual()) {
        if (modo === "personalizada") {
            const c1Ini = cfg.corte1Ini || 24;
            const c2Fin = cfg.corte2Fin || 23;
            const prevM = mover(m, -1);
            const [py, pm] = ym(prevM);
            const uPrev = new Date(py, pm, 0).getDate();
            const dIniReal = Math.min(c1Ini, uPrev);
            const uCur = new Date(y, n, 0).getDate();
            const dFinReal = Math.min(c2Fin, uCur);
            fIni = prevM + "-" + p2(dIniReal);
            fFin = m + "-" + p2(dFinReal);
            textoCorte = `${dIniReal} de ${MES[pm - 1].slice(0, 3)} al ${dFinReal} de ${MES[n - 1].slice(0, 3)}`;
        } else if (modo === "actual") {
            const u = new Date(y, n, 0).getDate();
            fIni = m + "-01";
            fFin = m + "-" + p2(u);
            textoCorte = `1 al ${u} de ${MES[n - 1]}`;
        } else {
            const prevM = mover(m, -1);
            const [py, pm] = ym(prevM);
            const uPrev = new Date(py, pm, 0).getDate();
            fIni = prevM + "-01";
            fFin = prevM + "-" + p2(uPrev);
            textoCorte = `1 al ${uPrev} de ${MES[pm - 1]}`;
        }
        return { fIni, fFin, textoCorte };
    }

    if (modo === "personalizada") {
        const c1Ini = cfg.corte1Ini || 24;
        const c1Fin = cfg.corte1Fin || 9;
        const c2Ini = cfg.corte2Ini || 10;
        const c2Fin = cfg.corte2Fin || 23;

        if (q === 1) {
            const prevM = mover(m, -1);
            const [py, pm] = ym(prevM);
            const uPrev = new Date(py, pm, 0).getDate();
            const dIniReal = Math.min(c1Ini, uPrev);
            fIni = prevM + "-" + p2(dIniReal);
            fFin = m + "-" + p2(c1Fin);
            textoCorte = `${dIniReal} de ${MES[pm - 1].slice(0, 3)} al ${c1Fin} de ${MES[n - 1].slice(0, 3)}`;
        } else {
            fIni = m + "-" + p2(c2Ini);
            fFin = m + "-" + p2(c2Fin);
            textoCorte = `${c2Ini} al ${c2Fin} de ${MES[n - 1]}`;
        }
    } else if (modo === "actual") {
        if (q === 1) {
            fIni = m + "-01";
            fFin = m + "-15";
            textoCorte = `1 al 15 de ${MES[n - 1]}`;
        } else {
            const u = new Date(y, n, 0).getDate();
            fIni = m + "-16";
            fFin = m + "-" + p2(u);
            textoCorte = `16 al ${u} de ${MES[n - 1]}`;
        }
    } else {
        // vencida (por defecto)
        if (q === 1) {
            const prevM = mover(m, -1);
            const [py, pm] = ym(prevM);
            const uPrev = new Date(py, pm, 0).getDate();
            fIni = prevM + "-16";
            fFin = prevM + "-" + p2(uPrev);
            textoCorte = `16 al ${uPrev} de ${MES[pm - 1]}`;
        } else {
            fIni = m + "-01";
            fFin = m + "-15";
            textoCorte = `1 al 15 de ${MES[n - 1]}`;
        }
    }

    return { fIni, fFin, textoCorte };
}

// Escapa texto antes de insertarlo como HTML
export const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const num = (v, min, max, def) => {
    const n = typeof v === "string" ? Number(v.replace(",", ".")) : Number(v);
    return Number.isFinite(n) && n >= min && n <= max ? n : def;
};

export function fechaValida(f) {
    if (typeof f !== "string" || !RX_FECHA.test(f)) return false;
    const [y, m, d] = f.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return y >= 2000 && y <= 2100 && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function sumarDiasFecha(fStr, n) {
    const [y, m, d] = fStr.split("-").map(Number);
    const dt = new Date(y, m - 1, d + n);
    return dt.getFullYear() + "-" + p2(dt.getMonth() + 1) + "-" + p2(dt.getDate());
}

export const hoyISO = () => {
    const d = new Date();
    return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
};

// Toast flotante
let toastTimer;
export function mostrarToast(msg) {
    const t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2800);
}

// Modal de confirmación genérico
let onConfirmModal = null;
export function pedirConfirmacion(titulo, texto, accion, textoOk = "Eliminar") {
    $("modalTitle").textContent = titulo;
    $("modalText").textContent = texto;
    $("modalOk").textContent = textoOk;
    onConfirmModal = accion;
    $("modalConfirm").classList.add("open");
}

export function initModalConfirm() {
    if ($("modalCancel")) {
        $("modalCancel").onclick = () => $("modalConfirm").classList.remove("open");
    }
    if ($("modalOk")) {
        $("modalOk").onclick = () => {
            $("modalConfirm").classList.remove("open");
            if (onConfirmModal) onConfirmModal();
        };
    }
}

// Descarga local de un archivo generado en el navegador (100% offline)
export function descargar(nombre, contenido, tipo) {
    const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
    const a = document.createElement("a");
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copiarTexto(texto) {
    let copiado = false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
            await navigator.clipboard.writeText(texto);
            copiado = true;
        } catch (_) { }
    }
    if (!copiado) {
        try {
            const ta = document.createElement("textarea");
            ta.value = texto;
            ta.style.position = "fixed";
            ta.style.left = "-9999px";
            ta.style.top = "0";
            ta.setAttribute("readonly", "");
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            ta.setSelectionRange(0, ta.value.length);
            copiado = document.execCommand("copy");
            ta.remove();
        } catch (_) { }
    }
    return copiado;
}
