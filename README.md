# Control de ingresos laborales (Colombia)

[![GitHub Pages](https://img.shields.io/badge/App%20en%20vivo-GitHub%20Pages-success?style=flat-square&logo=github)](https://williamgomez27.github.io/Control_Ingresos_Nomina/)
[![PWA Ready](https://img.shields.io/badge/PWA-100%25%20Offline-blue?style=flat-square&logo=pwa)](https://williamgomez27.github.io/Control_Ingresos_Nomina/)
[![Versión](https://img.shields.io/badge/Versi%C3%B3n-V2.0.0-0ea5e9?style=flat-square)](https://github.com/WilliamGomez27/Control_Ingresos_Nomina/releases)
[![Licencia](https://img.shields.io/badge/Uso-Personal%20y%20Laboral-informational?style=flat-square)](https://github.com/WilliamGomez27/Control_Ingresos_Nomina)

Aplicación web progresiva (PWA) de una sola página diseñada para llevar el control detallado, transparente y automático de los ingresos de un trabajador con pago **quincenal o mensual** en Colombia.

Calcula el neto estimado de cada período, clasifica automáticamente las horas ordinarias, recargos nocturnos, dominicales/festivos (compensados o sin compensar) y horas extra, detecta domingos y días festivos oficiales de Colombia (Ley Emiliani) con gradualidad automática de la Ley 2466 de 2025, liquida el auxilio de transporte y prestaciones sociales por ley y guarda todo el historial en tu propio dispositivo de manera **100% privada y offline**.

👉 **Accede a la aplicación en vivo:** [https://williamgomez27.github.io/Control_Ingresos_Nomina/](https://williamgomez27.github.io/Control_Ingresos_Nomina/)

---

## 🆕 Novedades de la Versión V1.0.5

- **📸 Lector de Malla Laboral Talma (`#modalMalla`):** Permite adjuntar o pegar (`Ctrl+V`) el pantallazo de la malla mensual (vista móvil y web) para detectar visualmente días de turno, puestos y días libres (`L`), con carga bajo demanda de OCR (`tesseract.js`) cuando hay conexión y fallback visual 100% offline.
- **🏢 Regla Talma (Festivos Sin Compensar) y Modalidad Quincenal / Mensual:** Soporte completo para frecuencia de pago **Quincenal** (1–15 / 16–30) o **Mensual** (30 días consolidados), configuración rápida Talma (`btnPresetTalmaCorte`) y diferenciación automática entre domingos compensados y festivos oficiales sin compensar (`190%` / `225%` en 2026-07+), anulable por día desde el Modal Zoom.
- **🔍 Modal Zoom v5 Mejorado:** Desglose detallado de recargos y horas en pesos (`$`), botones de ajuste rápido de horas extra con autoguardado (`Base`, `+30 min`, `+1 hora`, `+1h 30m`, `+2 horas`) y selector `Auto / Comp. / Sin comp.` con tasas dinámicas según año.
- **🖨️ Desprendible / Volante Oficial de Nómina (PDF):** Nuevo formato imprimible de alta fidelidad desde **Resumen** y **Detalles** con tabla de devengados/deducciones, bases de seguridad social y anexo de turnos del corte.
- **🛠️ Correcciones de Calidad y Estabilidad (V1.0.5):**
  - Aviso visual en la PWA cuando hay una nueva versión disponible (`sw.js` `mis-ingresos-v5`) con botón de recarga directa.
  - Definidas las variables CSS `--ok`, `--err` y `--warn` para modo claro y oscuro.
  - Sincronización bidireccional garantizada entre el campo total `Otras deducciones` (`#otras`) y el desglose detallado (`dedDetalle`).
  - Limpieza robusta en sincronización (`descomprimirPayload`) para mensajes copiados completos desde WhatsApp con prefijo de chat y bloque monospaciado.
  - Cálculo exacto en minutos enteros dentro de `clasif()` para evitar residuos de punto flotante al descontar el break.
  - Cálculo corregido de promedio variable en **Prestaciones Sociales** para modalidad `vencida` y `mensual`, exportación CSV mensual sin duplicados, corrección de etiqueta en volante impreso (`1.90` sin `%`) y saneamiento/escapado reforzado en turnos recientes y almacenamiento seguro (`LS`).

---

## 📦 Control de Versiones y Retorno a Versión Anterior

Para mantener trazabilidad y poder regresar de forma segura a la versión estable previa en producción:

| Tag Git | Commit | Descripción |
|---|---|---|
| **`v1.0.0`** | `c6c84fd` | Versión estable anterior en producción (base previa a V1.0.5). |
| **`V1.0.5`** | `99543eb` | Versión combinada con Malla Talma, Pago Mensual/Quincenal, Volante PDF oficial, Zoom rápido y correcciones de integridad/calidad. |
| **`V2.0.0`** | *(actual)* | Consistencia de datos al recargar Malla Talma y arquitectura modular en `src/` compilada a un único HTML con Vite (`mis-ingresos-v6`). |

En caso de requerir volver a la versión anterior en producción:
```bash
# Consultar la versión anterior sin alterar main
git checkout v1.0.0

# O restaurar los archivos productivos a v1.0.0 en una nueva confirmación
git checkout v1.0.0 -- index.html "Control de Ingresos_Talma.html"
```

---

## 🌟 Novedades y Características Principales

- **📱 Diseño 100% Responsivo Móvil:** Adaptada perfectamente a pantallas de celulares (desde 360px de ancho) sin necesidad de activar el "modo navegador / vista de escritorio". Incluye tipografía táctil a 16px para evitar el zoom involuntario de iOS y Android.
- **💾 Persistencia Inteligente de Período:** Al cerrar y reiniciar el navegador, la aplicación recuerda automáticamente la última quincena en la que trabajaste o te posiciona en el período más reciente con datos registrados. ¡Nunca más verás una quincena en blanco por error!
- **📲 Soporte PWA Oficial (Instalación Nativa):** Cuenta con `manifest.json` y Service Worker (`sw.js`) con soporte de caché. Al abrirla desde GitHub Pages, el navegador activa automáticamente la opción **"Instalar aplicación"** en el menú de los 3 puntos (o el botón en la barra de direcciones).
- **📅 Registro de Novedades y Ajustes de Nómina (Pantalla Turnos):**
  - 🏖️ **Días de Descanso Remunerado:** Días libres o compensatorios que forman parte del salario pactado ($0 descuento).
  - 🚫 **Ausencias No Remuneradas:** Descuenta proporcionalmente los días de salario básico (`salario ÷ 30`) y el auxilio de transporte por no desplazamiento (`auxilio ÷ 30`).
  - 🩺 **Incapacidades Médicas:** Liquidación conforme a la ley colombiana con opción de 66.67% (con piso constitucional de 1 SMMLV diario para proteger el ingreso mínimo) o 100% (origen laboral / ARL o empresa), ajustando automáticamente el salario ordinario y el auxilio de transporte correspondiente.
  - Soporte de **rango de fechas** para registrar incapacidades o descansos de varios días con un solo clic.
- **🔄 Sincronización Multidispositivo Mejorada (WhatsApp / QR / Nube):**
  - **Por Código:** Nuevo botón **📲 Enviar por WhatsApp** que protege el código dentro de un bloque monospaciado (` ``` `) para que WhatsApp no altere caracteres ni guiones bajos.
  - **Pegado Rápido:** Botón **📋 Pegar del portapapeles** para insertar el código transferido en 1 toque.
  - **Autodetección:** El sistema reconoce automáticamente si el código es GZIP comprimido, Base64 o JSON plano, limpiando cualquier encabezado de chat.
  - **Código QR:** Escanea y transfiere turnos entre tu computadora y tu celular.
  - **Nube Privada:** Respaldo y sincronización automática usando tu propia cuenta de GitHub Gist.
- **🇨🇴 Detección Automática de Festivos de Colombia:** Algoritmo integrado con la Ley Emiliani y cálculo astronómico de Pascua para detectar festivos oficiales y domingos sin necesidad de marcarlos manualmente.
- **🌙 Recargos Automáticos de Turnos:** *Nocturno (35%)*, *Dominical/Festivo (90% según reforma)* y *Nocturno Festivo (125%)* se acumulan automáticamente desde los horarios registrados.
- **📄 Volante de Pago y Copia de Seguridad:** Copia en formato WhatsApp el desglose salarial, exporta a Excel en formato CSV en español (separador punto y coma, UTF-8 con BOM) o descarga respaldos completos en formato JSON.
- **🗓️ Calendario Compacto de la Quincena (Pantalla Turnos):** Los 15 días caben en una sola vista, con colores por tipo (turno, descanso, ausencia, incapacidad). Toca un día para registrarlo o editarlo. Para cargar rápido, escribe solo la hora de entrada: la salida se completa sola y el formulario pasa al día siguiente. El detalle día por día queda plegado.
- **💾 Guardado Explícito de Horas Extra Manuales:** Botón **Guardar horas extra** o tecla **Enter**, con confirmación visible (hora y detalle guardado) y aviso de "cambios sin guardar".
- **🎨 Resumen con Colores por Concepto:** Las casillas usan los mismos colores de la barra de devengado (salario azul, extras y recargos verde, auxilio turquesa, deducciones rojo).
- **🛡️ Reapertura Robusta:** Además de la quincena, recuerda la pestaña y la casilla que estabas viendo; guarda al pasar la app a segundo plano; y si el navegador bloquea el almacenamiento o ocurre un error inesperado, muestra un aviso con el detalle en lugar de dejar la pantalla a medias.

---

## 📊 Reglas de Liquidación y Cálculo

| Concepto | Regla y Base Legal |
|---|---|
| **Valor de la hora ordinaria** | Salario mensual ÷ Divisor (210 h para jornada de 42 h semanales, configurable a 220h, 230h o 240h) |
| **Salario del pago (nominal)** | Salario mensual ÷ 2 (quincenal) o Salario mensual completo (mensual) |
| **Día de descanso remunerado** | Incluido al 100% en el salario ordinario ($0 descuento de nómina) |
| **Día de ausencia no remunerada** | Descuenta `salario ÷ 30` en salario básico y `auxilio ÷ 30` en auxilio de transporte |
| **Incapacidad médica (General 66.67%)** | Reconoce 66.67% diario con **piso legal de 1 SMMLV diario** (`SMMLV ÷ 30`). Descuenta el ajuste en salario y el auxilio de transporte por no desplazamiento |
| **Incapacidad médica (Laboral 100%)** | Reconoce el 100% del valor día (`salario ÷ 30`). Descuenta auxilio de transporte por no desplazamiento |
| **Auxilio de transporte legal** | Proporcional al período (mitad quincenal o completo mensual) si el salario ≤ 2 SMMLV, ajustado por días no laborados |
| **Recargo nocturno** | +35 % sobre la hora ordinaria (configurable a las 19:00 o 20:00 según empresa) |
| **Recargo dominical y festivo** | Gradualidad Ley 2466/2025 (+75% hasta jun-2025, +80% jul-2025, +90% jul-2026, +100% jul-2027); festivos oficiales sin compensar (+190% en jul-2026+) según regla Talma configurable |
| **Recargo nocturno festivo** | +35 % + tasa dominical (+125 % compensado / +225 % sin compensar desde jul-2026) |
| **Hora extra diurna** | Hora ordinaria + 25 % |
| **Hora extra nocturna** | Hora ordinaria + 75 % |
| **Horas extra dominicales y festivas** | Se suma el 90 % al recargo de la hora extra |
| **Salud y pensión** | 4 % y 4 % de la base real de cotización del pago |
| **Fondo de solidaridad** | Progresivo (1 % a 2 %) según el IBC mensual (a partir de 4 SMMLV) |
| **Neto estimado a pagar** | Salario ajustado + Extras + Recargos + Bonificación + Auxilio ajustado − Deducciones |

---

## 📲 Cómo Instalar la Aplicación en tu Dispositivo

### 1. Desde GitHub Pages (Recomendado para celulares y PC)
Al abrir la app en [https://williamgomez27.github.io/Control_Ingresos_Nomina/](https://williamgomez27.github.io/Control_Ingresos_Nomina/):

- **En Android (Chrome / Edge):** Toca los **tres puntos (⋮)** en la esquina superior y pulsa **"Instalar aplicación"** o **"Agregar a la pantalla principal"** (o presiona el botón **📲 Instalar** en la barra superior).
- **En iPhone / iPad (Safari):** Pulsa el botón **Compartir** (cuadrado con flecha hacia arriba ⬆️) y selecciona **"Agregar al inicio" (Add to Home Screen ➕)**.
- **En PC (Chrome / Edge / Brave):** Haz clic en el icono de instalación **💻⊕** en la barra de direcciones o en el menú **(⋮) → Instalar Control de Ingresos Laborales**.

### 2. Desde Archivo Local en la Computadora (`file:///`)
Si ejecutas el archivo HTML directamente desde tu disco duro sin internet:
- Ve a la pestaña **Ajustes → Instalación y Acceso Directo**.
- Haz clic en **"📥 Descargar Acceso Directo (.url)"**.
- Arrastra el archivo descargado a tu Escritorio para abrir la aplicación con un doble clic.

---

## 🛠️ Estructura del Proyecto

El código fuente está organizado en módulos dentro de `src/` y se compila con **Vite** (`vite-plugin-singlefile`) hacia un archivo HTML autónomo para GitHub Pages y uso local:

```text
Control_Ingresos_Nomina/
├── src/                            # Código fuente modular (desarrollo)
│   ├── index.html                  # Estructura HTML de la aplicación
│   ├── css/                        # Hojas de estilo separadas
│   │   ├── base.css                # Variables, tema claro/oscuro, diseño base
│   │   ├── componentes.css         # Tarjetas, modales, Zoom, calendario, prestaciones
│   │   ├── impresion.css           # Formato de desprendible PDF oficial
│   │   └── malla.css               # Estilos del lector de malla Talma
│   └── js/                         # Módulos ES organizados por responsabilidad
│       ├── config.js               # Constantes legales (SMMLV, AUX, Ley 2466) y reglas
│       ├── state.js                # Estado compartido, almacenamiento seguro (LS) y hooks
│       ├── utils.js                # Formateadores, rangos de corte, toast y modales
│       ├── festivos.js             # Algoritmo oficial de festivos de Colombia
│       ├── datos.js                # Saneamiento, lectura/escritura y migraciones
│       ├── calculos.js             # Clasificación de turnos, recargos, extras e IBC
│       ├── prestaciones.js         # Prima, cesantías, intereses y vacaciones
│       ├── calendario.js           # Grilla semanal, turnos frecuentes y Modal Zoom
│       ├── resumen.js              # Resumen, historial, detalles y ajustes
│       ├── volante.js              # Copia para WhatsApp y desprendible PDF
│       ├── sync.js                 # Sincronización por código, QR, JSON, CSV y Gist
│       ├── malla.js                # Lector OCR de malla Talma y consistencia al recargar
│       ├── instalacion.js          # Modal de instalación PWA y acceso directo
│       ├── licencia.js             # Protección de autoría y licenciamiento
│       └── main.js                 # Punto de entrada e inicialización
├── index.html                      # Compilado único para GitHub Pages y PWA
├── Control de Ingresos_Talma.html  # Copia compilada idéntica para uso local
├── manifest.json                   # Manifiesto oficial PWA (iconos, temas, inicio)
├── sw.js                           # Service Worker (red primero; sin conexión usa la copia guardada)
├── icons/                          # Iconos PWA (SVG y PNG 192x192 / 512x512)
├── vite.config.mjs                 # Configuración de Vite (desarrollo y single-file build)
├── package.json                    # Scripts: npm run dev / npm run build / npm test
├── test.js                         # Suite de pruebas automatizadas sobre módulos y compilado
├── generador_licencias.html        # Utilidad local de licencias por dispositivo
├── licencias.js                    # Módulo auxiliar de licencias
├── README.md                       # Documentación y control de versiones del proyecto
└── SECURITY.md                     # Política de seguridad del repositorio
```

### Flujo de desarrollo y compilación
```bash
npm install      # Instala Vite y vite-plugin-singlefile (solo una vez)
npm run dev      # Servidor local con recarga instantánea sobre src/
npm test         # Ejecuta las pruebas automatizadas sobre src/js/ y el compilado
npm run build    # Compila src/ en un solo HTML y actualiza index.html y Control de Ingresos_Talma.html
```

---

## 🔒 Privacidad y Almacenamiento

- **100% Privado:** Tus jornadas, horas y salarios **nunca salen de tu dispositivo** a servidores de terceros ni analíticas.
- **Funcionamiento Offline y OCR Opcional:** Toda la lógica salarial y la detección visual de grilla/descansos de la malla funcionan 100% offline en tu navegador; únicamente el reconocimiento automático de texto (OCR) en el lector de malla carga `tesseract.js` bajo demanda cuando hay conexión.
- **Copias de Seguridad Fáciles:** Puedes respaldar todos tus datos en cualquier momento descargando tu archivo JSON desde **Ajustes → Copia de Seguridad**.
