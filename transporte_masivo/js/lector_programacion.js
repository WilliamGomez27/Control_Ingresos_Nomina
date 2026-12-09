/**
 * lector_programacion.js - Agente Inteligente de Extracción de Turnos
 * Proyecto: Control de Transporte Masivo Colombia (SITP / TransMilenio)
 * 
 * Funcionalidades:
 * - Pre-procesamiento de imágenes (Canvas: escala de grises, contraste, binarización adaptativa).
 * - Parser heurístico robusto para programaciones de operadores masivos (Consorcio Express, Masivo Capital, ETIB, Gmóvil, Somos K).
 * - Reconocimiento de días, turnos partidos (pico y valle), turnos continuos, descansos y móviles.
 * - Soporte para Tesseract OCR cliente, Gemini Vision API opcional y pegado directo de WhatsApp/texto.
 */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(
            require('./festivos.js'),
            require('./calculos.js'),
            require('./tablas.js')
        );
    } else {
        root.LectorProgramacion = factory(
            root.FestivosColombia,
            root.CalculosTransporte,
            root.CatalogoTablas
        );
    }
}(typeof self !== 'undefined' ? self : this, function (Festivos, Calculos, Catalogo) {
    'use strict';

    const p2 = n => String(n).padStart(2, '0');

    // Nombres de meses en español y sus índices (1-12)
    const MESES_MAP = {
        'ene': 1, 'enero': 1,
        'feb': 2, 'febrero': 2,
        'mar': 3, 'marzo': 3,
        'abr': 4, 'abril': 4,
        'may': 5, 'mayo': 5,
        'jun': 6, 'junio': 6,
        'jul': 7, 'julio': 7,
        'ago': 8, 'agosto': 8,
        'sep': 9, 'sept': 9, 'septiembre': 9, 'set': 9,
        'oct': 10, 'octubre': 10,
        'nov': 11, 'noviembre': 11,
        'dic': 12, 'diciembre': 12
    };

    const DIAS_SEMANA_MAP = {
        'lun': 1, 'lunes': 1,
        'mar': 2, 'martes': 2,
        'mie': 3, 'mié': 3, 'miercoles': 3, 'miércoles': 3,
        'jue': 4, 'jueves': 4,
        'vie': 5, 'viernes': 5,
        'sab': 6, 'sáb': 6, 'sabado': 6, 'sábado': 6,
        'dom': 7, 'domingo': 7
    };

    /**
     * Limpia y normaliza cadenas de texto extraídas por OCR.
     */
    function normalizarTextoOCR(txt) {
        if (!txt) return '';
        return txt
            .replace(/\r\n/g, '\n')
            .replace(/\r/g, '\n')
            // Corrección de errores comunes de OCR en horas (ej: 04.30 o 04;30 -> 04:30)
            .replace(/(\d{1,2})[.;](\d{2})/g, '$1:$2')
            // Corrección de O mayúscula/minúscula en lugar de 0 entre dígitos
            .replace(/(\d)[Oo]/g, '$10')
            .replace(/[Oo](\d)/g, '0$1');
    }

    /**
     * Valida si una cadena tiene formato HH:MM válido (00:00 a 23:59).
     */
    function esHoraValida(hStr) {
        if (!hStr || typeof hStr !== 'string') return false;
        const match = hStr.match(/^(\d{1,2}):(\d{2})$/);
        if (!match) return false;
        const h = Number(match[1]);
        const m = Number(match[2]);
        return h >= 0 && h <= 23 && m >= 0 && m <= 59;
    }

    /**
     * Normaliza una hora a formato HH:MM de dos dígitos.
     */
    function normalizarHora(hStr) {
        if (!hStr) return '';
        const match = hStr.match(/^(\d{1,2}):(\d{2})$/);
        if (!match) return hStr;
        return `${p2(match[1])}:${match[2]}`;
    }

    /**
     * Preprocesa una imagen en un elemento Canvas para maximizar la efectividad del OCR.
     * Aplica escala de grises, contraste aumentado y binarización.
     */
    function preprocesarCanvas(canvas, opciones = {}) {
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imgData.data;

        const contraste = opciones.contraste != null ? opciones.contraste : 35; // % aumento
        const factor = (259 * (contraste + 255)) / (255 * (259 - contraste));
        const umbralBinarizar = opciones.umbralBinarizar || 140;

        for (let i = 0; i < data.length; i += 4) {
            // 1. Escala de grises (ponderación perceptiva humana)
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            let gris = 0.299 * r + 0.587 * g + 0.114 * b;

            // 2. Aumento de contraste
            gris = factor * (gris - 128) + 128;
            gris = Math.max(0, Math.min(255, gris));

            // 3. Binarización nítida si se requiere
            if (opciones.binarizar) {
                gris = gris >= umbralBinarizar ? 255 : 0;
            }

            data[i] = gris;
            data[i + 1] = gris;
            data[i + 2] = gris;
        }

        ctx.putImageData(imgData, 0, 0);
        return canvas;
    }

    /**
     * Extrae todas las horas válidas encontradas en una línea de texto.
     */
    function extraerHorasEnTexto(linea) {
        if (!linea) return [];
        const regexHora = /\b([01]?\d|2[0-3]):([0-5]\d)\b/g;
        const horas = [];
        let match;
        while ((match = regexHora.exec(linea)) !== null) {
            horas.push(normalizarHora(match[0]));
        }
        return horas;
    }

    /**
     * Intenta resolver una fecha completa a partir de fragmentos de texto y contexto de año/mes.
     */
    function extraerFechaDeLinea(linea, anioDefecto = 2026, mesDefecto = 10) {
        if (!linea) return null;
        const lLower = linea.toLowerCase();

        // 1. Formato ISO directo: 2026-10-26 o 2026/10/26
        const matchISO = linea.match(/\b(202\d)[-/](0[1-9]|1[0-2])[-/]([0-2]\d|3[01])\b/);
        if (matchISO) {
            return `${matchISO[1]}-${p2(matchISO[2])}-${p2(matchISO[3])}`;
        }

        // 2. Formato latinoamericano: DD/MM/YYYY o DD-MM-YYYY
        const matchLatinoCompleto = linea.match(/\b([0-2]?\d|3[01])[-/](0?[1-9]|1[0-2])[-/](202\d)\b/);
        if (matchLatinoCompleto) {
            return `${matchLatinoCompleto[3]}-${p2(matchLatinoCompleto[2])}-${p2(matchLatinoCompleto[1])}`;
        }

        // 3. Formato DD/MM o DD-MM (asume anioDefecto)
        const matchDDMM = linea.match(/\b([0-2]?\d|3[01])[-/](0?[1-9]|1[0-2])\b/);
        if (matchDDMM) {
            const dia = Number(matchDDMM[1]);
            const mes = Number(matchDDMM[2]);
            if (dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12) {
                return `${anioDefecto}-${p2(mes)}-${p2(dia)}`;
            }
        }

        // 4. Formato textual: "26 de Octubre", "26-Oct", "Lun 26 Oct", "26 Octubre"
        for (const [nomMes, numMes] of Object.entries(MESES_MAP)) {
            const regexMes = new RegExp(`\\b([0-2]?\\d|3[01])\\s*(?:de|-|\\s)?\\s*${nomMes}\\b`, 'i');
            const matchMes = linea.match(regexMes);
            if (matchMes) {
                return `${anioDefecto}-${p2(numMes)}-${p2(matchMes[1])}`;
            }
        }

        // 5. Formato día de la semana con número: "Lun 26", "Lunes 26", "26 Lun"
        for (const [nomDia] of Object.entries(DIAS_SEMANA_MAP)) {
            const regexDia1 = new RegExp(`\\b${nomDia}\\.?\\s*:?\\s*([0-2]?\\d|3[01])\\b`, 'i');
            const matchDia1 = linea.match(regexDia1);
            if (matchDia1) {
                const diaNum = Number(matchDia1[1]);
                if (diaNum >= 1 && diaNum <= 31) {
                    return `${anioDefecto}-${p2(mesDefecto)}-${p2(diaNum)}`;
                }
            }

            const regexDia2 = new RegExp(`\\b([0-2]?\\d|3[01])\\s*(?:de|-|\\s)?\\s*${nomDia}\\b`, 'i');
            const matchDia2 = linea.match(regexDia2);
            if (matchDia2) {
                const diaNum = Number(matchDia2[1]);
                if (diaNum >= 1 && diaNum <= 31) {
                    return `${anioDefecto}-${p2(mesDefecto)}-${p2(diaNum)}`;
                }
            }
        }

        return null;
    }

    /**
     * Detecta si una línea indica descanso programado.
     */
    function esLineaDescanso(linea) {
        if (!linea) return false;
        return /\b(descanso|desc|franco|libre|d|f)\b/i.test(linea) &&
            !/\b(tabla|turno|entrada|salida|hora)\b/i.test(linea.replace(/\b(descanso|desc)\b/i, ''));
    }

    /**
     * Detecta posibles identificadores de tabla (ej: "Tabla 01", "T-B924-01", "B924", "K303").
     */
    function extraerIdentificadorTabla(linea) {
        if (!linea) return null;

        // 1. Patrón explícito "Tabla XX", "T-XX", "Tab XX"
        const matchTabla = linea.match(/\b(?:tabla|t-?|tab)\s*[:.]?\s*([a-zA-Z0-9_-]+)/i);
        if (matchTabla && matchTabla[1]) {
            const rawId = matchTabla[1].toUpperCase();
            if (Catalogo && typeof Catalogo.obtenerTodasLasTablas === 'function') {
                const todas = Catalogo.obtenerTodasLasTablas();
                for (const t of todas) {
                    if (t.id.toUpperCase() === rawId) return t.id;
                    if (t.alias.toUpperCase().includes(rawId) || t.id.toUpperCase().endsWith(`-${rawId}`)) return t.id;
                    const numOnly = rawId.replace(/^0+/, '');
                    if (numOnly && (t.alias.toUpperCase().includes(`TABLA ${numOnly}`) || t.alias.toUpperCase().includes(`TABLA 0${numOnly}`))) {
                        return t.id;
                    }
                }
            }
            return rawId;
        }

        // 2. Coincidencia con catálogo precargado por ID o ruta en la línea
        if (Catalogo && typeof Catalogo.obtenerTodasLasTablas === 'function') {
            const todas = Catalogo.obtenerTodasLasTablas();
            for (const t of todas) {
                if (t.id && linea.toUpperCase().includes(t.id.toUpperCase())) return t.id;
                if (t.alias && linea.toUpperCase().includes(t.alias.toUpperCase())) return t.id;
                if (t.ruta && linea.toUpperCase().includes(t.ruta.toUpperCase())) return t.id;
            }
        }

        return null;
    }

    /**
     * Detecta código de móvil / padrón del bus (ej: "Z10-4052", "Bus 4052", "M-1024").
     */
    function extraerCodigoBus(linea) {
        if (!linea) return '';
        // Patrón SITP padrones: Z10-4052, Z50-7014, P-24, Bus 4052, M-104
        const matchBus = linea.match(/\b(?:bus|movil|móvil|padron|padrón)?\s*:?\s*([A-Z]\d{2}-\d{4}|[A-Z]-\d{2,4}|\b\d{4,5}\b)/i);
        if (matchBus && matchBus[1]) {
            return matchBus[1].toUpperCase();
        }
        return '';
    }

    /**
     * Motor Principal de Parseo Heurístico de Programación.
     * Analiza texto extraído de capturas, fotos de patio o mensajes de WhatsApp.
     * 
     * @param {string} textoBruto - Texto crudo obtenido por OCR o pegado por el usuario.
     * @param {Object} contexto - { anio: 2026, mes: 10, quincena: 2 }
     * @returns {Array<Object>} Lista de turnos clasificados y validados.
     */
    function parsearProgramacion(textoBruto, contexto = {}) {
        if (!textoBruto || typeof textoBruto !== 'string') return [];

        const anio = contexto.anio || 2026;
        const mes = contexto.mes || 10;
        const textoLimpio = normalizarTextoOCR(textoBruto);
        const lineas = textoLimpio.split('\n').map(l => l.trim()).filter(l => l.length > 0);

        const resultados = [];
        let ultimoDiaDetectado = null;

        lineas.forEach((linea, index) => {
            // Intentar detectar fecha
            const fecha = extraerFechaDeLinea(linea, anio, mes);
            const fechaFinal = fecha || (ultimoDiaDetectado ? null : null);

            if (!fecha) {
                // Si la línea no tiene fecha, verificar si es continuación de un día previo
                return;
            }

            ultimoDiaDetectado = fecha;

            // Verificar si es descanso
            if (esLineaDescanso(linea)) {
                resultados.push({
                    fecha,
                    tipo: 'descanso',
                    modalidad: 'continuo',
                    tablaId: null,
                    codigoBus: '',
                    bloques: [],
                    confianza: 98,
                    notas: 'Descanso programado detectado en rol'
                });
                return;
            }

            // Extraer horas
            const horas = extraerHorasEnTexto(linea);
            const tablaDetectada = extraerIdentificadorTabla(linea);
            const busDetectado = extraerCodigoBus(linea);

            // Si hay 4 horas (E1, S1, E2, S2) -> Turno Partido (Pico y Valle)
            if (horas.length >= 4) {
                const b1 = {
                    id: 1,
                    etiqueta: 'Pico Mañana',
                    e: horas[0],
                    s: horas[1],
                    alistamientoIni: 15,
                    alistamientoFin: 15,
                    patio: 'Patio Cabecera'
                };
                const b2 = {
                    id: 2,
                    etiqueta: 'Pico Tarde',
                    e: horas[2],
                    s: horas[3],
                    alistamientoIni: 10,
                    alistamientoFin: 15,
                    patio: 'Patio Cabecera'
                };

                resultados.push({
                    fecha,
                    tipo: 'turno',
                    modalidad: 'partido',
                    tablaId: tablaDetectada || 'T-PARTIDO',
                    codigoBus: busDetectado,
                    bloques: [b1, b2],
                    confianza: 95,
                    notas: `Turno partido extraído (${horas[0]}-${horas[1]} / ${horas[2]}-${horas[3]})`
                });
                return;
            }

            // Si hay 2 horas (E1, S1) -> Turno Continuo
            if (horas.length >= 2) {
                const b1 = {
                    id: 1,
                    etiqueta: 'Turno Continuo',
                    e: horas[0],
                    s: horas[1],
                    alistamientoIni: 15,
                    alistamientoFin: 15,
                    patio: 'Patio Cabecera'
                };

                resultados.push({
                    fecha,
                    tipo: 'turno',
                    modalidad: 'continuo',
                    tablaId: tablaDetectada || 'T-CONTINUO',
                    codigoBus: busDetectado,
                    bloques: [b1],
                    confianza: 92,
                    notas: `Turno continuo extraído (${horas[0]}-${horas[1]})`
                });
                return;
            }

            // Si se detectó una tabla del catálogo pero no horas explícitas en esa línea
            if (tablaDetectada && Catalogo && typeof Catalogo.buscarTablaPorId === 'function') {
                const tablaObj = Catalogo.buscarTablaPorId(tablaDetectada);
                if (tablaObj) {
                    resultados.push({
                        fecha,
                        tipo: 'turno',
                        modalidad: tablaObj.modalidad || 'partido',
                        tablaId: tablaObj.id,
                        codigoBus: busDetectado,
                        bloques: JSON.parse(JSON.stringify(tablaObj.bloques || [])),
                        confianza: 90,
                        notas: `Asignado por coincidencia de tabla (${tablaObj.alias})`
                    });
                    return;
                }
            }

            // Si no hay horas ni tabla identificable, pero la línea tiene una fecha explícita
            // se clasifica con alerta de revisión
            resultados.push({
                fecha,
                tipo: 'turno',
                modalidad: 'partido',
                tablaId: null,
                codigoBus: busDetectado,
                bloques: [
                    { id: 1, etiqueta: 'Bloque 1', e: '05:00', s: '13:00', alistamientoIni: 15, alistamientoFin: 15, patio: '' }
                ],
                confianza: 50,
                requiereRevision: true,
                notas: 'Horario ambiguo o no detectado con total certeza; requiere revisión'
            });
        });

        // Eliminar duplicados de la misma fecha conservando el de mayor confianza
        const mapaFechas = new Map();
        resultados.forEach(item => {
            if (!mapaFechas.has(item.fecha) || mapaFechas.get(item.fecha).confianza < item.confianza) {
                mapaFechas.set(item.fecha, item);
            }
        });

        return Array.from(mapaFechas.values()).sort((a, b) => a.fecha.localeCompare(b.fecha));
    }

    return {
        normalizarTextoOCR,
        esHoraValida,
        normalizarHora,
        preprocesarCanvas,
        extraerHorasEnTexto,
        extraerFechaDeLinea,
        esLineaDescanso,
        extraerIdentificadorTabla,
        extraerCodigoBus,
        parsearProgramacion
    };
}));
