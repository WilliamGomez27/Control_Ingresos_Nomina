import "../css/base.css";
import "../css/componentes.css";
import "../css/impresion.css";
import "../css/malla.css";

import { TIPOS, BTN, claseBtn } from "./config.js";
import { state, LS, $, mostrarAviso, uiHooks } from "./state.js";
import { p2 } from "./utils.js";
import { leer, migrarBono, guardar } from "./datos.js";
import { verificarAccesoLicencia, iniciarProteccionAnticopia, initLicenciaUI } from "./licencia.js";
import { pintarPrestaciones, initPrestacionesUI } from "./prestaciones.js";
import {
    aplicarFiltroTurnos,
    pintarGrid,
    jornadas,
    checkHolidayBadge,
    updateLivePreview,
    initCalendarioUI
} from "./calendario.js";
import { construirVolanteImpresion, initVolanteUI } from "./volante.js";
import {
    pintar,
    pintarRecargos,
    historial,
    cargar,
    cargarDetalles,
    activarTab,
    togglePanelDedResumen,
    aplicarCfgUI,
    guardarTodo,
    initResumenUI
} from "./resumen.js";
import { autoSyncCheck, checkUrlSync, initSyncUI } from "./sync.js";
import { initMallaUI } from "./malla.js";
import { initInstalacionUI } from "./instalacion.js";
import { initModalConfirm } from "./utils.js";

// =============================================================
// PUNTO DE ENTRADA E INICIALIZACIÓN DE LA APLICACIÓN
// =============================================================

window.addEventListener("error", e => {
    if (/ResizeObserver/.test(e.message || "")) return;
    mostrarAviso("Algo falló al abrir o usar la app. Tus datos guardados no se borraron.", e.message || "error desconocido");
});
window.addEventListener("unhandledrejection", e => {
    mostrarAviso("Algo falló al abrir o usar la app. Tus datos guardados no se borraron.", String((e.reason && e.reason.message) || e.reason));
});

// Enlazar callbacks compartidos entre módulos
uiHooks.pintar = pintar;
uiHooks.historial = historial;
uiHooks.cargarDetalles = cargarDetalles;
uiHooks.cargar = cargar;
uiHooks.aplicarCfgUI = aplicarCfgUI;
uiHooks.activarTab = activarTab;
uiHooks.autoSyncCheck = autoSyncCheck;
uiHooks.pintarGrid = pintarGrid;
uiHooks.jornadas = jornadas;
uiHooks.checkHolidayBadge = checkHolidayBadge;
uiHooks.updateLivePreview = updateLivePreview;
uiHooks.pintarPrestaciones = pintarPrestaciones;
uiHooks.pintarRecargos = pintarRecargos;
uiHooks.construirVolanteImpresion = construirVolanteImpresion;

function initThemeAndSoporte() {
    const updateThemeIcon = isDark => {
        if ($("themeIcon")) $("themeIcon").textContent = isDark ? "☀️" : "🌙";
        if ($("themeText")) $("themeText").textContent = isDark ? "Claro" : "Oscuro";
    };

    const savedTheme = LS.getItem("theme_mode");
    if (savedTheme) {
        document.documentElement.setAttribute("data-theme", savedTheme);
        updateThemeIcon(savedTheme === "dark");
    } else {
        const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
        updateThemeIcon(prefersDark);
    }

    if ($("themeToggle")) {
        $("themeToggle").onclick = () => {
            const current = document.documentElement.getAttribute("data-theme");
            const isDark = current === "dark" || (!current && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
            const next = isDark ? "light" : "dark";
            document.documentElement.setAttribute("data-theme", next);
            LS.setItem("theme_mode", next);
            updateThemeIcon(next === "dark");
        };
    }

    const btnInfoSoporteHeader = $("btnInfoSoporteHeader");
    const popoverInfoSoporteHeader = $("popoverInfoSoporteHeader");
    if (btnInfoSoporteHeader && popoverInfoSoporteHeader) {
        btnInfoSoporteHeader.onclick = e => {
            e.stopPropagation();
            popoverInfoSoporteHeader.classList.toggle("show");
        };
        document.addEventListener("click", e => {
            if (!popoverInfoSoporteHeader.contains(e.target) && e.target !== btnInfoSoporteHeader) {
                popoverInfoSoporteHeader.classList.remove("show");
            }
        });
        document.addEventListener("keydown", e => {
            if (e.key === "Escape" && popoverInfoSoporteHeader.classList.contains("show")) {
                popoverInfoSoporteHeader.classList.remove("show");
            }
        });
    }
}

function buildDynamicContainers() {
    if ($("btns")) {
        $("btns").innerHTML = "";
        BTN.forEach(b => {
            const e = document.createElement("button");
            e.id = "b_" + b[0];
            e.className = claseBtn(b[0]);
            e.innerHTML = `<span class="metric-label">${b[1]}</span><span class="metric-val">$0</span>`;
            e.onclick = () => {
                if (b[0] === "hist") {
                    activarTab("view-horas");
                    return;
                }
                state.sel = b[0];
                try { LS.setItem("ultima_sel", state.sel); } catch (_) { }
                pintar();
                if (b[0] === "ded") {
                    togglePanelDedResumen(true);
                } else if ($("panelDeduccionesResumen")) {
                    $("panelDeduccionesResumen").style.display = "none";
                    if ($("lblBtnToggleDedResumen")) $("lblBtnToggleDedResumen").textContent = "📋 Editar deducciones ▾";
                }
            };
            $("btns").appendChild(e);
        });
    }

    if ($("horas") && $("recAuto")) {
        $("horas").innerHTML = "";
        $("recAuto").innerHTML = "";
        TIPOS.forEach(t => {
            const w = document.createElement("div");
            if (t[3]) {
                w.innerHTML = `<label for="h_${t[0]}" id="lbl_${t[0]}">${t[1]}</label><input type="text" id="h_${t[0]}" inputmode="decimal" value="0">`;
                $("horas").appendChild(w);
            } else {
                w.innerHTML = `<label for="h_${t[0]}" id="lbl_${t[0]}">${t[1]}</label><input type="text" id="h_${t[0]}" value="0 h" readonly tabindex="-1"><span class="ro-val" id="v_${t[0]}">$0</span>`;
                $("recAuto").appendChild(w);
            }
        });
    }
}

const MENSAJE_ACTUALIZACION = "Hola William Gomez te invita a probar su nueva version XD";
export function mostrarAvisoActualizacion() {
    if (!document.body) return null;
    const existente = document.getElementById("avisoActualizacion");
    if (existente) return existente;

    const aviso = document.createElement("div");
    aviso.id = "avisoActualizacion";
    aviso.setAttribute("role", "status");
    aviso.setAttribute("aria-live", "polite");

    const msg = document.createElement("span");
    msg.className = "aviso-act-msg";
    msg.textContent = MENSAJE_ACTUALIZACION;

    const acciones = document.createElement("div");
    acciones.className = "aviso-act-acciones";

    const btnRecargar = document.createElement("button");
    btnRecargar.type = "button";
    btnRecargar.id = "btnRecargarApp";
    btnRecargar.className = "aviso-act-btn";
    btnRecargar.textContent = "Recargar";
    btnRecargar.addEventListener("click", () => location.reload());

    const btnCerrar = document.createElement("button");
    btnCerrar.type = "button";
    btnCerrar.id = "btnCerrarAvisoAct";
    btnCerrar.className = "aviso-act-cerrar";
    btnCerrar.setAttribute("aria-label", "Cerrar aviso de actualización");
    btnCerrar.textContent = "✕";
    btnCerrar.addEventListener("click", () => aviso.remove());

    acciones.append(btnRecargar, btnCerrar);
    aviso.append(msg, acciones);
    document.body.appendChild(aviso);
    return aviso;
}

function initServiceWorker() {
    const isDev = Boolean(import.meta.env && import.meta.env.DEV);
    if (isDev) return;
    if ("serviceWorker" in navigator && (location.protocol === "http:" || location.protocol === "https:")) {
        const hadController = Boolean(navigator.serviceWorker.controller);
        let swAvisoNotificado = false;
        const notificarNuevaVersion = () => {
            if (!hadController || swAvisoNotificado) return;
            swAvisoNotificado = true;
            mostrarAvisoActualizacion();
        };

        navigator.serviceWorker.addEventListener("controllerchange", notificarNuevaVersion);

        navigator.serviceWorker.register("sw.js", { scope: "./" })
            .then(reg => {
                console.log("PWA Service Worker activo:", reg.scope);
                if (reg.waiting) notificarNuevaVersion();
                reg.addEventListener("updatefound", () => {
                    const nuevoWorker = reg.installing;
                    if (!nuevoWorker) return;
                    nuevoWorker.addEventListener("statechange", () => {
                        if (nuevoWorker.state === "installed") {
                            notificarNuevaVersion();
                        }
                    });
                });
                if (typeof reg.update === "function") {
                    reg.update().catch(() => {});
                }
            })
            .catch(err => console.warn("PWA Service Worker no registrado:", err));
    }
}

export function initApp() {
    initModalConfirm();
    initThemeAndSoporte();
    buildDynamicContainers();

    leer();
    if (state.bonoLegado > 0) {
        migrarBono(state.bonoLegado);
        state.bonoLegado = 0;
        guardar(true);
    }
    aplicarCfgUI();

    const hoy = new Date();
    state.hoy = hoy;
    const mHoy = hoy.getFullYear() + "-" + p2(hoy.getMonth() + 1);
    const qHoy = hoy.getDate() <= 15 ? 1 : 2;

    const ultM = LS.getItem("ultimo_M");
    const ultQ = Number(LS.getItem("ultimo_Q"));

    const selGuardada = LS.getItem("ultima_sel");
    if (["base", "extra", "recargo", "aux", "ded"].includes(selGuardada)) state.sel = selGuardada;

    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(ultM || "") && (ultQ === 1 || ultQ === 2)) {
        state.M = ultM;
        state.Q = ultQ;
    } else {
        const periodosConDatos = Object.keys(state.S.q || {}).filter(k => {
            const reg = state.S.q[k];
            return reg && ((reg.dias && reg.dias.length > 0) || reg.bono > 0 || reg.otras > 0 || Object.values(reg.h || {}).some(v => v > 0));
        }).sort();

        if (periodosConDatos.length > 0) {
            const ultimoK = periodosConDatos[periodosConDatos.length - 1];
            state.M = ultimoK.slice(0, 7);
            state.Q = Number(ultimoK.slice(8)) || 1;
        } else {
            state.M = mHoy;
            state.Q = qHoy;
        }
    }

    const ultMesTurnos = LS.getItem("ultimo_mes_turnos");
    state.M_turnos = (/^\d{4}-(0[1-9]|1[0-2])$/.test(ultMesTurnos || "")) ? ultMesTurnos : state.M;
    const ultFiltroTurnos = LS.getItem("filtro_turnos_vista");
    state.filtroTurnosVista = ["q1", "q2", "mes"].includes(ultFiltroTurnos) ? ultFiltroTurnos : (state.Q === 2 ? "q2" : "q1");

    if ($("mesTurnos")) $("mesTurnos").value = state.M_turnos;
    aplicarFiltroTurnos(state.filtroTurnosVista, false);

    const ultJf = LS.getItem("ultimo_jf");
    const hoyStr = hoy.getFullYear() + "-" + p2(hoy.getMonth() + 1) + "-" + p2(hoy.getDate());
    let jfInicial = hoyStr;
    if (/^\d{4}-\d{2}-\d{2}$/.test(ultJf || "")) {
        jfInicial = ultJf;
    } else {
        jfInicial = state.filtroTurnosVista === "q2" ? (state.M_turnos + "-16") : (state.M_turnos + "-01");
    }
    if ($("jf")) $("jf").value = jfInicial;

    const ultMDet = LS.getItem("ultimo_M_det");
    const ultQDet = Number(LS.getItem("ultimo_Q_det"));
    state.M_det = (/^\d{4}-(0[1-9]|1[0-2])$/.test(ultMDet || "")) ? ultMDet : state.M;
    state.Q_det = (ultQDet === 1 || ultQDet === 2) ? ultQDet : state.Q;
    if ($("mesDetalles")) $("mesDetalles").value = state.M_det;
    if ($("q1Detalles")) $("q1Detalles").className = state.Q_det === 1 ? "on" : "";
    if ($("q2Detalles")) $("q2Detalles").className = state.Q_det === 2 ? "on" : "";

    initResumenUI();
    initCalendarioUI();
    initPrestacionesUI();
    initVolanteUI();
    initSyncUI();
    initInstalacionUI();
    initMallaUI();
    initLicenciaUI();

    window.addEventListener("beforeunload", guardarTodo);
    window.addEventListener("pagehide", guardarTodo);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") guardarTodo(); });

    cargar();
    cargarDetalles();
    {
        const vistasOk = [...document.querySelectorAll(".tab-btn")].map(b => b.dataset.view);
        const hashVista = location.hash ? location.hash.slice(1) : "";
        const vg = LS.getItem("ultima_vista");
        const vInicial = vistasOk.includes(hashVista) ? hashVista : (vistasOk.includes(vg) ? vg : "view-resumen");
        activarTab(vInicial, true);
    }
    window.addEventListener("hashchange", () => {
        const h = location.hash ? location.hash.slice(1) : "";
        const vistasOk = [...document.querySelectorAll(".tab-btn")].map(b => b.dataset.view);
        if (vistasOk.includes(h)) activarTab(h);
    });

    window.__appLista = true;
    if (window.__sinAlmacenamiento) {
        mostrarAviso("Tu navegador bloquea el almacenamiento: lo que registres no se guardará al cerrar la página. Ábrela en Chrome o en otro navegador.", "", "warn");
    }
    checkUrlSync();

    iniciarProteccionAnticopia();
    verificarAccesoLicencia();
    initServiceWorker();
}

if (typeof document !== "undefined" && !(typeof window !== "undefined" && window.__IS_TEST_ENV__)) {
    initApp();
}
