/**
 * compilar_portable.js
 * Generador automático de archivo único (Single-File Portable HTML)
 * 
 * Empaqueta todos los módulos (CSS + JS + HTML) en un único archivo
 * autónomo: 'Control_Transporte_Masivo_Portable.html'.
 * 
 * Ejecutar con:
 * node compilar_portable.js
 */

const fs = require('fs');
const path = require('path');

const baseDir = __dirname;
const htmlPath = path.join(baseDir, 'index.html');
const cssPath = path.join(baseDir, 'css', 'styles.css');
const festivosPath = path.join(baseDir, 'js', 'festivos.js');
const calculosPath = path.join(baseDir, 'js', 'calculos.js');
const tablasPath = path.join(baseDir, 'js', 'tablas.js');
const lectorPath = path.join(baseDir, 'js', 'lector_programacion.js');
const appPath = path.join(baseDir, 'js', 'app.js');

const outputPath = path.join(baseDir, 'Control_Transporte_Masivo_Portable.html');

console.log('📦 Iniciando compilación de Transporte Masivo Pro a archivo único portable...');

let html = fs.readFileSync(htmlPath, 'utf8');
const css = fs.readFileSync(cssPath, 'utf8');
const festivos = fs.readFileSync(festivosPath, 'utf8');
const calculos = fs.readFileSync(calculosPath, 'utf8');
const tablas = fs.readFileSync(tablasPath, 'utf8');
const lector = fs.readFileSync(lectorPath, 'utf8');
const app = fs.readFileSync(appPath, 'utf8');

// 1. Reemplazar enlace CSS con etiqueta <style>
html = html.replace(
    '<link rel="stylesheet" href="css/styles.css">',
    () => `<style>\n${css}\n</style>`
);

// 2. Reemplazar enlaces JS con etiquetas <script>
const scriptsInlined = `
<script>
/* --- festivos.js --- */
${festivos}

/* --- calculos.js --- */
${calculos}

/* --- tablas.js --- */
${tablas}

/* --- lector_programacion.js --- */
${lector}

/* --- app.js --- */
${app}
</script>
`;

html = html.replace(
    /<!-- Scripts Modulares -->[\s\S]*?<\/body>/i,
    () => `<!-- Scripts Empaquetados en Archivo Único -->\n${scriptsInlined}\n</body>`
);

fs.writeFileSync(outputPath, html, 'utf8');
const stats = fs.statSync(outputPath);
const kb = (stats.size / 1024).toFixed(1);

console.log(`✅ ¡Compilación exitosa! Archivo generado:`);
console.log(`   📄 ${outputPath} (${kb} KB)`);
console.log(`   Listo para abrir sin conexión o enviar por WhatsApp/correo.`);
