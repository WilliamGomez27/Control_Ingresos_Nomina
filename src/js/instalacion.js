import { $ } from "./state.js";
import { descargar, mostrarToast } from "./utils.js";

// =============================================================
// MODAL DE INSTALACIÓN PWA Y ACCESO DIRECTO DE ESCRITORIO
// =============================================================

let deferredPrompt = null;

export function abrirModalInstalacion() {
    $("modalInstalar").classList.add("open");
}

export function cerrarModalInstalacion() {
    $("modalInstalar").classList.remove("open");
}

export function descargarAccesoDirecto() {
    const loc = window.location.href;
    const shortcut = `[InternetShortcut]\r\nURL=${loc}\r\nIconIndex=0\r\n`;
    descargar("Control de Ingresos Laborales.url", shortcut, "application/internet-shortcut");
    mostrarToast("Acceso directo de Windows descargado. Muévelo a tu escritorio.");
}

export function initInstalacionUI() {
    window.addEventListener("beforeinstallprompt", e => {
        e.preventDefault();
        deferredPrompt = e;
        if ($("boxPwaNative")) $("boxPwaNative").style.display = "block";
        if ($("btnInstalarHeaderTxt")) $("btnInstalarHeaderTxt").textContent = "Instalar App";
    });

    window.addEventListener("appinstalled", () => {
        deferredPrompt = null;
        if ($("boxPwaNative")) $("boxPwaNative").style.display = "none";
        mostrarToast("¡Aplicación instalada exitosamente!");
    });

    if ($("btnInstalarHeader")) {
        $("btnInstalarHeader").onclick = () => {
            if (deferredPrompt) {
                deferredPrompt.prompt();
                deferredPrompt.userChoice.then(choiceResult => {
                    if (choiceResult && choiceResult.outcome === "accepted") {
                        deferredPrompt = null;
                    }
                });
            } else {
                abrirModalInstalacion();
            }
        };
    }

    if ($("btnAbrirInstalarAjustes")) $("btnAbrirInstalarAjustes").onclick = abrirModalInstalacion;
    if ($("btnDescargarAccesoDirectoAjustes")) $("btnDescargarAccesoDirectoAjustes").onclick = descargarAccesoDirecto;
    if ($("btnDescargarAccesoDirectoModal")) $("btnDescargarAccesoDirectoModal").onclick = descargarAccesoDirecto;

    if ($("btnInstalarPwaDirecto")) {
        $("btnInstalarPwaDirecto").onclick = () => {
            if (deferredPrompt) {
                deferredPrompt.prompt();
                deferredPrompt.userChoice.then(choiceResult => {
                    if (choiceResult && choiceResult.outcome === "accepted") {
                        deferredPrompt = null;
                        cerrarModalInstalacion();
                    }
                });
            }
        };
    }

    if ($("modalInstalarCerrar")) $("modalInstalarCerrar").onclick = cerrarModalInstalacion;
    if ($("modalInstalarCerrarX")) $("modalInstalarCerrarX").onclick = cerrarModalInstalacion;

    document.querySelectorAll(".inst-tab-btn").forEach(btn => {
        btn.onclick = () => {
            document.querySelectorAll(".inst-tab-btn").forEach(b => b.classList.remove("active"));
            document.querySelectorAll(".inst-panel").forEach(p => p.style.display = "none");
            btn.classList.add("active");
            const target = $(btn.dataset.instTab);
            if (target) target.style.display = "block";
        };
    });
}
