/**
 * tablas.js - Catálogo de Tablas de Servicio de Transporte Masivo
 * Proyecto: Control de Transporte Masivo Colombia (SITP / TransMilenio)
 * 
 * Gestiona:
 * - Plantillas oficiales/base de tablas de servicio para Troncal, Zonal y Alimentador.
 * - Tablas personalizadas creadas por el usuario guardadas en localStorage.
 * - Marcado de tablas favoritas para acceso rápido en 1 toque.
 */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.CatalogoTablas = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const STORAGE_KEY_TABLAS = 'transporte_masivo_catalogo_tablas_v2';

    // Plantillas de ejemplo iniciales (NO son fijas: cada empresa tiene tablas diferentes).
    // El usuario puede modificarlas o eliminarlas según sus necesidades reales de patio.
    const TABLAS_EJEMPLO = [
        {
            id: 'T-ZONAL-01',
            alias: 'Tabla 01 - B924 Zonal (Pico y Valle)',
            empresa: 'Consorcio Express',
            ruta: 'B924 / C924',
            patio: 'Patio 20 de Julio',
            modalidad: 'partido',
            bloques: [
                {
                    etiqueta: 'Pico Mañana',
                    e: '04:30',
                    s: '09:30',
                    alistamientoIni: 15,
                    alistamientoFin: 15,
                    patio: 'Patio 20 de Julio'
                },
                {
                    etiqueta: 'Pico Tarde',
                    e: '14:30',
                    s: '19:45',
                    alistamientoIni: 10,
                    alistamientoFin: 15,
                    patio: 'Patio 20 de Julio'
                }
            ],
            esFavorita: true,
            esEjemplo: true
        },
        {
            id: 'T-ZONAL-02',
            alias: 'Tabla 04 - K303 Zonal (Continuo Tarde)',
            empresa: 'Masivo Capital',
            ruta: 'K303 Fontibón',
            patio: 'Patio Américas',
            modalidad: 'continuo',
            bloques: [
                {
                    etiqueta: 'Turno Tarde',
                    e: '13:45',
                    s: '22:15',
                    alistamientoIni: 15,
                    alistamientoFin: 15,
                    descanso: 30,
                    patio: 'Patio Américas'
                }
            ],
            esFavorita: true,
            esEjemplo: true
        },
        {
            id: 'T-TRONCAL-01',
            alias: 'Tabla 12 - H13/B13 Troncal (Madrugada)',
            empresa: 'Somos K / TransMilenio',
            ruta: 'Troncal Caracas - Autonorte',
            patio: 'Portal Usme',
            modalidad: 'continuo',
            bloques: [
                {
                    etiqueta: 'Madrugada Troncal',
                    e: '03:45',
                    s: '12:15',
                    alistamientoIni: 20,
                    alistamientoFin: 15,
                    descanso: 30,
                    patio: 'Portal Usme'
                }
            ],
            esFavorita: true,
            esEjemplo: true
        },
        {
            id: 'T-ALIM-01',
            alias: 'Tabla 08 - Alimentador 16-1 (Pico y Valle)',
            empresa: 'ETIB S.A.S',
            ruta: '16-1 Tierra Buena',
            patio: 'Portal Américas',
            modalidad: 'partido',
            bloques: [
                {
                    etiqueta: 'Pico Mañana Alimentador',
                    e: '04:45',
                    s: '09:15',
                    alistamientoIni: 15,
                    alistamientoFin: 10,
                    patio: 'Portal Américas'
                },
                {
                    etiqueta: 'Pico Noche Alimentador',
                    e: '16:00',
                    s: '20:45',
                    alistamientoIni: 10,
                    alistamientoFin: 15,
                    patio: 'Portal Américas'
                }
            ],
            esFavorita: false,
            esEjemplo: true
        },
        {
            id: 'T-ZONAL-03',
            alias: 'Tabla 19 - C137 Suba (Continuo Mañana)',
            empresa: 'Gmóvil S.A.S',
            ruta: 'C137 Corpas',
            patio: 'Patio Suba',
            modalidad: 'continuo',
            bloques: [
                {
                    etiqueta: 'Turno Mañana',
                    e: '05:30',
                    s: '14:00',
                    alistamientoIni: 15,
                    alistamientoFin: 15,
                    descanso: 30,
                    patio: 'Patio Suba'
                }
            ],
            esFavorita: false,
            esEjemplo: true
        }
    ];

    let memoriaTablasNode = null;

    function obtenerStorage() {
        if (typeof localStorage === 'undefined') return null;
        return localStorage;
    }

    /**
     * Lee todas las tablas guardadas por el operador.
     * Si es la primera vez que se accede, siembra con las plantillas de ejemplo iniciales.
     */
    function leerTablas() {
        const ls = obtenerStorage();
        if (!ls) {
            if (!memoriaTablasNode) {
                memoriaTablasNode = JSON.parse(JSON.stringify(TABLAS_EJEMPLO));
            }
            return memoriaTablasNode;
        }
        try {
            const raw = ls.getItem(STORAGE_KEY_TABLAS);
            if (raw === null) {
                // Primera vez que se abre la aplicación: sembrar con ejemplos editables
                const iniciales = JSON.parse(JSON.stringify(TABLAS_EJEMPLO));
                ls.setItem(STORAGE_KEY_TABLAS, JSON.stringify(iniciales));
                return iniciales;
            }
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            console.error('Error al leer tablas del catálogo:', e);
            return [];
        }
    }

    /**
     * Guarda la lista completa de tablas en almacenamiento.
     */
    function guardarTablas(tablas) {
        const arr = Array.isArray(tablas) ? tablas : [];
        const ls = obtenerStorage();
        if (!ls) {
            memoriaTablasNode = arr;
            return true;
        }
        try {
            ls.setItem(STORAGE_KEY_TABLAS, JSON.stringify(arr));
            return true;
        } catch (e) {
            console.error('Error al guardar tablas en el catálogo:', e);
            return false;
        }
    }

    /**
     * Retorna todas las tablas del catálogo (100% dinámicas, editables y eliminables).
     */
    function obtenerTodasLasTablas() {
        return leerTablas();
    }

    /**
     * Retorna solo las tablas marcadas como favoritas.
     */
    function obtenerTablasFavoritas() {
        return obtenerTodasLasTablas().filter(t => t.esFavorita);
    }

    /**
     * Busca una tabla por su ID único.
     */
    function buscarTablaPorId(id) {
        if (!id) return null;
        return obtenerTodasLasTablas().find(t => t.id === id) || null;
    }

    /**
     * Crea o actualiza una tabla de servicio en el catálogo.
     * Si ya existe (mismo id), la modifica manteniendo sus variantes de horario previas si las hay.
     */
    function guardarTabla(tabla) {
        if (!tabla || !tabla.alias) return { exito: false, mensaje: 'El nombre/código de la tabla es obligatorio' };

        const todas = leerTablas();
        const id = tabla.id || ('T-USR-' + Date.now().toString(36).toUpperCase());
        const indexExistente = todas.findIndex(t => t.id === id);
        const existente = indexExistente >= 0 ? todas[indexExistente] : null;

        const actualizada = {
            ...existente,
            ...tabla,
            id,
            // Si el usuario la modificó, ya no es plantilla ejemplo fija
            esEjemplo: existente && tabla.esEjemplo !== undefined ? tabla.esEjemplo : false,
            modificadaPorUsuario: true,
            variantes: Array.isArray(tabla.variantes)
                ? tabla.variantes
                : (existente && Array.isArray(existente.variantes) ? existente.variantes : []),
            actualizadoEn: new Date().toISOString()
        };

        if (indexExistente >= 0) {
            todas[indexExistente] = actualizada;
        } else {
            todas.push(actualizada);
        }

        guardarTablas(todas);
        return { exito: true, tabla: actualizada };
    }

    /**
     * Elimina permanentemente una tabla del catálogo (incluso si era una de las de ejemplo).
     * Cada operador o empresa tiene tablas distintas, por lo que el usuario tiene control total.
     */
    function eliminarTabla(id) {
        if (!id) return false;
        const todas = leerTablas();
        const filtradas = todas.filter(t => t.id !== id);
        return guardarTablas(filtradas);
    }

    /**
     * Restablece las tablas de ejemplo iniciales (en caso de que el usuario desee restaurarlas).
     */
    function restablecerEjemplos() {
        const copia = JSON.parse(JSON.stringify(TABLAS_EJEMPLO));
        guardarTablas(copia);
        return copia;
    }

    /**
     * Alterna el estado de favorita de una tabla.
     */
    function toggleFavorita(id) {
        const t = buscarTablaPorId(id);
        if (!t) return false;
        t.esFavorita = !t.esFavorita;
        return guardarTabla(t).exito;
    }

    /**
     * Retroalimenta el catálogo de tablas analizando los turnos registrados por el operador.
     * Si la tabla ya existe, agrega o actualiza las diferentes variantes de horario observadas
     * (por ejemplo, cuando la misma tabla tiene horarios distintos en días consecutivos).
     * Si la tabla no existe en el catálogo, la crea automáticamente como tabla personalizada.
     * 
     * @param {Object} turnosMap - Diccionario { 'YYYY-MM-DD': turnoObj }
     * @param {Object} opciones - { empresaDefecto: 'Consorcio Express S.A.S.' }
     * @returns {Object} { tablasProcesadas, variantesRegistradas, tablasNuevas }
     */
    function retroalimentarDesdeTurnos(turnosMap, opciones = {}) {
        if (!turnosMap || typeof turnosMap !== 'object') {
            return { tablasProcesadas: 0, variantesRegistradas: 0, tablasNuevas: 0 };
        }

        const todas = obtenerTodasLasTablas();
        const mapaTablas = new Map();
        todas.forEach(t => {
            const copia = JSON.parse(JSON.stringify(t));
            if (!Array.isArray(copia.variantes)) copia.variantes = [];
            mapaTablas.set(copia.id, copia);
        });

        let variantesRegistradas = 0;
        let tablasNuevas = 0;

        const fechasOrdenadas = Object.keys(turnosMap).sort();

        fechasOrdenadas.forEach(fecha => {
            const turno = turnosMap[fecha];
            if (!turno || turno.tipo !== 'turno' || !Array.isArray(turno.bloques) || turno.bloques.length === 0) {
                return;
            }

            // Buscar tabla existente por ID, alias, número o notas
            let tablaTarget = null;
            if (turno.tablaId && mapaTablas.has(turno.tablaId)) {
                tablaTarget = mapaTablas.get(turno.tablaId);
            } else if (turno.tablaId) {
                const busq = String(turno.tablaId).toLowerCase().trim();
                for (const [, t] of mapaTablas) {
                    const tId = t.id.toLowerCase();
                    const tAlias = t.alias.toLowerCase();
                    const numBusq = busq.replace(/^0+/, '');
                    if (tAlias === busq || tId === busq ||
                        tAlias.includes(busq) || tId.includes(busq) ||
                        (numBusq && (tAlias.includes(`tabla ${numBusq}`) || tAlias.includes(`tabla 0${numBusq}`) || tId.endsWith(`-${busq}`)))) {
                        tablaTarget = t;
                        break;
                    }
                }
            }

            // Si aún no se encuentra, buscar en las notas del turno (ej: 'Tabla 01 B924')
            if (!tablaTarget && turno.notas) {
                const notasLower = turno.notas.toLowerCase();
                for (const [, t] of mapaTablas) {
                    if (notasLower.includes(t.alias.toLowerCase()) || notasLower.includes(t.id.toLowerCase())) {
                        tablaTarget = t;
                        break;
                    }
                }
            }

            // Si no se encontró tabla y hay un identificador o alias en el turno, crearla
            if (!tablaTarget && turno.tablaId) {
                const idNueva = 'T-ROL-' + String(turno.tablaId).replace(/[^a-zA-Z0-9]/g, '-').toUpperCase();
                tablaTarget = {
                    id: idNueva,
                    alias: String(turno.tablaId).startsWith('Tabla') ? turno.tablaId : `Tabla ${turno.tablaId}`,
                    empresa: opciones.empresaDefecto || 'Consorcio Express S.A.S.',
                    ruta: turno.codigoBus ? `Móvil ${turno.codigoBus}` : 'Ruta Programada',
                    patio: (turno.bloques[0] && turno.bloques[0].patio) || 'Patio Operativo',
                    modalidad: turno.modalidad || (turno.bloques.length > 1 ? 'partido' : 'continuo'),
                    bloques: JSON.parse(JSON.stringify(turno.bloques)),
                    variantes: [],
                    esFavorita: false,
                    esBase: false,
                    creadaDesdeRol: true
                };
                mapaTablas.set(idNueva, tablaTarget);
                tablasNuevas++;
            }

            if (!tablaTarget) return;

            // Formatear resumen de horario
            const resumenHorario = turno.bloques.map((b, i) => `B${i + 1}: ${b.e}-${b.s}`).join(' / ');
            const diasSemana = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
            const mesesAbrev = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
            const [y, m, d] = fecha.split('-').map(Number);
            const fechaObj = new Date(y, m - 1, d);
            const diaNom = diasSemana[fechaObj.getDay()];
            const etiquetaFecha = `${diaNom} ${d} ${mesesAbrev[m - 1]}`;

            // Calcular horas de la variante
            let minTotales = 0;
            turno.bloques.forEach(b => {
                const [eH, eM] = (b.e || '00:00').split(':').map(Number);
                const [sH, sM] = (b.s || '00:00').split(':').map(Number);
                let dur = (sH * 60 + sM) - (eH * 60 + eM);
                if (dur < 0) dur += 1440;
                dur += (Number(b.alistamientoIni) || 0) + (Number(b.alistamientoFin) || 0);
                minTotales += dur;
            });
            const horasTotalesStr = (minTotales / 60).toFixed(2) + 'h';

            // Comparar si ya existe una variante con EXACTAMENTE los mismos bloques de horarios
            const yaExiste = tablaTarget.variantes.find(v => {
                if (v.bloques.length !== turno.bloques.length) return false;
                return v.bloques.every((b, idx) => b.e === turno.bloques[idx].e && b.s === turno.bloques[idx].s);
            });

            if (yaExiste) {
                if (!yaExiste.fechasObservadas) yaExiste.fechasObservadas = [];
                if (!yaExiste.fechasObservadas.includes(fecha)) {
                    yaExiste.fechasObservadas.push(fecha);
                }
                yaExiste.fechaReciente = fecha;
                yaExiste.etiquetaFecha = etiquetaFecha;
                if (turno.codigoBus) yaExiste.bus = turno.codigoBus;
            } else {
                const idVar = 'VAR-' + (tablaTarget.variantes.length + 1) + '-' + fecha.replace(/-/g, '');
                tablaTarget.variantes.push({
                    id: idVar,
                    etiqueta: `${etiquetaFecha}: ${resumenHorario} (${horasTotalesStr})`,
                    etiquetaFecha,
                    diaSemana: diaNom,
                    fechaReciente: fecha,
                    fechasObservadas: [fecha],
                    resumenHorario,
                    horasTotalesStr,
                    modalidad: turno.modalidad || (turno.bloques.length > 1 ? 'partido' : 'continuo'),
                    bloques: JSON.parse(JSON.stringify(turno.bloques)),
                    bus: turno.codigoBus || '',
                    notas: turno.notas || 'Variante de programación registrada'
                });
                variantesRegistradas++;
            }

            // Actualizar bloques del catálogo con los más recientes observados
            tablaTarget.bloques = JSON.parse(JSON.stringify(turno.bloques));
            tablaTarget.modalidad = turno.modalidad || (turno.bloques.length > 1 ? 'partido' : 'continuo');
            tablaTarget.ultimaFechaObservada = fecha;
            if (turno.codigoBus) tablaTarget.ultimoBus = turno.codigoBus;
        });

        // Guardar todas las tablas actualizadas en el catálogo dinámico
        guardarTablas(Array.from(mapaTablas.values()));

        return {
            tablasProcesadas: mapaTablas.size,
            variantesRegistradas,
            tablasNuevas
        };
    }

    /**
     * Retroalimenta el catálogo a partir de un turno individual recién guardado.
     */
    function retroalimentarDesdeTurnoIndividual(turno, opciones = {}) {
        if (!turno || !turno.fecha) return null;
        const turnosMap = { [turno.fecha]: turno };
        return retroalimentarDesdeTurnos(turnosMap, opciones);
    }

    /**
     * Retorna estadísticas del catálogo para visualización en banner.
     */
    function obtenerEstadisticasCatalogo() {
        const todas = obtenerTodasLasTablas();
        let totalVariantes = 0;
        todas.forEach(t => {
            if (Array.isArray(t.variantes)) {
                totalVariantes += t.variantes.length;
            }
        });
        return {
            totalTablas: todas.length,
            totalVariantes,
            favoritas: todas.filter(t => t.esFavorita).length
        };
    }

    return {
        TABLAS_EJEMPLO,
        TABLAS_BASE: TABLAS_EJEMPLO, // Alias de retrocompatibilidad
        obtenerTodasLasTablas,
        obtenerTablasFavoritas,
        buscarTablaPorId,
        guardarTabla,
        eliminarTabla,
        toggleFavorita,
        restablecerEjemplos,
        retroalimentarDesdeTurnos,
        retroalimentarDesdeTurnoIndividual,
        obtenerEstadisticasCatalogo
    };
}));
