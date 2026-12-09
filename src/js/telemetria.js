import { APP_VERSION, TELEMETRIA_URL } from "./config.js";
import { LS } from "./state.js";
import { p2 } from "./utils.js";
import { generarDeviceId, estaLicenciaActiva } from "./licencia.js";

// =============================================================
// TELEMETRÍA ANÓNIMA DIARIA (SIN DATOS PERSONALES NI BLOQUEOS)
// =============================================================

export function obtenerFechaLocalHoy(fechaRef = new Date()) {
    const dt = fechaRef instanceof Date ? fechaRef : new Date(fechaRef);
    return dt.getFullYear() + "-" + p2(dt.getMonth() + 1) + "-" + p2(dt.getDate());
}

export function detectarModoUso() {
    try {
        const isStandalone = (typeof window !== "undefined" && window.matchMedia && window.matchMedia("(display-mode: standalone)").matches)
            || (typeof navigator !== "undefined" && navigator.standalone === true);
        if (isStandalone) return "pwa";
        if (typeof location !== "undefined" && location.protocol === "file:") return "local";
    } catch (_) { }
    return "web";
}

// Construye un payload estrictamente técnico y anónimo (cero datos laborales o personales)
export function construirPayloadTelemetria({ fechaRef = new Date(), deviceId = null, licActiva = null } = {}) {
    const id = deviceId || generarDeviceId();
    const host = (typeof location !== "undefined" && location.hostname) ? location.hostname.toLowerCase() : "local";
    return {
        tipo: "uso_diario",
        deviceId: id,
        version: APP_VERSION,
        fecha: obtenerFechaLocalHoy(fechaRef),
        modo: detectarModoUso(),
        host,
        activa: Boolean(licActiva !== null ? licActiva : estaLicenciaActiva())
    };
}

export function debeEnviarPingHoy(hoyStr) {
    try {
        return LS.getItem("app_last_ping_day") !== hoyStr;
    } catch (_) {
        return false;
    }
}

export function obtenerUrlTelemetria(urlOverride = "") {
    let custom = "";
    try { custom = LS.getItem("app_telemetria_url") || ""; } catch (_) { }
    const url = String(urlOverride || TELEMETRIA_URL || custom || "").trim();
    return /^https:\/\/.+/.test(url) ? url : "";
}

export function esEntornoTelemetriaActivo({ permitirEnTest = false } = {}) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
    if (!permitirEnTest) {
        if (typeof window === "undefined" || window.__IS_TEST_ENV__) return false;
        const host = (typeof location !== "undefined" && location.hostname) ? location.hostname.toLowerCase() : "";
        if (host === "localhost" || host === "127.0.0.1") return false;
    }
    return true;
}

// Envía como máximo 1 ping diario en segundo plano usando mode:"no-cors" (compatible con Google Apps Script)
export async function enviarTelemetriaDiaria({ urlOverride = "", fetchImpl = null, fechaRef = new Date(), force = false } = {}) {
    try {
        const url = obtenerUrlTelemetria(urlOverride);
        if (!url) return { enviado: false, motivo: "sin_url" };
        if (!esEntornoTelemetriaActivo({ permitirEnTest: Boolean(fetchImpl) })) return { enviado: false, motivo: "entorno_excluido" };

        const hoyStr = obtenerFechaLocalHoy(fechaRef);
        if (!force && !debeEnviarPingHoy(hoyStr)) return { enviado: false, motivo: "ya_enviado_hoy" };

        const fnFetch = fetchImpl || (typeof fetch === "function" ? fetch : null);
        if (!fnFetch) return { enviado: false, motivo: "sin_fetch" };

        const payload = construirPayloadTelemetria({ fechaRef });
        await fnFetch(url, {
            method: "POST",
            mode: "no-cors",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload),
            keepalive: true
        });
        try { LS.setItem("app_last_ping_day", hoyStr); } catch (_) { }
        return { enviado: true, payload };
    } catch (_) {
        return { enviado: false, motivo: "error_red" };
    }
}

export function programarTelemetriaDiaria() {
    try {
        if (!obtenerUrlTelemetria() || !esEntornoTelemetriaActivo()) return;
        setTimeout(() => { enviarTelemetriaDiaria(); }, 2500);
    } catch (_) { }
}
