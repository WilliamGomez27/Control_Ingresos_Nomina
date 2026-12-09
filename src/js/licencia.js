import { AUTOR_OFICIAL, REPO_OFICIAL, LIC_SECRET, MASTER_DEV_KEY, PIN_ADMIN_AUTOR, DOMINIOS_AUTORIZADOS } from "./config.js";
import { LS, $ } from "./state.js";
import { mostrarToast } from "./utils.js";

// =============================================================
// MÓDULO DE SEGURIDAD, AUTORÍA Y LICENCIAMIENTO
// Autor Oficial: William Gómez (@WilliamGomez27)
// =============================================================

export function verificarIntegridadAutor() {
    return typeof AUTOR_OFICIAL === "string" && AUTOR_OFICIAL.includes("William") && REPO_OFICIAL.includes("WilliamGomez");
}

export function verificarDominio() {
    if (typeof location === "undefined") return true;
    if (location.protocol === "file:") return true;
    const host = (location.hostname || "").toLowerCase();
    if (!host) return true;
    return DOMINIOS_AUTORIZADOS.some(d => host === d || host.endsWith("." + d));
}

export function formatearCodigoConGuiones(valor, { prefijo = "TLM", bloques = [4, 4], agregarPrefijoAuto = true, preservarPrefijoAlt = null, borrarAtras = false } = {}) {
    const str = String(valor || "").toUpperCase();
    const clean = str.replace(/[^A-Z0-9]/g, "");
    if (!clean) return "";
    if (preservarPrefijoAlt && clean.startsWith(preservarPrefijoAlt)) {
        return str.replace(/[^A-Z0-9-]/g, "").slice(0, 24);
    }
    const maxCuerpo = bloques.reduce((a, b) => a + b, 0);
    let body = "";
    if (prefijo.startsWith(clean) && !clean.startsWith(prefijo)) {
        return clean;
    } else if (clean.startsWith(prefijo)) {
        if (clean === prefijo) return borrarAtras ? prefijo : prefijo + "-";
        body = clean.slice(prefijo.length, prefijo.length + maxCuerpo);
    } else {
        if (!agregarPrefijoAuto) return str.replace(/[^A-Z0-9-]/g, "").slice(0, 24);
        body = clean.slice(0, maxCuerpo);
    }
    const partes = [prefijo];
    let pos = 0;
    for (let i = 0; i < bloques.length; i++) {
        const seg = body.slice(pos, pos + bloques[i]);
        pos += bloques[i];
        if (!seg) break;
        partes.push(seg);
    }
    let res = partes.join("-");
    if (!borrarAtras && body.length > 0 && body.length < maxCuerpo) {
        let sum = 0;
        for (let i = 0; i < bloques.length - 1; i++) {
            sum += bloques[i];
            if (body.length === sum) {
                res += "-";
                break;
            }
        }
    }
    return res;
}

export function generarDeviceId() {
    try {
        let devId = LS.getItem("app_device_id");
        if (devId && /^TLM-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(devId)) return devId;

        const raw = [
            typeof navigator !== "undefined" ? navigator.userAgent : "",
            typeof screen !== "undefined" ? (screen.width + "x" + screen.height) : "",
            typeof navigator !== "undefined" ? navigator.language : "",
            Date.now().toString(36),
            Math.random().toString(36)
        ].join("|");

        let h1 = 0x811c9dc5;
        let h2 = 0x12345678;
        for (let i = 0; i < raw.length; i++) {
            const c = raw.charCodeAt(i);
            h1 = Math.imul(h1 ^ c, 0x01000193);
            h2 = Math.imul(h2 ^ c, 0x5bd1e995);
        }
        const p1 = Math.abs(h1).toString(16).toUpperCase().padStart(4, "0").slice(0, 4);
        const p2 = Math.abs(h2).toString(16).toUpperCase().padStart(4, "0").slice(0, 4);
        devId = `TLM-${p1}-${p2}`;
        LS.setItem("app_device_id", devId);
        return devId;
    } catch (_) {
        return "TLM-8492-AX7K";
    }
}

export function calcularClaveActivacion(deviceId) {
    if (!deviceId || !LIC_SECRET) return "";
    const cleanId = deviceId.trim().toUpperCase();
    const str = cleanId + ":" + LIC_SECRET;
    let h1 = 0x811c9dc5;
    let h2 = 0x55555555;
    for (let i = 0; i < str.length; i++) {
        const c = str.charCodeAt(i);
        h1 = Math.imul(h1 ^ c, 0x01000193);
        h2 = Math.imul(h2 ^ c, 0x27d4eb2d);
    }
    const part1 = Math.abs(h1).toString(16).toUpperCase().padStart(8, "0");
    const part2 = Math.abs(h2).toString(16).toUpperCase().padStart(8, "0");
    return `ACT-${part1.slice(0, 4)}-${part2.slice(0, 4)}-${part1.slice(4, 8)}`;
}

export function validarClaveActivacion(deviceId, clave) {
    if (!clave) return false;
    const cleanClave = clave.trim().toUpperCase();
    if (MASTER_DEV_KEY && cleanClave === MASTER_DEV_KEY) return true;
    const esperada = calcularClaveActivacion(deviceId);
    return Boolean(esperada && cleanClave === esperada);
}

export function estaLicenciaActiva() {
    if (typeof window !== "undefined" && window.__IS_TEST_ENV__) return true;
    try {
        if (LS.getItem("app_licencia_activa") === "true") return true;
    } catch (_) { }
    return false;
}

export function verificarAccesoLicencia() {
    if (!verificarIntegridadAutor()) {
        alert("⚠️ ALERTA DE INTEGRIDAD: El código de la aplicación ha sido alterado. El autor legítimo es William Gómez.");
        document.body.innerHTML = "<div style='padding:40px;text-align:center;font-family:sans-serif;'><h2>⚠️ Copia Alterada No Autorizada</h2><p>Esta aplicación pertenece a William Gómez (@WilliamGomez27).</p></div>";
        return false;
    }

    const devId = generarDeviceId();
    const activa = estaLicenciaActiva();

    if ($("lblDeviceIdModal")) $("lblDeviceIdModal").textContent = devId;
    if ($("lblDeviceIdAjustes")) $("lblDeviceIdAjustes").textContent = devId;

    if ($("btnPedirClaveWhatsApp")) {
        const txt = encodeURIComponent(`Hola William, solicito mi clave de activación para Control de Ingresos Laborales. Mi código de dispositivo es: ${devId}`);
        $("btnPedirClaveWhatsApp").href = `https://wa.me/?text=${txt}`;
    }

    if (!activa) {
        if ($("modalActivacionLicencia")) {
            $("modalActivacionLicencia").style.display = "flex";
            $("modalActivacionLicencia").classList.add("open");
        }
        return false;
    } else {
        if ($("modalActivacionLicencia")) {
            $("modalActivacionLicencia").style.display = "none";
            $("modalActivacionLicencia").classList.remove("open");
        }
        return true;
    }
}

export function iniciarProteccionAnticopia() {
    if (typeof window !== "undefined" && window.__IS_TEST_ENV__) return;
    document.addEventListener("contextmenu", e => {
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        e.preventDefault();
    });
    document.addEventListener("keydown", e => {
        if (e.key === "F12") { e.preventDefault(); return false; }
        if (e.ctrlKey && e.shiftKey && ["I", "J", "C", "i", "j", "c"].includes(e.key)) {
            e.preventDefault();
            return false;
        }
        if (e.ctrlKey && (e.key === "u" || e.key === "U")) {
            e.preventDefault();
            return false;
        }
    });
}

export function initLicenciaUI() {
    if ($("btnCopiarDeviceIdModal")) {
        $("btnCopiarDeviceIdModal").onclick = () => {
            const devId = generarDeviceId();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(devId).then(() => mostrarToast("✓ Código copiado: " + devId));
            } else {
                mostrarToast("Código: " + devId);
            }
        };
    }

    if ($("btnValidarActivacion")) {
        $("btnValidarActivacion").onclick = () => {
            const devId = generarDeviceId();
            const clave = $("inputClaveActivacion") ? $("inputClaveActivacion").value : "";
            if (validarClaveActivacion(devId, clave)) {
                try {
                    LS.setItem("app_licencia_activa", "true");
                    LS.setItem("app_licencia_key", clave.trim().toUpperCase());
                } catch (_) { }
                if ($("modalActivacionLicencia")) {
                    $("modalActivacionLicencia").style.display = "none";
                    $("modalActivacionLicencia").classList.remove("open");
                }
                if ($("msgErrorActivacion")) $("msgErrorActivacion").style.display = "none";
                mostrarToast("✓ ¡Dispositivo activado con éxito! Bienvenido.");
                if ($("badgeEstadoLicencia")) $("badgeEstadoLicencia").textContent = "Activada ✓";
            } else {
                if ($("msgErrorActivacion")) $("msgErrorActivacion").style.display = "block";
                mostrarToast("⚠️ Clave incorrecta para este dispositivo");
            }
        };
        if ($("inputClaveActivacion")) {
            $("inputClaveActivacion").addEventListener("input", e => {
                const del = Boolean(e && e.inputType && e.inputType.startsWith("delete"));
                $("inputClaveActivacion").value = formatearCodigoConGuiones($("inputClaveActivacion").value, {
                    prefijo: "ACT",
                    bloques: [4, 4, 4],
                    agregarPrefijoAuto: false,
                    preservarPrefijoAlt: "WG",
                    borrarAtras: del
                });
            });
            $("inputClaveActivacion").onkeydown = e => {
                if (e.key === "Enter") $("btnValidarActivacion").click();
            };
        }
    }

    if ($("btnCopiarDeviceIdAjustes")) {
        $("btnCopiarDeviceIdAjustes").onclick = () => {
            const devId = generarDeviceId();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(devId).then(() => mostrarToast("✓ Código copiado: " + devId));
            } else {
                mostrarToast("Código: " + devId);
            }
        };
    }

    if (!PIN_ADMIN_AUTOR && $("cardAdminLicencias")) {
        $("cardAdminLicencias").style.display = "none";
    }

    if ($("btnDesbloquearAdminLic")) {
        $("btnDesbloquearAdminLic").onclick = () => {
            const pin = $("pinAdminLic") ? $("pinAdminLic").value.trim() : "";
            if (PIN_ADMIN_AUTOR && pin === PIN_ADMIN_AUTOR) {
                if ($("panelPinAdmin")) $("panelPinAdmin").style.display = "none";
                if ($("panelGenLic")) $("panelGenLic").style.display = "block";
                mostrarToast("✓ Panel de Administrador activado");
            } else {
                mostrarToast("⚠️ PIN de autor incorrecto");
            }
        };
        if ($("pinAdminLic")) {
            $("pinAdminLic").onkeydown = e => { if (e.key === "Enter") $("btnDesbloquearAdminLic").click(); };
        }
    }

    if ($("adminInputDeviceId")) {
        $("adminInputDeviceId").addEventListener("input", e => {
            const del = Boolean(e && e.inputType && e.inputType.startsWith("delete"));
            $("adminInputDeviceId").value = formatearCodigoConGuiones($("adminInputDeviceId").value, {
                prefijo: "TLM",
                bloques: [4, 4],
                agregarPrefijoAuto: true,
                borrarAtras: del
            });
        });
        $("adminInputDeviceId").onkeydown = e => {
            if (e.key === "Enter" && $("btnAdminGenerarClave")) $("btnAdminGenerarClave").click();
        };
    }

    if ($("btnAdminGenerarClave")) {
        $("btnAdminGenerarClave").onclick = () => {
            const rawId = $("adminInputDeviceId") ? $("adminInputDeviceId").value : "";
            const devId = formatearCodigoConGuiones(rawId, { prefijo: "TLM", bloques: [4, 4], agregarPrefijoAuto: true, borrarAtras: false });
            if ($("adminInputDeviceId") && devId) $("adminInputDeviceId").value = devId;
            if (!/^TLM-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(devId)) {
                mostrarToast("⚠️ Formato de ID inválido. Debe ser TLM-XXXX-YYYY");
                return;
            }
            const clave = calcularClaveActivacion(devId);
            if ($("adminClaveTexto")) $("adminClaveTexto").textContent = clave;
            if ($("adminResultadoClave")) $("adminResultadoClave").style.display = "block";
            mostrarToast("✓ Clave generada: " + clave);
        };
    }

    if ($("btnAdminCopiarClave")) {
        $("btnAdminCopiarClave").onclick = () => {
            const clave = $("adminClaveTexto") ? $("adminClaveTexto").textContent : "";
            if (clave && navigator.clipboard) {
                navigator.clipboard.writeText(clave).then(() => mostrarToast("✓ Clave copiada: " + clave));
            }
        };
    }

    if ($("btnAdminCompartirWhatsApp")) {
        $("btnAdminCompartirWhatsApp").onclick = () => {
            const devId = $("adminInputDeviceId") ? $("adminInputDeviceId").value.trim().toUpperCase() : "";
            const clave = $("adminClaveTexto") ? $("adminClaveTexto").textContent : "";
            if (!clave) return;
            const msg = encodeURIComponent(`Hola! Tu clave de activación para Control de Ingresos Laborales (Dispositivo ${devId}) es:\n\n${clave}\n\nIngrésala en la app para desbloquear tu acceso.`);
            window.open(`https://wa.me/?text=${msg}`, "_blank");
        };
    }
}
