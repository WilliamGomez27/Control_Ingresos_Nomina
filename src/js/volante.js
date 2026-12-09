import { AUX, MES, getTasaDominical, getTipos } from "./config.js";
import { state, $ } from "./state.js";
import { cop, fmtPct, rd, ym, sig, esPagoMensual, etiqPago, getRangoNatural, getRangoCorte, K, esc, mostrarToast } from "./utils.js";
import { divisorActual, obtenerDiasEnRango, totRango, obtenerRegistroPago, liquidar, clasif } from "./calculos.js";

// =============================================================
// VOLANTE DE NÓMINA (PORTAPAPELES WHATSAPP + IMPRESIÓN / PDF)
// =============================================================

export function construirVolanteImpresion(origen = null) {
    const cont = $("printVolante");
    if (!cont) return;

    const mensual = esPagoMensual();
    const modoOrigen = origen || state.volanteOrigenActual;
    const desdeDetalles = modoOrigen === "detalles" || (modoOrigen === "auto" && Boolean(document.querySelector("#view-horas.active")));

    const mDet = state.M_det ? state.M_det : state.M;
    const qDet = state.Q_det ? state.Q_det : state.Q;

    let mPago = state.M;
    let qPago = state.Q;
    let mCorte = mDet;
    let qCorte = qDet;
    let rango = null;
    let horasManuales = null;

    if (mensual) {
        mPago = desdeDetalles ? mDet : state.M;
        qPago = 1;
        rango = desdeDetalles ? getRangoNatural(mDet, 1, true) : getRangoCorte(mPago, 1);
        mCorte = rango.fIni.slice(0, 7);
        qCorte = 1;
        horasManuales = obtenerRegistroPago(mPago, 1).h || {};
    } else if (desdeDetalles) {
        rango = getRangoNatural(mDet, qDet, false);
        const modo = (state.S.cfg && state.S.cfg.modoCorte) || "vencida";
        if (modo === "vencida") {
            const sg = sig(mDet, qDet);
            mPago = sg[0];
            qPago = sg[1];
        } else {
            mPago = mDet;
            qPago = qDet;
        }
        const hDet = (state.S.q[K(mDet, qDet)] && state.S.q[K(mDet, qDet)].h) || {};
        const hPag = (state.S.q[K(mPago, qPago)] && state.S.q[K(mPago, qPago)].h) || {};
        horasManuales = Object.keys(hDet).length ? hDet : hPag;
    } else {
        const modo = (state.S.cfg && state.S.cfg.modoCorte) || "vencida";
        if (modo === "personalizada") {
            rango = getRangoNatural(mDet, qDet, false);
            mCorte = mDet;
            qCorte = qDet;
        } else {
            rango = getRangoCorte(state.M, state.Q);
            mCorte = rango.fIni.slice(0, 7);
            qCorte = Number(rango.fIni.slice(8)) <= 15 ? 1 : 2;
        }
        const hCorte = (state.S.q[K(mCorte, qCorte)] && state.S.q[K(mCorte, qCorte)].h) || {};
        const hPag = (state.S.q[K(mPago, qPago)] && state.S.q[K(mPago, qPago)].h) || {};
        horasManuales = Object.keys(hPag).length ? hPag : hCorte;
    }

    const r = liquidar(mPago, qPago, rango, horasManuales);
    const aj = r.aj || {};
    const sal = state.S.cfg.sal;
    const horasTot = r.horasTotales || totRango(rango.fIni, rango.fFin, horasManuales || {});
    const vh = sal / divisorActual();
    const dom = getTasaDominical(mPago);
    const domPct = Math.round(dom * 100);
    const anio = ym(mPago)[0];

    const fmtPeso = v => {
        const neg = v < 0;
        const abs = Math.abs(Math.round(v));
        const ent = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
        return (neg ? "-" : "") + ent + ",00";
    };
    const fmtCant = v => {
        if (v === "" || v == null) return "";
        const n = rd(v);
        return Number.isInteger(n) ? String(n) : String(n).replace(".", ",");
    };

    const NOMBRES_VOLANTE = {
        rec_festivo: `DOMINICAL COMPENSADO ${domPct}%`,
        rec_festivo_sc: `FESTIVO SIN COMPENSAR (${(1 + dom).toFixed(2)})`,
        rec_noct_fest: `RECARGO DOM_FEST NOCT COMPENSADO (${(0.35 + dom).toFixed(2)})`,
        rec_noct_fest_sc: `RECARGO DOM_FEST NOCTURNO SIN COMPE (${(1.35 + dom).toFixed(2)})`,
        he_diurna: "HORA EXTRA DIURNA ORDINARIA (1.25)",
        he_nocturna: "HORA EXTRA NOCTURNA ORDINARIA (1.75)",
        rec_nocturno: "RECARGO NOCTURNO ORDINARIO (0.35)",
        he_diurna_fest: `HORA EXTRA DIURNA DOM Y/O FEST (${(1.25 + dom).toFixed(2)})`,
        he_nocturna_fest: `HORA EXTRA DOM Y/O FEST NOCTURNA (${(1.75 + dom).toFixed(2)})`
    };

    const tiposM = getTipos(mPago);
    const getTipo = k => tiposM.find(x => x[0] === k);

    const filas = [];
    filas.push(["SALARIO BÁSICO", r.diasBase || 15, "DIA", Math.round(r.salNominal), null, null]);

    if (aj.descSalAusencia > 0) {
        filas.push(["AUSENCIA NO REMUNERADA", aj.nAusencias, "DIA", -Math.round(aj.descSalAusencia), null, null]);
    }
    if (aj.descSalIncapacidad > 0) {
        filas.push(["AJUSTE POR INCAPACIDAD MÉDICA", aj.nIncapacidades, "DIA", -Math.round(aj.descSalIncapacidad), null, null]);
    }

    const pushHora = k => {
        const t = getTipo(k);
        const n = horasTot[k] || 0;
        if (!t || n <= 0) return;
        const val = Math.round(n * vh * (t[3] ? (1 + t[2]) : t[2]));
        filas.push([NOMBRES_VOLANTE[k], n, "HORA", val, null, null]);
    };

    pushHora("rec_festivo");
    pushHora("rec_festivo_sc");
    pushHora("rec_noct_fest");
    pushHora("rec_noct_fest_sc");
    pushHora("he_diurna");
    pushHora("he_nocturna");

    if (r.bono > 0) {
        filas.push(["BONIFICACIÓN SALARIAL", "", "", Math.round(r.bono), null, null]);
    }

    pushHora("rec_nocturno");

    if (r.ax > 0) {
        const maxDiasAux = mensual ? 30 : 15;
        const diasAux = Math.max(0, Math.min(maxDiasAux, Math.round(r.ax / (AUX / 30))));
        filas.push(["SUBSIDIO DE TRANSPORTE", diasAux, "DIA", Math.round(r.ax), null, null]);
    }

    pushHora("he_diurna_fest");
    pushHora("he_nocturna_fest");

    filas.push(["APORTE SALUD", "", "", null, null, Math.round(r.sa)]);
    filas.push(["APORTE PENSIÓN", "", "", null, null, Math.round(r.pe)]);
    if (r.so > 0) {
        filas.push([`FONDO DE SOLIDARIDAD PENSIONAL (${fmtPct(r.tfsp)})`, "", "", null, null, Math.round(r.so)]);
    }

    const dd = r.dedDetalle || {};
    const mapaOtras = [
        ["fondo", "FONDO DE EMPLEADOS / COOPERATIVA"],
        ["sindicato", "CUOTA SINDICAL"],
        ["prestamo", "PRÉSTAMO / LIBRANZA"],
        ["seguro", "SEGURO DE VIDA / EXEQUIAL"],
        ["retefuente", "RETENCIÓN EN LA FUENTE"],
        ["varias", (dd.notaVarias ? dd.notaVarias.toUpperCase() : "OTRAS DEDUCCIONES")]
    ];
    let sumoOtras = 0;
    mapaOtras.forEach(([key, label]) => {
        const val = Math.round(Number(dd[key]) || 0);
        if (val > 0) {
            filas.push([label, "", "", null, null, val]);
            sumoOtras += val;
        }
    });
    const diffOtras = Math.round(r.otras) - sumoOtras;
    if (diffOtras > 0) {
        filas.push(["OTRAS DEDUCCIONES", "", "", null, null, diffOtras]);
    }

    const totalPagos = Math.round(r.base + r.ax);
    const totalBeneficios = 0;
    const totalDescuentos = Math.round(r.ded);
    const netoPagar = totalPagos + totalBeneficios - totalDescuentos;

    const htmlFilas = filas.map(f => `
        <tr>
            <td class="pv-col-conc">${esc(f[0])}</td>
            <td class="pv-col-cant">${esc(fmtCant(f[1]))}</td>
            <td class="pv-col-unid">${esc(f[2])}</td>
            <td class="pv-col-pago">${f[3] == null ? "" : fmtPeso(f[3])}</td>
            <td class="pv-col-bene">${f[4] == null ? "" : fmtPeso(f[4])}</td>
            <td class="pv-col-desc">${f[5] == null ? "" : fmtPeso(f[5])}</td>
        </tr>`).join("");

    const diasCorte = obtenerDiasEnRango(rango.fIni, rango.fFin);
    const filasAnexo = diasCorte.map(d => {
        const tipo = d.tipo || "turno";
        const fLabel = `${Number(d.f.slice(8))} ${MES[Number(d.f.slice(5, 7)) - 1].slice(0, 3)}`;
        if (tipo === "turno") {
            const c = clasif(d);
            const det = tiposM.filter(t => c.h[t[0]] > 0).map(t => `${t[1].split(" (")[0]}: ${fmtCant(c.h[t[0]])}h`).join(" · ");
            return `<tr>
                <td><b>${esc(fLabel)}</b></td>
                <td>${esc(d.e)} – ${esc(d.s)}</td>
                <td>${esc(d.nota || "Turno")}</td>
                <td>${esc(det || "Jornada ordinaria")}</td>
            </tr>`;
        }
        const etqNov = tipo === "descanso" ? "Descanso (L)" : (tipo === "ausencia" ? "Ausencia" : `Incapacidad (${d.pct || 66.67}%)`);
        return `<tr>
            <td><b>${esc(fLabel)}</b></td>
            <td>—</td>
            <td>${esc(etqNov)}</td>
            <td>${esc(d.nota || "Sin observación")}</td>
        </tr>`;
    }).join("");

    const manualesTxt = tiposM.filter(t => horasManuales && horasManuales[t[0]] > 0)
        .map(t => `${t[1]}: ${fmtCant(horasManuales[t[0]])} h`).join(" · ");

    const ahora = new Date();
    const fechaGen = ahora.toLocaleDateString("es-CO") + " " + ahora.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
    const tituloPeriodo = mensual ? `Pago Mensual · ${MES[ym(mPago)[1] - 1]} de ${anio}` : `${etiqPago(mPago, qPago)} de ${anio}`;

    cont.innerHTML = `
        <div class="pv-top-meta">
            <div>
                <div class="pv-top-title">DESPRENDIBLE ESTIMADO DE NÓMINA</div>
                <div class="pv-top-sub">Control Personal de Ingresos Laborales · ${esc(tituloPeriodo)}</div>
            </div>
            <div class="pv-top-right">
                <div><strong>Corte liquidado:</strong> ${esc(rango.textoCorte)}</div>
                <div><strong>Salario base:</strong> ${cop(sal)} · <strong>Hora ord.:</strong> ${cop(vh)} (÷${divisorActual()}h)</div>
            </div>
        </div>

        <div class="pv-box">
            <table class="pv-head-table">
                <colgroup>
                    <col style="width:41%"><col style="width:10%"><col style="width:10%">
                    <col style="width:13%"><col style="width:13%"><col style="width:13%">
                </colgroup>
                <thead>
                    <tr>
                        <th class="pv-empty" colspan="3"></th>
                        <th class="pv-rose" colspan="2">Devengado</th>
                        <th class="pv-rose">Deducciones</th>
                    </tr>
                    <tr>
                        <th class="pv-gray">Conceptos Liquidados</th>
                        <th class="pv-gray">Cantidad</th>
                        <th class="pv-gray">Unidad</th>
                        <th class="pv-gray">Pagos</th>
                        <th class="pv-gray">Beneficios</th>
                        <th class="pv-gray">Descuentos</th>
                    </tr>
                </thead>
            </table>

            <table class="pv-data-table">
                <tbody>${htmlFilas}</tbody>
            </table>

            <table class="pv-totals-table">
                <colgroup>
                    <col style="width:41%"><col style="width:10%"><col style="width:10%">
                    <col style="width:13%"><col style="width:13%"><col style="width:13%">
                </colgroup>
                <tbody>
                    <tr>
                        <td colspan="3" class="pv-tot-lbl">Totales</td>
                        <td class="pv-tot-val">${fmtPeso(totalPagos)}</td>
                        <td class="pv-tot-val">${fmtPeso(totalBeneficios)}</td>
                        <td class="pv-tot-val">${fmtPeso(totalDescuentos)}</td>
                    </tr>
                    <tr>
                        <td colspan="3" class="pv-tot-lbl">Total Devengado</td>
                        <td colspan="2" class="pv-tot-val pv-bold">${fmtPeso(totalPagos + totalBeneficios)}</td>
                        <td></td>
                    </tr>
                    <tr>
                        <td colspan="3" class="pv-tot-lbl">Neto a pagar en cuenta nómina</td>
                        <td colspan="2" class="pv-tot-val pv-bold">${fmtPeso(netoPagar)}</td>
                        <td></td>
                    </tr>
                </tbody>
            </table>
        </div>

        <div class="pv-box">
            <div class="pv-bar-title">Bases para cálculo de seguridad social</div>
            <table class="pv-ss-table">
                <tbody>
                    <tr><td class="pv-ss-lbl">Ingreso Base Cotización Salud Periodo</td><td class="pv-ss-val">${fmtPeso(r.base)}</td><td class="pv-ss-pad"></td></tr>
                    <tr><td class="pv-ss-lbl">Ingreso Base Cotización Salud Mes</td><td class="pv-ss-val">${fmtPeso(r.ibcMes)}</td><td class="pv-ss-pad"></td></tr>
                    <tr><td class="pv-ss-lbl">Ingreso Base Cotización Siguiente</td><td class="pv-ss-val">0,00</td><td class="pv-ss-pad"></td></tr>
                    <tr><td class="pv-ss-lbl">Ingreso Base Cotización Pensión</td><td class="pv-ss-val">${fmtPeso(r.base)}</td><td class="pv-ss-pad"></td></tr>
                    <tr><td class="pv-ss-lbl">Ingreso Base Cotización Pensión Mes</td><td class="pv-ss-val">${fmtPeso(r.ibcMes)}</td><td class="pv-ss-pad"></td></tr>
                </tbody>
            </table>
        </div>

        <div class="pv-box">
            <div class="pv-bar-title">Mensaje Empresarial</div>
            <div class="pv-msg-body">¡ Conectar al mundo para cumplir tus sueños !</div>
        </div>

        ${filasAnexo || manualesTxt ? `
        <div class="pv-box">
            <div class="pv-bar-title">Detalle de turnos y novedades del corte (${esc(rango.textoCorte)})</div>
            ${filasAnexo ? `
            <table class="pv-anexo-table">
                <thead>
                    <tr><th style="width:14%">Día</th><th style="width:18%">Horario</th><th style="width:18%">Puesto / Tipo</th><th>Recargos y horas extra</th></tr>
                </thead>
                <tbody>${filasAnexo}</tbody>
            </table>` : ""}
            ${manualesTxt ? `<div style="margin-top:4px; font-size:9.2px"><strong>Horas extra manuales registradas:</strong> ${esc(manualesTxt)}</div>` : ""}
        </div>` : ""}

        <div class="pv-footer-note">
            <span>Documento de control personal estimado (no oficial).</span>
            <span>Generado el ${esc(fechaGen)} · Control de Ingresos Laborales</span>
        </div>
    `;
}

export function initVolanteUI() {
    if ($("btnCopiarResumen")) {
        $("btnCopiarResumen").onclick = () => {
            const R = state.R;
            const sal = state.S.cfg.sal;
            const aj = R.aj || {};
            const lineasNovedades = [];
            if (aj.nDescansos > 0) lineasNovedades.push("🏖️ *Descansos Remunerados:* " + aj.nDescansos + " día(s)");
            if (aj.nAusencias > 0) lineasNovedades.push("🚫 *Ausencias (" + aj.nAusencias + " día(s)):* -" + cop(aj.descSalAusencia));
            if (aj.nIncapacidades > 0) lineasNovedades.push("🩺 *Incapacidad Médica (" + aj.nIncapacidades + " día(s)):* " + cop(aj.pagoIncapacidad) + " (Ajuste: -" + cop(aj.descSalIncapacidad) + ")");

            const dd = R.dedDetalle || {};
            const nombresOtras = [
                ["fondo", "Fdo. Empleados"],
                ["sindicato", "Sindicato"],
                ["prestamo", "Préstamo/Libranza"],
                ["seguro", "Seguro"],
                ["retefuente", "Retefuente"],
                ["varias", dd.notaVarias || "Otras varias"]
            ];
            const itemsOtras = nombresOtras.filter(n => dd[n[0]] > 0);
            const lineasOtras = itemsOtras.length
                ? itemsOtras.map(n => `   • ${n[1]}: -` + cop(dd[n[0]]))
                : (R.otras ? ["   • Otras deducciones: -" + cop(R.otras)] : []);

            const texto = [
                "📄 *DESPRENDIBLE ESTIMADO DE NÓMINA*",
                "🗓️ *Período de Pago:* " + etiqPago(state.M, state.Q),
                "⏱️ *Corte de Turnos:* " + (R.rango ? R.rango.textoCorte : (R.descPeriodoHoras || "")),
                "------------------------------------",
                "💵 *Salario Quincenal:* " + cop(R.salAjustado) + (aj.totalDescSalario > 0 ? " (Nominal: " + cop(sal / 2) + ")" : ""),
                ...lineasNovedades,
                "⚡ *Horas Extra:* " + cop(R.e.ex),
                "🌙 *Recargos Noct/Fest:* " + cop(R.e.rc),
                R.ax ? "🚌 *Auxilio Transporte:* " + cop(R.ax) : "",
                R.bono ? "🎁 *Bonificación:* " + cop(R.bono) : "",
                "------------------------------------",
                "📉 *Deducciones Totales:* -" + cop(R.ded),
                "   • Salud (4%): -" + cop(R.sa),
                "   • Pensión (4%): -" + cop(R.pe),
                R.so ? "   • Fdo. Solidaridad (" + fmtPct(R.tfsp) + "): -" + cop(R.so) : "",
                ...lineasOtras,
                "====================================",
                "💰 *NETO ESTIMADO A PAGAR: " + cop(R.neto) + "*",
                "====================================",
                "Generado con Control de Ingresos Laborales"
            ].filter(Boolean).join("\n");

            navigator.clipboard.writeText(texto)
                .then(() => mostrarToast("¡Copiado al portapapeles!"))
                .catch(() => alert(texto));
        };
    }

    window.addEventListener("beforeprint", () => construirVolanteImpresion(state.volanteOrigenActual));

    if ($("btnImprimir")) {
        $("btnImprimir").onclick = () => {
            state.volanteOrigenActual = "resumen";
            construirVolanteImpresion("resumen");
            window.print();
            setTimeout(() => { state.volanteOrigenActual = "auto"; }, 500);
        };
    }
    if ($("btnImprimirDetalles")) {
        $("btnImprimirDetalles").onclick = () => {
            state.volanteOrigenActual = "detalles";
            construirVolanteImpresion("detalles");
            window.print();
            setTimeout(() => { state.volanteOrigenActual = "auto"; }, 500);
        };
    }
}
