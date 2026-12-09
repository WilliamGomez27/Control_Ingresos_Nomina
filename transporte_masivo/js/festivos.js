/**
 * festivos.js - Motor de Festivos de Colombia (Ley 51 de 1983 - Ley Emiliani)
 * Proyecto: Control de Transporte Masivo Colombia (SITP / TransMilenio)
 * 
 * Calcula de forma exacta:
 * 1. Festivos de fecha fija.
 * 2. Festivos trasladados al siguiente lunes (Ley Emiliani).
 * 3. Festivos basados en la Pascua (Computus astronómico): Jueves Santo, Viernes Santo,
 *    Ascensión del Señor, Corpus Christi y Sagrado Corazón.
 */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.FestivosColombia = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const p2 = n => String(n).padStart(2, '0');
    const cacheFestivos = {};

    function getEaster(year) {
        // Algoritmo de Butcher (Computus Gregoriano Anónimo)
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

    function addDays(date, days) {
        const r = new Date(date.getTime());
        r.setDate(r.getDate() + days);
        return r;
    }

    function nextMonday(date) {
        const d = new Date(date.getTime());
        const day = d.getDay(); // 0 = Domingo, 1 = Lunes
        if (day === 1) return d;
        const diff = (8 - day) % 7;
        d.setDate(d.getDate() + (diff === 0 ? 7 : diff));
        return d;
    }

    function formatDate(d) {
        return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    }

    function getFestivosAno(year) {
        if (cacheFestivos[year]) return cacheFestivos[year];
        const h = {};

        const add = (date, nombre) => {
            h[formatDate(date)] = nombre;
        };

        // 1. Festivos fijos (no se trasladan)
        add(new Date(year, 0, 1), 'Año Nuevo');
        add(new Date(year, 4, 1), 'Día del Trabajo');
        add(new Date(year, 6, 20), 'Día de la Independencia');
        add(new Date(year, 7, 7), 'Batalla de Boyacá');
        add(new Date(year, 11, 8), 'Inmaculada Concepción');
        add(new Date(year, 11, 25), 'Navidad');

        // 2. Festivos trasladables al siguiente lunes (Ley 51 de 1983)
        add(nextMonday(new Date(year, 0, 6)), 'Reyes Magos');
        add(nextMonday(new Date(year, 2, 19)), 'San José');
        add(nextMonday(new Date(year, 5, 29)), 'San Pedro y San Pablo');
        add(nextMonday(new Date(year, 7, 15)), 'Asunción de la Virgen');
        add(nextMonday(new Date(year, 9, 12)), 'Día de la Raza');
        add(nextMonday(new Date(year, 10, 1)), 'Todos los Santos');
        add(nextMonday(new Date(year, 10, 11)), 'Independencia de Cartagena');

        // 3. Festivos móviles vinculados a Pascua
        const easter = getEaster(year);
        add(addDays(easter, -3), 'Jueves Santo');
        add(addDays(easter, -2), 'Viernes Santo');
        add(nextMonday(addDays(easter, 40)), 'Ascensión del Señor');
        add(nextMonday(addDays(easter, 60)), 'Corpus Christi');
        add(nextMonday(addDays(easter, 68)), 'Sagrado Corazón de Jesús');

        cacheFestivos[year] = h;
        return h;
    }

    function esFestivo(dateStr) {
        if (!dateStr || typeof dateStr !== 'string') return null;
        const y = parseInt(dateStr.slice(0, 4), 10);
        if (isNaN(y)) return null;
        const holidays = getFestivosAno(y);
        return holidays[dateStr] || null;
    }

    function esDominicalOFestivo(dateStr) {
        if (!dateStr) return { esDominical: false, esFestivo: false, nombre: null, esEspecial: false };
        const [y, m, d] = dateStr.split('-').map(Number);
        const dt = new Date(y, m - 1, d);
        const esDom = dt.getDay() === 0;
        const nombreFestivo = esFestivo(dateStr);
        return {
            esDominical: esDom,
            esFestivo: Boolean(nombreFestivo),
            nombre: nombreFestivo || (esDom ? 'Domingo' : null),
            esEspecial: esDom || Boolean(nombreFestivo)
        };
    }

    return {
        getFestivosAno,
        esFestivo,
        esDominicalOFestivo,
        formatDate
    };
}));
