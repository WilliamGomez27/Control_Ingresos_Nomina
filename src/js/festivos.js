import { p2 } from "./utils.js";

// -------------------------------------------------------------
// ALGORITMO OFICIAL DE FESTIVOS DE COLOMBIA (Ley Emiliani)
// -------------------------------------------------------------
export function getEaster(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day);
}

export function nextMonday(date) {
    const d = new Date(date);
    const day = d.getDay();
    if (day === 1) return d;
    const diff = day === 0 ? 1 : (8 - day);
    d.setDate(d.getDate() + diff);
    return d;
}

export function addDays(date, days) {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
}

const festiveCache = {};
export function getFestivosColombia(year) {
    if (festiveCache[year]) return festiveCache[year];
    const h = {};
    const add = (d, name) => {
        const key = d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
        h[key] = name;
    };

    // Fijos
    add(new Date(year, 0, 1), "Año Nuevo");
    add(new Date(year, 4, 1), "Día del Trabajo");
    add(new Date(year, 6, 20), "Día de la Independencia");
    add(new Date(year, 7, 7), "Batalla de Boyacá");
    add(new Date(year, 11, 8), "Inmaculada Concepción");
    add(new Date(year, 11, 25), "Navidad");

    // Ley Emiliani (trasladables al siguiente lunes)
    add(nextMonday(new Date(year, 0, 6)), "Reyes Magos");
    add(nextMonday(new Date(year, 2, 19)), "Día de San José");
    add(nextMonday(new Date(year, 5, 29)), "San Pedro y San Pablo");
    add(nextMonday(new Date(year, 7, 15)), "Asunción de la Virgen");
    add(nextMonday(new Date(year, 9, 12)), "Día de la Raza");
    add(nextMonday(new Date(year, 10, 1)), "Todos los Santos");
    add(nextMonday(new Date(year, 10, 11)), "Independencia de Cartagena");

    // Pascua y móviles
    const easter = getEaster(year);
    add(addDays(easter, -3), "Jueves Santo");
    add(addDays(easter, -2), "Viernes Santo");
    add(nextMonday(addDays(easter, 40)), "Ascensión del Señor");
    add(nextMonday(addDays(easter, 60)), "Corpus Christi");
    add(nextMonday(addDays(easter, 68)), "Sagrado Corazón de Jesús");

    festiveCache[year] = h;
    return h;
}

export function esFestivoColombia(dateStr) {
    if (!dateStr) return null;
    const y = parseInt(dateStr.slice(0, 4), 10);
    const holidays = getFestivosColombia(y);
    return holidays[dateStr] || null;
}
