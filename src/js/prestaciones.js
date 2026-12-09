import { SMMLV, AUX } from "./config.js";
import { state, $, uiHooks } from "./state.js";
import { p2, K, cop, esPagoMensual, mostrarToast } from "./utils.js";
import { devengo } from "./calculos.js";
import { guardar } from "./datos.js";

// =============================================================
// MÓDULO DE PRESTACIONES SOCIALES PROYECTADAS (CST COLOMBIA)
// =============================================================

// Convención laboral colombiana: mes comercial de 30 días, año de 360 días (CST)
export function parsearFechaYMD(str) {
    if (!str || typeof str !== "string") return null;
    const m = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const y = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    const d = parseInt(m[3], 10);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return { y, m: mo, d };
}

export function normalizarDiaComercial(y, m, d) {
    const esBisiesto = (y % 4 === 0 && y % 100 !== 0) || (y % 400 === 0);
    const finFeb = esBisiesto ? 29 : 28;
    if (m === 2 && d >= finFeb) return 30;
    return Math.min(d, 30);
}

export function compararFechas(f1, f2) {
    if (f1.y !== f2.y) return f1.y - f2.y;
    if (f1.m !== f2.m) return f1.m - f2.m;
    return f1.d - f2.d;
}

export function diasComercialesCST(fIni, fFin) {
    if (!fIni || !fFin) return 0;
    if (compararFechas(fIni, fFin) > 0) return 0;
    const d1 = normalizarDiaComercial(fIni.y, fIni.m, fIni.d);
    const d2 = normalizarDiaComercial(fFin.y, fFin.m, fFin.d);
    const dias = (fFin.y - fIni.y) * 360 + (fFin.m - fIni.m) * 30 + (d2 - d1) + 1;
    return Math.max(0, dias);
}

export function calcularAntiguedadTexto(fIng, fRef) {
    if (!fIng || !fRef) return "";
    if (compararFechas(fIng, fRef) > 0) {
        return `Ingreso posterior a este período (${p2(fIng.d)}/${p2(fIng.m)}/${fIng.y})`;
    }
    let d = normalizarDiaComercial(fRef.y, fRef.m, fRef.d) - normalizarDiaComercial(fIng.y, fIng.m, fIng.d) + 1;
    let m = fRef.m - fIng.m;
    let y = fRef.y - fIng.y;

    if (d >= 30) {
        m += Math.floor(d / 30);
        d = d % 30;
    } else if (d < 0) {
        m -= 1;
        d += 30;
    }
    if (m >= 12) {
        y += Math.floor(m / 12);
        m = m % 12;
    } else if (m < 0) {
        y -= 1;
        m += 12;
    }
    const partes = [];
    if (y > 0) partes.push(y === 1 ? "1 año" : `${y} años`);
    if (m > 0) partes.push(m === 1 ? "1 mes" : `${m} meses`);
    if (d > 0 || partes.length === 0) partes.push(d === 1 ? "1 día" : `${d} días`);
    return partes.join(", ");
}

export function calcularPrestaciones(mRef = state.M, qRef = state.Q) {
    const hoy = state.hoy || new Date();
    const [añoStr, mesStr] = (mRef || (hoy.getFullYear() + "-" + p2(hoy.getMonth() + 1))).split("-");
    const año = parseInt(añoStr, 10);
    const mesNum = parseInt(mesStr, 10);
    const semestre = mesNum <= 6 ? 1 : 2;

    const salBase = state.S.cfg.sal || SMMLV;
    const tieneAux = salBase <= 2 * SMMLV;
    const auxTransporte = tieneAux ? AUX : 0;

    const fIng = parsearFechaYMD(state.S.cfg.fechaIngreso);
    const tieneFechaIngreso = !!fIng;
    const fechaIngresoFmt = fIng ? `${p2(fIng.d)}/${p2(fIng.m)}/${fIng.y}` : "";

    const fCorte = { y: año, m: mesNum, d: qRef === 1 ? 15 : 30 };
    const antiguedadTexto = fIng ? calcularAntiguedadTexto(fIng, fCorte) : "No registrada (asumiendo ≥ 1 año)";

    const fIniAño = { y: año, m: 1, d: 1 };
    const fFinAño = { y: año, m: 12, d: 30 };
    const fIniSem = { y: año, m: semestre === 1 ? 1 : 7, d: 1 };
    const fFinSem = { y: año, m: semestre === 1 ? 6 : 12, d: 30 };

    // Cálculo proporcional de días reales (CST Colombia)
    let diasTranscurridosAño = 0;
    let diasProyectadosAño = 0;
    let diasTranscurridosSemestre = 0;
    let diasProyectadosSemestre = 0;

    if (!fIng) {
        // Modo sin fecha de ingreso: asume año completo o antigüedad previa
        diasTranscurridosSemestre = Math.min(180, (mesNum - (semestre === 1 ? 0 : 6) - 1) * 30 + (qRef === 1 ? 15 : 30));
        diasTranscurridosAño = Math.min(360, (mesNum - 1) * 30 + (qRef === 1 ? 15 : 30));
        diasProyectadosSemestre = 180;
        diasProyectadosAño = 360;
    } else {
        // Cálculo exacto proporcional según fecha real de ingreso
        // 1. Para el Año (Cesantías, Intereses, Vacaciones)
        if (compararFechas(fIng, fFinAño) <= 0) {
            const fIniEfectivoAño = compararFechas(fIng, fIniAño) > 0 ? fIng : fIniAño;
            diasProyectadosAño = Math.min(360, diasComercialesCST(fIniEfectivoAño, fFinAño));
            if (compararFechas(fIng, fCorte) <= 0) {
                diasTranscurridosAño = Math.min(360, diasComercialesCST(fIniEfectivoAño, fCorte));
            }
        }

        // 2. Para el Semestre (Prima de servicios)
        if (compararFechas(fIng, fFinSem) <= 0) {
            const fIniEfectivoSem = compararFechas(fIng, fIniSem) > 0 ? fIng : fIniSem;
            diasProyectadosSemestre = Math.min(180, diasComercialesCST(fIniEfectivoSem, fFinSem));
            if (compararFechas(fIng, fCorte) <= 0 && compararFechas(fCorte, fIniSem) >= 0) {
                const finCorteSem = compararFechas(fCorte, fFinSem) > 0 ? fFinSem : fCorte;
                diasTranscurridosSemestre = Math.min(180, diasComercialesCST(fIniEfectivoSem, finCorteSem));
            }
        }
    }

    const mesesSemestre = semestre === 1 ? [1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12];

    let extrasRecargosSemestre = 0;
    let quincenasRegSemestre = 0;

    let extrasRecargosAño = 0;
    let quincenasRegAño = 0;

    // Revisar períodos del año considerando fecha de contratación y modalidad (quincenal o mensual)
    const mensualPrest = esPagoMensual();
    for (let m = 1; m <= 12; m++) {
        const mKey = año + "-" + p2(m);
        const maxQ = mensualPrest ? 1 : 2;
        for (let q = 1; q <= maxQ; q++) {
            const fFinQ = { y: año, m: m, d: (mensualPrest || q === 2) ? 30 : 15 };
            // Si el trabajador aún no había ingresado al corte de este período, omitir
            if (fIng && compararFechas(fIng, fFinQ) > 0) continue;

            const r1 = state.S.q[K(mKey, 1)];
            const r2 = state.S.q[K(mKey, 2)];
            const esSemestre = mesesSemestre.includes(m);
            const dev = devengo(mKey, q);
            const exRc = (dev.e.ex || 0) + (dev.e.rc || 0) + (dev.bono || 0);
            const diasCorte = dev.aj ? (dev.aj.nTurnos + dev.aj.nDescansos + dev.aj.nAusencias + dev.aj.nIncapacidades) : 0;
            const tieneManuales = mensualPrest
                ? Boolean((r1 && (r1.bono > 0 || Object.values(r1.h || {}).some(v => v > 0)))
                    || (r2 && (r2.bono > 0 || Object.values(r2.h || {}).some(v => v > 0))))
                : Boolean(state.S.q[K(mKey, q)] && (state.S.q[K(mKey, q)].bono > 0 || Object.values(state.S.q[K(mKey, q)].h || {}).some(v => v > 0)));

            if (diasCorte > 0 || tieneManuales) {
                extrasRecargosAño += exRc;
                quincenasRegAño++;

                if (esSemestre) {
                    extrasRecargosSemestre += exRc;
                    quincenasRegSemestre++;
                }
            }
        }
    }

    // Si la quincena actual seleccionada tiene horas o se está editando
    const devActual = devengo(mRef, qRef);
    const exRcActual = (devActual.e.ex || 0) + (devActual.e.rc || 0) + (devActual.bono || 0);

    const factorMes = mensualPrest ? 1 : 2;
    let promVarMensualSemestre = 0;
    if (quincenasRegSemestre > 0) {
        promVarMensualSemestre = (extrasRecargosSemestre / quincenasRegSemestre) * factorMes;
    } else if (!fIng || compararFechas(fIng, fCorte) <= 0) {
        promVarMensualSemestre = exRcActual * factorMes;
    }

    let promVarMensualAño = 0;
    if (quincenasRegAño > 0) {
        promVarMensualAño = (extrasRecargosAño / quincenasRegAño) * factorMes;
    } else if (!fIng || compararFechas(fIng, fCorte) <= 0) {
        promVarMensualAño = exRcActual * factorMes;
    }

    // Bases mensuales de liquidación
    const baseMensualPrima = salBase + auxTransporte + Math.round(promVarMensualSemestre);
    const baseMensualCesantias = salBase + auxTransporte + Math.round(promVarMensualAño);
    const baseMensualVacaciones = salBase;

    // 1. Prima de servicios (Art. 306 CST - 15 días por semestre o proporcional)
    const primaAcumulada = Math.round((baseMensualPrima * diasTranscurridosSemestre) / 360);
    const primaProyectada = Math.round((baseMensualPrima * diasProyectadosSemestre) / 360);
    const fechaPagoPrima = semestre === 1 ? "Máx. 30 de junio" : "Primeros 20 días de diciembre";

    // 2. Cesantías (Art. 249 CST - 1 mes por año o proporcional)
    const cesantiasAcumuladas = Math.round((baseMensualCesantias * diasTranscurridosAño) / 360);
    const cesantiasProyectadas = Math.round((baseMensualCesantias * diasProyectadosAño) / 360);
    const fechaConsignacionCesantias = `Máx. 14 de febrero de ${año + 1} (Fondo)`;

    // 3. Intereses sobre cesantías (Ley 52 de 1975 - 12% anual o proporcional)
    const interesesAcumulados = diasTranscurridosAño > 0
        ? Math.round((cesantiasAcumuladas * diasTranscurridosAño * 0.12) / 360)
        : 0;
    const interesesProyectados = diasProyectadosAño > 0
        ? Math.round((cesantiasProyectadas * diasProyectadosAño * 0.12) / 360)
        : 0;
    const fechaPagoIntereses = `Máx. 31 de enero de ${año + 1} (Nómina)`;

    // 4. Vacaciones (Art. 186 CST - 15 días hábiles por cada 360 días laborados)
    const diasVacacionesAcumulados = Number(((diasTranscurridosAño * 15) / 360).toFixed(1));
    const valorVacacionesAcumuladas = Math.round((baseMensualVacaciones * diasTranscurridosAño) / 720);
    const diasVacacionesProyectados = Number(((diasProyectadosAño * 15) / 360).toFixed(1));
    const valorVacacionesProyectadas = Math.round((baseMensualVacaciones * diasProyectadosAño) / 720);

    const totalAcumulado = primaAcumulada + cesantiasAcumuladas + interesesAcumulados + valorVacacionesAcumuladas;
    const totalProyectado = primaProyectada + cesantiasProyectadas + interesesProyectados + valorVacacionesProyectadas;

    return {
        año,
        mesNum,
        semestre,
        salBase,
        auxTransporte,
        tieneAux,
        tieneFechaIngreso,
        fechaIngresoFmt,
        antiguedadTexto,
        promVarMensualSemestre: Math.round(promVarMensualSemestre),
        promVarMensualAño: Math.round(promVarMensualAño),
        baseMensualPrima,
        baseMensualCesantias,
        baseMensualVacaciones,
        diasTranscurridosSemestre,
        diasProyectadosSemestre,
        diasTranscurridosAño,
        diasProyectadosAño,
        primaAcumulada,
        primaProyectada,
        fechaPagoPrima,
        cesantiasAcumuladas,
        cesantiasProyectadas,
        fechaConsignacionCesantias,
        interesesAcumulados,
        interesesProyectados,
        fechaPagoIntereses,
        diasVacacionesAcumulados,
        valorVacacionesAcumuladas,
        diasVacacionesProyectados,
        valorVacacionesProyectadas,
        totalAcumulado,
        totalProyectado
    };
}

export function pintarPrestaciones() {
    const p = calcularPrestaciones(state.M, state.Q);

    // Banner en pantalla de Resumen
    if ($("bannerPrestTexto")) {
        $("bannerPrestTexto").textContent = `Prima ~$${cop(p.primaProyectada).slice(1)} · Cesantías ~$${cop(p.cesantiasProyectadas).slice(1)} · Total ~$${cop(p.totalProyectado).slice(1)}`;
    }

    // Si la tarjeta en Historial no está en el DOM, retornar
    if (!$("cardPrestaciones")) return;

    const esProy = state.modoPrestaciones === "proy";

    if ($("prestBadgeModo")) {
        $("prestBadgeModo").textContent = esProy ? "Proyección Anual" : "Acumulado a la Fecha";
        $("prestBadgeModo").className = esProy ? "badge badge-ok" : "badge badge-info";
    }
    if ($("prestSemestreBadge")) {
        $("prestSemestreBadge").textContent = `${p.semestre}.º Semestre (${p.semestre === 1 ? "Ene–Jun" : "Jul–Dic"})`;
    }

    if ($("btnPrestModoProy")) $("btnPrestModoProy").classList.toggle("active", esProy);
    if ($("btnPrestModoAcum")) $("btnPrestModoAcum").classList.toggle("active", !esProy);

    // Banner de Antigüedad y Fecha de Ingreso
    if ($("prestInfoAntiguedad")) {
        if (p.tieneFechaIngreso) {
            $("prestInfoAntiguedad").innerHTML = `
                <div style="background:var(--card-muted); border:1px solid var(--bd); border-radius:8px; padding:10px 12px; font-size:12.5px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px">
                    <div>
                        <div style="font-weight:600; color:var(--tx)">
                            📅 Ingreso: <strong>${p.fechaIngresoFmt}</strong> · Antigüedad: <span style="color:var(--primary)">${p.antiguedadTexto}</span>
                        </div>
                        <div style="font-size:11.5px; color:var(--tx-muted); margin-top:2px">
                            Cálculo proporcional exacto: <strong>${esProy ? p.diasProyectadosSemestre : p.diasTranscurridosSemestre}</strong> días en el semestre y <strong>${esProy ? p.diasProyectadosAño : p.diasTranscurridosAño}</strong> días en el año.
                        </div>
                    </div>
                    <button type="button" class="btn btn-secondary" id="btnIrAjustesFecha" style="font-size:11px; padding:3px 8px; border-radius:6px">
                        Modificar fecha ⚙️
                    </button>
                </div>
            `;
            if ($("btnIrAjustesFecha")) {
                $("btnIrAjustesFecha").onclick = () => {
                    uiHooks.activarTab("view-ajustes");
                    setTimeout(() => {
                        if ($("fechaIngreso")) {
                            $("fechaIngreso").focus();
                            $("fechaIngreso").scrollIntoView({ behavior: "smooth", block: "center" });
                        }
                    }, 100);
                };
            }
        } else {
            $("prestInfoAntiguedad").innerHTML = `
                <div style="background:rgba(245, 158, 11, 0.08); border:1px solid rgba(245, 158, 11, 0.35); border-radius:8px; padding:10px 12px; font-size:12px; line-height:1.4">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap">
                        <div style="flex:1; min-width:240px">
                            <span style="font-weight:700; color:#b45309">⚠️ Sin fecha real de ingreso</span>
                            <div style="color:var(--tx-muted); margin-top:2px">
                                Actualmente se asume que llevas ≥ 1 año. Si ingresaste durante este año o semestre, ingresa tu <strong>fecha real de ingreso</strong> para que las cifras no salgan infladas:
                            </div>
                        </div>
                        <div style="display:flex; gap:6px; align-items:center; margin-top:4px">
                            <input type="date" id="fechaIngresoRapida" style="font-size:12px; padding:4px 8px; border-radius:6px; border:1px solid var(--bd); background:var(--bg); color:var(--tx)">
                            <button type="button" class="btn btn-primary" id="btnGuardarFechaRapida" style="font-size:11.5px; padding:4px 10px; white-space:nowrap">
                                Fijar fecha ✓
                            </button>
                        </div>
                    </div>
                </div>
            `;
            const guardarRapida = () => {
                const val = $("fechaIngresoRapida") ? $("fechaIngresoRapida").value : "";
                if (!val) {
                    mostrarToast("⚠️ Selecciona una fecha válida de ingreso");
                    return;
                }
                if ($("fechaIngreso")) $("fechaIngreso").value = val;
                state.S.cfg.fechaIngreso = val;
                guardar(true);
                uiHooks.pintar();
                uiHooks.historial();
                mostrarToast("✓ Fecha de ingreso fijada: " + val);
            };
            if ($("btnGuardarFechaRapida")) $("btnGuardarFechaRapida").onclick = guardarRapida;
            if ($("fechaIngresoRapida")) {
                $("fechaIngresoRapida").onkeydown = e => { if (e.key === "Enter") guardarRapida(); };
            }
        }
    }

    // 1. Prima de servicios
    if ($("prestPrimaVal")) {
        $("prestPrimaVal").textContent = cop(esProy ? p.primaProyectada : p.primaAcumulada);
    }
    if ($("prestPrimaSub")) {
        const diasSem = esProy ? p.diasProyectadosSemestre : p.diasTranscurridosSemestre;
        $("prestPrimaSub").innerHTML = esProy
            ? `${diasSem} de 180 días proyectados en el semestre.<br><span style="color:var(--primary)">${p.fechaPagoPrima}</span>`
            : `${diasSem} días acumulados en el semestre.<br><span style="color:var(--primary)">${p.fechaPagoPrima}</span>`;
    }

    // 2. Cesantías
    if ($("prestCesantiasVal")) {
        $("prestCesantiasVal").textContent = cop(esProy ? p.cesantiasProyectadas : p.cesantiasAcumuladas);
    }
    if ($("prestCesantiasSub")) {
        const diasAño = esProy ? p.diasProyectadosAño : p.diasTranscurridosAño;
        $("prestCesantiasSub").innerHTML = esProy
            ? `${diasAño} de 360 días proyectados en el año.<br><span style="color:var(--primary)">${p.fechaConsignacionCesantias}</span>`
            : `${diasAño} días acumulados laborados en ${p.año}.<br><span style="color:var(--primary)">${p.fechaConsignacionCesantias}</span>`;
    }

    // 3. Intereses sobre cesantías
    if ($("prestInteresesVal")) {
        $("prestInteresesVal").textContent = cop(esProy ? p.interesesProyectados : p.interesesAcumulados);
    }
    if ($("prestInteresesSub")) {
        const diasAño = esProy ? p.diasProyectadosAño : p.diasTranscurridosAño;
        $("prestInteresesSub").innerHTML = esProy
            ? `12% anual proporcional (${diasAño} días).<br><span style="color:var(--primary)">${p.fechaPagoIntereses}</span>`
            : `1% mensual proporcional (${diasAño} días).<br><span style="color:var(--primary)">${p.fechaPagoIntereses}</span>`;
    }

    // 4. Vacaciones
    if ($("prestVacVal")) {
        $("prestVacVal").textContent = cop(esProy ? p.valorVacacionesProyectadas : p.valorVacacionesAcumuladas);
    }
    if ($("prestVacDiasBadge")) {
        $("prestVacDiasBadge").textContent = esProy ? `${p.diasVacacionesProyectados} días` : `${p.diasVacacionesAcumulados} días`;
    }
    if ($("prestVacSub")) {
        const diasVac = esProy ? p.diasVacacionesProyectados : p.diasVacacionesAcumulados;
        const diasAño = esProy ? p.diasProyectadosAño : p.diasTranscurridosAño;
        $("prestVacSub").innerHTML = esProy
            ? `${diasVac} días hábiles proyectados (${diasAño} d año).<br><span style="color:var(--primary)">Compensación o disfrute</span>`
            : `${diasVac} días ganados a la fecha (${diasAño} d año).<br><span style="color:var(--primary)">Compensación o disfrute</span>`;
    }

    // Total
    if ($("prestTotalVal")) {
        $("prestTotalVal").textContent = cop(esProy ? p.totalProyectado : p.totalAcumulado);
    }
    if ($("prestTotalLabel")) {
        $("prestTotalLabel").textContent = esProy
            ? "Total Prestaciones Proyectadas (Año)"
            : "Total Prestaciones Acumuladas a la Fecha";
    }
    if ($("prestTotalSub")) {
        $("prestTotalSub").textContent = esProy
            ? `Suma proyectada proporcional a ${p.diasProyectadosAño} días en ${p.año} (Prima semestre actual + Cesantías + Intereses + Vacaciones)`
            : `Cálculo proporcional a ${p.diasTranscurridosAño} días laborados a la fecha en ${p.año}`;
    }

    // Caja de Fórmulas y Bases Legales
    if ($("prestFormulaBox")) {
        $("prestFormulaBox").innerHTML = `
            <div style="font-weight:700; margin-bottom:6px; color:var(--tx)">Detalle de la Base de Liquidación (${p.año}):</div>
            • <strong>Fecha real de ingreso:</strong> ${p.tieneFechaIngreso ? p.fechaIngresoFmt + " (" + p.antiguedadTexto + ")" : "No registrada (cálculo asume año completo)"}<br>
            • <strong>Tiempo base liquidado:</strong> Semestre: ${esProy ? p.diasProyectadosSemestre : p.diasTranscurridosSemestre} de 180 días · Año: ${esProy ? p.diasProyectadosAño : p.diasTranscurridosAño} de 360 días<br>
            • <strong>Salario Base:</strong> ${cop(p.salBase)} / mes<br>
            • <strong>Auxilio de Transporte:</strong> ${p.tieneAux ? cop(p.auxTransporte) + " / mes" : "No aplica (salario mayor a 2 SMMLV)"}<br>
            • <strong>Promedio mensual de extras y recargos:</strong> ${cop(p.promVarMensualAño)} / mes (semestre: ${cop(p.promVarMensualSemestre)})<br>
            • <strong>Base mensual Prima y Cesantías:</strong> ${cop(p.baseMensualCesantias)}<br>
            • <strong>Base mensual Vacaciones:</strong> ${cop(p.baseMensualVacaciones)} (salario básico sin auxilio de transporte)<br>
            <div style="margin-top:6px; padding-top:6px; border-top:1px dashed var(--bd); font-size:11px">
                ⚖️ <em>Art. 306 CST (Prima proporcional al tiempo laborado en el semestre) · Art. 249 CST (Cesantías proporcionales al año) · Ley 52 de 1975 (Intereses 12% anual proporcional) · Art. 186 CST (Vacaciones 15 días hábiles por cada 360 días).</em>
            </div>
        `;
    }
}

export function initPrestacionesUI() {
    if ($("btnPrestModoProy")) {
        $("btnPrestModoProy").addEventListener("click", () => {
            state.modoPrestaciones = "proy";
            pintarPrestaciones();
        });
    }
    if ($("btnPrestModoAcum")) {
        $("btnPrestModoAcum").addEventListener("click", () => {
            state.modoPrestaciones = "acum";
            pintarPrestaciones();
        });
    }
    if ($("bannerPrestResumen")) {
        $("bannerPrestResumen").addEventListener("click", () => {
            uiHooks.activarTab("view-horas");
            setTimeout(() => {
                if ($("cardPrestaciones")) {
                    $("cardPrestaciones").scrollIntoView({ behavior: "smooth", block: "start" });
                }
            }, 150);
        });
    }
}
