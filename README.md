# Control de ingresos laborales (Colombia)

[![GitHub Pages](https://img.shields.io/badge/App%20en%20vivo-GitHub%20Pages-success?style=flat-square&logo=github)](https://williamgomez27.github.io/Control_Ingresos_Nomina/)
[![PWA Ready](https://img.shields.io/badge/PWA-100%25%20Offline-blue?style=flat-square&logo=pwa)](https://williamgomez27.github.io/Control_Ingresos_Nomina/)
[![Versión](https://img.shields.io/badge/Versi%C3%B3n-V2.0.0-0ea5e9?style=flat-square)](https://github.com/WilliamGomez27/Control_Ingresos_Nomina/releases)
[![Licencia](https://img.shields.io/badge/Uso-Personal%20y%20Laboral-informational?style=flat-square)](https://github.com/WilliamGomez27/Control_Ingresos_Nomina)

Aplicación web progresiva (PWA) de una sola página diseñada para llevar el control detallado, transparente y automático de los ingresos de un trabajador con pago **quincenal o mensual** en Colombia.

Calcula el neto estimado de cada período, clasifica automáticamente las horas ordinarias, recargos nocturnos (desde las **19:00** según Ley 2466 de 2025), dominicales/festivos (compensados o sin compensar) y horas extra, detecta domingos y días festivos oficiales de Colombia (Ley Emiliani) con gradualidad automática, liquida el auxilio de transporte y prestaciones sociales por ley y guarda todo el historial en tu dispositivo de manera **100% privada y offline**.

👉 **Accede a la aplicación en vivo:** [https://williamgomez27.github.io/Control_Ingresos_Nomina/](https://williamgomez27.github.io/Control_Ingresos_Nomina/)

---

## 🆕 Novedades de la Versión V2.0.0

- **🧩 Arquitectura Modular con Vite (`src/` → HTML único):** El código fuente pasó de un único HTML monolítico a módulos ES organizados (`src/js/` + `src/css/` + `src/index.html`) compilados con `vite-plugin-singlefile` hacia [index.html](index.html) y [Control de Ingresos_Talma.html](Control%20de%20Ingresos_Talma.html) (`sw.js` `mis-ingresos-v12`).
- **🔒 Consistencia al Recargar la Malla Laboral (`#modalMalla`):** Cada día importado desde malla guarda su huella programada (`prog`). Si vuelves a subir una malla actualizada del mismo mes:
  - Conserva automáticamente los días donde registraste horas extra, salidas reales, compensación puntual o novedades.
  - Actualiza únicamente los días que no modificaste y marca en revisión los conflictos reales.
- **✨ Interfaz Optimizada por Pestaña:**
  - **Resumen:** Reemplaza la casilla redundante de historial por **`Turnos del corte`**, mostrando el conteo real de turnos/novedades del período y acceso directo a la pestaña Turnos.
  - **Turnos:** Autoguardado inmediato al definir o modificar Entrada y Salida (sin botón redundante `Guardar Turno` en modo turno), chips de 1 toque para turnos frecuentes y tarjeta plegable `Registro Manual y Novedades` que se abre automáticamente al tocar un día vacío (`+`) o `✏️ Editar` desde el Zoom.
  - **Historial:** Retira el formulario manual de horas extra; muestra **Recargos y horas extra de la quincena** en tarjetas limpias de solo lectura y colapsa el **Historial de Períodos Guardados** en un menú desplegable con el **Neto estimado** por período.
  - **Ajustes:** Jornada semanal fijada en **42 horas / Divisor 210** (Ley 2101) y recargo nocturno fijado desde las **19:00 hasta las 06:00** (Ley 2466 de 2025); la sección **Modalidad de Pago y Corte** inicia plegada con su resumen activo en el encabezado.
- **📸 Lector de Malla Laboral Talma y Modal Zoom:** Pantallazos móvil/web (`Ctrl+V` o adjunto), fallback visual 100% offline + OCR bajo demanda (`tesseract.js`), ajuste rápido de horas extra (`Base`, `+30m`, `+1h`, `+1h30m`, `+2h`) y selector `Auto / Comp. / Sin comp.` con autoguardado.
- **🖨️ Desprendible / Volante Oficial de Nómina (PDF):** Formato imprimible desde **Resumen** e **Historial** con devengados, deducciones, bases de seguridad social y anexo de turnos.
- **🔐 Secretos Fuera del Código Fuente (`.env.local`):** Variables sensibles de compilación (`VITE_TELEMETRIA_URL`, `VITE_LIC_SECRET`, `VITE_MASTER_DEV_KEY`, `VITE_PIN_ADMIN`) gestionadas fuera de Git mediante [.env.example](.env.example) + `.env.local` (con rechazo defensivo de claves vacías en `licencia.js`).
- **📈 Telemetría Técnica Anónima Opcional (`telemetria.js`):** Si se configura `VITE_TELEMETRIA_URL` en compilación, envía máximo **1 ping técnico diario** en segundo plano (`mode: "no-cors"`) sin afectar el modo offline y sin enviar salarios, turnos ni datos personales.
- **🚍 Módulo Independiente `transporte_masivo/`:** Sistema especializado para conductores de transporte masivo en Colombia (SITP / TransMilenio) con turnos partidos (*Pico y Valle*), alistamiento en patio y bolsa semanal de 42 horas.

---

## 📦 Control de Versiones y Retorno a Versión Anterior

Para mantener trazabilidad y poder regresar de forma segura a una versión estable previa:

| Tag / Referencia Git | Commit | Descripción |
|---|---|---|
| **`v1.0.0`** | `c6c84fd` | Versión estable inicial en producción (archivo HTML monolítico). |
| **`V1.0.5`** | `99543eb` | Malla Talma OCR, pago mensual/quincenal, volante PDF oficial y Zoom rápido. |
| **`V2.0.0`** | `4bfd8e9` | Integración modular con Vite (`src/` + `vite-plugin-singlefile`). |
| **`main`** | *(actual)* | Correcciones en Turnos/Malla, interfaz optimizada, `.env.local`, telemetría anónima y módulo `transporte_masivo/`. |

En caso de requerir consultar o restaurar una versión anterior:
```bash
# Consultar una versión anterior sin alterar main
git checkout V1.0.5

# O restaurar los compilados de producción desde un tag en una nueva confirmación
git checkout V1.0.5 -- index.html "Control de Ingresos_Talma.html"
```

---

## 🌟 Características Principales

- **📱 Diseño 100% Responsivo Móvil:** Adaptada a pantallas de celulares (desde 360px de ancho) con campos táctiles a 16px para evitar zoom involuntario en iOS y Android.
- **💾 Persistencia Inteligente de Período:** Recuerda la última quincena, filtro, pestaña y métrica consultada; guarda automáticamente al pasar la app a segundo plano y protege la pantalla con aviso de recuperación ante fallos inesperados.
- **📲 Soporte PWA Oficial (Instalación Nativa):** `manifest.json` + Service Worker (`sw.js`) con actualización en segundo plano y aviso de nueva versión disponible.
- **📅 Registro de Novedades y Ajustes de Nómina (Pantalla Turnos):**
  - 🏖️ **Días de Descanso Remunerado:** Incluidos al 100% dentro del salario ordinario (`$0` descuento).
  - 🚫 **Ausencias No Remuneradas:** Descuento configurable de salario básico (`salario ÷ 30`) y auxilio de transporte (`auxilio ÷ 30`).
  - 🩺 **Incapacidades Médicas:** Opción de 66.67% (con piso constitucional de 1 SMMLV diario) o 100% (ARL / accidente laboral), con soporte de **rango de fechas**.
- **🔄 Sincronización Multidispositivo:** Por código protegido en bloque monospaciado para WhatsApp (GZIP / Base64 / JSON), pegado rápido del portapapeles, **Código QR**, **Nube Privada** (GitHub Gist) y respaldo JSON / Excel CSV (UTF-8 con BOM).
- **🇨🇴 Detección Automática de Festivos y Recargos:** Ley Emiliani y cálculo astronómico de Pascua integrados; nocturno, dominical/festivo y horas extra calculados directamente desde Turnos y mostrados en solo lectura dentro de Historial.
- **🎨 Resumen con Colores por Concepto:** Las casillas y la barra proporcional comparten la paleta por categoría (salario azul, extras/recargos verde, auxilio turquesa, deducciones rojo).

---

## 📊 Reglas de Liquidación y Cálculo

| Concepto | Regla y Base Legal |
|---|---|
| **Valor de la hora ordinaria** | Salario mensual ÷ **210** (jornada legal de 42 h semanales · Ley 2101) |
| **Salario del pago (nominal)** | Salario mensual ÷ 2 (quincenal) o Salario mensual completo (mensual) |
| **Día de descanso remunerado** | Incluido al 100% en el salario ordinario (`$0` descuento de nómina) |
| **Día de ausencia no remunerada** | Descuenta `salario ÷ 30` en salario básico y `auxilio ÷ 30` en auxilio de transporte |
| **Incapacidad médica (General 66.67%)** | Reconoce 66.67% diario con **piso legal de 1 SMMLV diario** (`SMMLV ÷ 30`). Descuenta el ajuste salarial y auxilio de transporte por no desplazamiento |
| **Incapacidad médica (Laboral 100%)** | Reconoce el 100% del valor día (`salario ÷ 30`). Descuenta auxilio de transporte por no desplazamiento |
| **Auxilio de transporte legal** | Proporcional al período (quincenal o mensual) si salario ≤ 2 SMMLV, ajustado por días no laborados |
| **Recargo nocturno** | +35 % sobre la hora ordinaria desde las **19:00 hasta las 06:00** (Ley 2466 de 2025) |
| **Recargo dominical y festivo** | Gradualidad Ley 2466/2025 (+75% hasta jun-2025, +80% jul-2025, +90% jul-2026, +100% jul-2027); festivos oficiales sin compensar (+190% en jul-2026+) según regla Talma configurable |
| **Recargo nocturno festivo** | +35 % + tasa dominical (+125 % compensado / +225 % sin compensar desde jul-2026) |
| **Hora extra diurna / nocturna** | Diurna +25 % · Nocturna +75 % (en dominical/festivo suma la tasa vigente del período) |
| **Salud y pensión** | 4 % y 4 % de la base real de cotización del pago |
| **Fondo de solidaridad** | Progresivo (1 % a 2 %) según el IBC mensual (desde 4 SMMLV) |
| **Neto estimado a pagar** | Salario ajustado + Extras + Recargos + Bonificación + Auxilio ajustado − Deducciones |

---

## 📲 Cómo Instalar la Aplicación en tu Dispositivo

### 1. Desde GitHub Pages (Recomendado para celulares y PC)
Al abrir la app en [https://williamgomez27.github.io/Control_Ingresos_Nomina/](https://williamgomez27.github.io/Control_Ingresos_Nomina/):

- **En Android (Chrome / Edge):** Menú **(⋮)** → **"Instalar aplicación"** o **"Agregar a la pantalla principal"** (o botón **📲 Instalar** en la barra superior).
- **En iPhone / iPad (Safari):** Botón **Compartir** (⬆️) → **"Agregar al inicio" (Add to Home Screen ➕)**.
- **En PC (Chrome / Edge / Brave):** Icono **⊕** en la barra de direcciones o **(⋮) → Instalar Mis Ingresos**.

### 2. Desde Archivo Local en la Computadora (`file:///`)
Si usas directamente [Control de Ingresos_Talma.html](Control%20de%20Ingresos_Talma.html) desde tu disco duro:
- Ve a **Ajustes → Instalación y Acceso Directo → "🖥️ Descargar Acceso Directo (.url)"**.

---

## 🛠️ Estructura del Proyecto

El código fuente principal está en `src/` y se compila con **Vite** (`vite-plugin-singlefile`) hacia un HTML único para GitHub Pages y distribución portable:

```text
Control_Ingresos_Nomina/
├── src/                            # Código fuente modular (app principal)
│   ├── index.html                  # Estructura HTML base
│   ├── css/                        # Estilos modulares
│   │   ├── base.css                # Variables, tema claro/oscuro, diseño base
│   │   ├── componentes.css         # Tarjetas, modales, Zoom, calendario, prestaciones
│   │   ├── impresion.css           # Formato de desprendible PDF oficial
│   │   └── malla.css               # Estilos del lector de malla Talma
│   └── js/                         # 16 módulos ES organizados por responsabilidad
│       ├── config.js               # Constantes legales (SMMLV, AUX, 19:00, div 210) y variables env
│       ├── state.js                # Estado compartido, almacenamiento seguro (LS) y hooks
│       ├── utils.js                # Formateadores, rangos de corte, toast y modales
│       ├── festivos.js             # Algoritmo oficial de festivos de Colombia
│       ├── datos.js                # Saneamiento, huella prog de malla, lectura/escritura
│       ├── calculos.js             # Clasificación de turnos, recargos, extras e IBC
│       ├── prestaciones.js         # Prima, cesantías, intereses y vacaciones
│       ├── calendario.js           # Grilla semanal, autoguardado, turnos frecuentes y Modal Zoom
│       ├── resumen.js              # Resumen, historial desplegable, recargos solo vista y ajustes
│       ├── volante.js              # Copia para WhatsApp y desprendible PDF
│       ├── sync.js                 # Sincronización por código, QR, JSON, CSV y Gist
│       ├── malla.js                # Lector OCR de malla Talma y consistencia al recargar
│       ├── instalacion.js          # Modal de instalación PWA y acceso directo
│       ├── licencia.js             # Protección de autoría, guión automático y licenciamiento
│       ├── telemetria.js           # Ping diario técnico anónimo (opcional según .env.local)
│       └── main.js                 # Punto de entrada, Service Worker e inicialización
├── transporte_masivo/              # App paralela para conductores SITP / TransMilenio
│   ├── index.html                  # Interfaz operativa Transporte Masivo Pro
│   ├── css/styles.css              # Tema Dark Cockpit y diseño responsive
│   ├── js/                         # app.js, calculos.js, festivos.js, lector_programacion.js, tablas.js
│   ├── tests/test_masivo.js        # Suite automatizada independiente (21/21)
│   ├── compilar_portable.js        # Empaquetador portable de transporte masivo
│   ├── Control_Transporte_Masivo_Portable.html
│   └── README.md                   # Documentación específica del módulo
├── index.html                      # Compilado único para GitHub Pages y PWA
├── Control de Ingresos_Talma.html  # Copia compilada idéntica para uso local
├── manifest.json                   # Manifiesto oficial PWA
├── sw.js                           # Service Worker (estrategia red primero + caché offline)
├── icons/                          # Iconos PWA (SVG y PNG 192x192 / 512x512)
├── vite.config.mjs                 # Configuración de Vite (envDir en raíz y single-file build)
├── package.json                    # Scripts: npm run dev / npm run build / npm test
├── test.js                         # Suite de pruebas automatizadas (159/159)
├── .env.example                    # Plantilla vacía de variables de entorno para compilación
├── .gitignore                      # Excluye .env.local, scripts/ y herramientas locales de licencias
├── README.md                       # Documentación principal del proyecto
└── SECURITY.md                     # Política de seguridad del repositorio
```

### Flujo de desarrollo y compilación
```bash
# 1. Instalar dependencias (solo la primera vez)
npm install

# 2. Opcional para compilado productivo completo: crear .env.local a partir de .env.example
cp .env.example .env.local

# 3. Desarrollo local, compilación y pruebas
npm run dev                         # Servidor local con recarga instantánea sobre src/
npm run build                       # Compila src/ en un solo HTML (index.html y Control de Ingresos_Talma.html)
npm test                            # Ejecuta las 159 pruebas automatizadas de la app principal
node transporte_masivo/tests/test_masivo.js  # Ejecuta las 21 pruebas del módulo Transporte Masivo
```

---

## 🔒 Privacidad y Almacenamiento

- **Tus datos laborales se quedan en tu dispositivo:** Turnos, salarios, bonificaciones, novedades y deducciones viven exclusivamente en tu navegador (`localStorage`), sin enviarse a servidores de terceros (salvo que uses manualmente tu propio GitHub Gist o enlaces de sincronización).
- **Estadística técnica mínima (sin datos personales):** Cuando se compila con `VITE_TELEMETRIA_URL` en `.env.local`, la app puede enviar máximo una vez al día un registro técnico anónimo (`deviceId`, versión, fecha y modo `pwa/web/local`) en segundo plano y sin bloquear el uso offline.
- **Funcionamiento Offline y OCR Opcional:** Toda la lógica salarial y la detección visual de grilla/descansos de la malla funcionan 100% sin internet; únicamente el lector OCR carga `tesseract.js` bajo demanda cuando hay conexión.
- **Copias de Seguridad Fáciles:** Exporta o restaura tus datos en JSON o Excel/CSV en cualquier momento desde **Ajustes → Copia de Seguridad**.
