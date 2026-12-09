import { SMMLV, MES, getTasaDominical, getTipos, EXT, REC, COLOR_BTN, claseBtn, BTN, CFG_DEF, MAX_PESOS } from "./config.js";
import { state, LS, $ } from "./state.js";
import { decimalAHrsMins, cop, fmtPct, monto, hrs, rd, p2, ym, mover, prev, sig, esPagoMensual, etiqPago, getRangoNatural, etiq, K, esc, num, mostrarToast, pedirConfirmacion } from "./utils.js";
import { divisorActual, obtenerDiasEnRango, totRango, ev, obtenerRegistroPago, liquidar } from "./calculos.js";
import { sanearDed, sanearCfg, periodoVacio, guardar, horasAct } from "./datos.js";
import { pintarPrestaciones } from "./prestaciones.js";
import { aplicarFiltroTurnos, pintarGrid, jornadas, checkHolidayBadge, updateLivePreview } from "./calendario.js";

// =============================================================
// RESUMEN, DETALLES / HORAS EXTRA, HISTORIAL Y AJUSTES
// =============================================================

export function actualizarBadgeResumenCorte() {
    if (!$("badgeResumenCorte")) return;
    const frec = state.S.cfg.frecuenciaPago === "mensual" ? "Mensual" : "Quincenal";
    const modo = state.S.cfg.modoCorte === "actual"
        ? "Corriente"
        : (state.S.cfg.modoCorte === "personalizada" ? "Personalizado" : "Vencida");
    $("badgeResumenCorte").textContent = `${frec} · ${modo}`;
}

export function lin(a, v) {
    return a.length
        ? a.map(x => "• " + x[0] + ": " + rd(x[1]) + " h → " + cop(x[2])).join("\n")
        : v;
}

export function pintar() {
    const sal = state.S.cfg.sal;
    const pv = prev(state.M, state.Q);

    const R = liquidar(state.M, state.Q);
    state.R = R;

    const mensual = esPagoMensual();
    $("cap-fecha").textContent = mensual ? ("Pago Mensual · " + MES[ym(state.M)[1] - 1]) : ("Pago de la " + etiqPago(state.M, state.Q));
    $("neto").textContent = cop(R.neto);

    $("prox").textContent = "Turnos liquidados: " + R.descPeriodoHoras + " (" + cop(R.e.ex + R.e.rc) + " en horas y recargos)";

    if ($("qToggleResumen")) $("qToggleResumen").style.display = mensual ? "none" : "grid";
    if ($("pillMensualResumen")) $("pillMensualResumen").style.display = mensual ? "flex" : "none";
    if ($("lblPeriodoPagoRes")) $("lblPeriodoPagoRes").textContent = mensual ? "Modalidad de Pago" : "Período de Pago";

    $("q1").textContent = "1.ª Quincena";
    $("q2").textContent = "2.ª Quincena";

    $("q1").className = state.Q === 1 ? "on" : "";
    $("q2").className = state.Q === 2 ? "on" : "";

    const domPct = Math.round(getTasaDominical(state.M) * 100);
    if ($("badgeDominicalAuto")) {
        $("badgeDominicalAuto").textContent = `Recargo Dom: ${domPct}% (${state.M.slice(0, 4)})`;
    }
    actualizarBadgeResumenCorte();
    if ($("infoDominicalAuto")) {
        $("infoDominicalAuto").innerHTML = `ℹ️ <strong>Recargo dominical y festivo para este período (${esc(etiq(state.M, state.Q))}):</strong> Autodetectado al <strong>${domPct}%</strong> según la gradualidad de la Ley 2466 de 2025 (Reforma Laboral).`;
    }

    // Barra de progreso y proporción
    const totalDevengado = R.base + R.ax;
    $("prog-base").textContent = "Devengado: " + cop(totalDevengado);
    $("prog-ded").textContent = "Deducciones: " + cop(R.ded);

    // Proporción sobre devengado + deducciones para que las barras sumen 100 %
    const totalBarra = totalDevengado + R.ded;
    const pct = v => (totalBarra > 0 ? (v / totalBarra * 100).toFixed(2) : 0) + "%";
    $("bar-salario").style.width = pct(R.salAjustado + R.bono);
    $("bar-extras").style.width = pct(R.e.ex + R.e.rc);
    $("bar-aux").style.width = pct(R.ax);
    $("bar-ded").style.width = pct(R.ded);

    // Botones de métricas
    const nTurnosCorte = R.aj ? R.aj.nTurnos : 0;
    const nNovCorte = R.aj ? (R.aj.nDescansos + R.aj.nAusencias + R.aj.nIncapacidades) : 0;
    const txtTurnos = nTurnosCorte > 0
        ? `${nTurnosCorte} turno${nTurnosCorte === 1 ? "" : "s"}${nNovCorte ? ` (+${nNovCorte} nov.)` : ""}`
        : (nNovCorte > 0 ? `${nNovCorte} novedad${nNovCorte === 1 ? "" : "es"}` : "Cargar malla ↗");
    const v = {
        base: cop(R.salAjustado),
        extra: cop(R.e.ex),
        recargo: cop(R.e.rc),
        aux: cop(R.ax),
        ded: cop(-R.ded),
        turnos: txtTurnos
    };

    BTN.forEach(b => {
        const el = $("b_" + b[0]);
        if (el) {
            let label = b[1];
            if (b[0] === "base" && R.aj && R.aj.totalDescSalario > 0) label = "Salario (ajustado)";
            if (b[0] === "aux" && R.aj && R.aj.totalDescAux > 0) label = "Auxilio (ajustado)";
            el.querySelector(".metric-label").textContent = label;
            el.querySelector(".metric-val").textContent = v[b[0]];
            el.className = claseBtn(b[0]) + (state.sel === b[0] ? " active" : "");
        }
    });

    // Texto explicativo del detalle
    const pl = etiq(pv[0], pv[1]);
    let t, x;

    if (state.sel === "base") {
        let detalleAjustes = "";
        if (R.aj && R.aj.nDescansos > 0) {
            detalleAjustes += `\n• Días de descanso: ${R.aj.nDescansos} (remunerados al 100%, sin deducción).`;
        }
        if (R.aj && R.aj.nAusencias > 0) {
            detalleAjustes += `\n• Días de ausencia: ${R.aj.nAusencias} (-${cop(R.aj.descSalAusencia)} de salario básico).`;
        }
        if (R.aj && R.aj.nIncapacidades > 0) {
            detalleAjustes += `\n• Días de incapacidad médica: ${R.aj.nIncapacidades} (reconoce ${cop(R.aj.pagoIncapacidad)}, ajuste en nómina: -${cop(R.aj.descSalIncapacidad)}).`;
        }
        if (R.aj && R.aj.totalDescSalario > 0) {
            detalleAjustes += `\n• Total ajuste por novedades: -${cop(R.aj.totalDescSalario)} → Salario liquidado: ${cop(R.salAjustado)}.`;
        }
        t = mensual ? "Salario mensual ordinario" : "Salario quincenal ordinario";
        x = (mensual ? ("Salario mensual nominal: " + cop(R.salNominal) + " (30 días).") : ("Salario quincenal nominal: " + cop(R.salNominal) + " (mitad de " + cop(sal) + "/mes)."))
            + detalleAjustes + "\n\n"
            + "• Valor de tu hora ordinaria: " + cop(R.e.vh) + " (salario ÷ " + divisorActual() + " h/mes).\n"
            + "• Salario mínimo legal (2026): " + cop(SMMLV)
            + (sal && sal < SMMLV ? "\n⚠️ Tu salario registrado está por debajo del mínimo legal." : "")
            + (R.bono ? "\n• Bonificación salarial: " + cop(R.bono) + " (suma a la base de salud y pensión)." : "");
    } else if (state.sel === "extra") {
        t = "Horas extra liquidadas";
        const domTasa = Math.round(getTasaDominical(state.M) * 100);
        const modo = (state.S.cfg && state.S.cfg.modoCorte) || "vencida";
        const infoPeriodo = modo === "personalizada"
            ? "Corte personalizado (" + R.descPeriodoHoras + ").\n"
            : (modo === "actual"
                ? (mensual ? "Mes corriente: en este pago se cobran las horas laboradas en " : "Quincena corriente: en este pago se cobran las horas laboradas en este mismo período (") + etiq(state.M, state.Q) + (mensual ? ".\n" : ").\n")
                : (mensual ? "Mes vencido: en este pago se cobran las horas laboradas en " + MES[ym(mover(state.M, -1))[1] - 1] + ".\n" : "Quincena vencida: en este pago se cobran las horas laboradas en " + pl + ".\n"));
        x = infoPeriodo
            + `Diurna +25%, nocturna +75%; en dominical o festivo se suma el ${domTasa}% (autodetectado según año ${state.M.slice(0, 4)}).\n\n`
            + lin(R.e.de, "No hay horas extra registradas en este corte.");
    } else if (state.sel === "recargo") {
        t = "Recargos liquidados";
        const nocHora = state.S.cfg.noc > 0 ? state.S.cfg.noc : 19;
        const nocStr = p2(Math.floor(nocHora)) + ":" + p2(Math.round((nocHora % 1) * 60));
        const domTasa = Math.round(getTasaDominical(state.M) * 100);
        const modo = (state.S.cfg && state.S.cfg.modoCorte) || "vencida";
        const infoPeriodo = modo === "personalizada"
            ? "Corte personalizado (" + R.descPeriodoHoras + ").\n"
            : (modo === "actual"
                ? (mensual ? "Mes corriente: en este pago se cobran los recargos de " : "Quincena corriente: en este pago se cobran los recargos de este mismo período (") + etiq(state.M, state.Q) + (mensual ? ".\n" : ").\n")
                : (mensual ? "Mes vencido: en este pago se cobran los recargos de " + MES[ym(mover(state.M, -1))[1] - 1] + ".\n" : "Quincena vencida: en este pago se cobran los recargos de " + pl + ".\n"));
        x = infoPeriodo
            + "• Nocturno 35% (desde las " + nocStr + " hasta las 6:00 a.m.).\n"
            + `• Dominical y festivo ${domTasa}% (autodetectado según año ${state.M.slice(0, 4)} por ley).\n\n`
            + lin(R.e.dr, "No hay recargos registrados en este corte.");
    } else if (state.sel === "aux") {
        t = "Auxilio legal de transporte";
        let descAuxTexto = "";
        if (R.aj && R.aj.totalDescAux > 0) {
            descAuxTexto = `\n\n⚠️ Descuento por días no desplazados al trabajo: -${cop(R.aj.totalDescAux)}`
                + (R.aj.nAusencias ? ` (${R.aj.nAusencias} d ausencia: -${cop(R.aj.descAuxAusencia)})` : "")
                + (R.aj.nIncapacidades ? ` (${R.aj.nIncapacidades} d incapacidad: -${cop(R.aj.descAuxIncapacidad)})` : "")
                + ` → Auxilio liquidado: ${cop(R.ax)}.`;
        }
        x = !R.ap
            ? "No aplica: tu salario supera 2 salarios mínimos (" + cop(SMMLV * 2) + ")."
            : "Se aplica automáticamente por ley (salario de hasta 2 SMMLV).\n"
            + "Valor quincenal completo: " + cop(R.axNominal) + "."
            + descAuxTexto
            + "\nNo hace base para aportes de salud ni pensión.";
    } else {
        t = "Deducciones de nómina";
        let desgloseOtras = "";
        const dd = R.dedDetalle || {};
        const nombresOtras = [
            ["fondo", "Fondo de empleados / cooperativa"],
            ["sindicato", "Cuota sindical"],
            ["prestamo", "Préstamo o libranza"],
            ["seguro", "Seguro de vida / exequial"],
            ["retefuente", "Retención en la fuente"],
            ["varias", dd.notaVarias || "Otras deducciones varias"]
        ];
        const itemsOtras = nombresOtras.filter(n => dd[n[0]] > 0);
        if (itemsOtras.length) {
            desgloseOtras = "\n\nDesglose de otras deducciones:" + itemsOtras.map(n => `\n  • ${n[1]}: ${cop(dd[n[0]])}`).join("");
        } else if (R.otras > 0) {
            desgloseOtras = "\n• Otras deducciones: " + cop(R.otras);
        }

        x = "Base de cotización de este pago: " + cop(R.base) + "\n\n"
            + "• Aporte Salud (4%): " + cop(R.sa) + "\n"
            + "• Aporte Pensión (4%): " + cop(R.pe) + "\n"
            + (R.so ? "• Fondo de solidaridad (" + fmtPct(R.tfsp) + "): " + cop(R.so) + "\n" : "")
            + (itemsOtras.length ? "• Total otras deducciones: " + cop(R.otras) : (R.otras ? "• Otras deducciones: " + cop(R.otras) : ""))
            + desgloseOtras
            + "\n\nTotal deducciones: " + cop(R.ded)
            + "\n\nIBC mensual estimado: " + cop(R.ibcMes)
            + (R.tfsp ? "" : " (el Fondo de solidaridad aplica desde " + cop(4 * SMMLV) + ")");
    }

    $("info-titulo").textContent = t;
    $("info-cuerpo").textContent = x;
    $("info").className = "detail-card" + (COLOR_BTN[state.sel] ? " mc " + COLOR_BTN[state.sel] : "");

    if ($("btnToggleDedResumen")) {
        $("btnToggleDedResumen").style.display = state.sel === "ded" ? "inline-flex" : "none";
    }
    if ($("subtituloDedPeriodo")) $("subtituloDedPeriodo").textContent = etiqPago(state.M, state.Q);
    if ($("res_sa_val")) $("res_sa_val").textContent = cop(R.sa);
    if ($("res_pe_val")) $("res_pe_val").textContent = cop(R.pe);
    if ($("res_fila_fsp")) {
        $("res_fila_fsp").style.display = R.so ? "flex" : "none";
        if ($("res_so_val")) $("res_so_val").textContent = cop(R.so);
    }
    if ($("res_otras_tot")) $("res_otras_tot").textContent = cop(R.otras);
    if ($("res_ded_gran_total")) $("res_ded_gran_total").textContent = cop(-R.ded);

    pintarPrestaciones();
    pintarRecargos();
}

// Recargos y horas extra acumulados (solo lectura) del corte seleccionado en Historial
export function pintarRecargos() {
    const mTarget = state.M_det ? state.M_det : state.M;
    const qTarget = state.Q_det ? state.Q_det : state.Q;
    const mensual = esPagoMensual();
    const rango = getRangoNatural(mTarget, qTarget, mensual);
    const r = obtenerRegistroPago(mTarget, qTarget);
    const hq = totRango(rango.fIni, rango.fFin, r.h || {});
    const eq = ev(state.S.cfg.sal, hq, mTarget);
    const tiposM = getTipos(mTarget);

    const cont = $("recAuto");
    if (cont) {
        cont.innerHTML = "";
        const activos = tiposM.filter(t => (hq[t[0]] || 0) > 0);
        if (!activos.length) {
            cont.innerHTML = '<div class="ro-rec-empty">Sin recargos ni horas extra en este corte. Se calculan automáticamente desde Turnos.</div>';
        } else {
            activos.forEach(t => {
                const n = hq[t[0]] || 0;
                const mult = t[3] ? (1 + t[2]) : t[2];
                const val = n * eq.vh * mult;
                const card = document.createElement("div");
                card.className = "ro-rec-item" + (t[3] ? " is-extra" : "");
                card.innerHTML = `
                  <div class="ro-rec-top">
                    <span class="ro-rec-lbl">${esc(t[1])}</span>
                    <span class="ro-rec-tag">${t[3] ? "Extra" : "Recargo"}</span>
                  </div>
                  <div class="ro-rec-bottom">
                    <strong class="ro-rec-hrs">${rd(n)} h</strong>
                    <span class="ro-rec-val">${cop(val)}</span>
                  </div>
                `;
                cont.appendChild(card);
            });
        }
    }

    if ($("qToggleDetalles")) $("qToggleDetalles").style.display = mensual ? "none" : "grid";
    if ($("pillMensualDetalles")) $("pillMensualDetalles").style.display = mensual ? "flex" : "none";
    if ($("recPeriodo")) $("recPeriodo").textContent = rango.textoCorte;
    const modoCorte = (state.S.cfg && state.S.cfg.modoCorte) || "vencida";
    const sgH = mensual ? [mover(mTarget, 1), 1] : sig(mTarget, qTarget);
    const etqCobro = modoCorte === "personalizada"
        ? "Según corte personalizado"
        : (modoCorte === "actual" ? etiqPago(mTarget, qTarget) : etiqPago(sgH[0], sgH[1]));
    if ($("recCobro")) $("recCobro").textContent = etqCobro;
    if ($("recTotal")) $("recTotal").textContent = cop(eq.ex + eq.rc);
    if ($("btnImprimirDetalles")) {
        $("btnImprimirDetalles").textContent = `🖨️ Imprimir Desprendible (${rango.textoCorte})`;
    }
}

export function historial() {
    const c = $("hist");
    if (!c) return;
    const ks = Object.keys(state.S.q).sort().reverse();
    c.innerHTML = "";
    const hc = $("histCount");
    if (hc) hc.textContent = ks.length ? `${ks.length} ${ks.length === 1 ? "período" : "períodos"}` : "Sin registros";

    if (!ks.length) {
        c.innerHTML = '<div style="color:var(--tx-muted); font-size:13px; text-align:center; padding:18px 0">Aún no registras ningún período.</div>';
        return;
    }

    ks.forEach(k => {
        const m = k.slice(0, 7);
        const q = +k.slice(8);
        const liq = liquidar(m, q);
        const rango = liq.rango;
        const diasNum = obtenerDiasEnRango(rango.fIni, rango.fFin).length;

        const f = document.createElement("div");
        f.className = "jornada-item";
        const esActivoDet = k === K(state.M_det, state.Q_det);
        const esActivoRes = k === K(state.M, state.Q);
        let badgePeriodo = '';
        if (esActivoDet) badgePeriodo = '<span class="badge badge-ok">Activo en Detalles</span>';
        else if (esActivoRes) badgePeriodo = '<span class="badge" style="background:var(--card-muted); border:1px solid var(--bd); color:var(--tx-muted)">Activo en Resumen</span>';

        f.innerHTML = `
          <div class="jornada-main" style="cursor:pointer" title="Toca para ver este período en Detalles">
            <div class="jornada-date">
              <span>${etiqPago(m, q)}</span>
              ${badgePeriodo}
            </div>
            <div class="jornada-hours">
              Neto: <strong style="color:var(--ok)">${cop(liq.neto)}</strong> · Extras/Rec.: <strong>${cop(liq.e.ex + liq.e.rc)}</strong> · ${rango.textoCorte} (${diasNum} ${diasNum === 1 ? "día" : "días"})
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:4px">
            <button type="button" class="btn btn-secondary btn-sm btn-ir-resumen" aria-label="Ver ${etiqPago(m, q)} en Resumen" title="Ver liquidación completa en Resumen" style="font-size:11px; padding:4px 8px; border-radius:6px">
              Resumen ↗
            </button>
            <button type="button" class="btn-delete-icon" aria-label="Borrar período ${etiqPago(m, q)}" title="Borrar este período">
              <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </button>
          </div>
        `;

        f.querySelector(".jornada-main").onclick = () => {
            state.M_det = m;
            state.Q_det = q;
            try {
                LS.setItem("ultimo_M_det", state.M_det);
                LS.setItem("ultimo_Q_det", String(state.Q_det));
            } catch (_) { }
            cargarDetalles();
            mostrarToast("Detalles cargados para " + etiqPago(m, q));
            const cardDet = document.querySelector("#view-horas .card");
            if (cardDet) cardDet.scrollIntoView({ behavior: "smooth", block: "start" });
        };

        const btnRes = f.querySelector(".btn-ir-resumen");
        if (btnRes) {
            btnRes.onclick = (e) => {
                e.stopPropagation();
                state.M = m;
                state.Q = q;
                try {
                    LS.setItem("ultimo_M", state.M);
                    LS.setItem("ultimo_Q", String(state.Q));
                } catch (_) { }
                cargar();
                activarTab("view-resumen");
            };
        }

        f.querySelector(".btn-delete-icon").onclick = () => {
            pedirConfirmacion(
                "Borrar período completo",
                `¿Deseas eliminar todo el registro de ${etiqPago(m, q)}?`,
                () => {
                    delete state.S.q[k];
                    guardar();
                    cargar();
                    cargarDetalles();
                }
            );
        };

        c.appendChild(f);
    });
    pintarPrestaciones();
}

export function cargar() {
    volcarHorasSucias();
    const r = state.S.q[K(state.M, state.Q)] || { h: {}, otras: 0, bono: 0 };
    $("mes").value = state.M;

    const tiposM = getTipos(state.M);
    tiposM.forEach(t => {
        const el = $("h_" + t[0]);
        if (el && t[3]) el.value = (r.h && r.h[t[0]]) || 0;
        const lbl = $("lbl_" + t[0]);
        if (lbl) lbl.textContent = t[1];
    });

    // Cargar deducciones
    const dd = r.dedDetalle || (r.otras ? { varias: r.otras } : (state.S.cfg.dedFijas || {}));
    if ($("ded_fondo")) $("ded_fondo").value = dd.fondo ? String(dd.fondo) : "";
    if ($("ded_sindicato")) $("ded_sindicato").value = dd.sindicato ? String(dd.sindicato) : "";
    if ($("ded_prestamo")) $("ded_prestamo").value = dd.prestamo ? String(dd.prestamo) : "";
    if ($("ded_seguro")) $("ded_seguro").value = dd.seguro ? String(dd.seguro) : "";
    if ($("ded_retefuente")) $("ded_retefuente").value = dd.retefuente ? String(dd.retefuente) : "";
    if ($("ded_varias")) $("ded_varias").value = dd.varias ? String(dd.varias) : "";
    if ($("ded_nota")) $("ded_nota").value = dd.notaVarias || "";

    if ($("res_ded_fondo")) $("res_ded_fondo").value = dd.fondo ? String(dd.fondo) : "";
    if ($("res_ded_sindicato")) $("res_ded_sindicato").value = dd.sindicato ? String(dd.sindicato) : "";
    if ($("res_ded_prestamo")) $("res_ded_prestamo").value = dd.prestamo ? String(dd.prestamo) : "";
    if ($("res_ded_seguro")) $("res_ded_seguro").value = dd.seguro ? String(dd.seguro) : "";
    if ($("res_ded_retefuente")) $("res_ded_retefuente").value = dd.retefuente ? String(dd.retefuente) : "";
    if ($("res_ded_varias")) $("res_ded_varias").value = dd.varias ? String(dd.varias) : "";
    if ($("res_ded_nota")) $("res_ded_nota").value = dd.notaVarias || "";

    const totalDed = (Number(dd.fondo) || 0) + (Number(dd.sindicato) || 0)
        + (Number(dd.prestamo) || 0) + (Number(dd.seguro) || 0)
        + (Number(dd.retefuente) || 0) + (Number(dd.varias) || 0);

    $("otras").value = totalDed > 0 ? totalDed : (r.otras || 0);
    if ($("badgeTotalDed")) {
        const montoTotal = Number($("otras").value) || 0;
        $("badgeTotalDed").textContent = "Total: " + cop(montoTotal);
        $("badgeTotalDed").style.display = montoTotal > 0 ? "inline-flex" : "none";
    }

    const hayFijas = Boolean(state.S.cfg.dedFijas && Object.values(state.S.cfg.dedFijas).some(v => v > 0 || (typeof v === "string" && v)));
    if ($("chkDedFijas")) $("chkDedFijas").checked = hayFijas;
    if ($("res_chkDedFijas")) $("res_chkDedFijas").checked = hayFijas;

    $("bono").value = r.bono || 0;
    state.periodoHoras = K(state.M, state.Q);
    state.horasSucias = false;
    estadoHoras("", "");

    pintar();
    historial();
    jornadas();
    checkHolidayBadge();
    updateLivePreview();
}

export function cargarDetalles() {
    volcarHorasSucias();
    const targetM = state.M_det ? state.M_det : state.M;
    const targetQ = state.Q_det ? state.Q_det : state.Q;

    if ($("mesDetalles")) $("mesDetalles").value = targetM;
    if ($("q1Detalles")) $("q1Detalles").className = targetQ === 1 ? "on" : "";
    if ($("q2Detalles")) $("q2Detalles").className = targetQ === 2 ? "on" : "";

    const r = state.S.q[K(targetM, targetQ)] || { h: {}, otras: 0, bono: 0 };
    const tiposM = getTipos(targetM);
    const extM = tiposM.filter(t => t[3]);
    extM.forEach(t => {
        if ($("h_" + t[0])) $("h_" + t[0]).value = (r.h && r.h[t[0]]) || 0;
        const lbl = $("lbl_" + t[0]);
        if (lbl) lbl.textContent = t[1];
    });

    state.periodoHoras = K(targetM, targetQ);
    state.horasSucias = false;
    estadoHoras("", "");

    pintarRecargos();
    historial();
    pintarPrestaciones();
}

// ===== Horas extra manuales: se guardan con el botón o con Enter =====
export function estadoHoras(tipo, texto) {
    const el = $("estadoHoras");
    if (!el) return;
    el.className = "estado-horas" + (tipo ? " " + tipo : "");
    el.textContent = texto;
}

export function marcarHorasSucias() {
    state.horasSucias = true;
    estadoHoras("pend", "● Cambios sin guardar. Toca “Guardar horas extra” o presiona Enter.");
}

export function confirmarHoras(ok) {
    const h = horasAct();
    EXT.forEach(t => { if ($("h_" + t[0])) $("h_" + t[0]).value = h[t[0]] || 0; });
    state.horasSucias = false;
    if (!ok) { estadoHoras("err", "⚠ No se pudo guardar en este navegador."); return; }
    const det = EXT.filter(t => h[t[0]] > 0).map(t => t[1] + " " + rd(h[t[0]]) + " h").join(", ");
    const hora = new Date().toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
    estadoHoras("ok", "✓ Guardado a las " + hora + " — " + (det || "sin horas extra") + ".");
}

export function guardarHoras() {
    state.horasSucias = true;
    const targetM = (document.querySelector("#view-horas.active") && state.M_det) ? state.M_det : state.M;
    const targetQ = (document.querySelector("#view-horas.active") && state.Q_det) ? state.Q_det : state.Q;
    const k = K(targetM, targetQ);
    const ant = state.S.q[k] || {};
    const h = horasAct();
    REC.forEach(t => { if (ant.h && ant.h[t[0]] > 0) h[t[0]] = ant.h[t[0]]; });
    const r = {
        h,
        otras: ant.otras || 0,
        dedDetalle: ant.dedDetalle || {},
        bono: ant.bono || 0,
        dias: ant.dias || []
    };
    if (periodoVacio(r)) delete state.S.q[k];
    else state.S.q[k] = r;

    const ok = guardar(true);
    pintar();
    cargarDetalles();
    if (state.horasSucias) confirmarHoras(ok);
    if (ok) mostrarToast("Horas extra guardadas para " + etiqPago(targetM, targetQ));
}

export function volcarHorasSucias() {
    if (!state.horasSucias || !state.periodoHoras) return;
    const k = state.periodoHoras;
    const ant = state.S.q[k] || {};
    const h = horasAct();
    REC.forEach(t => { if (ant.h && ant.h[t[0]] > 0) h[t[0]] = ant.h[t[0]]; });
    const r = { h, otras: ant.otras || 0, dedDetalle: ant.dedDetalle || {}, bono: ant.bono || 0, dias: ant.dias || [] };
    if (periodoVacio(r)) delete state.S.q[k]; else state.S.q[k] = r;
    guardar(true);
    state.horasSucias = false;
}

export function actualizarResumenJornadaAjustes() {
    const thEl = $("turnoHoras");
    const tmEl = $("turnoMins");
    const dEl = $("desc");
    const dsEl = $("diasSemana");
    if (!thEl || !tmEl) return;

    const th = Math.max(1, Math.min(24, Number(thEl.value) || 8));
    const tm = Math.max(0, Math.min(59, Number(tmEl.value) || 0));
    const descMins = Math.max(0, Math.min(240, Math.round(Number(dEl ? dEl.value : 0)) || 0));
    const diasSem = dsEl ? (Number(dsEl.value) || 5) : (state.S.cfg.diasSemana || 5);

    const totalMins = th * 60 + tm;
    const netMins = Math.max(0, totalMins - descMins);
    const netHrs = netMins / 60;
    const semHrs = netHrs * diasSem;

    const netH = Math.floor(netMins / 60);
    const netM = netMins % 60;

    if ($("txtResumenTurnoTotal")) $("txtResumenTurnoTotal").textContent = `${th} h ${p2(tm)} min`;
    if ($("txtResumenBreak")) $("txtResumenBreak").textContent = descMins > 0 ? `-${descMins} min` : "0 min";
    if ($("txtResumenJornadaNeta")) $("txtResumenJornadaNeta").textContent = `${netH} h ${p2(netM)} min (${rd(netHrs)} h)`;
    if ($("txtResumenSemanaLabel")) $("txtResumenSemanaLabel").textContent = `Semana (${diasSem} turnos)`;
    if ($("txtResumenSemana")) $("txtResumenSemana").textContent = `${rd(semHrs)} h / semana`;
    if ($("badgeJornadaSemanal")) $("badgeJornadaSemanal").textContent = `${rd(semHrs)} h / sem`;

    const salidaMins = (6 * 60 + totalMins) % 1440;
    const salidaStr = p2(Math.floor(salidaMins / 60)) + ":" + p2(salidaMins % 60);
    if ($("txtResumenEjemplo")) {
        const breakTxt = descMins > 0 ? `Descontando ${descMins} min de break, ` : "";
        $("txtResumenEjemplo").innerHTML = `💡 <strong>Simulación:</strong> Marcando entrada a las <code>06:00</code>, la salida calculada es a las <code>${salidaStr}</code> (${th}h ${p2(tm)}m de permanencia). ${breakTxt}laboras <strong>${netH} horas y ${netM} minutos netas</strong> por turno, completando <strong>${rd(semHrs)} horas semanales</strong> en ${diasSem} días laborales.`;
    }
}

export function cambio() {
    let turnoVal = 8.0;
    if ($("turnoHoras") && $("turnoMins")) {
        const th = Number($("turnoHoras").value) || 8;
        const tm = Number($("turnoMins").value) || 0;
        turnoVal = rd(th + tm / 60);
        if ($("turno")) $("turno").value = turnoVal;
    } else if ($("turno")) {
        turnoVal = hrs($("turno").value);
    }

    state.S.cfg = sanearCfg({
        sal: monto($("salario").value),
        fechaIngreso: $("fechaIngreso") ? $("fechaIngreso").value : (state.S.cfg.fechaIngreso || ""),
        turno: turnoVal,
        desc: $("desc") ? Math.round(Number($("desc").value) || 0) : state.S.cfg.desc,
        diasSemana: $("diasSemana") ? Number($("diasSemana").value) || 5 : (state.S.cfg.diasSemana || 5),
        noc: 19,
        div: 210,
        frecuenciaPago: $("frecuenciaPago") ? $("frecuenciaPago").value : (state.S.cfg.frecuenciaPago || "quincenal"),
        festivoSinComp: $("chkFestivoSinComp") ? $("chkFestivoSinComp").checked : (state.S.cfg.festivoSinComp !== false),
        modoCorte: $("modoCorteHoras") ? $("modoCorteHoras").value : state.S.cfg.modoCorte,
        corte1Ini: $("corte1Ini") ? $("corte1Ini").value : state.S.cfg.corte1Ini,
        corte1Fin: $("corte1Fin") ? $("corte1Fin").value : state.S.cfg.corte1Fin,
        corte2Ini: $("corte2Ini") ? $("corte2Ini").value : state.S.cfg.corte2Ini,
        corte2Fin: $("corte2Fin") ? $("corte2Fin").value : state.S.cfg.corte2Fin,
        dedFijas: state.S.cfg.dedFijas || {}
    });
    actualizarResumenJornadaAjustes();

    const k = K(state.M, state.Q);
    const ant = state.S.q[k] || {};
    const h = horasAct();
    REC.forEach(t => { if (ant.h && ant.h[t[0]] > 0) h[t[0]] = ant.h[t[0]]; });

    const dd = sanearDed({
        fondo: $("ded_fondo") ? monto($("ded_fondo").value) : (ant.dedDetalle ? ant.dedDetalle.fondo : 0),
        sindicato: $("ded_sindicato") ? monto($("ded_sindicato").value) : (ant.dedDetalle ? ant.dedDetalle.sindicato : 0),
        prestamo: $("ded_prestamo") ? monto($("ded_prestamo").value) : (ant.dedDetalle ? ant.dedDetalle.prestamo : 0),
        seguro: $("ded_seguro") ? monto($("ded_seguro").value) : (ant.dedDetalle ? ant.dedDetalle.seguro : 0),
        retefuente: $("ded_retefuente") ? monto($("ded_retefuente").value) : (ant.dedDetalle ? ant.dedDetalle.retefuente : 0),
        varias: $("ded_varias") ? monto($("ded_varias").value) : (ant.dedDetalle ? ant.dedDetalle.varias : 0),
        notaVarias: $("ded_nota") ? $("ded_nota").value.trim() : (ant.dedDetalle ? ant.dedDetalle.notaVarias : "")
    });

    const r = {
        h,
        otras: Math.min(monto($("otras").value), MAX_PESOS),
        dedDetalle: dd,
        bono: Math.min(monto($("bono").value), MAX_PESOS),
        dias: ant.dias || []
    };
    if (periodoVacio(r)) delete state.S.q[k];
    else state.S.q[k] = r;

    const ok = guardar(true);
    pintar();
    historial();
    if (state.horasSucias) confirmarHoras(ok);
    return ok;
}

export function activarTab(viewId, restaurar = false) {
    volcarHorasSucias();
    if (!restaurar) { try { LS.setItem("ultima_vista", viewId); } catch (_) { } }
    document.querySelectorAll(".tab-btn").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.view === viewId);
    });
    document.querySelectorAll(".view-section").forEach(sec => {
        sec.classList.toggle("active", sec.id === viewId);
    });
    if (viewId === "view-resumen") {
        cargar();
    } else if (viewId === "view-jornadas") {
        const ultMTur = LS.getItem("ultimo_mes_turnos");
        if ($("mesTurnos")) {
            $("mesTurnos").value = (/^\d{4}-(0[1-9]|1[0-2])$/.test(ultMTur || "")) ? ultMTur : (state.M_turnos || state.M);
        }
        const ultFv = LS.getItem("filtro_turnos_vista") || state.filtroTurnosVista || "q1";
        aplicarFiltroTurnos(ultFv, false);
        const ultJf = LS.getItem("ultimo_jf");
        if (ultJf && $("jf")) $("jf").value = ultJf;
        checkHolidayBadge();
        updateLivePreview();
        pintarGrid();
        jornadas();
    } else if (viewId === "view-horas") {
        const ultMDet = LS.getItem("ultimo_M_det");
        const ultQDet = Number(LS.getItem("ultimo_Q_det"));
        if (/^\d{4}-(0[1-9]|1[0-2])$/.test(ultMDet || "")) state.M_det = ultMDet;
        if (ultQDet === 1 || ultQDet === 2) state.Q_det = ultQDet;
        cargarDetalles();
    } else if (viewId === "view-ajustes") {
        aplicarCfgUI();
    }
    if (!restaurar) window.scrollTo({ top: 0, behavior: "smooth" });
}

export function actualizarDeduccionesDetalle(origen = "ajustes") {
    const prefix = origen === "resumen" ? "res_ded_" : "ded_";
    const otherPrefix = origen === "resumen" ? "ded_" : "res_ded_";

    const fondo = monto($(prefix + "fondo") ? $(prefix + "fondo").value : 0);
    const sindicato = monto($(prefix + "sindicato") ? $(prefix + "sindicato").value : 0);
    const prestamo = monto($(prefix + "prestamo") ? $(prefix + "prestamo").value : 0);
    const seguro = monto($(prefix + "seguro") ? $(prefix + "seguro").value : 0);
    const retefuente = monto($(prefix + "retefuente") ? $(prefix + "retefuente").value : 0);
    const varias = monto($(prefix + "varias") ? $(prefix + "varias").value : 0);
    const notaVarias = $(prefix + "nota") ? $(prefix + "nota").value.trim() : "";

    if ($(otherPrefix + "fondo")) $(otherPrefix + "fondo").value = fondo ? String(fondo) : "";
    if ($(otherPrefix + "sindicato")) $(otherPrefix + "sindicato").value = sindicato ? String(sindicato) : "";
    if ($(otherPrefix + "prestamo")) $(otherPrefix + "prestamo").value = prestamo ? String(prestamo) : "";
    if ($(otherPrefix + "seguro")) $(otherPrefix + "seguro").value = seguro ? String(seguro) : "";
    if ($(otherPrefix + "retefuente")) $(otherPrefix + "retefuente").value = retefuente ? String(retefuente) : "";
    if ($(otherPrefix + "varias")) $(otherPrefix + "varias").value = varias ? String(varias) : "";
    if ($(otherPrefix + "nota")) $(otherPrefix + "nota").value = notaVarias;

    const total = fondo + sindicato + prestamo + seguro + retefuente + varias;
    $("otras").value = total;

    if ($("badgeTotalDed")) {
        $("badgeTotalDed").textContent = "Total: " + cop(total);
        $("badgeTotalDed").style.display = total > 0 ? "inline-flex" : "none";
    }
    if ($("res_otras_tot")) $("res_otras_tot").textContent = cop(total);

    const dd = sanearDed({ fondo, sindicato, prestamo, seguro, retefuente, varias, notaVarias });
    const esFijas = (origen === "resumen" && $("res_chkDedFijas") && $("res_chkDedFijas").checked)
        || ($("chkDedFijas") && $("chkDedFijas").checked);

    if (esFijas) {
        state.S.cfg.dedFijas = { ...dd };
    }

    const k = K(state.M, state.Q);
    if (!state.S.q[k]) {
        state.S.q[k] = { h: {}, otras: total, dedDetalle: dd, bono: 0, dias: [] };
    } else {
        state.S.q[k].otras = total;
        state.S.q[k].dedDetalle = dd;
    }

    cambio();
}

export function togglePanelDedResumen(forzar = null) {
    const p = $("panelDeduccionesResumen");
    if (!p) return;
    const nuevoEstado = forzar !== null ? forzar : p.style.display === "none";
    p.style.display = nuevoEstado ? "block" : "none";
    if ($("lblBtnToggleDedResumen")) {
        $("lblBtnToggleDedResumen").textContent = nuevoEstado ? "Ocultar detalle ▴" : "📋 Editar deducciones ▾";
    }
    if (nuevoEstado) {
        p.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
}

export function aplicarCfgUI() {
    $("salario").value = state.S.cfg.sal;
    if ($("fechaIngreso")) $("fechaIngreso").value = state.S.cfg.fechaIngreso || "";
    const thm = decimalAHrsMins(state.S.cfg.turno);
    if ($("turnoHoras")) $("turnoHoras").value = thm.h;
    if ($("turnoMins")) $("turnoMins").value = thm.m;
    if ($("turno")) $("turno").value = state.S.cfg.turno;
    if ($("desc")) $("desc").value = state.S.cfg.desc !== undefined ? state.S.cfg.desc : 45;
    if ($("diasSemana")) $("diasSemana").value = String(state.S.cfg.diasSemana || 5);
    if ($("noc")) $("noc").value = "19";
    if ($("divisorHoras")) $("divisorHoras").value = "210";
    if ($("frecuenciaPago")) $("frecuenciaPago").value = state.S.cfg.frecuenciaPago === "mensual" ? "mensual" : "quincenal";
    if ($("chkFestivoSinComp")) $("chkFestivoSinComp").checked = state.S.cfg.festivoSinComp !== false;
    const modo = state.S.cfg.modoCorte || "vencida";
    if ($("modoCorteHoras")) $("modoCorteHoras").value = modo;
    if ($("panelCortePersonalizado")) {
        $("panelCortePersonalizado").style.display = modo === "personalizada" ? "block" : "none";
    }
    if ($("corte1Ini")) $("corte1Ini").value = state.S.cfg.corte1Ini !== undefined ? state.S.cfg.corte1Ini : 24;
    if ($("corte1Fin")) $("corte1Fin").value = state.S.cfg.corte1Fin !== undefined ? state.S.cfg.corte1Fin : 9;
    if ($("corte2Ini")) $("corte2Ini").value = state.S.cfg.corte2Ini !== undefined ? state.S.cfg.corte2Ini : 10;
    if ($("corte2Fin")) $("corte2Fin").value = state.S.cfg.corte2Fin !== undefined ? state.S.cfg.corte2Fin : 23;
    actualizarResumenJornadaAjustes();
    actualizarBadgeResumenCorte();
}

export function guardarTodo() {
    if (typeof window !== "undefined" && !window.__appLista) return;
    volcarHorasSucias();
    try {
        LS.setItem("ultimo_M", state.M);
        LS.setItem("ultimo_Q", String(state.Q));
        if ($("mesTurnos") && $("mesTurnos").value) LS.setItem("ultimo_mes_turnos", $("mesTurnos").value);
        LS.setItem("filtro_turnos_vista", state.filtroTurnosVista);
        if ($("jf") && $("jf").value) LS.setItem("ultimo_jf", $("jf").value);
        if (state.M_det) LS.setItem("ultimo_M_det", state.M_det);
        if (state.Q_det) LS.setItem("ultimo_Q_det", String(state.Q_det));
        LS.setItem("ingresos_q", JSON.stringify(state.S));
    } catch (_) { }
}

export function initResumenUI() {
    document.querySelectorAll(".tab-btn").forEach(btn => {
        btn.onclick = () => activarTab(btn.dataset.view);
    });

    document.querySelectorAll("#salario, #fechaIngreso, #bono, #turno, #turnoHoras, #turnoMins, #desc, #diasSemana").forEach(i => {
        i.addEventListener("input", cambio);
        i.addEventListener("change", cambio);
    });

    if ($("btnEsquema5d")) {
        $("btnEsquema5d").onclick = () => {
            if ($("turnoHoras")) $("turnoHoras").value = 9;
            if ($("turnoMins")) $("turnoMins").value = 9;
            if ($("desc")) $("desc").value = 45;
            if ($("diasSemana")) $("diasSemana").value = "5";
            cambio();
            mostrarToast("✓ Esquema 5 días fijado: 9h 09m / 45m break (42h/semana)");
        };
    }
    if ($("btnEsquema6d")) {
        $("btnEsquema6d").onclick = () => {
            if ($("turnoHoras")) $("turnoHoras").value = 8;
            if ($("turnoMins")) $("turnoMins").value = 0;
            if ($("desc")) $("desc").value = 60;
            if ($("diasSemana")) $("diasSemana").value = "6";
            cambio();
            mostrarToast("✓ Esquema 6 días fijado: 8h 00m / 60m break = 7h netas (42h/semana)");
        };
    }
    if ($("btnEsquema8h")) {
        $("btnEsquema8h").onclick = () => {
            if ($("turnoHoras")) $("turnoHoras").value = 8;
            if ($("turnoMins")) $("turnoMins").value = 0;
            if ($("desc")) $("desc").value = 0;
            if ($("diasSemana")) $("diasSemana").value = "5";
            cambio();
            mostrarToast("✓ Esquema 8h fijado: 8h 00m sin break");
        };
    }

    // (Horas extra manuales retiradas: todo se liquida automáticamente desde Turnos)

    if ($("btnToggleDedResumen")) $("btnToggleDedResumen").addEventListener("click", () => togglePanelDedResumen());
    if ($("btnCerrarDedResumen")) $("btnCerrarDedResumen").addEventListener("click", () => togglePanelDedResumen(false));
    if ($("btnListoDedResumen")) {
        $("btnListoDedResumen").addEventListener("click", () => {
            togglePanelDedResumen(false);
            mostrarToast("✓ Deducciones de la quincena actualizadas");
        });
    }

    document.querySelectorAll(".ded-res-input").forEach(inp => {
        inp.addEventListener("input", () => actualizarDeduccionesDetalle("resumen"));
    });

    if ($("res_chkDedFijas")) {
        $("res_chkDedFijas").addEventListener("change", () => {
            const fijas = $("res_chkDedFijas").checked;
            if ($("chkDedFijas")) $("chkDedFijas").checked = fijas;
            actualizarDeduccionesDetalle("resumen");
            mostrarToast(fijas ? "Deducciones guardadas como fijas para próximas quincenas" : "Deducciones fijas desactivadas");
        });
    }

    if ($("btnToggleDeducciones")) {
        $("btnToggleDeducciones").addEventListener("click", () => {
            const p = $("panelDeducciones");
            if (!p) return;
            const visible = p.style.display !== "none";
            p.style.display = visible ? "none" : "block";
            if ($("lblBtnToggleDed")) {
                $("lblBtnToggleDed").textContent = visible ? "📋 Detallar deducciones ▾" : "📋 Ocultar detalle ▴";
            }
        });
    }
    if ($("btnCerrarDeducciones")) {
        $("btnCerrarDeducciones").addEventListener("click", () => {
            const p = $("panelDeducciones");
            if (p) p.style.display = "none";
            if ($("lblBtnToggleDed")) $("lblBtnToggleDed").textContent = "📋 Detallar deducciones ▾";
        });
    }

    document.querySelectorAll(".ded-input").forEach(inp => {
        inp.addEventListener("input", () => actualizarDeduccionesDetalle("ajustes"));
    });

    if ($("chkDedFijas")) {
        $("chkDedFijas").addEventListener("change", () => {
            const fijas = $("chkDedFijas").checked;
            if ($("res_chkDedFijas")) $("res_chkDedFijas").checked = fijas;
            if (fijas) {
                const dd = {
                    fondo: monto($("ded_fondo") ? $("ded_fondo").value : 0),
                    sindicato: monto($("ded_sindicato") ? $("ded_sindicato").value : 0),
                    prestamo: monto($("ded_prestamo") ? $("ded_prestamo").value : 0),
                    seguro: monto($("ded_seguro") ? $("ded_seguro").value : 0),
                    retefuente: monto($("ded_retefuente") ? $("ded_retefuente").value : 0),
                    varias: monto($("ded_varias") ? $("ded_varias").value : 0),
                    notaVarias: $("ded_nota") ? $("ded_nota").value.trim() : ""
                };
                state.S.cfg.dedFijas = sanearDed(dd);
                mostrarToast("Deducciones guardadas como fijas para próximas quincenas");
            } else {
                state.S.cfg.dedFijas = {};
                mostrarToast("Deducciones fijas desactivadas");
            }
            guardar(true);
        });
    }

    const onOtrasInput = () => {
        const val = Math.min(monto($("otras").value), MAX_PESOS);
        if ($("badgeTotalDed")) {
            $("badgeTotalDed").textContent = "Total: " + cop(val);
            $("badgeTotalDed").style.display = val > 0 ? "inline-flex" : "none";
        }
        const f = monto($("ded_fondo") ? $("ded_fondo").value : 0);
        const s = monto($("ded_sindicato") ? $("ded_sindicato").value : 0);
        const p = monto($("ded_prestamo") ? $("ded_prestamo").value : 0);
        const sg = monto($("ded_seguro") ? $("ded_seguro").value : 0);
        const r = monto($("ded_retefuente") ? $("ded_retefuente").value : 0);
        const sumOtros = f + s + p + sg + r;
        let vNueva = 0;
        if (val >= sumOtros) {
            vNueva = val - sumOtros;
        } else {
            ["fondo", "sindicato", "prestamo", "seguro", "retefuente"].forEach(k => {
                if ($("ded_" + k)) $("ded_" + k).value = "";
                if ($("res_ded_" + k)) $("res_ded_" + k).value = "";
            });
            vNueva = val;
        }
        if ($("ded_varias")) $("ded_varias").value = vNueva ? String(vNueva) : "";
        if ($("res_ded_varias")) $("res_ded_varias").value = vNueva ? String(vNueva) : "";
        cambio();
    };
    if ($("otras")) {
        $("otras").addEventListener("input", onOtrasInput);
        $("otras").addEventListener("change", onOtrasInput);
    }

    if ($("frecuenciaPago")) {
        $("frecuenciaPago").addEventListener("change", () => {
            state.S.cfg.frecuenciaPago = $("frecuenciaPago").value === "mensual" ? "mensual" : "quincenal";
            if (state.S.cfg.frecuenciaPago === "mensual") {
                aplicarFiltroTurnos("mes", true);
            }
            guardar(true);
            cargar();
            cargarDetalles();
            mostrarToast(state.S.cfg.frecuenciaPago === "mensual"
                ? "✓ Modalidad Mensual activada (pagos de 30 días)"
                : "✓ Modalidad Quincenal activada (1–15 y 16–30)");
        });
    }

    if ($("chkFestivoSinComp")) {
        $("chkFestivoSinComp").addEventListener("change", () => {
            state.S.cfg.festivoSinComp = $("chkFestivoSinComp").checked;
            guardar(true);
            cargar();
            cargarDetalles();
            mostrarToast(state.S.cfg.festivoSinComp
                ? "✓ Festivos oficiales en modo Sin Compensar (1.90 / 2.25)"
                : "✓ Festivos oficiales en modo Compensado (0.90 / 1.25)");
        });
    }

    if ($("btnPresetTalmaCorte")) {
        $("btnPresetTalmaCorte").onclick = () => {
            state.S.cfg.frecuenciaPago = "quincenal";
            state.S.cfg.modoCorte = "vencida";
            state.S.cfg.festivoSinComp = true;
            aplicarCfgUI();
            guardar(true);
            cargar();
            cargarDetalles();
            mostrarToast("✓ Configuración Talma aplicada (Quincenal · 1–15 / 16–30 · Festivos 1.90/2.25)");
        };
    }

    if ($("modoCorteHoras")) {
        $("modoCorteHoras").addEventListener("change", () => {
            const modo = $("modoCorteHoras").value;
            state.S.cfg.modoCorte = modo;
            if ($("panelCortePersonalizado")) {
                $("panelCortePersonalizado").style.display = modo === "personalizada" ? "block" : "none";
            }
            guardar(true);
            cargar();
            mostrarToast("Modalidad de corte de la empresa actualizada");
        });
    }

    ["corte1Ini", "corte1Fin", "corte2Ini", "corte2Fin"].forEach(id => {
        const el = $(id);
        if (el) {
            el.addEventListener("input", () => {
                state.S.cfg[id] = num($(id).value, 1, 31, CFG_DEF[id]);
                guardar(true);
                pintar();
                historial();
            });
        }
    });

    if ($("mesDetalles")) {
        $("mesDetalles").addEventListener("input", () => {
            if ($("mesDetalles").value) {
                state.M_det = $("mesDetalles").value;
                try { LS.setItem("ultimo_M_det", state.M_det); } catch (_) { }
                cargarDetalles();
            }
        });
    }
    if ($("q1Detalles")) {
        $("q1Detalles").onclick = () => {
            state.Q_det = 1;
            try { LS.setItem("ultimo_Q_det", "1"); } catch (_) { }
            cargarDetalles();
        };
    }
    if ($("q2Detalles")) {
        $("q2Detalles").onclick = () => {
            state.Q_det = 2;
            try { LS.setItem("ultimo_Q_det", "2"); } catch (_) { }
            cargarDetalles();
        };
    }
    if ($("mes")) {
        $("mes").addEventListener("input", () => {
            if ($("mes").value) {
                state.M = $("mes").value;
                LS.setItem("ultimo_M", state.M);
                cargar();
            }
        });
    }
    if ($("q1")) $("q1").onclick = () => { state.Q = 1; LS.setItem("ultimo_Q", "1"); cargar(); };
    if ($("q2")) $("q2").onclick = () => { state.Q = 2; LS.setItem("ultimo_Q", "2"); cargar(); };

    // Jornada nocturna fijada legalmente desde las 19:00 (Ley 2466 de 2025)
}
