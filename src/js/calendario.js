import { MES, TIPOS, SMMLV, AUX, RX_HORA, getTasaDominical } from "./config.js";
import { state, LS, $, uiHooks } from "./state.js";
import { cop, rd, p2, hm, ym, K, esc, fechaValida, sumarDiasFecha, mostrarToast, pedirConfirmacion } from "./utils.js";
import { esFestivoColombia } from "./festivos.js";
import { clasif, ev } from "./calculos.js";
import { guardar } from "./datos.js";

// =============================================================
// CALENDARIO, FORMULARIO DE TURNOS / NOVEDADES Y MODAL ZOOM
// =============================================================

let timerMsgTurno = null;

export function aplicarFiltroTurnos(filtro, guardarLS = true) {
    state.filtroTurnosVista = ["q1", "q2", "mes"].includes(filtro) ? filtro : "q1";
    if (guardarLS) {
        try { LS.setItem("filtro_turnos_vista", state.filtroTurnosVista); } catch (_) { }
    }
    if ($("filtroTurnosQ1")) $("filtroTurnosQ1").classList.toggle("on", state.filtroTurnosVista === "q1");
    if ($("filtroTurnosQ2")) $("filtroTurnosQ2").classList.toggle("on", state.filtroTurnosVista === "q2");
    if ($("filtroTurnosMes")) $("filtroTurnosMes").classList.toggle("on", state.filtroTurnosVista === "mes");
    pintarGrid();
    jornadas();
}

export function fijarFechaTurno(nuevaFecha, guardarLS = true) {
    if ($("jf") && nuevaFecha) $("jf").value = nuevaFecha;
    if ($("jn_f1") && nuevaFecha && (!state.regTipoActual || state.regTipoActual === "turno" || !$("jn_f2").value)) {
        $("jn_f1").value = nuevaFecha;
    }
    if (guardarLS && nuevaFecha) {
        try { LS.setItem("ultimo_jf", nuevaFecha); } catch (_) { }
    }
    checkHolidayBadge();
    updateLivePreview();
    pintarGrid();
}

export function pintarGrid() {
    const c = $("jGrid");
    if (!c) return;
    const hoy = state.hoy || new Date();
    const mVal = ($("mesTurnos") && $("mesTurnos").value) || state.M_turnos || state.M || (hoy.getFullYear() + "-" + p2(hoy.getMonth() + 1));
    const [y, mo] = ym(mVal);
    const ultDia = new Date(y, mo, 0).getDate();

    let ini = 1, fin = ultDia;
    if (state.filtroTurnosVista === "q1") {
        ini = 1; fin = 15;
    } else if (state.filtroTurnosVista === "q2") {
        ini = 16; fin = ultDia;
    }

    const mapa = {};
    const k1 = K(mVal, 1), k2 = K(mVal, 2);
    [...((state.S.q[k1] && state.S.q[k1].dias) || []), ...((state.S.q[k2] && state.S.q[k2].dias) || [])].forEach(d => { mapa[d.f] = d; });

    const sel = state.regTipoActual === "turno" ? $("jf").value : $("jn_f1").value;
    const h = new Date();
    const hoyStr = h.getFullYear() + "-" + p2(h.getMonth() + 1) + "-" + p2(h.getDate());
    const ETQ = { descanso: "Libre", ausencia: "Aus.", incapacidad: "Inc." };
    c.innerHTML = "";
    for (let n = ini; n <= fin; n++) {
        const f = mVal + "-" + p2(n);
        const d = mapa[f];
        const tipo = d ? (d.tipo || "turno") : "";
        const dow = new Date(f + "T12:00:00").getDay();
        const festName = esFestivoColombia(f);
        const esDom = dow === 0;
        const b = document.createElement("button");
        b.type = "button";

        // En el calendario semanal de 7 columnas (Lun a Dom):
        // Lun = 1, Mar = 2, Mié = 3, Jue = 4, Vie = 5, Sáb = 6, Dom = 7
        if (n === ini) {
            const colStart = dow === 0 ? 7 : dow;
            b.style.gridColumnStart = String(colStart);
        }

        b.className = "q-day" + (tipo ? " t-" + tipo : "") + ((esDom || festName) ? " dom" : "")
            + (f === sel ? " sel" : "") + (f === hoyStr ? " hoy" : "");
        const txt = tipo === "turno" ? esc(d.e || "") : (ETQ[tipo] || "+");
        b.innerHTML = `<span class="qd-n">${n}</span><span class="qd-t">${txt}</span>`;
        const descFecha = n + " de " + MES[mo - 1] + (festName ? ` (${festName})` : "");
        b.setAttribute("aria-label", descFecha + (tipo ? ": " + (tipo === "turno" ? "turno " + (d.e || "") : tipo) : ": sin registro"));
        if (festName) b.title = `${n} de ${MES[mo - 1]} - ${festName}`;
        b.onclick = () => {
            seleccionarDia(f, d);
            if (d) {
                abrirModalZoomTurno(f);
            } else if ($("cardRegistroTurno")) {
                $("cardRegistroTurno").open = true;
                $("cardRegistroTurno").scrollIntoView({ behavior: "smooth", block: "nearest" });
            }
        };
        c.appendChild(b);
    }
}

// Registra un horario de turno ingresado manualmente en el historial rápido de 6 turnos
export function registrarTurnoManualReciente(e, s) {
    if (!e || !s || e === s) return;
    let list = [];
    try {
        const raw = LS.getItem("turnos_recientes_manuales");
        if (raw) list = JSON.parse(raw);
        if (!Array.isArray(list)) list = [];
    } catch (_) { list = []; }

    // Reubicar al principio para que sea el más reciente
    list = list.filter(t => !(t.e === e && t.s === s));
    list.unshift({ e, s });
    list = list.slice(0, 6);
    try {
        LS.setItem("turnos_recientes_manuales", JSON.stringify(list));
    } catch (_) { }
}

// Obtener los últimos 6 horarios ingresados manualmente o registrados en el historial
export function obtenerTurnosFrecuentes() {
    let manualList = [];
    try {
        const raw = LS.getItem("turnos_recientes_manuales");
        if (raw) manualList = JSON.parse(raw);
        if (!Array.isArray(manualList)) manualList = [];
    } catch (_) { manualList = []; }

    const result = [];
    manualList.forEach(t => {
        if (t && RX_HORA.test(t.e || "") && RX_HORA.test(t.s || "") && t.e !== t.s && !result.some(r => r.e === t.e && r.s === t.s)) {
            result.push({ e: t.e, s: t.s });
        }
    });

    // Si hay menos de 6, complementar con los turnos registrados en el historial ordenados cronológicamente del más nuevo al más antiguo
    if (result.length < 6) {
        const todosTurnos = [];
        Object.keys(state.S.q || {}).forEach(k => {
            const dias = (state.S.q[k] && state.S.q[k].dias) || [];
            dias.forEach(d => {
                if ((!d.tipo || d.tipo === "turno") && d.e && d.s) {
                    todosTurnos.push({ f: d.f || "", e: d.e, s: d.s });
                }
            });
        });
        // Fechas más recientes primero
        todosTurnos.sort((a, b) => (b.f || "").localeCompare(a.f || ""));
        todosTurnos.forEach(d => {
            if (result.length < 6 && !result.some(r => r.e === d.e && r.s === d.s)) {
                result.push({ e: d.e, s: d.s });
            }
        });
    }

    // Si aún no se completan 6 (ej. usuario nuevo sin datos), generar sugerencias dinámicas adaptadas a la duración configurada
    if (result.length < 6) {
        const durMins = Math.round((state.S.cfg.turno > 0 ? state.S.cfg.turno : 8) * 60);
        const bases = [
            { h: 6, m: 0 },
            { h: 14, m: 0 },
            { h: 22, m: 0 },
            { h: 8, m: 0 },
            { h: 13, m: 0 },
            { h: 5, m: 0 }
        ];
        bases.forEach(b => {
            if (result.length < 6) {
                const eStr = p2(b.h) + ":" + p2(b.m);
                const sMins = (b.h * 60 + b.m + durMins) % 1440;
                const sStr = p2(Math.floor(sMins / 60)) + ":" + p2(sMins % 60);
                if (!result.some(r => r.e === eStr && r.s === sStr)) {
                    result.push({ e: eStr, s: sStr });
                }
            }
        });
    }

    return result.slice(0, 6);
}

export function pintarTurnosRecientes() {
    const cont = $("chipsTurnosRecientes");
    if (!cont) return;
    const frecuentes = obtenerTurnosFrecuentes();
    cont.innerHTML = "";
    frecuentes.forEach(t => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chip-turno-frec";
        chip.innerHTML = `<span>🕒 ${esc(t.e)} – ${esc(t.s)}</span>`;
        chip.title = `Guardar turno ${t.e} – ${t.s} y avanzar al día siguiente en 1 toque`;
        chip.onclick = () => {
            if (state.regTipoActual !== "turno") cambiarTipoRegistro("turno");
            $("je").value = t.e;
            $("js").value = t.s;
            delete $("js").dataset.auto;
            updateLivePreview();
            guardarTurnoFormulario({ avanzarDia: true, conToast: true, guardarReciente: true, validarVacio: true });
        };
        cont.appendChild(chip);
    });
}

// Toca un día: lo carga en el formulario (si ya tenía registro, queda listo para editarlo)
export function seleccionarDia(f, d) {
    const tipo = d ? (d.tipo || "turno") : state.regTipoActual;
    cambiarTipoRegistro(tipo);
    fijarFechaTurno(f);
    if (tipo === "turno") {
        $("je").value = d ? (d.e || "") : "";
        $("js").value = d ? (d.s || "") : "";
        delete $("js").dataset.auto;
        checkHolidayBadge();
    } else {
        $("jn_f1").value = f;
        $("jn_f2").value = "";
        $("jn_nota").value = (d && d.nota) || "";
        if (d && tipo === "ausencia") { $("ausDescSal").checked = d.descSal !== false; $("ausDescAux").checked = d.descAux !== false; }
        if (d && tipo === "incapacidad") {
            if ([...$("incTipo").options].some(o => Number(o.value) === Number(d.pct))) $("incTipo").value = String([...$("incTipo").options].find(o => Number(o.value) === Number(d.pct)).value);
            $("incDescAux").checked = d.descAux !== false;
        }
    }
    const descTipo = tipo === "descanso" ? "el descanso del " : (tipo === "turno" ? "el turno del " : "la novedad del ");
    const sufijoEd = tipo === "turno" ? ": los cambios se guardan automáticamente." : ": al guardar se reemplaza.";
    $("jmsg").textContent = d ? "✏️ Editando " + descTipo + Number(f.slice(8)) + sufijoEd : "";
    updateLivePreview();
    pintarGrid();
}

export function borrarDiaPorFecha(fStr) {
    const mk = fStr.slice(0, 7);
    const qk = Number(fStr.slice(8)) <= 15 ? 1 : 2;
    const rReg = state.S.q[K(mk, qk)];
    if (rReg && rReg.dias) {
        rReg.dias = rReg.dias.filter(x => x.f !== fStr);
        const vacio = !(rReg.dias && rReg.dias.length) && !rReg.otras && !rReg.bono && !Object.values(rReg.h || {}).some(v => v > 0);
        if (vacio) delete state.S.q[K(mk, qk)];
    }
    guardar(true);
    uiHooks.pintar();
    uiHooks.historial();
    jornadas();
    uiHooks.cargarDetalles();
}

export function obtenerDiaPorFecha(fStr) {
    if (!fStr) return null;
    const mk = fStr.slice(0, 7);
    const qk = Number(fStr.slice(8)) <= 15 ? 1 : 2;
    const rReg = state.S.q && state.S.q[K(mk, qk)];
    return (rReg && rReg.dias && rReg.dias.find(x => x.f === fStr)) || null;
}

export function abrirModalZoomTurno(fStr) {
    const hoy = state.hoy || new Date();
    if (!fStr) fStr = ($("jf") && $("jf").value) || (hoy.getFullYear() + "-" + p2(hoy.getMonth() + 1) + "-" + p2(hoy.getDate()));
    state.zoomDiaActual = fStr;

    const d = obtenerDiaPorFecha(fStr);
    const [y, mo, dayNum] = fStr.split("-").map(Number);
    const dt = new Date(y, mo - 1, dayNum);
    const DOW_NOMBRES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
    const nombreDia = DOW_NOMBRES[dt.getDay()];
    const nombreMes = MES[mo - 1] || "";
    const festName = esFestivoColombia(fStr);
    const esDom = dt.getDay() === 0;

    const h = new Date();
    const hoyStr = h.getFullYear() + "-" + p2(h.getMonth() + 1) + "-" + p2(h.getDate());
    const esFuturo = fStr >= hoyStr;

    // Título superior
    const subTitleEl = $("zoomModalSubtitle");
    const titleAccentEl = $("zoomModalTitle") ? $("zoomModalTitle").querySelector(".zoom-title-accent") : null;
    if (d) {
        const tipo = d.tipo || "turno";
        if (tipo === "turno") {
            if (titleAccentEl) titleAccentEl.textContent = "Turno";
            subTitleEl.textContent = esFuturo ? "Programado" : "Realizado";
        } else if (tipo === "descanso") {
            if (titleAccentEl) titleAccentEl.textContent = "Día";
            subTitleEl.textContent = "Descanso";
        } else if (tipo === "incapacidad") {
            if (titleAccentEl) titleAccentEl.textContent = "Día";
            subTitleEl.textContent = "Incapacidad";
        } else if (tipo === "ausencia") {
            if (titleAccentEl) titleAccentEl.textContent = "Día";
            subTitleEl.textContent = "Ausencia";
        }
    } else {
        if (titleAccentEl) titleAccentEl.textContent = "Día";
        subTitleEl.textContent = esFuturo ? "Programable" : "Sin Registro";
    }

    // Indicador de navegación
    $("zoomNavIndicador").textContent = `${fStr} (${nombreDia.slice(0, 3)})`;

    // Tarjeta 1: Fecha y Resumen
    $("zoomDayCircle").textContent = String(dayNum);
    $("zoomDayName").textContent = nombreDia;
    $("zoomMonthYear").textContent = `${nombreMes} de ${y}`;

    const extraEl = $("zoomExtraNote");
    const badgesRowEl = $("zoomBadgesRow");
    if (badgesRowEl) {
        const badgesHtml = [];
        if (festName) badgesHtml.push(`<span class="badge badge-ok">🎉 ${esc(festName)}</span>`);
        else if (esDom) badgesHtml.push('<span class="badge badge-warn">☀️ Domingo</span>');
        if (d && d.nota && (!d.tipo || d.tipo === "turno")) {
            badgesHtml.push(`<span class="badge" style="background:var(--card); border:1px solid var(--bd); color:var(--tx)">💼 ${esc(d.nota)}</span>`);
        }
        if (badgesHtml.length) {
            badgesRowEl.innerHTML = badgesHtml.join("");
            badgesRowEl.style.display = "flex";
            extraEl.style.display = "none";
        } else if (d && d.nota) {
            badgesRowEl.style.display = "none";
            extraEl.style.display = "block";
            extraEl.textContent = "Nota: " + d.nota;
            extraEl.style.color = "#00a3e0";
        } else {
            badgesRowEl.style.display = "none";
            extraEl.style.display = "none";
        }
    }

    const heroEl = $("zoomShiftHero");
    const topRowEl = $("zoomDistTopRow");
    const bioGridEl = $("zoomBioGrid");
    const novContentEl = $("zoomNovedadContent");
    const breakdownEl = $("zoomBreakdownCard");
    const chipsEl = $("zoomChipsContainer");

    if (d && (!d.tipo || d.tipo === "turno")) {
        heroEl.textContent = `${d.e} - ${d.s}`;
        heroEl.style.display = "block";
        $("zoomDistSectionTitle").textContent = "Distribución del turno";
        topRowEl.style.display = "flex";
        $("zoomDistLabel").textContent = "Horario Laboral";

        const calc = clasif(d);
        const totMins = Math.round(calc.total * 60);
        const totH = Math.floor(totMins / 60);
        const totM = totMins % 60;
        const dDesc = state.S.cfg.desc >= 0 ? state.S.cfg.desc : 0;
        const netMins = Math.max(0, totMins - dDesc);
        const netH = Math.floor(netMins / 60);
        const netM = netMins % 60;
        const descStr = dDesc > 0 ? ` <span style="font-size:11px; font-weight:normal; opacity:0.85">(-${dDesc}m break = ${netH}h ${p2(netM)}m netas)</span>` : "";
        $("zoomDistDurationVal").innerHTML = `${totH}h ${p2(totM)}m${descStr}`;

        bioGridEl.style.display = "grid";
        novContentEl.style.display = "none";

        $("zoomBioEntrada").textContent = d.e;
        $("zoomBioEntradaLabel").textContent = "Marcación Biométrica";
        $("zoomBioSalida").textContent = d.s;
        $("zoomBioSalidaLabel").textContent = "Marcación Biométrica";

        // Desglose detallado en horas y pesos ($) del día (estilo v3)
        const evDia = ev(state.S.cfg.sal, calc.h, fStr.slice(0, 7));
        const totalExtraRec = Math.round(evDia.ex + evDia.rc);
        const lineasDia = [...evDia.de, ...evDia.dr];
        const totEl = $("zoomDevengadoTotal");
        if (totEl) {
            totEl.textContent = totalExtraRec > 0 ? ("+" + cop(totalExtraRec)) : "Ordinario";
            totEl.style.color = totalExtraRec > 0 ? "#00a3e0" : "var(--tx-muted)";
        }

        breakdownEl.style.display = "block";
        if (lineasDia.length > 0) {
            chipsEl.innerHTML = lineasDia.map(item =>
                `<div class="zoom-breakdown-row"><span>${esc(item[0])} (${rd(item[1])} h)</span><strong>${cop(item[2])}</strong></div>`
            ).join("");
        } else {
            chipsEl.innerHTML = '<div style="font-size:12px; color:var(--tx-muted)">Jornada ordinaria sin recargos ni horas extra.</div>';
        }

        // Mostrar barra de ajuste rápido de horas extra y marcar el botón activo
        const qBox = $("zoomQuickExtrasBox");
        if (qBox) {
            const baseMins = Math.round((state.S.cfg.turno > 0 ? state.S.cfg.turno : 9.15) * 60);
            const extraActual = totMins - baseMins;
            const btnBase = $("btnZoomExtraBase");
            if (btnBase) btnBase.textContent = `${Math.floor(baseMins / 60)}:${p2(baseMins % 60)} base`;
            qBox.querySelectorAll(".zoom-extra-btn").forEach(btn => {
                const targetExtra = Number(btn.dataset.extraMins);
                btn.classList.toggle("active", Math.abs(extraActual - targetExtra) <= 1);
            });
            qBox.style.display = "block";
        }

        // Mostrar selector Compensado vs Sin Compensar si el turno toca domingo o festivo
        const compBox = $("zoomCompBox");
        if (compBox) {
            const tieneDomFest = Boolean(
                (calc.h.rec_festivo || 0) > 0 || (calc.h.rec_noct_fest || 0) > 0 ||
                (calc.h.rec_festivo_sc || 0) > 0 || (calc.h.rec_noct_fest_sc || 0) > 0 ||
                (calc.h.he_diurna_fest || 0) > 0 || (calc.h.he_nocturna_fest || 0) > 0 ||
                esDom || festName
            );
            compBox.style.display = tieneDomFest ? "block" : "none";
            if (tieneDomFest) {
                const domZoom = getTasaDominical(fStr);
                const btnComp = compBox.querySelector('[data-comp-mode="comp"]');
                const btnSinComp = compBox.querySelector('[data-comp-mode="sincomp"]');
                if (btnComp) btnComp.textContent = `Comp. (${domZoom.toFixed(2)}/${(domZoom + 0.35).toFixed(2)})`;
                if (btnSinComp) btnSinComp.textContent = `Sin comp. (${(1 + domZoom).toFixed(2)}/${(1.35 + domZoom).toFixed(2)})`;
                const modoActual = d.sinComp === true ? "sincomp" : (d.sinComp === false ? "comp" : "auto");
                compBox.querySelectorAll(".zoom-comp-btn").forEach(btn => {
                    btn.classList.toggle("active", btn.dataset.compMode === modoActual);
                });
            }
        }
    } else if (d && d.tipo === "descanso") {
        if ($("zoomQuickExtrasBox")) $("zoomQuickExtrasBox").style.display = "none";
        if ($("zoomCompBox")) $("zoomCompBox").style.display = "none";
        heroEl.textContent = "Libre";
        heroEl.style.display = "block";
        $("zoomDistSectionTitle").textContent = "Distribución del día";
        topRowEl.style.display = "flex";
        $("zoomDistLabel").textContent = "Modalidad";
        $("zoomDistDurationVal").textContent = "Día Completo";

        bioGridEl.style.display = "none";
        novContentEl.style.display = "block";
        novContentEl.innerHTML = `
            <div style="font-size:14px; color:var(--tx); font-weight:700; margin-bottom:4px">🏖️ Descanso Remunerado Pactado</div>
            <div style="font-size:12.5px; color:var(--tx-muted); line-height:1.4">Día de descanso reconocido con el 100% del salario ordinario básico. <strong>No genera descuentos de nómina.</strong></div>
            ${d.nota ? `<div style="margin-top:6px; font-size:12px; color:var(--tx)"><strong>Detalle:</strong> ${esc(d.nota)}</div>` : ""}
        `;
        breakdownEl.style.display = "none";
    } else if (d && d.tipo === "incapacidad") {
        if ($("zoomQuickExtrasBox")) $("zoomQuickExtrasBox").style.display = "none";
        if ($("zoomCompBox")) $("zoomCompBox").style.display = "none";
        heroEl.textContent = `Inc. ${d.pct || 66.67}%`;
        heroEl.style.display = "block";
        $("zoomDistSectionTitle").textContent = "Distribución de la novedad";
        topRowEl.style.display = "flex";
        $("zoomDistLabel").textContent = "Liquidación Incapacidad";
        $("zoomDistDurationVal").textContent = `${d.pct || 66.67}% Ley`;

        bioGridEl.style.display = "none";
        novContentEl.style.display = "block";
        novContentEl.innerHTML = `
            <div style="font-size:14px; color:var(--tx); font-weight:700; margin-bottom:4px">🩺 Incapacidad Médica (${d.pct || 66.67}%)</div>
            <div style="font-size:12.5px; color:var(--tx-muted); line-height:1.4">Liquidada con piso legal mínimo de 1 SMMLV diario (Art. 227 CST). ${d.descAux ? "Descuenta auxilio de transporte diario por no desplazamiento." : "Sin descuento de auxilio."}</div>
            ${d.nota ? `<div style="margin-top:6px; font-size:12px; color:var(--tx)"><strong>Detalle:</strong> ${esc(d.nota)}</div>` : ""}
        `;
        breakdownEl.style.display = "none";
    } else if (d && d.tipo === "ausencia") {
        if ($("zoomQuickExtrasBox")) $("zoomQuickExtrasBox").style.display = "none";
        if ($("zoomCompBox")) $("zoomCompBox").style.display = "none";
        heroEl.textContent = "Ausente";
        heroEl.style.display = "block";
        $("zoomDistSectionTitle").textContent = "Distribución de la novedad";
        topRowEl.style.display = "flex";
        $("zoomDistLabel").textContent = "Ausencia";
        $("zoomDistDurationVal").textContent = "No remunerada";

        bioGridEl.style.display = "none";
        novContentEl.style.display = "block";
        novContentEl.innerHTML = `
            <div style="font-size:14px; color:var(--tx); font-weight:700; margin-bottom:4px">🚫 Ausencia No Remunerada</div>
            <div style="font-size:12.5px; color:var(--tx-muted); line-height:1.4">Día no laborado con deducción proporcional de salario básico y auxilio de transporte.</div>
            ${d.nota ? `<div style="margin-top:6px; font-size:12px; color:var(--tx)"><strong>Detalle:</strong> ${esc(d.nota)}</div>` : ""}
        `;
        breakdownEl.style.display = "none";
    } else {
        if ($("zoomQuickExtrasBox")) $("zoomQuickExtrasBox").style.display = "none";
        if ($("zoomCompBox")) $("zoomCompBox").style.display = "none";
        heroEl.textContent = "Disponible";
        heroEl.style.display = "block";
        $("zoomDistSectionTitle").textContent = "Estado del día";
        topRowEl.style.display = "none";
        bioGridEl.style.display = "none";
        novContentEl.style.display = "block";
        novContentEl.innerHTML = `
            <div style="text-align:center; padding:10px 0; font-size:13px; color:var(--tx-muted)">
                No hay ningún turno ni novedad registrada para este día.<br>
                <strong style="color:var(--tx)">Presiona "Registrar Turno" abajo para programar horario.</strong>
            </div>
        `;
        breakdownEl.style.display = "none";
    }

    // Configurar botones de acción
    if (d) {
        $("btnZoomEliminar").style.display = "block";
        const tipoDesc = d.tipo === "descanso" ? "Descanso" : (d.tipo === "incapacidad" ? "Incapacidad" : (d.tipo === "ausencia" ? "Ausencia" : "Turno"));
        $("btnZoomEditar").textContent = `✏️ Editar ${tipoDesc}`;
    } else {
        $("btnZoomEliminar").style.display = "none";
        $("btnZoomEditar").textContent = "➕ Registrar Turno";
    }

    $("modalZoomTurno").classList.add("open");
}

export function cerrarModalZoomTurno() {
    $("modalZoomTurno").classList.remove("open");
}

// Ajuste rápido de horas extra dentro del Modal Zoom (guarda automático al tocar)
export function aplicarExtraRapidoZoom(extraMins) {
    if (!state.zoomDiaActual) return;
    const d = obtenerDiaPorFecha(state.zoomDiaActual);
    if (!d || (d.tipo && d.tipo !== "turno") || !RX_HORA.test(d.e || "")) {
        mostrarToast("⚠️ Este día no tiene una hora de entrada registrada");
        return;
    }
    const baseMins = Math.round((state.S.cfg.turno > 0 ? state.S.cfg.turno : 9.15) * 60);
    const [eh, em] = d.e.split(":").map(Number);
    const totalSalida = (eh * 60 + em + baseMins + extraMins) % 1440;
    const nuevaSalida = p2(Math.floor(totalSalida / 60)) + ":" + p2(totalSalida % 60);

    const mk = state.zoomDiaActual.slice(0, 7);
    const qk = Number(state.zoomDiaActual.slice(8)) <= 15 ? 1 : 2;
    const k = K(mk, qk);
    const r = state.S.q[k] || (state.S.q[k] = { h: {}, otras: 0, bono: 0, dias: [] });
    const nota = (typeof d.nota === "string" && d.nota.trim()) ? d.nota.trim().slice(0, 60) : "";

    r.dias = (r.dias || []).filter(x => x.f !== state.zoomDiaActual);
    const nuevoDia = { f: state.zoomDiaActual, tipo: "turno", e: d.e, s: nuevaSalida, ...(nota ? { nota } : {}), ...(typeof d.sinComp === "boolean" ? { sinComp: d.sinComp } : {}), ...(d.prog ? { prog: d.prog } : {}) };
    r.dias.push(nuevoDia);
    r.dias.sort((a, b) => (a.f < b.f ? -1 : 1));

    guardar(true);
    pintarGrid();
    jornadas();
    uiHooks.pintar();
    uiHooks.historial();
    uiHooks.cargarDetalles();
    abrirModalZoomTurno(state.zoomDiaActual);

    const calcNuevo = clasif(nuevoDia);
    const evNuevo = ev(state.S.cfg.sal, calcNuevo.h, mk);
    const totNuevo = Math.round(evNuevo.ex + evNuevo.rc);
    const etqExtra = extraMins === 0 ? "Turno base"
        : (extraMins === 30 ? "+30 min"
        : (extraMins === 60 ? "+1 hora"
        : (extraMins === 90 ? "+1h 30m" : "+2 horas")));
    mostrarToast(`✓ Guardado: ${etqExtra} (salida ${nuevaSalida}${totNuevo > 0 ? " · +" + cop(totNuevo) : ""})`);
}

export function aplicarModoCompZoom(modo) {
    if (!state.zoomDiaActual) return;
    const d = obtenerDiaPorFecha(state.zoomDiaActual);
    if (!d || (d.tipo && d.tipo !== "turno")) return;
    const mk = state.zoomDiaActual.slice(0, 7);
    const qk = Number(state.zoomDiaActual.slice(8)) <= 15 ? 1 : 2;
    const k = K(mk, qk);
    const r = state.S.q[k] || (state.S.q[k] = { h: {}, otras: 0, bono: 0, dias: [] });
    const nota = (typeof d.nota === "string" && d.nota.trim()) ? d.nota.trim().slice(0, 60) : "";

    const nuevoDia = { f: state.zoomDiaActual, tipo: "turno", e: d.e, s: d.s, ...(nota ? { nota } : {}), ...(d.prog ? { prog: d.prog } : {}) };
    if (modo === "sincomp") nuevoDia.sinComp = true;
    else if (modo === "comp") nuevoDia.sinComp = false;

    r.dias = (r.dias || []).filter(x => x.f !== state.zoomDiaActual);
    r.dias.push(nuevoDia);
    r.dias.sort((a, b) => (a.f < b.f ? -1 : 1));

    guardar(true);
    pintarGrid();
    jornadas();
    uiHooks.pintar();
    uiHooks.historial();
    uiHooks.cargarDetalles();
    abrirModalZoomTurno(state.zoomDiaActual);

    const etq = modo === "sincomp" ? "Sin compensar (1.90 / 2.25)"
        : (modo === "comp" ? "Compensado (0.90 / 1.25)" : "Automático (Regla Talma)");
    mostrarToast("✓ Guardado: " + etq);
}

export function jornadas() {
    pintarGrid();
    pintarTurnosRecientes();
    const c = $("jlist");
    if (!c) return;
    const mVal = ($("mesTurnos") && $("mesTurnos").value) || state.M_turnos || state.M;
    const k1 = K(mVal, 1), k2 = K(mVal, 2);
    let ds = [];
    if (state.filtroTurnosVista === "q1") {
        ds = (state.S.q[k1] && state.S.q[k1].dias) || [];
    } else if (state.filtroTurnosVista === "q2") {
        ds = (state.S.q[k2] && state.S.q[k2].dias) || [];
    } else {
        const mapa = {};
        [...((state.S.q[k1] && state.S.q[k1].dias) || []), ...((state.S.q[k2] && state.S.q[k2].dias) || [])].forEach(d => { mapa[d.f] = d; });
        ds = Object.values(mapa).sort((a, b) => (a.f < b.f ? -1 : 1));
    }
    c.innerHTML = "";

    const nTurnos = ds.filter(d => !d.tipo || d.tipo === "turno").length;
    const nDesc = ds.filter(d => d.tipo === "descanso").length;
    const nInc = ds.filter(d => d.tipo === "incapacidad").length;
    const nAus = ds.filter(d => d.tipo === "ausencia").length;

    const partesConteo = [];
    if (nTurnos) partesConteo.push(`${nTurnos} turno${nTurnos > 1 ? "s" : ""}`);
    if (nDesc) partesConteo.push(`${nDesc} descanso${nDesc > 1 ? "s" : ""}`);
    if (nInc) partesConteo.push(`${nInc} incapacidad${nInc > 1 ? "es" : ""}`);
    if (nAus) partesConteo.push(`${nAus} ausencia${nAus > 1 ? "s" : ""}`);
    $("jornadasCount").textContent = partesConteo.join(" · ") || (ds.length + (ds.length === 1 ? " registro" : " registros"));
    $("gridResumen").textContent = ds.length ? $("jornadasCount").textContent : "Sin registros";

    if (!ds.length) {
        c.innerHTML = '<div style="color:var(--tx-muted); font-size:13px; text-align:center; padding:18px 0">No hay registros de turnos ni novedades en este filtro.</div>';
        return;
    }

    const sal = state.S.cfg.sal;
    const vDia = sal / 30;
    const vDiaMin = SMMLV / 30;
    const vDiaAux = AUX / 30;

    ds.forEach(d => {
        const tipo = d.tipo || "turno";
        const mo = ym(d.f.slice(0, 7))[1];
        const festName = esFestivoColombia(d.f);
        const diaSem = new Date(d.f + "T12:00:00").getDay();
        const esDom = diaSem === 0;

        const f = document.createElement("div");
        f.className = "jornada-item";

        if (tipo === "turno") {
            const x = clasif(d);
            const xMins = Math.round(x.total * 60);
            const xH = Math.floor(xMins / 60);
            const xM = xMins % 60;
            const tags = TIPOS.filter(t => x.h[t[0]] > 0).map(t =>
                `<span class="breakdown-chip">${t[1].split(" ")[0]} ${rd(x.h[t[0]])}h</span>`
            ).join(" ");

            f.innerHTML = `
              <div class="jornada-main" style="cursor:pointer" title="Toca para ver turno en pantalla ampliada (zoom)">
                <div class="jornada-date">
                  <span>${Number(d.f.slice(8))} de ${MES[mo - 1].slice(0, 3)}</span>
                  ${esDom ? '<span class="badge badge-warn">Domingo</span>' : ''}
                  ${festName ? `<span class="badge badge-ok">${esc(festName)}</span>` : ''}
                  <span class="badge" style="background:var(--card-muted); border:1px solid var(--bd)">💼 ${d.nota ? esc(d.nota) : "Turno"}</span>
                </div>
                <div class="jornada-hours">
                  Horario: <strong>${esc(d.e)} – ${esc(d.s)}</strong> · Turno: <strong>${xH}h ${p2(xM)}m</strong> (${rd(x.total)} h)
                </div>
                ${tags ? `<div class="jornada-breakdown">${tags}</div>` : ''}
              </div>
              <div style="display:flex; align-items:center; gap:2px">
                <button type="button" class="btn-delete-icon btn-zoom-dia" aria-label="Ver turno del ${esc(d.f)}" title="Ver turno en zoom" style="color:#00a3e0">
                  <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8" stroke-width="2"/><line x1="21" y1="21" x2="16.65" y2="16.65" stroke-width="2"/><line x1="11" y1="8" x2="11" y2="14" stroke-width="2"/><line x1="8" y1="11" x2="14" y2="11" stroke-width="2"/></svg>
                </button>
                <button type="button" class="btn-delete-icon btn-del-dia" aria-label="Borrar turno del ${esc(d.f)}" title="Borrar turno">
                  <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                </button>
              </div>
            `;
            f.querySelector(".btn-del-dia").onclick = () => {
                pedirConfirmacion(
                    "Borrar turno laboral",
                    `¿Deseas eliminar el turno del ${d.f} (${d.e} a ${d.s})?`,
                    () => borrarDiaPorFecha(d.f)
                );
            };
        } else if (tipo === "descanso") {
            f.innerHTML = `
              <div class="jornada-main" style="cursor:pointer" title="Toca para ver detalle del día (zoom)">
                <div class="jornada-date">
                  <span>${Number(d.f.slice(8))} de ${MES[mo - 1].slice(0, 3)}</span>
                  <span class="badge badge-rest">🏖️ Descanso Remunerado</span>
                  ${festName ? `<span class="badge badge-ok">${esc(festName)}</span>` : ''}
                </div>
                <div class="jornada-hours">
                  Día libre / descanso pactado · <strong>100% salario</strong> (Sin descuento de nómina)
                </div>
                ${d.nota ? `<div style="font-size:11.5px; color:var(--tx-muted); margin-top:3px"><em>Nota: ${esc(d.nota)}</em></div>` : ''}
              </div>
              <div style="display:flex; align-items:center; gap:2px">
                <button type="button" class="btn-delete-icon btn-zoom-dia" aria-label="Ver descanso del ${esc(d.f)}" title="Ver detalle en zoom" style="color:#00a3e0">
                  <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8" stroke-width="2"/><line x1="21" y1="21" x2="16.65" y2="16.65" stroke-width="2"/><line x1="11" y1="8" x2="11" y2="14" stroke-width="2"/><line x1="8" y1="11" x2="14" y2="11" stroke-width="2"/></svg>
                </button>
                <button type="button" class="btn-delete-icon btn-del-dia" aria-label="Borrar descanso del ${esc(d.f)}" title="Borrar descanso">
                  <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                </button>
              </div>
            `;
            f.querySelector(".btn-del-dia").onclick = () => {
                pedirConfirmacion(
                    "Borrar día de descanso",
                    `¿Deseas eliminar el registro de descanso del ${d.f}?`,
                    () => borrarDiaPorFecha(d.f)
                );
            };
        } else if (tipo === "ausencia") {
            const descSal = d.descSal !== false ? Math.round(vDia) : 0;
            const descAux = d.descAux !== false ? Math.round(vDiaAux) : 0;
            f.innerHTML = `
              <div class="jornada-main" style="cursor:pointer" title="Toca para ver detalle del día (zoom)">
                <div class="jornada-date">
                  <span>${Number(d.f.slice(8))} de ${MES[mo - 1].slice(0, 3)}</span>
                  <span class="badge badge-bad">🚫 Ausencia No Remunerada</span>
                </div>
                <div class="jornada-hours">
                  Ajuste en nómina: <strong>-${cop(descSal)} salario</strong>${descAux ? ` · <strong>-${cop(descAux)} auxilio</strong>` : ''}
                </div>
                ${d.nota ? `<div style="font-size:11.5px; color:var(--tx-muted); margin-top:3px"><em>Motivo: ${esc(d.nota)}</em></div>` : ''}
              </div>
              <div style="display:flex; align-items:center; gap:2px">
                <button type="button" class="btn-delete-icon btn-zoom-dia" aria-label="Ver ausencia del ${esc(d.f)}" title="Ver detalle en zoom" style="color:#00a3e0">
                  <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8" stroke-width="2"/><line x1="21" y1="21" x2="16.65" y2="16.65" stroke-width="2"/><line x1="11" y1="8" x2="11" y2="14" stroke-width="2"/><line x1="8" y1="11" x2="14" y2="11" stroke-width="2"/></svg>
                </button>
                <button type="button" class="btn-delete-icon btn-del-dia" aria-label="Borrar ausencia del ${esc(d.f)}" title="Borrar ausencia">
                  <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                </button>
              </div>
            `;
            f.querySelector(".btn-del-dia").onclick = () => {
                pedirConfirmacion(
                    "Borrar ausencia",
                    `¿Deseas eliminar el registro de ausencia del ${d.f}?`,
                    () => borrarDiaPorFecha(d.f)
                );
            };
        } else if (tipo === "incapacidad") {
            const pct = Number(d.pct) || 66.67;
            const vInc = pct >= 100 ? vDia : Math.max(vDia * (pct / 100), Math.min(vDia, vDiaMin));
            const ajSal = Math.max(0, vDia - vInc);
            const descAux = d.descAux !== false ? Math.round(vDiaAux) : 0;
            f.innerHTML = `
              <div class="jornada-main" style="cursor:pointer" title="Toca para ver detalle del día (zoom)">
                <div class="jornada-date">
                  <span>${Number(d.f.slice(8))} de ${MES[mo - 1].slice(0, 3)}</span>
                  <span class="badge badge-info">🩺 Incapacidad (${pct}%)</span>
                </div>
                <div class="jornada-hours">
                  Pago reconocido: <strong>${cop(vInc)}/día</strong> · Ajuste nómina: <strong>-${cop(ajSal)}</strong>${descAux ? ` · <strong>-${cop(descAux)} aux. transp.</strong>` : ''}
                </div>
                ${d.nota ? `<div style="font-size:11.5px; color:var(--tx-muted); margin-top:3px"><em>Detalle: ${esc(d.nota)}</em></div>` : ''}
              </div>
              <div style="display:flex; align-items:center; gap:2px">
                <button type="button" class="btn-delete-icon btn-zoom-dia" aria-label="Ver incapacidad del ${esc(d.f)}" title="Ver detalle en zoom" style="color:#00a3e0">
                  <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8" stroke-width="2"/><line x1="21" y1="21" x2="16.65" y2="16.65" stroke-width="2"/><line x1="11" y1="8" x2="11" y2="14" stroke-width="2"/><line x1="8" y1="11" x2="14" y2="11" stroke-width="2"/></svg>
                </button>
                <button type="button" class="btn-delete-icon btn-del-dia" aria-label="Borrar incapacidad del ${esc(d.f)}" title="Borrar incapacidad">
                  <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                </button>
              </div>
            `;
            f.querySelector(".btn-del-dia").onclick = () => {
                pedirConfirmacion(
                    "Borrar incapacidad médica",
                    `¿Deseas eliminar el registro de incapacidad médica del ${d.f}?`,
                    () => borrarDiaPorFecha(d.f)
                );
            };
        }

        // Clic en el cuerpo del día o en el botón zoom abre el modal de zoom
        const mainEl = f.querySelector(".jornada-main");
        if (mainEl) mainEl.onclick = () => abrirModalZoomTurno(d.f);
        const zoomBtn = f.querySelector(".btn-zoom-dia");
        if (zoomBtn) zoomBtn.onclick = () => abrirModalZoomTurno(d.f);

        c.appendChild(f);
    });
}

// Revisión automática de festivos en el formulario de turnos
export function checkHolidayBadge() {
    const jfEl = $("jf");
    const badgeEl = $("festivoBadge");
    if (!jfEl || !badgeEl) return;
    const f = jfEl.value;
    if (!f) {
        badgeEl.style.display = "none";
        return;
    }
    const fest = esFestivoColombia(f);
    const diaSem = new Date(f + "T12:00:00").getDay();
    const esDom = diaSem === 0;

    if (fest) {
        badgeEl.textContent = "🎉 " + fest;
        badgeEl.className = "badge badge-ok";
        badgeEl.style.display = "inline-flex";
    } else if (esDom) {
        badgeEl.textContent = "☀️ Domingo (automático)";
        badgeEl.className = "badge badge-warn";
        badgeEl.style.display = "inline-flex";
    } else {
        badgeEl.style.display = "none";
    }
}

export function cambiarTipoRegistro(tipo) {
    state.regTipoActual = tipo;
    document.querySelectorAll(".reg-tipo-btn").forEach(b => {
        b.classList.toggle("active", b.dataset.tipo === tipo);
    });

    if (tipo === "turno") {
        $("panelFormTurno").style.display = "block";
        $("panelFormNovedad").style.display = "none";
        $("tituloRegistro").textContent = "Registrar o Editar Turno";
        if ($("jadd")) {
            $("jadd").textContent = "💾 Guardar Turno";
            $("jadd").style.display = "none";
        }
        $("ayudaFestivoTexto").textContent = "Guardado automático al definir Entrada y Salida. Domingos y festivos de Colombia se detectan automáticamente.";
        $("ayudaFestivoTexto").style.display = "block";
        if ($("jn_f1") && $("jn_f1").value && $("jf")) {
            fijarFechaTurno($("jn_f1").value, false);
        }
        checkHolidayBadge();
        pintarTurnosRecientes();
    } else {
        $("panelFormTurno").style.display = "none";
        $("panelFormNovedad").style.display = "block";
        if ($("jadd")) $("jadd").style.display = "";
        $("ayudaFestivoTexto").style.display = "none";
        $("festivoBadge").style.display = "none";

        $("seccionIncapacidad").style.display = tipo === "incapacidad" ? "block" : "none";
        $("seccionAusencia").style.display = tipo === "ausencia" ? "block" : "none";

        if (tipo === "descanso") {
            $("tituloRegistro").textContent = "Registrar Día de Descanso";
            $("lblFechaInicio").textContent = "Fecha de descanso";
            $("lblNotaNovedad").textContent = "Nota opcional (ej. descanso semanal, compensatorio):";
            $("jadd").textContent = "💾 Guardar Día de Descanso";
        } else if (tipo === "ausencia") {
            $("tituloRegistro").textContent = "Registrar Ausencia";
            $("lblFechaInicio").textContent = "Fecha de ausencia";
            $("lblNotaNovedad").textContent = "Motivo opcional (ej. permiso no remunerado, falta):";
            $("jadd").textContent = "💾 Guardar Ausencia";
        } else if (tipo === "incapacidad") {
            $("tituloRegistro").textContent = "Registrar Incapacidad Médica";
            $("lblFechaInicio").textContent = "Fecha inicial de incapacidad";
            $("lblNotaNovedad").textContent = "Diagnóstico o número de radicado (opcional):";
            $("jadd").textContent = "💾 Guardar Incapacidad Médica";
        }

        if ($("jf") && $("jf").value) {
            $("jn_f1").value = $("jf").value;
        }
    }
    updateLivePreview();
    pintarGrid();
}

// Previsualización en vivo (Turno ordinario o Novedad)
export function updateLivePreview() {
    const cont = $("livePreview");
    if (!cont) return;

    if (state.regTipoActual === "turno") {
        const f = $("jf").value;
        const e = $("je").value;
        const s = $("js").value;

        if (!f || !e || !s || e === s) {
            cont.style.display = "none";
            return;
        }

        const dummy = { f, e, s, tipo: "turno" };
        const calc = clasif(dummy);
        const totMins = Math.round(calc.total * 60);
        const totH = Math.floor(totMins / 60);
        const totM = totMins % 60;
        const dDesc = state.S.cfg.desc >= 0 ? state.S.cfg.desc : 0;
        const netMins = Math.max(0, totMins - dDesc);
        const netH = Math.floor(netMins / 60);
        const netM = netMins % 60;
        const descSpan = dDesc > 0 ? ` <span style="font-size:11px; color:var(--tx-muted)">(-${dDesc}m break = <strong>${netH}h ${p2(netM)}m</strong> netas)</span>` : "";

        const tags = TIPOS.filter(t => calc.h[t[0]] > 0).map(t =>
            `<span class="zoom-chip"><strong>${t[1].split(" ")[0]}:</strong> ${rd(calc.h[t[0]])}h</span>`
        );

        cont.style.display = "block";
        cont.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; border-bottom:1px solid var(--bd); padding-bottom:6px; flex-wrap:wrap; gap:4px">
                <span style="font-size:13px; color:var(--tx-muted); font-weight:600">Distribución del turno</span>
                <span style="font-size:13px; color:var(--tx-muted)">Duración <strong style="color:#00a3e0; font-size:14.5px">${totH}h ${p2(totM)}m</strong>${descSpan}</span>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:8px">
                <div style="display:flex; align-items:center; gap:8px">
                    <div class="zoom-bio-icon" style="width:34px; height:34px; box-shadow:none">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>
                    </div>
                    <div>
                        <div style="font-size:16px; font-weight:800; color:var(--tx)">${esc(e)}</div>
                        <div style="font-size:10.5px; color:var(--tx-muted)">Marcación Entrada</div>
                    </div>
                </div>
                <div style="display:flex; align-items:center; gap:8px">
                    <div class="zoom-bio-icon" style="width:34px; height:34px; box-shadow:none">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                    </div>
                    <div>
                        <div style="font-size:16px; font-weight:800; color:var(--tx)">${esc(s)}</div>
                        <div style="font-size:10.5px; color:var(--tx-muted)">Marcación Salida</div>
                    </div>
                </div>
            </div>
            ${tags.length ? `<div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:6px">${tags.join(" ")}</div>` : '<div style="font-size:11.5px; color:var(--tx-muted)">Jornada ordinaria sin recargos adicionales.</div>'}
        `;
    } else {
        const f1 = $("jn_f1").value;
        const f2 = $("jn_f2").value || f1;

        if (!f1 || !fechaValida(f1) || (f2 && !fechaValida(f2))) {
            cont.style.display = "none";
            return;
        }

        let nDias = 1;
        if (f2 && f2 >= f1) {
            const d1 = new Date(f1 + "T12:00:00");
            const d2 = new Date(f2 + "T12:00:00");
            nDias = Math.max(1, Math.round((d2 - d1) / (1000 * 60 * 60 * 24)) + 1);
        }

        const sal = state.S.cfg.sal;
        const vDia = sal / 30;
        const vDiaMin = SMMLV / 30;
        const vDiaAux = AUX / 30;

        cont.style.display = "block";

        if (state.regTipoActual === "descanso") {
            cont.innerHTML = `
                <div style="font-weight:700; color:var(--tx); margin-bottom:4px" id="previewTitle">🏖️ ${nDias} día${nDias > 1 ? "s" : ""} de descanso remunerado</div>
                <div id="previewDetails" style="font-size:12.5px; color:var(--tx-muted); line-height:1.4">Remunerado al 100% dentro del salario ordinario pactado. <strong style="color:var(--ok)">$0 de descuento en nómina.</strong></div>
            `;
        } else if (state.regTipoActual === "ausencia") {
            const descSal = $("ausDescSal").checked ? Math.round(vDia * nDias) : 0;
            const descAux = $("ausDescAux").checked ? Math.round(vDiaAux * nDias) : 0;
            const totalDesc = descSal + descAux;
            cont.innerHTML = `
                <div style="font-weight:700; color:var(--tx); margin-bottom:4px" id="previewTitle">🚫 ${nDias} día${nDias > 1 ? "s" : ""} de ausencia no remunerada</div>
                <div id="previewDetails" style="font-size:12.5px; color:var(--tx-muted); line-height:1.4">Descuento salario: <strong style="color:var(--err)">-${cop(descSal)}</strong>${descAux ? ` · Descuento auxilio transporte: <strong style="color:var(--err)">-${cop(descAux)}</strong>` : ""}<br>Impacto total en este pago: <strong style="color:var(--err)">-${cop(totalDesc)}</strong></div>
            `;
        } else if (state.regTipoActual === "incapacidad") {
            const pct = Number($("incTipo").value) || 66.67;
            const vInc = pct >= 100 ? vDia : Math.max(vDia * (pct / 100), Math.min(vDia, vDiaMin));
            const ajSalDia = Math.max(0, vDia - vInc);
            const ajSalTot = Math.round(ajSalDia * nDias);
            const descAux = $("incDescAux").checked ? Math.round(vDiaAux * nDias) : 0;
            const pagoTot = Math.round(vInc * nDias);
            cont.innerHTML = `
                <div style="font-weight:700; color:var(--tx); margin-bottom:4px" id="previewTitle">🩺 Incapacidad médica (${nDias} día${nDias > 1 ? "s" : ""} al ${pct}%)</div>
                <div id="previewDetails" style="font-size:12.5px; color:var(--tx-muted); line-height:1.4">Pago reconocido por incapacidad: <strong style="color:var(--ok)">${cop(pagoTot)}</strong> (${cop(vInc)}/día)<br>Ajuste en salario ordinario: <strong style="color:var(--err)">-${cop(ajSalTot)}</strong>${descAux ? ` · Descuento auxilio de transporte: <strong style="color:var(--err)">-${cop(descAux)}</strong>` : ""}</div>
            `;
        }
    }
}

// Autocalcular hora de salida sumando duración del turno
export const autoSalida = () => {
    const e = $("je").value;
    const o = $("js");
    if (!e || (o.value && !o.dataset.auto)) return;
    const [h, m] = e.split(":").map(Number);
    const turnoMins = Math.round((state.S.cfg.turno > 0 ? state.S.cfg.turno : 9.15) * 60);
    const t = (h * 60 + m + turnoMins) % 1440;
    o.value = p2(Math.floor(t / 60)) + ":" + p2(t % 60);
    o.dataset.auto = "1";
    updateLivePreview();
};

// Guarda el turno actual del formulario (automático al modificar Entrada/Salida o 1 toque en sugeridos)
export function guardarTurnoFormulario({ avanzarDia = false, conToast = true, guardarReciente = true, validarVacio = false } = {}) {
    const f = $("jf") ? $("jf").value : "";
    const e = $("je") ? $("je").value : "";
    const s = $("js") ? $("js").value : "";

    if (!f || !e || !s) {
        if (validarVacio && $("jmsg")) $("jmsg").textContent = "⚠️ Completa la fecha, la hora de entrada y la de salida.";
        return false;
    }
    if (e === s) {
        if ($("jmsg")) $("jmsg").textContent = "⚠️ La hora de salida no puede ser igual a la de entrada.";
        return false;
    }
    if (!fechaValida(f) || !RX_HORA.test(e) || !RX_HORA.test(s)) {
        if (validarVacio && $("jmsg")) $("jmsg").textContent = "⚠️ La fecha o las horas no son válidas.";
        return false;
    }

    const m = f.slice(0, 7);
    const q = Number(f.slice(8)) <= 15 ? 1 : 2;
    const k = K(m, q);
    const r = state.S.q[k] || (state.S.q[k] = { h: {}, otras: 0, bono: 0, dias: [] });

    const diaAnt = (r.dias || []).find(d => d.f === f);
    const reemplazo = Boolean(diaAnt);
    const notaPrev = (diaAnt && (!diaAnt.tipo || diaAnt.tipo === "turno") && typeof diaAnt.nota === "string" && diaAnt.nota.trim()) ? diaAnt.nota.trim() : "";
    const sinCompPrev = (diaAnt && (!diaAnt.tipo || diaAnt.tipo === "turno") && typeof diaAnt.sinComp === "boolean") ? diaAnt.sinComp : undefined;
    const progPrev = diaAnt && diaAnt.prog ? diaAnt.prog : null;
    r.dias = (r.dias || []).filter(d => d.f !== f);
    r.dias.push({ f, tipo: "turno", e, s, ...(notaPrev ? { nota: notaPrev } : {}), ...(typeof sinCompPrev === "boolean" ? { sinComp: sinCompPrev } : {}), ...(progPrev ? { prog: progPrev } : {}) });
    r.dias.sort((a, b) => (a.f < b.f ? -1 : 1));

    if (guardarReciente) registrarTurnoManualReciente(e, s);
    guardar(true);
    pintarGrid();
    jornadas();
    uiHooks.pintar();
    uiHooks.historial();
    uiHooks.cargarDetalles();

    if (avanzarDia) {
        if ($("jmsg")) $("jmsg").textContent = (reemplazo ? "♻️ Se reemplazó el turno del " + Number(f.slice(8)) + " de " + MES[ym(m)[1] - 1] : "✅ Turno guardado") + ".";
        if (conToast) mostrarToast(`✓ Turno ${e} – ${s} guardado`);
        const dSig = new Date(f + "T12:00:00");
        dSig.setDate(dSig.getDate() + 1);
        fijarFechaTurno(dSig.getFullYear() + "-" + p2(dSig.getMonth() + 1) + "-" + p2(dSig.getDate()));
        if ($("je")) $("je").value = "";
        if ($("js")) {
            $("js").value = "";
            delete $("js").dataset.auto;
        }
        checkHolidayBadge();
        updateLivePreview();
        pintarGrid();
    } else {
        if ($("jmsg")) $("jmsg").textContent = `✓ Guardado automático: ${e} – ${s} (${Number(f.slice(8))} de ${MES[ym(m)[1] - 1]}).`;
        if (conToast) mostrarToast(`✓ Guardado automático (${e} – ${s})`);
    }
    clearTimeout(timerMsgTurno);
    timerMsgTurno = setTimeout(() => { if ($("jmsg")) $("jmsg").textContent = ""; }, 3500);
    return true;
}

export function initCalendarioUI() {
    if ($("jf")) {
        $("jf").addEventListener("change", () => {
            checkHolidayBadge();
            updateLivePreview();
        });
        $("jf").addEventListener("input", () => fijarFechaTurno($("jf").value));
        $("jf").addEventListener("change", () => fijarFechaTurno($("jf").value));
    }

    document.querySelectorAll(".reg-tipo-btn").forEach(btn => {
        btn.onclick = () => cambiarTipoRegistro(btn.dataset.tipo);
    });

    if ($("je")) {
        $("je").addEventListener("input", () => {
            if (RX_HORA.test($("je").value || "")) autoSalida();
            updateLivePreview();
            if (state.regTipoActual === "turno" && RX_HORA.test($("je").value || "") && RX_HORA.test($("js").value || "")) {
                guardarTurnoFormulario({ avanzarDia: false, conToast: false, guardarReciente: false });
            }
        });
        $("je").addEventListener("change", () => {
            autoSalida();
            updateLivePreview();
            if (state.regTipoActual === "turno") {
                guardarTurnoFormulario({ avanzarDia: false, conToast: true, guardarReciente: true });
            }
        });
    }
    if ($("js")) {
        $("js").addEventListener("input", () => {
            delete $("js").dataset.auto;
            updateLivePreview();
            if (state.regTipoActual === "turno" && RX_HORA.test($("je").value || "") && RX_HORA.test($("js").value || "")) {
                guardarTurnoFormulario({ avanzarDia: false, conToast: false, guardarReciente: false });
            }
        });
        $("js").addEventListener("change", () => {
            delete $("js").dataset.auto;
            updateLivePreview();
            if (state.regTipoActual === "turno") {
                guardarTurnoFormulario({ avanzarDia: false, conToast: true, guardarReciente: true });
            }
        });
    }
    if ($("jn_f1")) {
        $("jn_f1").addEventListener("change", updateLivePreview);
        $("jn_f1").addEventListener("input", () => { pintarGrid(); updateLivePreview(); });
    }
    if ($("jn_f2")) {
        $("jn_f2").addEventListener("change", updateLivePreview);
        $("jn_f2").addEventListener("input", updateLivePreview);
    }
    if ($("incTipo")) $("incTipo").addEventListener("change", updateLivePreview);
    if ($("incDescAux")) $("incDescAux").addEventListener("change", updateLivePreview);
    if ($("ausDescSal")) $("ausDescSal").addEventListener("change", updateLivePreview);
    if ($("ausDescAux")) $("ausDescAux").addEventListener("change", updateLivePreview);

    // Botones marcar entrada y salida ahora (auto-guardan el turno)
    if ($("bent")) {
        $("bent").onclick = () => {
            const n = new Date();
            $("jf").value = n.getFullYear() + "-" + p2(n.getMonth() + 1) + "-" + p2(n.getDate());
            $("je").value = hm(n);
            checkHolidayBadge();
            autoSalida();
            guardarTurnoFormulario({ avanzarDia: false, conToast: true, guardarReciente: true });
        };
    }

    if ($("bsal")) {
        $("bsal").onclick = () => {
            $("js").value = hm(new Date());
            delete $("js").dataset.auto;
            updateLivePreview();
            guardarTurnoFormulario({ avanzarDia: false, conToast: true, guardarReciente: true });
        };
    }

    if ($("jadd")) {
        $("jadd").onclick = () => {
            if (state.regTipoActual === "turno") {
                guardarTurnoFormulario({ avanzarDia: false, conToast: true, guardarReciente: true, validarVacio: true });
            } else {
                // Guardar novedad (descanso, ausencia, incapacidad)
                const f1 = $("jn_f1").value;
                const f2 = $("jn_f2").value || f1;

                if (!f1 || !fechaValida(f1)) {
                    $("jmsg").textContent = "⚠️ Selecciona una fecha válida.";
                    return;
                }
                if (f2 && !fechaValida(f2)) {
                    $("jmsg").textContent = "⚠️ La fecha final no es válida.";
                    return;
                }
                if (f2 && f2 < f1) {
                    $("jmsg").textContent = "⚠️ La fecha final no puede ser anterior a la inicial.";
                    return;
                }

                // Generar lista de fechas
                const fechas = [];
                const cur = new Date(f1 + "T12:00:00");
                const fin = new Date(f2 + "T12:00:00");
                let limite = 31;
                while (cur <= fin && limite > 0) {
                    const fStr = cur.getFullYear() + "-" + p2(cur.getMonth() + 1) + "-" + p2(cur.getDate());
                    fechas.push(fStr);
                    cur.setDate(cur.getDate() + 1);
                    limite--;
                }

                fechas.forEach(fStr => {
                    const m = fStr.slice(0, 7);
                    const q = Number(fStr.slice(8)) <= 15 ? 1 : 2;
                    const k = K(m, q);
                    const r = state.S.q[k] || (state.S.q[k] = { h: {}, otras: 0, bono: 0, dias: [] });

                    const ant = (r.dias || []).find(d => d.f === fStr);
                    const progPrev = ant && ant.prog ? ant.prog : null;
                    r.dias = (r.dias || []).filter(d => d.f !== fStr);

                    if (state.regTipoActual === "descanso") {
                        r.dias.push({ f: fStr, tipo: "descanso", nota: $("jn_nota").value.trim(), ...(progPrev ? { prog: progPrev } : {}) });
                    } else if (state.regTipoActual === "ausencia") {
                        r.dias.push({
                            f: fStr,
                            tipo: "ausencia",
                            nota: $("jn_nota").value.trim(),
                            descSal: $("ausDescSal").checked,
                            descAux: $("ausDescAux").checked,
                            ...(progPrev ? { prog: progPrev } : {})
                        });
                    } else if (state.regTipoActual === "incapacidad") {
                        r.dias.push({
                            f: fStr,
                            tipo: "incapacidad",
                            pct: Number($("incTipo").value) || 66.67,
                            nota: $("jn_nota").value.trim(),
                            descAux: $("incDescAux").checked,
                            ...(progPrev ? { prog: progPrev } : {})
                        });
                    }

                    r.dias.sort((a, b) => (a.f < b.f ? -1 : 1));
                });

                guardar(true);
                pintarGrid();
                jornadas();
                uiHooks.pintar();
                uiHooks.historial();
                uiHooks.cargarDetalles();

                $("je").value = "";
                $("js").value = "";
                delete $("js").dataset.auto;

                const ultF = fechas[fechas.length - 1];
                const dSig = new Date(ultF + "T12:00:00");
                dSig.setDate(dSig.getDate() + 1);
                const fSig = dSig.getFullYear() + "-" + p2(dSig.getMonth() + 1) + "-" + p2(dSig.getDate());
                $("jn_f1").value = fSig;
                $("jn_f2").value = "";
                $("jn_nota").value = "";
                fijarFechaTurno(fSig, false);
                updateLivePreview();
                pintarGrid();

                const nombreNovedad = state.regTipoActual === "descanso" ? "Día(s) de descanso" : (state.regTipoActual === "ausencia" ? "Ausencia(s)" : "Incapacidad médica");
                $("jmsg").textContent = `✅ ${nombreNovedad} guardado (${fechas.length} día${fechas.length > 1 ? "s" : ""}).`;
                mostrarToast(`${nombreNovedad} registrado con éxito`);
                setTimeout(() => $("jmsg").textContent = "", 3500);
            }
        };
    }

    // Guardar cambios con la tecla Intro / Enter en el formulario de turnos y novedades
    ["panelFormTurno", "panelFormNovedad"].forEach(pid => {
        const p = $(pid);
        if (p) {
            p.addEventListener("keydown", e => {
                if (e.key === "Enter" && e.target && e.target.tagName !== "BUTTON" && e.target.tagName !== "TEXTAREA") {
                    e.preventDefault();
                    if (state.regTipoActual === "turno") {
                        if (e.target === $("jf") && $("je") && !$("je").value) {
                            $("je").focus();
                            return;
                        }
                        if ($("je") && $("je").value && $("js") && !$("js").value) {
                            autoSalida();
                        }
                        guardarTurnoFormulario({ avanzarDia: false, conToast: true, guardarReciente: true, validarVacio: true });
                    } else if ($("jadd")) {
                        $("jadd").click();
                    }
                    setTimeout(() => {
                        if (state.regTipoActual === "turno" && $("je")) {
                            $("je").focus();
                        } else if ($("jn_f1")) {
                            $("jn_f1").focus();
                        }
                    }, 50);
                }
            });
        }
    });

    // Controladores del Modal Zoom
    if ($("zoomQuickExtrasGrid")) {
        $("zoomQuickExtrasGrid").querySelectorAll(".zoom-extra-btn").forEach(btn => {
            btn.onclick = () => aplicarExtraRapidoZoom(Number(btn.dataset.extraMins) || 0);
        });
    }
    if ($("zoomCompGrid")) {
        $("zoomCompGrid").querySelectorAll(".zoom-comp-btn").forEach(btn => {
            btn.onclick = () => aplicarModoCompZoom(btn.dataset.compMode);
        });
    }
    if ($("btnCerrarZoomX")) $("btnCerrarZoomX").onclick = cerrarModalZoomTurno;
    if ($("btnZoomCerrar")) $("btnZoomCerrar").onclick = cerrarModalZoomTurno;
    if ($("modalZoomTurno")) {
        $("modalZoomTurno").addEventListener("click", e => {
            if (e.target === $("modalZoomTurno")) cerrarModalZoomTurno();
        });
    }
    if ($("btnZoomDiaAnterior")) {
        $("btnZoomDiaAnterior").onclick = () => {
            if (state.zoomDiaActual) {
                abrirModalZoomTurno(sumarDiasFecha(state.zoomDiaActual, -1));
            }
        };
    }
    if ($("btnZoomDiaSiguiente")) {
        $("btnZoomDiaSiguiente").onclick = () => {
            if (state.zoomDiaActual) {
                abrirModalZoomTurno(sumarDiasFecha(state.zoomDiaActual, 1));
            }
        };
    }
    if ($("btnZoomEditar")) {
        $("btnZoomEditar").onclick = () => {
            if (!state.zoomDiaActual) return;
            const d = obtenerDiaPorFecha(state.zoomDiaActual);
            cerrarModalZoomTurno();
            seleccionarDia(state.zoomDiaActual, d);
            if ($("cardRegistroTurno")) {
                $("cardRegistroTurno").open = true;
                $("cardRegistroTurno").scrollIntoView({ behavior: "smooth", block: "center" });
            } else if ($("tituloRegistro")) {
                $("tituloRegistro").scrollIntoView({ behavior: "smooth", block: "center" });
            }
        };
    }
    if ($("btnZoomEliminar")) {
        $("btnZoomEliminar").onclick = () => {
            if (!state.zoomDiaActual) return;
            const d = obtenerDiaPorFecha(state.zoomDiaActual);
            if (!d) return;
            const tNom = d.tipo === "descanso" ? "día de descanso" : (d.tipo === "incapacidad" ? "incapacidad" : (d.tipo === "ausencia" ? "ausencia" : "turno"));
            cerrarModalZoomTurno();
            pedirConfirmacion(
                `Borrar ${tNom}`,
                `¿Deseas eliminar el registro de ${tNom} del ${state.zoomDiaActual}?`,
                () => borrarDiaPorFecha(state.zoomDiaActual)
            );
        };
    }

    // Controles independientes del calendario de Turnos
    if ($("mesTurnos")) {
        $("mesTurnos").addEventListener("input", () => {
            if ($("mesTurnos").value) {
                state.M_turnos = $("mesTurnos").value;
                try { LS.setItem("ultimo_mes_turnos", state.M_turnos); } catch (_) { }
            }
            pintarGrid();
            jornadas();
        });
    }
    if ($("filtroTurnosQ1")) $("filtroTurnosQ1").onclick = () => aplicarFiltroTurnos("q1");
    if ($("filtroTurnosQ2")) $("filtroTurnosQ2").onclick = () => aplicarFiltroTurnos("q2");
    if ($("filtroTurnosMes")) $("filtroTurnosMes").onclick = () => aplicarFiltroTurnos("mes");
}
