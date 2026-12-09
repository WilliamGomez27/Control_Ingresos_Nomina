import { CFG_DEF } from "./config.js";

// ===== Robustez al abrir la app =====
// Aviso visible si algo falla (en vez de dejar la pantalla a medias)
export function mostrarAviso(msg, detalle, tipo) {
    let b = document.getElementById("avisoFallo");
    if (!b) {
        b = document.createElement("div");
        b.id = "avisoFallo";
        b.setAttribute("role", "alert");
        document.body.insertBefore(b, document.body.firstChild);
    }
    b.className = tipo === "warn" ? "warn" : "";
    b.textContent = "";
    const t = document.createElement("div");
    t.textContent = msg;
    b.appendChild(t);
    if (detalle) {
        const d = document.createElement("small");
        d.textContent = "Detalle: " + detalle;
        b.appendChild(d);
    }
    const r = document.createElement("button");
    r.type = "button";
    r.textContent = "Recargar";
    r.onclick = () => location.reload();
    b.appendChild(r);
}

// Almacenamiento seguro: si el navegador lo bloquea, la app sigue funcionando (sin guardar) y avisa
export const LS = (() => {
    try {
        const t = window.localStorage;
        t.setItem("__prueba", "1");
        t.removeItem("__prueba");
        return t;
    } catch (_) {
        if (typeof window !== "undefined") window.__sinAlmacenamiento = true;
        const m = {};
        return {
            getItem: k => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null),
            setItem: (k, v) => { m[k] = String(v); },
            removeItem: k => { delete m[k]; }
        };
    }
})();

export const $ = id => document.getElementById(id);

// Estado global mutable compartido entre módulos
export const state = {
    sel: "base",
    M: "",
    Q: 1,
    R: {},
    S: { cfg: { ...CFG_DEF, dedFijas: {} }, q: {} },
    bonoLegado: 0, // bonificación fija de versiones anteriores (se migra al período actual)
    M_turnos: null,
    filtroTurnosVista: "q1", // "q1" | "q2" | "mes"
    M_det: null,
    Q_det: 1,
    horasSucias: false,
    periodoHoras: null,
    regTipoActual: "turno",
    zoomDiaActual: null,
    volanteOrigenActual: "auto", // "detalles" | "resumen" | "auto"
    modoPrestaciones: "proy", // "proy" | "acum"
    hoy: new Date()
};

// Registro de callbacks de UI para evitar dependencias circulares entre módulos
export const uiHooks = {
    pintar: () => {},
    historial: () => {},
    cargarDetalles: () => {},
    cargar: () => {},
    aplicarCfgUI: () => {},
    activarTab: () => {},
    autoSyncCheck: () => {},
    pintarGrid: () => {},
    jornadas: () => {},
    checkHolidayBadge: () => {},
    updateLivePreview: () => {},
    pintarPrestaciones: () => {},
    pintarRecargos: () => {},
    construirVolanteImpresion: () => {}
};
