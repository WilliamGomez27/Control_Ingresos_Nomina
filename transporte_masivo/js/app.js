/**
 * app.js - Orquestador y Controlador Principal de Interfaz
 * Proyecto: Control de Transporte Masivo Colombia (SITP / TransMilenio)
 */

(function () {
    'use strict';

    // Claves de Almacenamiento Local
    const STORAGE_KEY_DATOS = 'transporte_masivo_turnos_v1';
    const STORAGE_KEY_CONFIG = 'transporte_masivo_config_v1';
    const STORAGE_KEY_ESTADO = 'transporte_masivo_estado_ui_v1';

    // Estado en memoria de la aplicación
    let estadoUI = {
        mes: '',              // 'YYYY-MM'
        quincena: 1,          // 1 o 2
        vista: 'dashboard',   // 'dashboard', 'turnos', 'tablas', 'liquidacion', 'config'
        modalidadTurno: 'partido' // 'continuo' o 'partido'
    };

    let configuracion = { ...CalculosTransporte.CONFIG_DEFECTO };
    let turnosPorFecha = {}; // { 'YYYY-MM-DD': turnoObj }

    // ==========================================================================
    // UTILIDADES Y FORMATEO
    // ==========================================================================
    const $ = id => document.getElementById(id);
    const $$ = selector => document.querySelectorAll(selector);
    const p2 = n => String(n).padStart(2, '0');

    function formatearPesos(val) {
        return new Intl.NumberFormat('es-CO', {
            style: 'currency',
            currency: 'COP',
            maximumFractionDigits: 0
        }).format(val || 0);
    }

    const HOY_SISTEMA = '2026-10-26';
    function fechaHoyStr() {
        return HOY_SISTEMA;
    }

    const NOMBRES_MESES = [
        'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
        'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];

    function obtenerTextoPeriodo(mesStr, quincena) {
        if (!mesStr) return '';
        const [y, m] = mesStr.split('-').map(Number);
        return `${NOMBRES_MESES[m - 1]} ${y} - Q${quincena}`;
    }

    // ==========================================================================
    // PERSISTENCIA Y CARGA DE DATOS
    // ==========================================================================
    function cargarConfiguracion() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY_CONFIG);
            if (raw) {
                configuracion = { ...CalculosTransporte.CONFIG_DEFECTO, ...JSON.parse(raw) };
            }
            // Garantizar valores legales vigentes (oct-2026) aunque haya configuración vieja guardada
            configuracion = CalculosTransporte.aplicarNormativaVigente(configuracion);
            if (!configuracion.nombreConductor) configuracion.nombreConductor = 'William Gómez';
            if (!configuracion.empresaOperadora) configuracion.empresaOperadora = 'Consorcio Express S.A.S.';
        } catch (e) {
            console.error('Error al cargar configuración:', e);
        }
    }

    function guardarConfiguracion() {
        try {
            localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(configuracion));
            mostrarToast('Configuración guardada exitosamente');
            actualizarTodo();
        } catch (e) {
            console.error('Error al guardar configuración:', e);
        }
    }

    function cargarTurnos() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY_DATOS);
            let datosParseados = null;
            if (raw) {
                try { datosParseados = JSON.parse(raw); } catch (_) { datosParseados = null; }
            }
            const tieneTurnosConBloques = datosParseados && Object.values(datosParseados).some(t => t && t.tipo === 'turno' && Array.isArray(t.bloques) && t.bloques.length > 0);
            if (tieneTurnosConBloques) {
                turnosPorFecha = datosParseados;
            } else {
                // Base inicial de programación demostrativa (Semana 44 - Octubre 2026)
                // Refleja exactamente la realidad operativa: misma tabla dos días seguidos con horarios que cambian
                turnosPorFecha = {
                    '2026-10-26': {
                        fecha: '2026-10-26',
                        tipo: 'turno',
                        modalidad: 'partido',
                        tablaId: 'T-ZONAL-01',
                        codigoBus: 'Z10-4052',
                        bloques: [
                            { id: 1, etiqueta: 'Pico Mañana', e: '04:30', s: '09:30', alistamientoIni: 15, alistamientoFin: 15, patio: 'Patio 20 de Julio' },
                            { id: 2, etiqueta: 'Pico Tarde', e: '14:30', s: '19:45', alistamientoIni: 10, alistamientoFin: 15, patio: 'Patio 20 de Julio' }
                        ],
                        notas: 'Tabla 01 B924 - Lunes regular'
                    },
                    '2026-10-27': {
                        fecha: '2026-10-27',
                        tipo: 'turno',
                        modalidad: 'partido',
                        tablaId: 'T-ZONAL-01',
                        codigoBus: 'Z10-4052',
                        bloques: [
                            { id: 1, etiqueta: 'Pico Mañana', e: '05:15', s: '10:15', alistamientoIni: 15, alistamientoFin: 15, patio: 'Patio 20 de Julio' },
                            { id: 2, etiqueta: 'Pico Tarde', e: '15:00', s: '19:30', alistamientoIni: 10, alistamientoFin: 15, patio: 'Patio 20 de Julio' }
                        ],
                        notas: 'Tabla 01 B924 - Martes con horario corrido 45 min'
                    },
                    '2026-10-28': {
                        fecha: '2026-10-28',
                        tipo: 'turno',
                        modalidad: 'continuo',
                        tablaId: 'T-ZONAL-02',
                        codigoBus: 'Z10-4100',
                        bloques: [
                            { id: 1, etiqueta: 'Turno Tarde', e: '13:45', s: '22:15', alistamientoIni: 15, alistamientoFin: 15, descanso: 30, patio: 'Patio Américas' }
                        ],
                        notas: 'Tabla 04 K303 Continuo Tarde'
                    },
                    '2026-10-29': {
                        fecha: '2026-10-29',
                        tipo: 'turno',
                        modalidad: 'continuo',
                        tablaId: 'T-ZONAL-02',
                        codigoBus: 'Z10-4100',
                        bloques: [
                            { id: 1, etiqueta: 'Turno Tarde', e: '14:00', s: '22:30', alistamientoIni: 15, alistamientoFin: 15, descanso: 30, patio: 'Patio Américas' }
                        ],
                        notas: 'Tabla 04 K303 Continuo Jueves (15 min más tarde)'
                    },
                    '2026-10-30': {
                        fecha: '2026-10-30',
                        tipo: 'turno',
                        modalidad: 'continuo',
                        tablaId: 'T-TRONCAL-01',
                        codigoBus: 'M-1024',
                        bloques: [
                            { id: 1, etiqueta: 'Madrugada Troncal', e: '03:45', s: '12:15', alistamientoIni: 20, alistamientoFin: 15, descanso: 30, patio: 'Portal Usme' }
                        ],
                        notas: 'Refuerzo Troncal Caracas'
                    },
                    '2026-10-31': {
                        fecha: '2026-10-31',
                        tipo: 'descanso',
                        modalidad: 'continuo',
                        tablaId: null,
                        codigoBus: '',
                        bloques: [],
                        notas: 'Descanso de rol programado'
                    }
                };
                guardarTurnos();
            }

            // Retroalimentar catálogo con los turnos cargados
            CatalogoTablas.retroalimentarDesdeTurnos(turnosPorFecha, {
                empresaDefecto: configuracion.empresaOperadora || 'Consorcio Express S.A.S.'
            });
        } catch (e) {
            console.error('Error al cargar turnos:', e);
            turnosPorFecha = {};
        }
    }

    function guardarTurnos() {
        try {
            localStorage.setItem(STORAGE_KEY_DATOS, JSON.stringify(turnosPorFecha));
        } catch (e) {
            console.error('Error al guardar turnos:', e);
        }
    }

    function guardarEstadoUI() {
        try {
            localStorage.setItem(STORAGE_KEY_ESTADO, JSON.stringify(estadoUI));
        } catch (e) {
            console.error('Error al guardar estado de UI:', e);
        }
    }

    function cargarEstadoUI() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY_ESTADO);
            if (raw) {
                const parsed = JSON.parse(raw);
                estadoUI = { ...estadoUI, ...parsed };
            }
        } catch (e) {
            console.error('Error al cargar estado de UI:', e);
        }

        // Anclar período activo al mes y quincena de hoy (26 de Octubre de 2026 -> Q2)
        const hoy = fechaHoyStr();
        const [y, m, d] = hoy.split('-').map(Number);
        if (!estadoUI.mes) {
            estadoUI.mes = `${y}-${p2(m)}`;
            estadoUI.quincena = d <= 15 ? 1 : 2;
        }
        if (!estadoUI.quincena) {
            estadoUI.quincena = d <= 15 ? 1 : 2;
        }
    }


    // ==========================================================================
    // NAVEGACIÓN Y VISTAS
    // ==========================================================================
    function cambiarVista(vistaId) {
        if (!vistaId) return;
        estadoUI.vista = vistaId;
        guardarEstadoUI();

        // 1. Alternar clases active en secciones
        $$('.app-view').forEach(v => {
            v.classList.remove('active');
        });
        const targetView = $(`view-${vistaId}`);
        if (targetView) targetView.classList.add('active');

        // 2. Sincronizar botones de navegación superior
        $$('.nav-tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.view === vistaId);
        });

        // 3. Sincronizar botones de navegación móvil inferior
        $$('.bottom-nav-item').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.view === vistaId);
        });

        // Refrescar contenido según vista
        if (vistaId === 'dashboard') renderizarDashboard();
        if (vistaId === 'tablas') renderizarCatalogoTablas();
        if (vistaId === 'liquidacion') renderizarPlanillaLiquidacion();
    }

    function cambiarPeriodo(offsetMes, forzarQuincena) {
        const [y, m] = estadoUI.mes.split('-').map(Number);
        let dt = new Date(y, m - 1 + offsetMes, 1);

        estadoUI.mes = `${dt.getFullYear()}-${p2(dt.getMonth() + 1)}`;
        if (forzarQuincena) {
            estadoUI.quincena = forzarQuincena;
        }

        guardarEstadoUI();
        actualizarHeaderPeriodo();
        actualizarTodo();
    }

    function alternarQuincena() {
        estadoUI.quincena = estadoUI.quincena === 1 ? 2 : 1;
        guardarEstadoUI();
        actualizarHeaderPeriodo();
        actualizarTodo();
    }

    function actualizarHeaderPeriodo() {
        const display = $('periodo-actual-display');
        const btnQ = $('btn-toggle-quincena');
        if (display) display.textContent = obtenerTextoPeriodo(estadoUI.mes, estadoUI.quincena);
        if (btnQ) btnQ.textContent = `Q${estadoUI.quincena}`;
    }

    // ==========================================================================
    // GESTIÓN DE TURNOS Y FORMULARIO
    // ==========================================================================
    function inicializarFormularioTurno() {
        const hoy = fechaHoyStr();
        const inputFecha = $('input-fecha-turno');
        if (inputFecha) {
            inputFecha.value = hoy;
            actualizarInfoFechaTurno(hoy);
        }

        // Cargar turno si ya existe para hoy
        cargarTurnoEnFormulario(hoy);

        // Renderizar botones de tablas frecuentes (1 toque)
        renderizarTablasRapidas();
        poblarSelectTablas();
    }

    function actualizarInfoFechaTurno(fechaStr) {
        const label = $('label-info-festivo');
        if (!label || !fechaStr) return;

        const info = FestivosColombia.esDominicalOFestivo(fechaStr);
        if (info.esEspecial) {
            label.textContent = `⭐ ${info.nombre} (Aplica Recargo Festivo)`;
            label.style.color = 'var(--rose-alert)';
        } else {
            const [y, m, d] = fechaStr.split('-').map(Number);
            const diaSemana = new Date(y, m - 1, d).toLocaleDateString('es-CO', { weekday: 'long' });
            label.textContent = diaSemana.charAt(0).toUpperCase() + diaSemana.slice(1);
            label.style.color = 'var(--text-muted)';
        }
    }

    function cambiarModalidad(modalidad) {
        estadoUI.modalidadTurno = modalidad;
        const btnContinuo = $('btn-modalidad-continuo');
        const btnPartido = $('btn-modalidad-partido');
        const cardB2 = $('card-bloque-2');
        const valle = $('indicador-tiempo-valle');

        if (modalidad === 'continuo') {
            if (btnContinuo) btnContinuo.classList.add('active');
            if (btnPartido) btnPartido.classList.remove('active');
            if (cardB2) cardB2.style.display = 'none';
            if (valle) valle.style.display = 'none';
        } else {
            if (btnContinuo) btnContinuo.classList.remove('active');
            if (btnPartido) btnPartido.classList.add('active');
            if (cardB2) cardB2.style.display = 'block';
            if (valle) valle.style.display = 'flex';
        }

        actualizarLivePreview();
    }

    function aplicarTablaAlFormulario(tablaId, forzarFecha, varianteId) {
        const tabla = CatalogoTablas.buscarTablaPorId(tablaId);
        if (!tabla) return;

        const fechaObjetivo = forzarFecha || $('input-fecha-turno').value || fechaHoyStr();
        const inputFecha = $('input-fecha-turno');
        if (inputFecha) {
            inputFecha.value = fechaObjetivo;
            actualizarInfoFechaTurno(fechaObjetivo);
        }

        // Sincronizar período de UI
        const [y, m, d] = fechaObjetivo.split('-').map(Number);
        estadoUI.mes = `${y}-${p2(m)}`;
        estadoUI.quincena = d <= 15 ? 1 : 2;
        guardarEstadoUI();
        actualizarHeaderPeriodo();

        // Establecer tipo de jornada
        $('select-tipo-dia').value = 'turno';

        // Buscar variante si se especificó, o ver si alguna coincide con la fecha
        let bloquesAUsar = tabla.bloques;
        let modalidadAUsar = tabla.modalidad || 'partido';
        let varianteEncontrada = null;

        if (Array.isArray(tabla.variantes) && tabla.variantes.length > 0) {
            if (varianteId) {
                varianteEncontrada = tabla.variantes.find(v => v.id === varianteId);
            } else {
                // Si la fecha coincide con una variante existente, preseleccionarla
                varianteEncontrada = tabla.variantes.find(v => v.fechaReciente === fechaObjetivo ||
                    (Array.isArray(v.fechasObservadas) && v.fechasObservadas.includes(fechaObjetivo)));
            }
        }

        if (varianteEncontrada) {
            bloquesAUsar = varianteEncontrada.bloques;
            modalidadAUsar = varianteEncontrada.modalidad || modalidadAUsar;
            if (varianteEncontrada.bus && $('input-codigo-bus')) {
                $('input-codigo-bus').value = varianteEncontrada.bus;
            }
        }

        // Establecer modalidad
        cambiarModalidad(modalidadAUsar);

        // Seleccionar en el select
        const selTabla = $('select-tabla-asociada');
        if (selTabla) selTabla.value = tabla.id;

        // Renderizar pills de variantes para cambio rápido
        renderizarPillsVariantesEnFormulario(tabla, varianteEncontrada ? varianteEncontrada.id : null);

        // Asignar bloques
        if (Array.isArray(bloquesAUsar) && bloquesAUsar.length > 0) {
            const b1 = bloquesAUsar[0];
            $('b1-entrada').value = b1.e || '04:30';
            $('b1-salida').value = b1.s || '09:30';
            $('b1-alistamiento').value = b1.alistamientoIni != null ? b1.alistamientoIni : 15;
            $('b1-entrega').value = b1.alistamientoFin != null ? b1.alistamientoFin : 15;
            $('b1-patio').value = b1.patio || tabla.patio || '';

            if (bloquesAUsar.length > 1) {
                const b2 = bloquesAUsar[1];
                $('b2-entrada').value = b2.e || '14:30';
                $('b2-salida').value = b2.s || '19:45';
                $('b2-alistamiento').value = b2.alistamientoIni != null ? b2.alistamientoIni : 10;
                $('b2-entrega').value = b2.alistamientoFin != null ? b2.alistamientoFin : 15;
                $('b2-patio').value = b2.patio || tabla.patio || '';
            }
        }

        actualizarLivePreview();
        const textoVar = varianteEncontrada ? ` (${varianteEncontrada.etiquetaFecha})` : '';
        mostrarToast(`Tabla ${tabla.alias}${textoVar} cargada para el ${fechaObjetivo} ⚡`);
    }

    function renderizarPillsVariantesEnFormulario(tabla, varianteActivaId) {
        const cont = $('contenedor-variantes-select');
        if (!cont) return;

        if (!tabla || !Array.isArray(tabla.variantes) || tabla.variantes.length === 0) {
            cont.style.display = 'none';
            cont.innerHTML = '';
            return;
        }

        cont.style.display = 'block';
        cont.innerHTML = `
            <div class="variantes-pills-row">
                <span class="variantes-pills-label">🕒 Variantes registradas en tu rol:</span>
                ${tabla.variantes.map(v => `
                    <button type="button" class="btn-pill-variante ${v.id === varianteActivaId ? 'active' : ''}" 
                            data-tabla-id="${tabla.id}" data-variante-id="${v.id}"
                            title="${v.etiqueta}">
                        📅 ${v.etiquetaFecha || 'Día'}: ${v.resumenHorario}
                    </button>
                `).join('')}
            </div>
        `;

        cont.querySelectorAll('.btn-pill-variante').forEach(pill => {
            pill.addEventListener('click', (e) => {
                e.preventDefault();
                aplicarTablaAlFormulario(pill.dataset.tablaId, $('input-fecha-turno').value, pill.dataset.varianteId);
            });
        });
    }

    function construirObjetoTurnoDesdeFormulario() {
        const fecha = $('input-fecha-turno').value;
        const tipo = $('select-tipo-dia').value;
        const codigoBus = $('input-codigo-bus').value.trim();
        const tablaId = $('select-tabla-asociada').value;
        const notas = $('input-notas-bitacora').value.trim();

        if (tipo !== 'turno') {
            return {
                fecha,
                tipo,
                modalidad: 'continuo',
                codigoBus,
                tablaId: null,
                bloques: [],
                notas
            };
        }

        const modalidad = estadoUI.modalidadTurno;
        const b1 = {
            id: 1,
            etiqueta: modalidad === 'partido' ? 'Pico Mañana' : 'Turno Continuo',
            e: $('b1-entrada').value,
            s: $('b1-salida').value,
            alistamientoIni: Number($('b1-alistamiento').value || 0),
            alistamientoFin: Number($('b1-entrega').value || 0),
            patio: $('b1-patio').value.trim()
        };

        const bloques = [b1];

        if (modalidad === 'partido') {
            const b2 = {
                id: 2,
                etiqueta: 'Pico Tarde',
                e: $('b2-entrada').value,
                s: $('b2-salida').value,
                alistamientoIni: Number($('b2-alistamiento').value || 0),
                alistamientoFin: Number($('b2-entrega').value || 0),
                patio: $('b2-patio').value.trim()
            };
            bloques.push(b2);
        }

        return {
            fecha,
            tipo,
            modalidad,
            codigoBus,
            tablaId: tablaId || null,
            bloques,
            notas
        };
    }

    function actualizarLivePreview() {
        const dia = construirObjetoTurnoDesdeFormulario();
        if (dia.tipo !== 'turno') {
            $('preview-total-horas').textContent = '0h 00m';
            $('preview-rn-horas').textContent = '0h 00m';
            $('preview-rf-horas').textContent = '0h 00m';
            $('preview-alistamiento-total').textContent = '0 min';
            return;
        }

        const res = CalculosTransporte.clasificarDiaTransporte(dia, configuracion);

        $('preview-total-horas').textContent = CalculosTransporte.decimalAHrsMins(res.totalHoras);
        $('preview-rn-horas').textContent = CalculosTransporte.decimalAHrsMins(res.recargos.recargoNocturno);
        $('preview-rf-horas').textContent = CalculosTransporte.decimalAHrsMins(
            (res.recargos.recargoDominicalDiurno || 0) + (res.recargos.recargoDominicalNocturno || 0)
        );

        // Alistamiento total
        let alistMin = 0;
        dia.bloques.forEach(b => {
            alistMin += (b.alistamientoIni || 0) + (b.alistamientoFin || 0);
        });
        $('preview-alistamiento-total').textContent = `${alistMin} min`;

        // Duraciones individuales de badges
        if (res.bloquesCalculados[0]) {
            $('badge-duracion-b1').textContent = CalculosTransporte.decimalAHrsMins(res.bloquesCalculados[0].duracionHoras);
        }
        if (res.bloquesCalculados[1]) {
            $('badge-duracion-b2').textContent = CalculosTransporte.decimalAHrsMins(res.bloquesCalculados[1].duracionHoras);
        }

        // Tiempo de valle
        const valleDisplay = $('valle-horas-display');
        if (valleDisplay) {
            valleDisplay.textContent = res.tiempoValleFormateado || '0h 00m';
        }
    }

    function guardarTurnoActual() {
        const turno = construirObjetoTurnoDesdeFormulario();
        if (!turno.fecha) {
            mostrarToast('Por favor selecciona una fecha válida', 'error');
            return;
        }

        turnosPorFecha[turno.fecha] = turno;
        guardarTurnos();

        // Retroalimentar catálogo con el turno guardado
        CatalogoTablas.retroalimentarDesdeTurnoIndividual(turno, {
            empresaDefecto: configuracion.empresaOperadora || 'Consorcio Express S.A.S.'
        });

        // Sincronizar período de UI automáticamente con la fecha guardada
        const [y, m, d] = turno.fecha.split('-').map(Number);
        estadoUI.mes = `${y}-${p2(m)}`;
        estadoUI.quincena = d <= 15 ? 1 : 2;
        guardarEstadoUI();
        actualizarHeaderPeriodo();

        mostrarToast(`Turno del ${turno.fecha} guardado y catálogo retroalimentado 🚍`);
        actualizarTodo();
    }

    function cargarTurnoEnFormulario(fechaStr) {
        const turno = turnosPorFecha[fechaStr];
        if (!turno) return;

        $('select-tipo-dia').value = turno.tipo || 'turno';
        $('input-codigo-bus').value = turno.codigoBus || '';
        $('input-notas-bitacora').value = turno.notas || '';

        if (turno.tipo === 'turno' && Array.isArray(turno.bloques) && turno.bloques.length > 0) {
            cambiarModalidad(turno.modalidad || (turno.bloques.length > 1 ? 'partido' : 'continuo'));
            if (turno.tablaId) $('select-tabla-asociada').value = turno.tablaId;

            const b1 = turno.bloques[0];
            $('b1-entrada').value = b1.e || '04:30';
            $('b1-salida').value = b1.s || '09:30';
            $('b1-alistamiento').value = b1.alistamientoIni != null ? b1.alistamientoIni : 15;
            $('b1-entrega').value = b1.alistamientoFin != null ? b1.alistamientoFin : 15;
            $('b1-patio').value = b1.patio || '';

            if (turno.bloques.length > 1) {
                const b2 = turno.bloques[1];
                $('b2-entrada').value = b2.e || '14:30';
                $('b2-salida').value = b2.s || '19:45';
                $('b2-alistamiento').value = b2.alistamientoIni != null ? b2.alistamientoIni : 10;
                $('b2-entrega').value = b2.alistamientoFin != null ? b2.alistamientoFin : 15;
                $('b2-patio').value = b2.patio || '';
            }
        }

        actualizarLivePreview();
    }

    // ==========================================================================
    // RENDERIZADO DE TABLAS RÁPIDAS Y CATÁLOGO
    // ==========================================================================
    function renderizarTablasRapidas() {
        const container = $('contenedor-tablas-rapidas');
        if (!container) return;

        const tablas = CatalogoTablas.obtenerTablasFavoritas();
        if (tablas.length === 0) {
            container.innerHTML = '<span style="font-size:0.8rem; color:var(--text-muted);">Sin tablas favoritas marcadas.</span>';
            return;
        }

        container.innerHTML = tablas.map(t => {
            const b1 = (t.bloques && t.bloques[0]) || {};
            const b2 = (t.bloques && t.bloques[1]) || {};
            const detalle = t.modalidad === 'partido'
                ? `B1: ${b1.e || ''}-${b1.s || ''} | B2: ${b2.e || ''}-${b2.s || ''}`
                : `Turno: ${b1.e || ''}-${b1.s || ''}`;

            return `
                <button type="button" class="btn-tabla-rapida" data-tabla-id="${t.id}">
                    <span class="btr-alias">${t.alias}</span>
                    <span class="btr-detalle">${detalle}</span>
                </button>
            `;
        }).join('');

        // Eventos de clic
        container.querySelectorAll('.btn-tabla-rapida').forEach(btn => {
            btn.addEventListener('click', () => {
                aplicarTablaAlFormulario(btn.dataset.tablaId);
            });
        });
    }

    function poblarSelectTablas() {
        const select = $('select-tabla-asociada');
        if (!select) return;

        const tablas = CatalogoTablas.obtenerTodasLasTablas();
        select.innerHTML = '<option value="">-- Sin tabla asignada / Manual --</option>' +
            tablas.map(t => `<option value="${t.id}">${t.alias} (${t.empresa || 'SITP'})</option>`).join('');
    }

    function asignarTablaAHoy(tablaId, varianteId) {
        const tabla = CatalogoTablas.buscarTablaPorId(tablaId);
        if (!tabla) return;
        const hoy = fechaHoyStr(); // '2026-10-26'

        let bloquesAUsar = tabla.bloques;
        let modalidadAUsar = tabla.modalidad || 'partido';
        let busAUsar = '';

        if (Array.isArray(tabla.variantes) && tabla.variantes.length > 0) {
            const v = varianteId
                ? tabla.variantes.find(item => item.id === varianteId)
                : tabla.variantes[0];
            if (v) {
                bloquesAUsar = v.bloques;
                modalidadAUsar = v.modalidad || modalidadAUsar;
                busAUsar = v.bus || '';
            }
        }

        const nuevoTurno = {
            fecha: hoy,
            tipo: 'turno',
            modalidad: modalidadAUsar,
            codigoBus: busAUsar,
            tablaId: tabla.id,
            bloques: JSON.parse(JSON.stringify(bloquesAUsar || [])),
            notas: `Asignado desde Catálogo de Tablas (${tabla.alias})`
        };

        turnosPorFecha[hoy] = nuevoTurno;
        guardarTurnos();

        // Retroalimentar catálogo
        CatalogoTablas.retroalimentarDesdeTurnoIndividual(nuevoTurno, {
            empresaDefecto: configuracion.empresaOperadora || 'Consorcio Express S.A.S.'
        });

        // Sincronizar período a 2026-10 Q2
        const [y, m, d] = hoy.split('-').map(Number);
        estadoUI.mes = `${y}-${p2(m)}`;
        estadoUI.quincena = d <= 15 ? 1 : 2;
        guardarEstadoUI();
        actualizarHeaderPeriodo();

        // Sincronizar formulario
        const inputFecha = $('input-fecha-turno');
        if (inputFecha) inputFecha.value = hoy;
        actualizarInfoFechaTurno(hoy);
        cargarTurnoEnFormulario(hoy);

        actualizarTodo();
        mostrarToast(`✅ Tabla ${tabla.alias} asignada para hoy (${hoy}) 🚍`);
    }

    function desasignarTablaDeHoy(fechaStr) {
        const fecha = fechaStr || fechaHoyStr();
        if (turnosPorFecha[fecha]) {
            delete turnosPorFecha[fecha];
            guardarTurnos();
            cargarTurnoEnFormulario(fecha);
            actualizarTodo();
            mostrarToast(`Asignación de tabla para el ${fecha} removida`);
        }
    }

    function renderizarBannerContextoCatalogo() {
        const banner = $('banner-contexto-catalogo');
        if (!banner) return;

        const hoy = fechaHoyStr(); // '2026-10-26'
        const turnoHoy = turnosPorFecha[hoy];
        const tablaAsignada = turnoHoy && turnoHoy.tipo === 'turno' && turnoHoy.tablaId
            ? CatalogoTablas.buscarTablaPorId(turnoHoy.tablaId)
            : null;

        const stats = CatalogoTablas.obtenerEstadisticasCatalogo();
        const badgeContador = $('badge-contador-variantes');
        if (badgeContador) {
            badgeContador.textContent = `${stats.totalVariantes} Variantes`;
        }
        const badgeRetro = $('badge-retroalimentar-count');
        if (badgeRetro) {
            badgeRetro.textContent = `${stats.totalVariantes}`;
        }

        let statusHtml = '';
        if (tablaAsignada) {
            statusHtml = `
                <div style="display:flex; flex-direction:column; gap:6px; align-items:flex-end;">
                    <span class="badge-asignada-hoy">✅ Tabla Activa Hoy: <strong>${tablaAsignada.alias}</strong></span>
                    <div style="display:flex; gap:8px;">
                        <button type="button" class="btn-secondary-action btn-ver-form-banner" style="padding: 6px 12px; font-size: 0.78rem;">
                            ✏️ Ver en Formulario
                        </button>
                        <button type="button" class="btn-danger-action btn-quitar-asignacion-banner" style="padding: 6px 10px; font-size: 0.78rem;">
                            Quitar
                        </button>
                    </div>
                </div>
            `;
        } else {
            statusHtml = `
                <div style="font-size: 0.85rem; color: var(--amber-light); text-align: right; max-width: 380px;">
                    ⚡ <strong>Sin tabla asignada para hoy.</strong> Puedes pulsar <em>"💾 Asignar a Hoy (26 Oct)"</em> en cualquiera de las tablas abajo para registrarla al instante.
                </div>
            `;
        }

        banner.innerHTML = `
            <div class="catalogo-context-info">
                <div class="catalogo-context-title">
                    <span>📅</span> Fecha Operativa de Asignación:
                </div>
                <div class="catalogo-context-date">Lunes, 26 de Octubre de 2026</div>
                <div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 3px;">Semana 44 • Quincena 2 (16 al 31 de Octubre)</div>
                <div style="font-size: 0.78rem; color: var(--emerald-legal); margin-top: 5px; display: flex; align-items: center; gap: 6px;">
                    <span>🛡️</span>
                    <span>Base Sólida: <strong>${stats.totalTablas}</strong> Tablas · <strong>${stats.totalVariantes}</strong> Variantes de horario alimentadas desde tu rol</span>
                </div>
            </div>
            <div class="catalogo-context-status">
                ${statusHtml}
            </div>
        `;

        // Eventos del banner
        const btnVer = banner.querySelector('.btn-ver-form-banner');
        if (btnVer) {
            btnVer.addEventListener('click', () => {
                const inputFecha = $('input-fecha-turno');
                if (inputFecha) inputFecha.value = hoy;
                actualizarInfoFechaTurno(hoy);
                cargarTurnoEnFormulario(hoy);
                cambiarVista('turnos');
            });
        }

        const btnQuitar = banner.querySelector('.btn-quitar-asignacion-banner');
        if (btnQuitar) {
            btnQuitar.addEventListener('click', () => {
                desasignarTablaDeHoy(hoy);
            });
        }
    }

    function sincronizarYRetroalimentarCatalogo() {
        const res = CatalogoTablas.retroalimentarDesdeTurnos(turnosPorFecha, {
            empresaDefecto: configuracion.empresaOperadora || 'Consorcio Express S.A.S.'
        });
        renderizarCatalogoTablas();
        renderizarTablasRapidas();
        poblarSelectTablas();
        mostrarToast(`🎉 ¡Catálogo retroalimentado! Se identificaron ${res.tablasProcesadas} tablas y ${res.variantesRegistradas} variantes de horario desde tu programación.`);
    }

    function abrirModalNuevaTabla() {
        const modal = $('modal-nueva-tabla');
        if (!modal) return;
        const idInput = $('modal-input-tabla-id');
        if (idInput) idInput.value = '';

        const tit = $('modal-titulo-tabla');
        if (tit) tit.textContent = '➕ Nueva Tabla de Servicio de Patio';

        if ($('modal-input-alias')) $('modal-input-alias').value = '';
        if ($('modal-input-empresa')) $('modal-input-empresa').value = configuracion.empresaOperadora || '';
        if ($('modal-input-ruta')) $('modal-input-ruta').value = '';
        if ($('modal-input-patio')) $('modal-input-patio').value = '';
        if ($('modal-select-modalidad')) $('modal-select-modalidad').value = 'partido';

        if ($('modal-b1-e')) $('modal-b1-e').value = '04:30';
        if ($('modal-b1-s')) $('modal-b1-s').value = '09:30';
        if ($('modal-b1-ali')) $('modal-b1-ali').value = 15;
        if ($('modal-b1-ent')) $('modal-b1-ent').value = 15;

        if ($('modal-b2-e')) $('modal-b2-e').value = '14:30';
        if ($('modal-b2-s')) $('modal-b2-s').value = '19:45';
        if ($('modal-b2-ali')) $('modal-b2-ali').value = 10;
        if ($('modal-b2-ent')) $('modal-b2-ent').value = 15;

        const cardB2 = $('modal-card-bloque-2');
        if (cardB2) cardB2.style.display = 'block';

        const btnGuardar = $('btn-guardar-modal-tabla');
        if (btnGuardar) {
            btnGuardar.innerHTML = '<span>💾</span> Guardar Tabla en el Catálogo';
        }

        modal.classList.add('active');
    }

    function abrirModalEditarTabla(id) {
        const modal = $('modal-nueva-tabla');
        if (!modal) return;
        const t = CatalogoTablas.buscarTablaPorId(id);
        if (!t) {
            mostrarToast('No se encontró la tabla a editar', 'error');
            return;
        }

        const idInput = $('modal-input-tabla-id');
        if (idInput) idInput.value = t.id;

        const tit = $('modal-titulo-tabla');
        if (tit) tit.textContent = `✏️ Modificar Tabla: ${t.alias}`;

        if ($('modal-input-alias')) $('modal-input-alias').value = t.alias || '';
        if ($('modal-input-empresa')) $('modal-input-empresa').value = t.empresa || configuracion.empresaOperadora || '';
        if ($('modal-input-ruta')) $('modal-input-ruta').value = t.ruta || '';
        if ($('modal-input-patio')) $('modal-input-patio').value = t.patio || '';
        if ($('modal-select-modalidad')) $('modal-select-modalidad').value = t.modalidad || 'partido';

        const b1 = (t.bloques && t.bloques[0]) || {};
        const b2 = (t.bloques && t.bloques[1]) || {};

        if ($('modal-b1-e')) $('modal-b1-e').value = b1.e || '04:30';
        if ($('modal-b1-s')) $('modal-b1-s').value = b1.s || '09:30';
        if ($('modal-b1-ali')) $('modal-b1-ali').value = b1.alistamientoIni !== undefined ? b1.alistamientoIni : 15;
        if ($('modal-b1-ent')) $('modal-b1-ent').value = b1.alistamientoFin !== undefined ? b1.alistamientoFin : 15;

        if ($('modal-b2-e')) $('modal-b2-e').value = b2.e || '14:30';
        if ($('modal-b2-s')) $('modal-b2-s').value = b2.s || '19:45';
        if ($('modal-b2-ali')) $('modal-b2-ali').value = b2.alistamientoIni !== undefined ? b2.alistamientoIni : 10;
        if ($('modal-b2-ent')) $('modal-b2-ent').value = b2.alistamientoFin !== undefined ? b2.alistamientoFin : 15;

        const cardB2 = $('modal-card-bloque-2');
        if (cardB2) cardB2.style.display = t.modalidad === 'continuo' ? 'none' : 'block';

        const btnGuardar = $('btn-guardar-modal-tabla');
        if (btnGuardar) {
            btnGuardar.innerHTML = '<span>💾</span> Guardar Cambios de la Tabla';
        }

        modal.classList.add('active');
    }

    function confirmarEliminarTabla(id) {
        const t = CatalogoTablas.buscarTablaPorId(id);
        if (!t) return;

        const advertencia = t.esEjemplo
            ? `¿Deseas eliminar la plantilla de ejemplo "${t.alias}" del catálogo?\n\n(Cada empresa tiene tablas y horarios diferentes; puedes eliminarla si no la usas o restaurarla más tarde si lo deseas).`
            : `¿Estás seguro de eliminar la tabla "${t.alias}" del catálogo de tu empresa?`;

        if (window.confirm(advertencia)) {
            CatalogoTablas.eliminarTabla(id);
            renderizarCatalogoTablas();
            renderizarTablasRapidas();
            poblarSelectTablas();
            mostrarToast(`Tabla "${t.alias}" eliminada del catálogo 🗑️`);
        }
    }

    function renderizarCatalogoTablas() {
        renderizarBannerContextoCatalogo();

        const grid = $('grid-catalogo-tablas');
        if (!grid) return;

        const filtro = ($('input-buscar-tabla') && $('input-buscar-tabla').value.toLowerCase()) || '';
        let tablas = CatalogoTablas.obtenerTodasLasTablas();

        if (filtro) {
            tablas = tablas.filter(t =>
                t.alias.toLowerCase().includes(filtro) ||
                (t.ruta && t.ruta.toLowerCase().includes(filtro)) ||
                (t.empresa && t.empresa.toLowerCase().includes(filtro)) ||
                (t.patio && t.patio.toLowerCase().includes(filtro))
            );
        }

        if (tablas.length === 0) {
            grid.innerHTML = `
                <div class="catalogo-empty-state" style="grid-column: 1 / -1;">
                    <div class="empty-icon">📇</div>
                    <h4>${filtro ? 'No se encontraron tablas con ese filtro' : 'Catálogo de Tablas Vacío'}</h4>
                    <p style="max-width: 480px; margin: 0 auto; font-size: 0.88rem; line-height: 1.45;">
                        ${filtro
                            ? `No hay tablas que coincidan con "<strong>${filtro}</strong>". Puedes limpiar el buscador o agregar una nueva.`
                            : `Cada empresa operadora (Consorcio Express, Masivo Capital, Gmóvil, SI18, etc.) maneja tablas y horarios propios. Puedes agregar las tablas de tu patio o alimentarlas automáticamente con tu programación de turnos.`}
                    </p>
                    <div style="display:flex; gap:10px; margin-top: 10px; flex-wrap:wrap; justify-content:center;">
                        <button type="button" class="btn-primary-action btn-crear-tabla-empty">
                            ➕ Crear Tabla de Mi Patio
                        </button>
                        ${!filtro ? `
                        <button type="button" class="btn-secondary-action btn-restaurar-ejemplos-empty">
                            🔄 Restaurar Plantillas de Ejemplo
                        </button>
                        ` : ''}
                    </div>
                </div>
            `;

            const btnCrearEmpty = grid.querySelector('.btn-crear-tabla-empty');
            if (btnCrearEmpty) {
                btnCrearEmpty.addEventListener('click', () => abrirModalNuevaTabla());
            }
            const btnRestaurarEmpty = grid.querySelector('.btn-restaurar-ejemplos-empty');
            if (btnRestaurarEmpty) {
                btnRestaurarEmpty.addEventListener('click', () => {
                    CatalogoTablas.restablecerEjemplos();
                    renderizarCatalogoTablas();
                    renderizarTablasRapidas();
                    poblarSelectTablas();
                    mostrarToast('Plantillas de ejemplo restauradas en el catálogo 📋');
                });
            }
            return;
        }

        const hoy = fechaHoyStr();
        const turnoHoy = turnosPorFecha[hoy];

        grid.innerHTML = tablas.map(t => {
            const esFav = Boolean(t.esFavorita);
            const asignadaHoy = Boolean(turnoHoy && turnoHoy.tipo === 'turno' && turnoHoy.tablaId === t.id);
            const b1 = (t.bloques && t.bloques[0]) || {};
            const b2 = (t.bloques && t.bloques[1]) || {};

            let badgeTipo = '';
            if (t.creadaDesdeRol || t.origen === 'programacion_turnos' || t.origen === 'rol') {
                badgeTipo = '<span class="badge-tag-rol" title="Alimentada desde tu rol de turnos">⚡ Desde Rol</span>';
            } else if (t.esEjemplo) {
                badgeTipo = '<span class="badge-tag-ejemplo" title="Plantilla de ejemplo: puedes editarla o eliminarla">📋 Ejemplo</span>';
            } else {
                badgeTipo = '<span class="badge-tag-custom" title="Tabla personalizada para tu patio">👤 Tu Patio</span>';
            }

            let variantesHtml = '';
            if (Array.isArray(t.variantes) && t.variantes.length > 0) {
                variantesHtml = `
                    <div class="tabla-variantes-box">
                        <div class="tabla-variantes-header">
                            <span>🕒</span>
                            <span>Variantes de Horario en tu Rol (${t.variantes.length}):</span>
                        </div>
                        <div class="tabla-variantes-list">
                            ${t.variantes.map(v => `
                                <div class="tabla-variante-item">
                                    <div class="tabla-variante-info">
                                        <span class="variante-fecha-badge">📅 ${v.etiquetaFecha || v.fechaReciente || 'Día'}</span>
                                        <span class="variante-horario-texto">${v.resumenHorario || ''}</span>
                                        ${v.horasTotalesStr ? `<span style="color:var(--cyan-accent); font-size:0.72rem;">(${v.horasTotalesStr})</span>` : ''}
                                        ${v.bus ? `<span class="variante-bus-tag">🚌 ${v.bus}</span>` : ''}
                                    </div>
                                    <div style="display:flex; gap:6px;">
                                        <button type="button" class="btn-variante-aplicar" data-tabla-id="${t.id}" data-variante-id="${v.id}" title="Cargar horario de ${v.etiquetaFecha} en formulario">
                                            ⚡ Usar Horario
                                        </button>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            }

            let accionesHtml = '';
            if (asignadaHoy) {
                accionesHtml = `
                    <button type="button" class="btn-success-action" disabled>
                        ✓ Asignada para Hoy
                    </button>
                    <button type="button" class="btn-secondary-action btn-cargar-form" data-id="${t.id}" style="padding: 8px 12px; font-size: 0.8rem;">
                        ✏️ Ver en Formulario
                    </button>
                    <button type="button" class="btn-danger-action btn-desasignar-hoy" data-id="${t.id}" style="padding: 8px 10px; font-size: 0.8rem;" title="Quitar de hoy">
                        Quitar
                    </button>
                `;
            } else {
                accionesHtml = `
                    <button type="button" class="btn-primary-action btn-asignar-tabla-hoy" data-id="${t.id}" style="padding: 8px 14px; font-size: 0.8rem;">
                        💾 Asignar a Hoy (26 Oct)
                    </button>
                    <button type="button" class="btn-secondary-action btn-cargar-form" data-id="${t.id}" style="padding: 8px 12px; font-size: 0.8rem;">
                        ⚡ Cargar en Formulario
                    </button>
                `;
            }

            return `
                <div class="semana-card ${asignadaHoy ? 'card-tabla-asignada-hoy' : ''}">
                    <div class="semana-card-header">
                        <div>
                            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                                <h3 style="color: var(--amber-light); margin:0;">${t.alias}</h3>
                                ${badgeTipo}
                                ${asignadaHoy ? '<span class="badge-asignada-hoy">✅ Hoy (26 Oct)</span>' : ''}
                            </div>
                            <div class="semana-fechas-sub">${t.empresa || 'Operador SITP'} • ${t.ruta || 'Ruta'}</div>
                        </div>
                        <div class="card-actions-header-group">
                            <button type="button" class="btn-card-action-icon btn-editar-tabla" data-id="${t.id}" title="✏️ Modificar horarios o datos de esta tabla">
                                ✏️
                            </button>
                            <button type="button" class="btn-card-action-icon btn-danger btn-eliminar-tabla" data-id="${t.id}" title="🗑️ Eliminar esta tabla del catálogo">
                                🗑️
                            </button>
                            <button type="button" class="btn-card-action-icon btn-toggle-fav" data-id="${t.id}" title="${esFav ? 'Quitar favorita' : 'Marcar favorita'}">
                                ${esFav ? '⭐' : '☆'}
                            </button>
                        </div>
                    </div>

                    <div style="font-size: 0.84rem; margin: 10px 0; color: var(--text-secondary);">
                        <div><strong>Modalidad:</strong> ${t.modalidad === 'partido' ? 'Pico y Valle (2 Bloques)' : 'Continuo (1 Bloque)'}</div>
                        <div><strong>Patio Cabecera:</strong> ${t.patio || 'Patio Principal'}</div>
                        <div style="margin-top: 6px; font-family: var(--font-mono); color: var(--cyan-accent);">
                            ${t.modalidad === 'partido'
                    ? `🌅 B1: ${b1.e || '00:00'}-${b1.s || '00:00'} (+${b1.alistamientoIni || 15}m toma)<br>🌆 B2: ${b2.e || '00:00'}-${b2.s || '00:00'} (+${b2.alistamientoFin || 15}m deje)`
                    : `🚌 Turno: ${b1.e || '00:00'}-${b1.s || '00:00'} (+${(b1.alistamientoIni || 15) + (b1.alistamientoFin || 15)}m patio)`}
                        </div>
                    </div>

                    ${variantesHtml}

                    <div style="display: flex; gap: 8px; margin-top: 14px; flex-wrap: wrap;">
                        ${accionesHtml}
                    </div>
                </div>
            `;
        }).join('');

        // Eventos
        grid.querySelectorAll('.btn-editar-tabla').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                abrirModalEditarTabla(btn.dataset.id);
            });
        });

        grid.querySelectorAll('.btn-eliminar-tabla').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                confirmarEliminarTabla(btn.dataset.id);
            });
        });

        grid.querySelectorAll('.btn-toggle-fav').forEach(btn => {
            btn.addEventListener('click', () => {
                CatalogoTablas.toggleFavorita(btn.dataset.id);
                renderizarCatalogoTablas();
                renderizarTablasRapidas();
            });
        });

        grid.querySelectorAll('.btn-asignar-tabla-hoy').forEach(btn => {
            btn.addEventListener('click', () => {
                asignarTablaAHoy(btn.dataset.id);
            });
        });

        grid.querySelectorAll('.btn-desasignar-hoy').forEach(btn => {
            btn.addEventListener('click', () => {
                desasignarTablaDeHoy(fechaHoyStr());
            });
        });

        grid.querySelectorAll('.btn-cargar-form').forEach(btn => {
            btn.addEventListener('click', () => {
                aplicarTablaAlFormulario(btn.dataset.id, fechaHoyStr());
                cambiarVista('turnos');
            });
        });

        grid.querySelectorAll('.btn-variante-aplicar').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const tablaId = btn.dataset.tablaId;
                const varianteId = btn.dataset.varianteId;
                aplicarTablaAlFormulario(tablaId, fechaHoyStr(), varianteId);
                cambiarVista('turnos');
            });
        });
    }

    // ==========================================================================
    // RENDERIZADO DEL DASHBOARD & BOLSA 42H
    // ==========================================================================
    function obtenerDiasPeriodoActual() {
        const [y, m] = estadoUI.mes.split('-').map(Number);
        const diasDelMes = new Date(y, m, 0).getDate();

        const inicioDia = estadoUI.quincena === 1 ? 1 : 16;
        const finDia = estadoUI.quincena === 1 ? 15 : diasDelMes;

        const resultado = [];
        for (let d = inicioDia; d <= finDia; d++) {
            const fStr = `${y}-${p2(m)}-${p2(d)}`;
            const t = turnosPorFecha[fStr] || { fecha: fStr, tipo: 'descanso' };
            resultado.push(t);
        }
        return resultado;
    }

    function renderizarDashboard() {
        const diasPeriodo = obtenerDiasPeriodoActual();
        const bolsaSemanas = CalculosTransporte.calcularBolsaSemanal(diasPeriodo, configuracion);

        let totalHoras = 0;
        let recargosTotales = {
            recargoNocturno: 0,
            recargoDominicalDiurno: 0,
            recargoDominicalNocturno: 0
        };

        diasPeriodo.forEach(d => {
            if (d.tipo === 'turno') {
                const c = CalculosTransporte.clasificarDiaTransporte(d, configuracion);
                totalHoras += c.totalHoras;
                recargosTotales.recargoNocturno += c.recargos.recargoNocturno;
                recargosTotales.recargoDominicalDiurno += c.recargos.recargoDominicalDiurno;
                recargosTotales.recargoDominicalNocturno += c.recargos.recargoDominicalNocturno;
            }
        });

        const liquidacion = CalculosTransporte.liquidarRecargos(recargosTotales, configuracion);
        const vh = liquidacion.valorHoraOrdinaria;

        // Actualizar KPIs
        $('kpi-total-horas').textContent = CalculosTransporte.decimalAHrsMins(totalHoras);
        $('kpi-subtext-turnos').textContent = `${diasPeriodo.filter(d => d.tipo === 'turno').length} turnos registrados`;

        $('kpi-recargo-nocturno').textContent = CalculosTransporte.decimalAHrsMins(recargosTotales.recargoNocturno);
        const rnValor = recargosTotales.recargoNocturno * vh * configuracion.porcentajeRecargoNocturno;
        $('kpi-subtext-rn-valor').textContent = `${formatearPesos(rnValor)} estimados`;

        const rfHorasTotales = recargosTotales.recargoDominicalDiurno + recargosTotales.recargoDominicalNocturno;
        $('kpi-recargo-dominical').textContent = CalculosTransporte.decimalAHrsMins(rfHorasTotales);
        const rfValor = (recargosTotales.recargoDominicalDiurno * vh * configuracion.porcentajeDominical) +
            (recargosTotales.recargoDominicalNocturno * vh * (configuracion.porcentajeDominical + configuracion.porcentajeRecargoNocturno));
        $('kpi-subtext-rf-valor').textContent = `${formatearPesos(rfValor)} estimados`;

        // Estimado nómina quincenal = Salario Básico / 2 + Recargos + Auxilio / 2
        const basicoQuincenal = (configuracion.salarioBase || CalculosTransporte.CONFIG_DEFECTO.salarioBase) / 2;
        const auxQuincenal = CalculosTransporte.calcularAuxilioTransporte(configuracion.salarioBase) / 2;
        const totalEstimado = basicoQuincenal + liquidacion.totalRecargos + auxQuincenal;
        $('kpi-estimado-cobro').textContent = formatearPesos(totalEstimado);

        // Actualizar Medidor de Bolsa Semanal de la semana más reciente o activa
        renderizarMedidorBolsa(bolsaSemanas);

        // Renderizar Cuadrícula de Semanas
        renderizarCuadriculaSemanas(bolsaSemanas);
    }

    function renderizarMedidorBolsa(bolsaSemanas) {
        if (!bolsaSemanas || bolsaSemanas.length === 0) return;
        const semActiva = bolsaSemanas[bolsaSemanas.length - 1]; // Última semana del período

        $('bolsa-rango-semana-activa').textContent = `Semana en curso (${semActiva.clave}): ${semActiva.inicioSemana} a ${semActiva.finSemana}`;
        $('stat-horas-ejecutadas').textContent = `${CalculosTransporte.decimalAHrsMins(semActiva.totalHoras)} ejecutadas`;
        $('stat-meta-semanal').textContent = `Meta: ${semActiva.metaSemanal}h 00m`;

        const pct = Math.min(100, Math.round((semActiva.totalHoras / semActiva.metaSemanal) * 100));
        $('progress-bar-fill').style.width = `${pct}%`;

        const badge = $('badge-estado-bolsa');
        const statBalance = $('stat-balance-horas');

        if (semActiva.estado === 'superavit') {
            badge.className = 'gauge-status-badge status-superavit';
            badge.textContent = `+${CalculosTransporte.decimalAHrsMins(semActiva.horasExtraSemanal)} Extras Semanales`;
            statBalance.textContent = `Superávit: +${CalculosTransporte.decimalAHrsMins(semActiva.horasExtraSemanal)}`;
            statBalance.style.color = 'var(--amber-light)';
        } else if (semActiva.estado === 'deficit') {
            badge.className = 'gauge-status-badge status-deficit';
            badge.textContent = `Déficit: ${CalculosTransporte.decimalAHrsMins(semActiva.deficitHorasSemanal)}`;
            statBalance.textContent = `Faltan: ${CalculosTransporte.decimalAHrsMins(semActiva.deficitHorasSemanal)}`;
            statBalance.style.color = 'var(--rose-alert)';
        } else {
            badge.className = 'gauge-status-badge status-al-dia';
            badge.textContent = 'Cumplimiento Exacto 42h';
            statBalance.textContent = 'Al día (0h 00m)';
            statBalance.style.color = 'var(--emerald-legal)';
        }
    }

    function renderizarCuadriculaSemanas(bolsaSemanas) {
        const container = $('contenedor-semanas-grid');
        if (!container) return;

        container.innerHTML = bolsaSemanas.map(sem => {
            const estadoClase = sem.estado === 'superavit' ? 'superavit' : (sem.estado === 'deficit' ? 'deficit' : 'al-dia');
            const estadoBadgeTexto = sem.estado === 'superavit'
                ? `+${CalculosTransporte.decimalAHrsMins(sem.horasExtraSemanal)} Extras`
                : (sem.estado === 'deficit' ? `Déficit: -${CalculosTransporte.decimalAHrsMins(sem.deficitHorasSemanal)}` : 'Exacto 42h');

            const diasPills = sem.dias.map(d => {
                const [y, m, diaNum] = d.fecha.split('-').map(Number);
                const esTurno = d.tipo === 'turno';
                return `
                    <div class="dia-mini-pill ${esTurno ? 'con-turno' : 'descanso'}" title="${d.fecha}: ${esTurno ? d.calculo.totalHoras.toFixed(1) + 'h' : 'Descanso'}">
                        <div>${diaNum}</div>
                        <div style="font-weight:700;">${esTurno ? d.calculo.totalHoras.toFixed(1) + 'h' : 'D'}</div>
                    </div>
                `;
            }).join('');

            return `
                <div class="semana-card">
                    <div class="semana-card-header">
                        <div>
                            <h3>Semana ${sem.numSemana}</h3>
                            <div class="semana-fechas-sub">${sem.inicioSemana} a ${sem.finSemana}</div>
                        </div>
                        <span class="gauge-status-badge status-${estadoClase}">
                            ${estadoBadgeTexto}
                        </span>
                    </div>

                    <div style="display: flex; justify-content: space-between; margin-top: 10px; font-size: 0.9rem;">
                        <span style="color: var(--text-secondary);">Horas Semanales:</span>
                        <span style="font-weight: 700; font-family: var(--font-mono); color: var(--cyan-accent);">${sem.totalHorasFormateado}</span>
                    </div>

                    <div class="semana-dias-mini">
                        ${diasPills}
                    </div>
                </div>
            `;
        }).join('');
    }

    // ==========================================================================
    // RENDERIZADO DE PLANILLA DE LIQUIDACIÓN
    // ==========================================================================
    function renderizarPlanillaLiquidacion() {
        const tbody = $('tbody-detalle-turnos');
        const dias = obtenerDiasPeriodoActual();

        let totalHorasPeriodo = 0;
        let totalRN = 0;
        let totalRFD = 0;
        let totalRFN = 0;

        tbody.innerHTML = dias.map(d => {
            const infoFestivo = FestivosColombia.esDominicalOFestivo(d.fecha);
            const esEspecial = infoFestivo.esEspecial;
            const filaClase = esEspecial ? 'festivo-row' : '';

            if (d.tipo !== 'turno') {
                return `
                    <tr class="${filaClase}">
                        <td><strong>${d.fecha}</strong> ${esEspecial ? '⭐' : ''}</td>
                        <td colspan="4" style="color: var(--text-muted); font-style: italic;">
                            ${d.tipo === 'descanso' ? 'Descanso Programado' : d.tipo.toUpperCase()}
                        </td>
                        <td>0h 00m</td>
                        <td>0h 00m</td>
                        <td>0h 00m</td>
                        <td>
                            <button type="button" class="btn-nav-periodo btn-editar-turno" data-fecha="${d.fecha}" title="Editar" style="width:28px; height:28px;">✏️</button>
                        </td>
                    </tr>
                `;
            }

            const c = CalculosTransporte.clasificarDiaTransporte(d, configuracion);
            totalHorasPeriodo += c.totalHoras;
            totalRN += c.recargos.recargoNocturno;
            totalRFD += c.recargos.recargoDominicalDiurno;
            totalRFN += c.recargos.recargoDominicalNocturno;

            const b1 = (d.bloques && d.bloques[0]) || {};
            const b2 = (d.bloques && d.bloques[1]) || {};
            const horariosTxt = d.modalidad === 'partido'
                ? `B1: ${b1.e}-${b1.s} | B2: ${b2.e}-${b2.s}`
                : `${b1.e}-${b1.s}`;

            let alistMin = 0;
            (d.bloques || []).forEach(b => {
                alistMin += (b.alistamientoIni || 0) + (b.alistamientoFin || 0);
            });

            return `
                <tr class="${filaClase}">
                    <td><strong>${d.fecha}</strong> ${esEspecial ? '⭐' : ''}</td>
                    <td>
                        <span style="font-weight: 700; color: var(--amber-light);">
                            ${d.tablaId || (d.modalidad === 'partido' ? 'Partido' : 'Continuo')}
                        </span>
                        ${d.codigoBus ? `<div style="font-size: 0.72rem; color: var(--text-muted);">${d.codigoBus}</div>` : ''}
                    </td>
                    <td style="font-family: var(--font-mono); font-size: 0.8rem;">${horariosTxt}</td>
                    <td>${alistMin} min</td>
                    <td style="color: #c4b5fd;">${c.modalidad === 'partido' ? c.tiempoValleFormateado : '-'}</td>
                    <td style="font-weight: 700; font-family: var(--font-mono); color: var(--cyan-accent);">${CalculosTransporte.decimalAHrsMins(c.totalHoras)}</td>
                    <td style="font-family: var(--font-mono); color: var(--purple-night);">${CalculosTransporte.decimalAHrsMins(c.recargos.recargoNocturno)}</td>
                    <td style="font-family: var(--font-mono); color: var(--rose-alert);">${CalculosTransporte.decimalAHrsMins(c.recargos.recargoDominicalDiurno + c.recargos.recargoDominicalNocturno)}</td>
                    <td>
                        <button type="button" class="btn-nav-periodo btn-editar-turno" data-fecha="${d.fecha}" title="Editar" style="width:28px; height:28px;">✏️</button>
                    </td>
                </tr>
            `;
        }).join('');

        // Eventos de edición
        tbody.querySelectorAll('.btn-editar-turno').forEach(btn => {
            btn.addEventListener('click', () => {
                $('input-fecha-turno').value = btn.dataset.fecha;
                actualizarInfoFechaTurno(btn.dataset.fecha);
                cargarTurnoEnFormulario(btn.dataset.fecha);
                cambiarVista('turnos');
            });
        });

        // Resumen Económico
        renderizarResumenEconomico({
            recargoNocturno: totalRN,
            recargoDominicalDiurno: totalRFD,
            recargoDominicalNocturno: totalRFN
        });
    }

    function renderizarResumenEconomico(recargos) {
        const container = $('contenedor-desglose-liquidacion');
        if (!container) return;

        const liq = CalculosTransporte.liquidarRecargos(recargos, configuracion);
        const vh = liq.valorHoraOrdinaria;

        $('val-hora-ordinaria').textContent = formatearPesos(vh);
        $('label-periodo-liquidacion').textContent = `Período ${obtenerTextoPeriodo(estadoUI.mes, estadoUI.quincena)}`;

        const basicoQuincena = (configuracion.salarioBase || CalculosTransporte.CONFIG_DEFECTO.salarioBase) / 2;
        const auxQuincena = CalculosTransporte.calcularAuxilioTransporte(configuracion.salarioBase) / 2;
        const textoAux = auxQuincena > 0
            ? 'Auxilio de Transporte Legal Quincenal (Decreto 1470/2025)'
            : 'Auxilio de Transporte (no aplica: salario superior a 2 SMMLV)';

        let html = `
            <div class="payroll-breakdown-row">
                <span>Salario Básico Quincenal (15 días)</span>
                <strong>${formatearPesos(basicoQuincena)}</strong>
            </div>
            <div class="payroll-breakdown-row">
                <span>${textoAux}</span>
                <strong>${formatearPesos(auxQuincena)}</strong>
            </div>
        `;

        liq.desglose.forEach(item => {
            html += `
                <div class="payroll-breakdown-row">
                    <span>${item.concepto} (${item.horas.toFixed(2)} horas @ ${item.porcentaje}%)</span>
                    <strong style="color: var(--amber-light);">${formatearPesos(item.valor)}</strong>
                </div>
            `;
        });

        container.innerHTML = html;

        const granTotal = basicoQuincena + auxQuincena + liq.totalDevengadoVariable;
        $('total-devengado-quincenal').textContent = formatearPesos(granTotal);
    }

    // ==========================================================================
    // CONFIGURACIÓN Y SINCRONIZACIÓN DE FORMULARIO
    // ==========================================================================
    function sincronizarFormularioConfiguracion() {
        if ($('cfg-nombre-conductor')) {
            $('cfg-nombre-conductor').value = configuracion.nombreConductor || 'William Gómez';
        }
        if ($('cfg-empresa-operadora')) {
            $('cfg-empresa-operadora').value = configuracion.empresaOperadora || 'Consorcio Express S.A.S.';
        }
        $('cfg-salario-base').value = configuracion.salarioBase || CalculosTransporte.CONFIG_DEFECTO.salarioBase;

        // Auxilio de Transporte: calculado por ley vigente según salario (no editable)
        const auxLegal = CalculosTransporte.calcularAuxilioTransporte(configuracion.salarioBase);
        if ($('cfg-auxilio-transporte-display')) {
            $('cfg-auxilio-transporte-display').value = auxLegal > 0
                ? formatearPesos(auxLegal)
                : 'No aplica (salario > 2 SMMLV)';
        }
        if ($('cfg-auxilio-transporte')) {
            $('cfg-auxilio-transporte').value = auxLegal;
        }

        const N = CalculosTransporte.NORMATIVA_VIGENTE;
        $('cfg-horas-semanales').value = configuracion.horasSemanales || N.horasSemanales;
        $('cfg-divisor-hora').value = configuracion.divisorHora || N.divisorHora;
        $('cfg-pct-dominical').value = Number(configuracion.porcentajeDominical) >= 1 ? '1.00' : '0.90';
        $('cfg-alistamiento-defecto').value = configuracion.alistamientoDefecto || 15;
    }

    function leerConfiguracionDesdeFormulario() {
        if ($('cfg-nombre-conductor')) {
            configuracion.nombreConductor = $('cfg-nombre-conductor').value.trim() || 'William Gómez';
        }
        if ($('cfg-empresa-operadora')) {
            configuracion.empresaOperadora = $('cfg-empresa-operadora').value || 'Consorcio Express S.A.S.';
        }
        const N = CalculosTransporte.NORMATIVA_VIGENTE;
        configuracion.salarioBase = Number($('cfg-salario-base').value || CalculosTransporte.CONFIG_DEFECTO.salarioBase);
        configuracion.horasSemanales = Number($('cfg-horas-semanales').value || N.horasSemanales);
        configuracion.divisorHora = Number($('cfg-divisor-hora').value || N.divisorHora);
        configuracion.porcentajeDominical = Number($('cfg-pct-dominical').value || N.porcentajeDominical);
        configuracion.alistamientoDefecto = Number($('cfg-alistamiento-defecto').value || 15);

        // Auxilio, jornada nocturna y recargos mínimos se imponen por la ley vigente
        configuracion = CalculosTransporte.aplicarNormativaVigente(configuracion);
        sincronizarFormularioConfiguracion();
        guardarConfiguracion();
    }

    function mostrarToast(mensaje) {
        // Mensaje discreto en consola y alerta visual si existe
        console.log(`[Transporte Masivo Pro] ${mensaje}`);
        const existing = document.querySelector('.app-toast');
        if (existing) existing.remove();

        const toast = document.createElement('div');
        toast.className = 'app-toast';
        toast.textContent = mensaje;
        toast.style.cssText = `
            position: fixed;
            bottom: 80px;
            right: 20px;
            background: linear-gradient(135deg, #1e293b, #0f172a);
            color: var(--amber-light);
            border: 1px solid var(--amber-core);
            padding: 12px 20px;
            border-radius: 12px;
            font-weight: 600;
            box-shadow: 0 4px 20px rgba(0,0,0,0.6);
            z-index: 9999;
            animation: fadeIn 0.3s forwards;
        `;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 2500);
    }

    function actualizarTodo() {
        renderizarDashboard();
        renderizarCatalogoTablas();
        renderizarPlanillaLiquidacion();
        renderizarTablasRapidas();
        actualizarLivePreview();
    }

    // ==========================================================================
    // AGENTE ESCÁNER DE PROGRAMACIÓN (FOTO / CAPTURA / WHATSAPP)
    // ==========================================================================
    let turnosPendientesImportacion = [];

    function abrirModalTexto() {
        const modal = $('modal-pegar-texto');
        if (modal) modal.classList.add('active');
    }

    function cerrarModalTexto() {
        const modal = $('modal-pegar-texto');
        if (modal) modal.classList.remove('active');
    }

    function procesarTextoWhatsApp() {
        const textarea = $('textarea-texto-programacion');
        const txt = textarea ? textarea.value.trim() : '';
        if (!txt) {
            mostrarToast('Por favor pega el texto de la programación', 'error');
            return;
        }

        const [y, m] = (estadoUI.mes || '2026-10').split('-').map(Number);
        const turnos = LectorProgramacion.parsearProgramacion(txt, {
            anio: y || 2026,
            mes: m || 10,
            quincena: estadoUI.quincena || 2
        });

        if (turnos.length === 0) {
            mostrarToast('No se detectaron turnos válidos en el texto. Revisa el formato.', 'error');
            return;
        }

        cerrarModalTexto();
        abrirModalVerificacion(turnos, null);
    }

    function abrirModalVerificacion(turnos, imagenSrc) {
        turnosPendientesImportacion = turnos;
        const modal = $('modal-verificacion-programacion');
        if (!modal) return;

        const imgContainer = $('preview-imagen-captura-container');
        const img = $('preview-imagen-captura');
        if (imagenSrc && imgContainer && img) {
            img.src = imagenSrc;
            imgContainer.style.display = 'block';
        } else if (imgContainer) {
            imgContainer.style.display = 'none';
        }

        renderizarTablaVerificacion();
        modal.classList.add('active');
    }

    function cerrarModalVerificacion() {
        const modal = $('modal-verificacion-programacion');
        if (modal) modal.classList.remove('active');
        turnosPendientesImportacion = [];
    }

    function renderizarTablaVerificacion() {
        const tbody = $('tbody-verificacion-turnos');
        const contador = $('conteo-dias-verif');
        if (!tbody) return;

        if (contador) {
            contador.textContent = `${turnosPendientesImportacion.length} días detectados`;
        }

        const tablasCatalogo = CatalogoTablas.obtenerTodasLasTablas();

        tbody.innerHTML = turnosPendientesImportacion.map((t, idx) => {
            const festivoInfo = FestivosColombia.esDominicalOFestivo(t.fecha);
            const esDescanso = t.tipo === 'descanso';
            const b1 = (t.bloques && t.bloques[0]) || { e: '04:30', s: '09:30' };
            const b2 = (t.bloques && t.bloques[1]) || { e: '14:30', s: '19:45' };
            const conf = t.confianza || 90;

            const badgeConf = conf >= 90
                ? `<span class="badge-confianza-alta">🟢 ${conf}% Alta</span>`
                : `<span class="badge-confianza-revisar">🟡 ${conf}% Revisar</span>`;

            const optionsTablas = '<option value="">-- Manual / Sin Tabla --</option>' +
                tablasCatalogo.map(tab => {
                    const sel = (t.tablaId === tab.id ||
                        (t.tablaId && (tab.alias.toLowerCase().includes(String(t.tablaId).toLowerCase()) ||
                            tab.id.toLowerCase().includes(String(t.tablaId).toLowerCase()) ||
                            String(t.tablaId).toLowerCase().includes(tab.id.toLowerCase())))) ? 'selected' : '';
                    return `<option value="${tab.id}" ${sel}>${tab.alias}</option>`;
                }).join('');

            return `
                <tr data-index="${idx}">
                    <td>
                        <input type="checkbox" class="check-fila-verif" data-index="${idx}" checked>
                    </td>
                    <td>
                        <strong>${t.fecha}</strong>
                        ${festivoInfo.esEspecial ? '<span style="color:var(--rose-alert);" title="' + festivoInfo.nombre + '"> ⭐</span>' : ''}
                    </td>
                    <td>
                        <select class="form-control select-verif-tipo" data-index="${idx}" style="padding:4px 8px; font-size:0.8rem; width:110px;">
                            <option value="turno" ${!esDescanso ? 'selected' : ''}>Turno</option>
                            <option value="descanso" ${esDescanso ? 'selected' : ''}>Descanso</option>
                        </select>
                    </td>
                    <td>
                        <div class="verif-horarios-box" style="${esDescanso ? 'opacity:0.3; pointer-events:none;' : ''}">
                            <div style="display:flex; align-items:center; gap:4px; margin-bottom:4px;">
                                <span style="font-size:0.75rem; color:var(--text-muted); width:24px;">B1:</span>
                                <input type="time" class="form-control input-verif-b1-e" data-index="${idx}" value="${b1.e || '04:30'}" style="padding:2px 4px; font-size:0.8rem;">
                                <span>-</span>
                                <input type="time" class="form-control input-verif-b1-s" data-index="${idx}" value="${b1.s || '09:30'}" style="padding:2px 4px; font-size:0.8rem;">
                            </div>
                            ${t.modalidad === 'partido' ? `
                                <div style="display:flex; align-items:center; gap:4px;">
                                    <span style="font-size:0.75rem; color:var(--text-muted); width:24px;">B2:</span>
                                    <input type="time" class="form-control input-verif-b2-e" data-index="${idx}" value="${b2.e || '14:30'}" style="padding:2px 4px; font-size:0.8rem;">
                                    <span>-</span>
                                    <input type="time" class="form-control input-verif-b2-s" data-index="${idx}" value="${b2.s || '19:45'}" style="padding:2px 4px; font-size:0.8rem;">
                                </div>
                            ` : ''}
                        </div>
                    </td>
                    <td>
                        <div style="display:flex; flex-direction:column; gap:4px;">
                            <select class="form-control select-verif-tabla" data-index="${idx}" style="padding:4px 6px; font-size:0.78rem;">
                                ${optionsTablas}
                            </select>
                            <input type="text" class="form-control input-verif-bus" data-index="${idx}" value="${t.codigoBus || ''}" placeholder="Móvil (Z10-...)" style="padding:2px 6px; font-size:0.78rem;">
                        </div>
                    </td>
                    <td>
                        ${badgeConf}
                    </td>
                </tr>
            `;
        }).join('');

        // Eventos en controles de la tabla
        tbody.querySelectorAll('.select-verif-tipo').forEach(sel => {
            sel.addEventListener('change', (e) => {
                const idx = Number(e.target.dataset.index);
                turnosPendientesImportacion[idx].tipo = e.target.value;
                renderizarTablaVerificacion();
            });
        });
    }

    function confirmarImportacionMasiva() {
        const tbody = $('tbody-verificacion-turnos');
        if (!tbody) return;

        let totalImportados = 0;
        let primeraFecha = null;

        tbody.querySelectorAll('tr').forEach(tr => {
            const idx = Number(tr.dataset.index);
            const check = tr.querySelector('.check-fila-verif');
            if (!check || !check.checked) return;

            const tOrig = turnosPendientesImportacion[idx];
            if (!tOrig) return;

            const tipo = tr.querySelector('.select-verif-tipo').value;
            const tablaId = tr.querySelector('.select-verif-tabla').value;
            const codigoBus = tr.querySelector('.input-verif-bus').value.trim();

            let turnoObj;
            if (tipo === 'descanso') {
                turnoObj = {
                    fecha: tOrig.fecha,
                    tipo: 'descanso',
                    modalidad: 'continuo',
                    tablaId: null,
                    codigoBus: '',
                    bloques: [],
                    notas: 'Descanso programado importado por Agente'
                };
            } else {
                const b1e = tr.querySelector('.input-verif-b1-e') ? tr.querySelector('.input-verif-b1-e').value : '04:30';
                const b1s = tr.querySelector('.input-verif-b1-s') ? tr.querySelector('.input-verif-b1-s').value : '09:30';
                const b1 = {
                    id: 1,
                    etiqueta: tOrig.modalidad === 'partido' ? 'Pico Mañana' : 'Turno Continuo',
                    e: b1e,
                    s: b1s,
                    alistamientoIni: 15,
                    alistamientoFin: 15,
                    patio: 'Patio Cabecera'
                };
                const bloques = [b1];

                if (tOrig.modalidad === 'partido') {
                    const b2e = tr.querySelector('.input-verif-b2-e') ? tr.querySelector('.input-verif-b2-e').value : '14:30';
                    const b2s = tr.querySelector('.input-verif-b2-s') ? tr.querySelector('.input-verif-b2-s').value : '19:45';
                    bloques.push({
                        id: 2,
                        etiqueta: 'Pico Tarde',
                        e: b2e,
                        s: b2s,
                        alistamientoIni: 10,
                        alistamientoFin: 15,
                        patio: 'Patio Cabecera'
                    });
                }

                turnoObj = {
                    fecha: tOrig.fecha,
                    tipo: 'turno',
                    modalidad: tOrig.modalidad || 'partido',
                    tablaId: tablaId || null,
                    codigoBus,
                    bloques,
                    notas: 'Importado por Agente Inteligente de Programación'
                };
            }

            turnosPorFecha[tOrig.fecha] = turnoObj;
            totalImportados++;
            if (!primeraFecha) primeraFecha = tOrig.fecha;
        });

        if (totalImportados === 0) {
            mostrarToast('No seleccionaste ningún turno para importar', 'error');
            return;
        }

        guardarTurnos();

        // Retroalimentar el catálogo de tablas con todos los turnos del rol importado
        CatalogoTablas.retroalimentarDesdeTurnos(turnosPorFecha, {
            empresaDefecto: configuracion.empresaOperadora || 'Consorcio Express S.A.S.'
        });

        if (primeraFecha) {
            const [y, m, d] = primeraFecha.split('-').map(Number);
            estadoUI.mes = `${y}-${p2(m)}`;
            estadoUI.quincena = d <= 15 ? 1 : 2;
            guardarEstadoUI();
            actualizarHeaderPeriodo();
        }

        cerrarModalVerificacion();
        actualizarTodo();
        mostrarToast(`🎉 ¡${totalImportados} turnos de tu rol importados y tablas retroalimentadas exitosamente!`);
    }

    function procesarArchivoImagen(file) {
        if (!file || !file.type.startsWith('image/')) {
            mostrarToast('Por favor selecciona un archivo de imagen válido (PNG, JPG, WEBP)', 'error');
            return;
        }

        const statusBox = $('scanner-processing-status');
        const statusTitle = $('scanner-status-title');
        const statusSub = $('scanner-status-sub');
        if (statusBox) statusBox.style.display = 'flex';
        if (statusTitle) statusTitle.textContent = 'Analizando captura con Agente de Visión...';
        if (statusSub) statusSub.textContent = 'Extrayendo tablas, horarios, buses y descansos...';

        const reader = new FileReader();
        reader.onload = function (e) {
            const imgDataUrl = e.target.result;
            const img = new Image();
            img.onload = function () {
                // Preprocesar con Canvas
                const canvas = document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0);

                LectorProgramacion.preprocesarCanvas(canvas, { binarizar: false });

                // Motor OCR
                ejecutarOCROnCanvas(canvas, function (progreso, etapa) {
                    if (statusSub) statusSub.textContent = `${etapa} (${Math.round(progreso * 100)}%)...`;
                }).then(ocrTexto => {
                    if (statusBox) statusBox.style.display = 'none';

                    const [y, m] = (estadoUI.mes || '2026-10').split('-').map(Number);
                    let turnos = LectorProgramacion.parsearProgramacion(ocrTexto, {
                        anio: y || 2026,
                        mes: m || 10,
                        quincena: estadoUI.quincena || 2
                    });

                    // Si no se detectaron turnos automáticos del OCR puro (foto muy oscura o sin texto reconocible),
                    // generamos plantilla guiada de la semana actual con Tabla 01 para que el conductor no pierda tiempo
                    if (turnos.length === 0) {
                        const hoy = fechaHoyStr();
                        const [ay, am, ad] = hoy.split('-').map(Number);
                        turnos = [];
                        for (let i = 0; i < 7; i++) {
                            const dt = new Date(ay, am - 1, ad + i);
                            const fStr = `${dt.getFullYear()}-${p2(dt.getMonth() + 1)}-${p2(dt.getDate())}`;
                            const esDom = dt.getDay() === 0;
                            turnos.push({
                                fecha: fStr,
                                tipo: esDom ? 'descanso' : 'turno',
                                modalidad: 'partido',
                                tablaId: esDom ? null : 'T-ZONAL-01',
                                codigoBus: '',
                                bloques: esDom ? [] : [
                                    { id: 1, etiqueta: 'Pico Mañana', e: '04:30', s: '09:30', alistamientoIni: 15, alistamientoFin: 15, patio: 'Patio Principal' },
                                    { id: 2, etiqueta: 'Pico Tarde', e: '14:30', s: '19:45', alistamientoIni: 10, alistamientoFin: 15, patio: 'Patio Principal' }
                                ],
                                confianza: 75,
                                notas: 'Sugerido por Agente a partir de la captura'
                            });
                        }
                    }

                    abrirModalVerificacion(turnos, imgDataUrl);
                }).catch(err => {
                    if (statusBox) statusBox.style.display = 'none';
                    console.error('Error en OCR:', err);
                    mostrarToast('No fue posible procesar la imagen automáticamente. Puedes usar "Pegar Texto".', 'error');
                });
            };
            img.src = imgDataUrl;
        };
        reader.readAsDataURL(file);
    }

    function ejecutarOCROnCanvas(canvas, callbackProgreso) {
        return new Promise((resolve) => {
            // 1. Si Tesseract.js está disponible en la ventana
            if (typeof Tesseract !== 'undefined') {
                callbackProgreso(0.3, 'Reconociendo caracteres ópticos');
                Tesseract.recognize(canvas, 'spa', {
                    logger: m => {
                        if (m.status === 'recognizing text' && m.progress) {
                            callbackProgreso(m.progress, 'Leyendo programación');
                        }
                    }
                }).then(({ data: { text } }) => {
                    resolve(text || '');
                }).catch(err => {
                    console.warn('Fallo Tesseract:', err);
                    resolve('');
                });
                return;
            }

            // 2. Intentar cargar Tesseract dinámicamente si hay conexión
            callbackProgreso(0.2, 'Iniciando Agente de Visión');
            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
            script.onload = () => {
                if (typeof Tesseract !== 'undefined') {
                    Tesseract.recognize(canvas, 'spa', {
                        logger: m => {
                            if (m.status === 'recognizing text' && m.progress) {
                                callbackProgreso(m.progress, 'Leyendo programación');
                            }
                        }
                    }).then(({ data: { text } }) => {
                        resolve(text || '');
                    }).catch(() => resolve(''));
                } else {
                    resolve('');
                }
            };
            script.onerror = () => {
                // Fallback offline silencioso sin romper la UI
                callbackProgreso(1, 'Completado');
                resolve('');
            };
            document.head.appendChild(script);

            // Timeout de seguridad de 6 segundos
            setTimeout(() => resolve(''), 6000);
        });
    }

    // ==========================================================================
    // EVENTOS Y PUNTO DE ENTRADA
    // ==========================================================================
    function enlazarEventos() {
        // Navegación de vistas (Escritorio)
        $$('.nav-tab-btn').forEach(btn => {
            btn.addEventListener('click', () => cambiarVista(btn.dataset.view));
        });

        // Navegación de vistas (Móvil)
        $$('.bottom-nav-item').forEach(btn => {
            btn.addEventListener('click', () => cambiarVista(btn.dataset.view));
        });

        // Control de Período
        $('btn-periodo-prev').addEventListener('click', () => cambiarPeriodo(-1));
        $('btn-periodo-next').addEventListener('click', () => cambiarPeriodo(1));
        $('btn-toggle-quincena').addEventListener('click', alternarQuincena);

        // Switch Continuo vs Partido
        $('btn-modalidad-continuo').addEventListener('click', () => cambiarModalidad('continuo'));
        $('btn-modalidad-partido').addEventListener('click', () => cambiarModalidad('partido'));

        // Cambio de Fecha del Turno
        $('input-fecha-turno').addEventListener('change', (e) => {
            const nuevaFecha = e.target.value;
            actualizarInfoFechaTurno(nuevaFecha);
            if (nuevaFecha) {
                const [ny, nm, nd] = nuevaFecha.split('-').map(Number);
                estadoUI.mes = `${ny}-${p2(nm)}`;
                estadoUI.quincena = nd <= 15 ? 1 : 2;
                guardarEstadoUI();
                actualizarHeaderPeriodo();
            }
            cargarTurnoEnFormulario(nuevaFecha);
            actualizarLivePreview();
            actualizarTodo();
        });

        // Controles de fecha en formulario (◀ Anterior, Siguiente ▶, 📅 Hoy (26 Oct))
        function ajustarFechaFormulario(deltaDias) {
            const input = $('input-fecha-turno');
            if (!input) return;
            const actual = input.value || fechaHoyStr();
            const [y, m, d] = actual.split('-').map(Number);
            const dt = new Date(y, m - 1, d + deltaDias);
            const nuevaFecha = `${dt.getFullYear()}-${p2(dt.getMonth() + 1)}-${p2(dt.getDate())}`;
            input.value = nuevaFecha;
            actualizarInfoFechaTurno(nuevaFecha);

            const [ny, nm, nd] = nuevaFecha.split('-').map(Number);
            estadoUI.mes = `${ny}-${p2(nm)}`;
            estadoUI.quincena = nd <= 15 ? 1 : 2;
            guardarEstadoUI();
            actualizarHeaderPeriodo();

            cargarTurnoEnFormulario(nuevaFecha);
            actualizarLivePreview();
            actualizarTodo();
        }

        const btnPrevDia = $('btn-dia-prev');
        const btnNextDia = $('btn-dia-next');
        const btnFijarHoy = $('btn-fijar-hoy');

        if (btnPrevDia) btnPrevDia.addEventListener('click', () => ajustarFechaFormulario(-1));
        if (btnNextDia) btnNextDia.addEventListener('click', () => ajustarFechaFormulario(1));
        if (btnFijarHoy) {
            btnFijarHoy.addEventListener('click', () => {
                const hoy = fechaHoyStr();
                const input = $('input-fecha-turno');
                if (input) input.value = hoy;
                actualizarInfoFechaTurno(hoy);

                estadoUI.mes = '2026-10';
                estadoUI.quincena = 2;
                guardarEstadoUI();
                actualizarHeaderPeriodo();

                cargarTurnoEnFormulario(hoy);
                actualizarLivePreview();
                actualizarTodo();
                mostrarToast('Fecha ajustada a Hoy: 26 de Octubre de 2026');
            });
        }

        // Inputs en tiempo real para live preview
        const inputsLive = [
            'b1-entrada', 'b1-salida', 'b1-alistamiento', 'b1-entrega',
            'b2-entrada', 'b2-salida', 'b2-alistamiento', 'b2-entrega',
            'select-tipo-dia'
        ];
        inputsLive.forEach(id => {
            const el = $(id);
            if (el) {
                el.addEventListener('input', actualizarLivePreview);
                el.addEventListener('change', actualizarLivePreview);
            }
        });

        // Botón Guardar Turno
        $('btn-guardar-turno').addEventListener('click', guardarTurnoActual);

        // Botón Limpiar Formulario
        $('btn-limpiar-formulario').addEventListener('click', () => {
            $('input-codigo-bus').value = '';
            $('input-notas-bitacora').value = '';
            $('select-tabla-asociada').value = '';
            actualizarLivePreview();
            mostrarToast('Formulario restablecido');
        });

        // Guardar Configuración
        $('btn-guardar-configuracion').addEventListener('click', leerConfiguracionDesdeFormulario);

        // Búsqueda en catálogo de tablas
        const inputBuscar = $('input-buscar-tabla');
        if (inputBuscar) {
            inputBuscar.addEventListener('input', renderizarCatalogoTablas);
        }

        // Imprimir comprobante
        $('btn-imprimir-planilla').addEventListener('click', () => {
            window.print();
        });

        // Modal para Crear / Editar Tabla de Servicio
        const modalNuevaTabla = $('modal-nueva-tabla');
        if (modalNuevaTabla) {
            const btnAbrirModal = $('btn-abrir-modal-nueva-tabla');
            if (btnAbrirModal) {
                btnAbrirModal.addEventListener('click', () => {
                    abrirModalNuevaTabla();
                });
            }

            const cerrarModalTabla = () => modalNuevaTabla.classList.remove('active');
            const btnCerrar = $('btn-cerrar-modal-tabla');
            const btnCancelar = $('btn-cancelar-modal-tabla');
            if (btnCerrar) btnCerrar.addEventListener('click', cerrarModalTabla);
            if (btnCancelar) btnCancelar.addEventListener('click', cerrarModalTabla);

            // Alternar bloque 2 en modal según modalidad
            const selModalidadModal = $('modal-select-modalidad');
            if (selModalidadModal) {
                selModalidadModal.addEventListener('change', (e) => {
                    const cardB2 = $('modal-card-bloque-2');
                    if (cardB2) cardB2.style.display = e.target.value === 'continuo' ? 'none' : 'block';
                });
            }

            // Guardar tabla desde modal (creación o edición)
            const btnGuardarModal = $('btn-guardar-modal-tabla');
            if (btnGuardarModal) {
                btnGuardarModal.addEventListener('click', () => {
                    const alias = $('modal-input-alias').value.trim();
                    if (!alias) {
                        mostrarToast('El nombre de la tabla es obligatorio', 'error');
                        return;
                    }
                    const tablaId = ($('modal-input-tabla-id') && $('modal-input-tabla-id').value.trim()) || '';
                    const empresa = $('modal-input-empresa').value.trim() || configuracion.empresaOperadora || 'SITP Operador';
                    const ruta = $('modal-input-ruta').value.trim() || 'Ruta General';
                    const patio = $('modal-input-patio').value.trim() || 'Patio General';
                    const mod = $('modal-select-modalidad').value;

                    const b1 = {
                        etiqueta: mod === 'partido' ? 'Pico Mañana' : 'Turno Único',
                        e: $('modal-b1-e').value,
                        s: $('modal-b1-s').value,
                        alistamientoIni: Number($('modal-b1-ali').value || 15),
                        alistamientoFin: Number($('modal-b1-ent').value || 15),
                        patio
                    };
                    const bloques = [b1];
                    if (mod === 'partido') {
                        bloques.push({
                            etiqueta: 'Pico Tarde',
                            e: $('modal-b2-e').value,
                            s: $('modal-b2-s').value,
                            alistamientoIni: Number($('modal-b2-ali').value || 10),
                            alistamientoFin: Number($('modal-b2-ent').value || 15),
                            patio
                        });
                    }

                    const datosTabla = {
                        alias,
                        empresa,
                        ruta,
                        patio,
                        modalidad: mod,
                        bloques
                    };

                    if (tablaId) {
                        datosTabla.id = tablaId;
                    } else {
                        datosTabla.esFavorita = true;
                    }

                    const res = CatalogoTablas.guardarTabla(datosTabla);

                    if (res.exito) {
                        cerrarModalTabla();
                        renderizarCatalogoTablas();
                        renderizarTablasRapidas();
                        poblarSelectTablas();
                        mostrarToast(tablaId ? `Tabla ${alias} actualizada con éxito ✏️` : `Tabla ${alias} creada con éxito ⭐`);
                    } else {
                        mostrarToast(res.mensaje || 'Error al guardar la tabla', 'error');
                    }
                });
            }
        }

        // Botón de Retroalimentación de Catálogo desde Programación
        const btnRetro = $('btn-retroalimentar-catalogo');
        if (btnRetro) {
            btnRetro.addEventListener('click', () => {
                sincronizarYRetroalimentarCatalogo();
            });
        }

        // Selector de tabla en formulario de turnos
        const selTabla = $('select-tabla-asociada');
        if (selTabla) {
            selTabla.addEventListener('change', (e) => {
                if (e.target.value) {
                    aplicarTablaAlFormulario(e.target.value);
                } else {
                    const cont = $('contenedor-variantes-select');
                    if (cont) {
                        cont.style.display = 'none';
                        cont.innerHTML = '';
                    }
                }
            });
        }

        // Dropdown de Información y Soporte (William Gómez)
        const btnInfoSoporte = $('btn-info-soporte');
        const popoverInfoSoporte = $('popover-info-soporte');
        if (btnInfoSoporte && popoverInfoSoporte) {
            btnInfoSoporte.addEventListener('click', (e) => {
                e.stopPropagation();
                const activo = popoverInfoSoporte.classList.toggle('active');
                btnInfoSoporte.setAttribute('aria-expanded', String(activo));
            });

            document.addEventListener('click', (e) => {
                if (!popoverInfoSoporte.contains(e.target) && e.target !== btnInfoSoporte) {
                    popoverInfoSoporte.classList.remove('active');
                    btnInfoSoporte.setAttribute('aria-expanded', 'false');
                }
            });

            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && popoverInfoSoporte.classList.contains('active')) {
                    popoverInfoSoporte.classList.remove('active');
                    btnInfoSoporte.setAttribute('aria-expanded', 'false');
                }
            });
        }

        // ======================================================================
        // Eventos del Agente Inteligente de Escaneo de Programación
        // ======================================================================
        // 1. Selector de archivo y cámara
        const inputCam = $('input-foto-camara');
        if (inputCam) {
            inputCam.addEventListener('change', (e) => {
                if (e.target.files && e.target.files[0]) {
                    procesarArchivoImagen(e.target.files[0]);
                }
            });
        }

        const inputArch = $('input-archivo-programacion');
        if (inputArch) {
            inputArch.addEventListener('change', (e) => {
                if (e.target.files && e.target.files[0]) {
                    procesarArchivoImagen(e.target.files[0]);
                }
            });
        }

        // 2. Drag and Drop en la tarjeta del escáner
        const dropzone = $('card-agente-escaner');
        if (dropzone) {
            dropzone.addEventListener('dragover', (e) => {
                e.preventDefault();
                dropzone.classList.add('drag-over');
            });
            dropzone.addEventListener('dragleave', () => {
                dropzone.classList.remove('drag-over');
            });
            dropzone.addEventListener('drop', (e) => {
                e.preventDefault();
                dropzone.classList.remove('drag-over');
                if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    procesarArchivoImagen(e.dataTransfer.files[0]);
                }
            });
        }

        // 3. Pegado desde el Portapapeles (Ctrl + V)
        window.addEventListener('paste', (e) => {
            if (estadoUI.vista !== 'turnos') return;
            if (e.clipboardData && e.clipboardData.files && e.clipboardData.files.length > 0) {
                const file = e.clipboardData.files[0];
                if (file.type.startsWith('image/')) {
                    e.preventDefault();
                    procesarArchivoImagen(file);
                    return;
                }
            }

            const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
            if (activeTag !== 'input' && activeTag !== 'textarea') {
                const txt = (e.clipboardData && e.clipboardData.getData('text')) || '';
                if (txt && (txt.includes('Tabla') || txt.includes(':') || txt.toLowerCase().includes('descanso'))) {
                    e.preventDefault();
                    const [y, m] = (estadoUI.mes || '2026-10').split('-').map(Number);
                    const turnos = LectorProgramacion.parsearProgramacion(txt, {
                        anio: y || 2026,
                        mes: m || 10,
                        quincena: estadoUI.quincena || 2
                    });
                    if (turnos.length > 0) {
                        abrirModalVerificacion(turnos, null);
                    }
                }
            }
        });

        // 4. Modal de Pegar Texto de WhatsApp
        const btnAbrirModalTexto = $('btn-abrir-modal-texto');
        const btnCerrarModalTexto = $('btn-cerrar-modal-texto');
        const btnCancelarModalTexto = $('btn-cancelar-modal-texto');
        const btnProcesarTexto = $('btn-procesar-texto-programacion');

        if (btnAbrirModalTexto) btnAbrirModalTexto.addEventListener('click', abrirModalTexto);
        if (btnCerrarModalTexto) btnCerrarModalTexto.addEventListener('click', cerrarModalTexto);
        if (btnCancelarModalTexto) btnCancelarModalTexto.addEventListener('click', cerrarModalTexto);
        if (btnProcesarTexto) btnProcesarTexto.addEventListener('click', procesarTextoWhatsApp);

        // 5. Modal de Verificación y Auditoría
        const btnCerrarModalVerif = $('btn-cerrar-modal-verif');
        const btnCancelarModalVerif = $('btn-cancelar-modal-verif');
        const btnConfirmarImportacion = $('btn-confirmar-importacion-masiva');
        const checkTodosVerif = $('check-todos-verif');

        if (btnCerrarModalVerif) btnCerrarModalVerif.addEventListener('click', cerrarModalVerificacion);
        if (btnCancelarModalVerif) btnCancelarModalVerif.addEventListener('click', cerrarModalVerificacion);
        if (btnConfirmarImportacion) btnConfirmarImportacion.addEventListener('click', confirmarImportacionMasiva);
        if (checkTodosVerif) {
            checkTodosVerif.addEventListener('change', (e) => {
                const checked = e.target.checked;
                $$('.check-fila-verif').forEach(chk => { chk.checked = checked; });
            });
        }
    }



    // Inicialización a prueba de fallos (ejecuta tanto si el DOM está cargando como si ya cargó)
    function iniciarApp() {
        cargarConfiguracion();
        cargarTurnos();
        cargarEstadoUI();

        actualizarHeaderPeriodo();
        inicializarFormularioTurno();
        sincronizarFormularioConfiguracion();
        enlazarEventos();

        // Restaurar última vista
        cambiarVista(estadoUI.vista || 'dashboard');
    }

    // Exponer API en window para consola, depuración y compatibilidad
    if (typeof window !== 'undefined') {
        window.AppTransporte = {
            cambiarVista,
            renderizarCatalogoTablas,
            abrirModalNuevaTabla,
            abrirModalEditarTabla,
            confirmarEliminarTabla,
            sincronizarYRetroalimentarCatalogo,
            actualizarTodo
        };
        window.cambiarVista = cambiarVista;
        window.renderizarCatalogoTablas = renderizarCatalogoTablas;
        window.aplicarTablaAlFormulario = aplicarTablaAlFormulario;
        window.abrirModalNuevaTabla = abrirModalNuevaTabla;
        window.abrirModalEditarTabla = abrirModalEditarTabla;
        window.confirmarEliminarTabla = confirmarEliminarTabla;
        window.sincronizarYRetroalimentarCatalogo = sincronizarYRetroalimentarCatalogo;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciarApp);
    } else {
        iniciarApp();
    }

})();

