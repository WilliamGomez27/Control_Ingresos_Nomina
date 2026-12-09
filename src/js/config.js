// =============================================================
// CONFIGURACIÓN, CONSTANTES LEGALES Y PARÁMETROS DEL SISTEMA
// =============================================================

export const AUTOR_OFICIAL = "William Gomez";
export const REPO_OFICIAL = "WilliamGomez27/Control_Ingresos_Nomina";
export const APP_VERSION = "2.0.0";
// Valores sensibles inyectados en compilación desde .env.local (nunca quemados en GitHub)
export const TELEMETRIA_URL = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_TELEMETRIA_URL)
    || (typeof globalThis !== "undefined" && globalThis.__TEST_CFG__ && globalThis.__TEST_CFG__.TELEMETRIA_URL)
    || "";
export const LIC_SECRET = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_LIC_SECRET)
    || (typeof globalThis !== "undefined" && globalThis.__TEST_CFG__ && globalThis.__TEST_CFG__.LIC_SECRET)
    || "";
export const MASTER_DEV_KEY = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_MASTER_DEV_KEY)
    || (typeof globalThis !== "undefined" && globalThis.__TEST_CFG__ && globalThis.__TEST_CFG__.MASTER_DEV_KEY)
    || "";
export const PIN_ADMIN_AUTOR = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_PIN_ADMIN)
    || (typeof globalThis !== "undefined" && globalThis.__TEST_CFG__ && globalThis.__TEST_CFG__.PIN_ADMIN_AUTOR)
    || "";

export const DOMINIOS_AUTORIZADOS = [
    "localhost",
    "127.0.0.1",
    "williamgomez27.github.io",
    "controlingresosnomina.vercel.app"
];

// Parámetros legales Colombia
export const SMMLV = 1750905;
export const AUX = 249095;
export const VER = 6; // versión del esquema de datos guardados (incluye modalidad de pago y detalle de deducciones)
export const MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// Autodetección de la tasa dominical y festiva según el año/mes (Ley 2466 de 2025)
export function getTasaDominical(periodoOFecha) {
    if (!periodoOFecha) return 0.90;
    const str = String(periodoOFecha);
    const y = parseInt(str.slice(0, 4), 10) || 2026;
    const m = parseInt(str.slice(5, 7), 10) || 1;

    // Gradualidad legal:
    // Hasta 30 de junio de 2025: 75%
    // 1 de julio de 2025 a 30 de junio de 2026: 80%
    // 1 de julio de 2026 a 30 de junio de 2027: 90%
    // Desde 1 de julio de 2027 en adelante: 100%
    if (y < 2025) return 0.75;
    if (y === 2025) return m < 7 ? 0.75 : 0.80;
    if (y === 2026) return m < 7 ? 0.80 : 0.90;
    if (y === 2027) return m < 7 ? 0.90 : 1.00;
    return 1.00;
}

export function getTipos(periodo = "2026-07") {
    const dom = getTasaDominical(periodo);
    const domPct = Math.round(dom * 100);
    return [
        ["he_diurna", "Extra diurna (+25%)", 0.25, 1],
        ["he_nocturna", "Extra nocturna (+75%)", 0.75, 1],
        ["he_diurna_fest", `Extra diurna festiva (+${25 + domPct}%)`, 0.25 + dom, 1],
        ["he_nocturna_fest", `Extra nocturna festiva (+${75 + domPct}%)`, 0.75 + dom, 1],
        ["rec_nocturno", "Recargo nocturno (+35%)", 0.35, 0],
        ["rec_festivo", `Dominical/festivo comp. (+${domPct}%)`, dom, 0],
        ["rec_festivo_sc", `Festivo/dom sin comp. (+${100 + domPct}%)`, 1 + dom, 0],
        ["rec_noct_fest", `Dom/fest noct. comp. (+${35 + domPct}%)`, 0.35 + dom, 0],
        ["rec_noct_fest_sc", `Dom/fest noct. sin comp. (+${135 + domPct}%)`, 1.35 + dom, 0]
    ];
}

export const TIPOS = getTipos("2026-07");
export const EXT = TIPOS.filter(t => t[3]); // horas extra (manuales opcionales)
export const REC = TIPOS.filter(t => !t[3]); // recargos (automáticos desde los turnos)

// Color de cada casilla = color de su tramo en la barra de devengado
// (la barra agrupa horas extra y recargos en el mismo tramo verde)
export const COLOR_BTN = { base: "c-salario", extra: "c-extras", recargo: "c-extras", aux: "c-aux", ded: "c-ded" };
export const claseBtn = k => "metric-btn" + (COLOR_BTN[k] ? " mc " + COLOR_BTN[k] : "");

export const BTN = [
    ["base", "Salario base"],
    ["extra", "Horas extra"],
    ["recargo", "Recargos"],
    ["aux", "Auxilio transporte"],
    ["ded", "Deducciones"],
    ["turnos", "Turnos del corte"]
];

export const CFG_DEF = {
    sal: SMMLV,
    fechaIngreso: "", // Fecha de ingreso del trabajador (YYYY-MM-DD) para cálculo exacto de prestaciones
    turno: 9.15, // Duración del turno ordinario (horas decimales, ej. 9.15 = 9h 09m, 8 = 8h)
    desc: 45, // Break descontado en minutos (ej. 45, 60, 30, 0)
    diasSemana: 5, // Días de turno por semana (5 o 6 días)
    noc: 19,
    div: 210,
    frecuenciaPago: "quincenal",
    festivoSinComp: true,
    modoCorte: "vencida",
    corte1Ini: 24,
    corte1Fin: 9,
    corte2Ini: 10,
    corte2Fin: 23,
    dedFijas: {},
    v: VER
};

// Límites y expresiones regulares de validación
export const RX_FECHA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const RX_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
export const RX_CLAVE = /^\d{4}-(0[1-9]|1[0-2])-[12]$/;
export const DIVISORES = [210];
export const MAX_PESOS = 1e9;
export const MAX_HORAS = 400;
export const MAX_RESPALDO = 5 * 1024 * 1024; // 5 MB
