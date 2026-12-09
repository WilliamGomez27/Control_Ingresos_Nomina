# 🚍 Transporte Masivo Pro (SITP / TransMilenio)

> **Sistema Especializado de Control de Turnos Partidos, Tablas de Servicio, Bolsa Semanal (42h Ley 2101) y Liquidación de Nómina para Conductores de Transporte Masivo en Colombia.**

---

## 🎯 Propósito del Proyecto

El transporte masivo en Colombia (SITP Zonal, Troncal TransMilenio, Alimentadores, etc.) presenta complejidades operativas y legales únicas que los sistemas tradicionales de nómina no cubren:
1. **Turnos Partidos ("Pico y Valle" o Turno Cortado):** Dos bloques de conducción al día separados por un intervalo no remunerado (valle).
2. **Tablas de Servicio de Patio:** Conducción programada por códigos de tabla con horarios y rutas predeterminadas.
3. **Tiempos de Patio (Toma y Deje):** Alistamiento preoperacional computable (15 a 30 min antes) y entrega/cierre de bus en patio (15 min después).
4. **Bolsa Semanal de 42 Horas (Ley 2101 de 2021):** Jornadas diarias variables que se compensan dentro de la semana para determinar el déficit o superávit de horas extras semanales.
5. **Legislación Laboral Colombiana:** Cumplimiento estricto del Código Sustantivo del Trabajo (CST), Ley Emiliani (Ley 51 de 1983) para festivos y Ley 2466 de 2025 para recargos dominicales graduales (75%, 80%, 90%, 100%).

---

## 🏗️ Arquitectura Modular

```
transporte_masivo/
├── index.html                           # Estructura semántica Mobile-First
├── css/
│   └── styles.css                       # Tema Dark Cockpit de alta visibilidad, glassmorphism y diseño responsive
├── js/
│   ├── festivos.js                      # Motor astronómico de festivos colombianos (Ley Emiliani)
│   ├── calculos.js                      # Motor matemático de recargos minuto a minuto y bolsa 42h
│   ├── tablas.js                        # Catálogo de tablas de servicio (Zonal, Troncal, Alimentador)
│   └── app.js                           # Controlador de estado, persistencia localStorage y eventos UI
├── tests/
│   └── test_masivo.js                   # Suite de pruebas automatizadas (100% éxito)
├── compilar_portable.js                 # Compilador a archivo único portable
└── Control_Transporte_Masivo_Portable.html # Versión empaquetada autónoma (131 KB) lista para celular o WhatsApp
```

---

## ⚡ Comandos Útiles

- **Ejecutar Pruebas Automatizadas:**
  ```bash
  node tests/test_masivo.js
  ```
- **Compilar a Archivo Único Portable:**
  ```bash
  node compilar_portable.js
  ```
- **Abrir en el Navegador:**
  Doble clic en `index.html` o en `Control_Transporte_Masivo_Portable.html`.
