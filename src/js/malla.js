import { MES, RX_HORA } from "./config.js";
import { state, LS, $, uiHooks } from "./state.js";
import { p2, ym, K, esc, mostrarToast } from "./utils.js";
import { esFestivoColombia } from "./festivos.js";
import { guardar } from "./datos.js";
import { obtenerDiaPorFecha, pintarGrid, jornadas } from "./calendario.js";

// =============================================================
// LECTOR DE MALLA LABORAL TALMA (CALIBRADO v4 — MÓVIL Y WEB)
// =============================================================
let mallaTesseractPromise = null;
let mallaUltimoCanvas = null;
let mallaUltimaUrl = null;

export function mallaCargarTesseract() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (mallaTesseractPromise) return mallaTesseractPromise;
    mallaTesseractPromise = new Promise((resolve, reject) => {
        const sc = document.createElement("script");
        sc.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
        sc.onload = () => resolve(window.Tesseract);
        sc.onerror = () => {
            mallaTesseractPromise = null;
            reject(new Error("Sin conexión para cargar el lector OCR."));
        };
        document.head.appendChild(sc);
    });
    return mallaTesseractPromise;
}

export function mallaMinsTurnoCfg() {
    return Math.round((state.S.cfg.turno > 0 ? state.S.cfg.turno : 9.15) * 60);
}

export function mallaParseDuracionMinutos(val) {
    const s = String(val || "").trim();
    const mHM = s.match(/^(\d{1,2})\s*[:hH]\s*(\d{1,2})$/);
    if (mHM) {
        const mins = Number(mHM[1]) * 60 + Number(mHM[2]);
        if (mins >= 60 && mins <= 960) return mins;
    }
    const dec = parseFloat(s.replace(",", "."));
    if (Number.isFinite(dec) && dec >= 1 && dec <= 16) return Math.round(dec * 60);
    return mallaMinsTurnoCfg();
}

export function mallaFormatearMinutosHM(mins) {
    const m = Math.max(60, Math.round(mins));
    return Math.floor(m / 60) + ":" + p2(m % 60);
}

export function mallaSumarMinutosHora(horaStr, minsASumar) {
    if (!RX_HORA.test(horaStr)) return "";
    const [h, m] = horaStr.split(":").map(Number);
    const t = (h * 60 + m + minsASumar) % 1440;
    return p2(Math.floor(t / 60)) + ":" + p2(t % 60);
}

export function mallaAbrirModal(dispararSelector = false) {
    const mesBase = ($("mesTurnos") && $("mesTurnos").value) || state.M_turnos || state.M;
    $("mallaMes").value = mesBase;
    $("mallaDuracion").value = mallaFormatearMinutosHM(mallaMinsTurnoCfg());
    if (!mallaUltimoCanvas) {
        $("mallaResultadosBox").style.display = "none";
        $("mallaOcrEstado").style.display = "none";
        $("mallaAvisoMes").style.display = "none";
        $("mallaPreviewDetails").style.display = "none";
    } else if ($("mallaTablaBody") && $("mallaTablaBody").children.length) {
        $("mallaTablaBody").querySelectorAll("tr").forEach(tr => mallaPintarEstadoFila(tr));
        mallaActualizarContador();
    }
    $("modalMalla").classList.add("open");
    if (dispararSelector) {
        setTimeout(() => $("inputFileMalla").click(), 60);
    }
}

export function mallaCerrarModal() {
    $("modalMalla").classList.remove("open");
}

export async function mallaProcesarArchivo(file) {
    if (!file.type || !file.type.startsWith("image/")) {
        mostrarToast("⚠️ Selecciona una imagen (JPG, PNG o WebP)");
        return;
    }
    if (mallaUltimaUrl) URL.revokeObjectURL(mallaUltimaUrl);
    mallaUltimaUrl = URL.createObjectURL(file);
    $("mallaImgPreview").src = mallaUltimaUrl;
    $("mallaPreviewDetails").style.display = "block";
    $("dropZoneLabel").textContent = "📎 Imagen cargada (" + (file.name || "pantallazo") + ") · Toca para cambiar";

    try {
        const img = new Image();
        await new Promise((res, rej) => {
            img.onload = res;
            img.onerror = () => rej(new Error("No se pudo abrir la imagen."));
            img.src = mallaUltimaUrl;
        });

        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        mallaUltimoCanvas = canvas;

        await mallaAnalizarCanvas(canvas, false);
    } catch (err) {
        $("mallaOcrEstado").style.display = "block";
        $("mallaOcrTexto").textContent = "⚠️ " + err.message;
    }
}

export function mallaAgruparPicos(idxs, scores, gap) {
    if (!idxs.length) return [];
    const gs = [[idxs[0]]];
    for (let i = 1; i < idxs.length; i++) {
        const g = gs[gs.length - 1];
        if (idxs[i] <= g[g.length - 1] + gap) g.push(idxs[i]);
        else gs.push([idxs[i]]);
    }
    return gs.map(g => {
        let best = g[0];
        for (let k = 1; k < g.length; k++) {
            if (scores[g[k]] > scores[best]) best = g[k];
        }
        return best;
    });
}

// Detector de cuadrícula calibrado v4: soporta bordes muy claros (RGB 241), casillas vacías grises y 5 o 6 semanas
export function mallaDetectarGrilla(canvas, ctx) {
    const W = canvas.width;
    const H = canvas.height;
    const raw = ctx.getImageData(0, 0, W, H).data;
    const gray = new Float32Array(W * H);
    const isNeutral = new Uint8Array(W * H);

    for (let i = 0, p = 0; i < raw.length; i += 4, p++) {
        const r = raw[i], g = raw[i + 1], b = raw[i + 2];
        const lum = (r + g + b) / 3;
        gray[p] = lum;
        if (Math.abs(r - g) <= 12 && Math.abs(g - b) <= 12 && lum >= 150 && lum <= 246) {
            isNeutral[p] = 1;
        }
    }

    // 1. Líneas verticales por contraste local (rechaza bloques grises sólidos)
    const y0v = Math.floor(H * 0.14);
    const y1v = Math.floor(H * 0.90);
    const stepY = Math.max(1, Math.floor((y1v - y0v) / 260));
    const vEdge = new Float32Array(W);
    const candX = [];

    for (let x = 3; x < W - 3; x++) {
        let hits = 0, total = 0;
        for (let y = y0v; y < y1v; y += stepY) {
            const row = y * W;
            if (isNeutral[row + x]) {
                const cur = gray[row + x];
                const lb = Math.max(gray[row + x - 2], gray[row + x - 3]);
                const rb = Math.max(gray[row + x + 2], gray[row + x + 3]);
                if ((lb - cur >= 4) || (rb - cur >= 4)) hits++;
            }
            total++;
        }
        const sc = total ? hits / total : 0;
        vEdge[x] = sc;
        if (sc > 0.20) candX.push(x);
    }

    const vxAll = mallaAgruparPicos(candX, vEdge, Math.max(5, Math.round(W * 0.02)));
    let vx = null, bestVxScore = -1;

    for (let i = 0; i < vxAll.length; i++) {
        for (let j = i + 1; j < vxAll.length; j++) {
            const span = vxAll[j] - vxAll[i];
            if (span < W * 0.72 || span > W * 0.99) continue;
            const cw = span / 7;
            let s = 0, matched = 0;
            const refined = [];
            for (let k = 0; k < 8; k++) {
                const ex = vxAll[i] + k * cw;
                const lo = Math.max(0, Math.round(ex) - 3);
                const hi = Math.min(W - 1, Math.round(ex) + 3);
                let bx = lo;
                for (let x = lo + 1; x <= hi; x++) {
                    if (vEdge[x] > vEdge[bx]) bx = x;
                }
                s += vEdge[bx];
                if (vEdge[bx] > 0.18) matched++;
                refined.push(bx);
            }
            if (matched >= 6 && s > bestVxScore) {
                bestVxScore = s;
                vx = refined;
            }
        }
    }

    const exactoX = Boolean(vx);
    if (!vx) {
        const left = vxAll.length >= 2 ? vxAll[0] : Math.round(W * 0.03);
        const right = vxAll.length >= 2 ? vxAll[vxAll.length - 1] : Math.round(W * 0.97);
        vx = [];
        for (let k = 0; k < 8; k++) vx.push(Math.round(left + k * (right - left) / 7));
    }

    const colW = (vx[7] - vx[0]) / 7;

    // 2. Líneas horizontales uniformes entre vx[0] y vx[7] con contraste contra y-3 / y+3
    const stepX = Math.max(1, Math.floor((vx[7] - vx[0]) / 240));
    const hEdge = new Float32Array(H);
    const candY = [];

    for (let y = 4; y < H - 4; y++) {
        const row = y * W;
        const rowUp = (y - 3) * W;
        const rowDn = (y + 3) * W;
        let nHits = 0, total = 0, sum = 0, sumSq = 0, sumUp = 0, sumDn = 0;
        for (let x = vx[0]; x <= vx[7]; x += stepX) {
            const g = gray[row + x];
            if (isNeutral[row + x]) nHits++;
            sum += g;
            sumSq += g * g;
            sumUp += gray[rowUp + x];
            sumDn += gray[rowDn + x];
            total++;
        }
        if (!total) continue;
        const nRatio = nHits / total;
        if (nRatio <= 0.85) continue;
        const mean = sum / total;
        const variance = Math.max(0, sumSq / total - mean * mean);
        const std = Math.sqrt(variance);
        if (std >= 6.5) continue;
        const diffUp = (sumUp / total) - mean;
        const diffDn = (sumDn / total) - mean;
        if (diffUp >= 3.0 || diffDn >= 3.0) {
            hEdge[y] = nRatio * Math.max(diffUp, diffDn);
            candY.push(y);
        }
    }

    const hyAll = mallaAgruparPicos(candY, hEdge, Math.max(4, Math.round(H * 0.008)));

    // Verifica si entre ya y yb realmente existen divisores verticales de calendario (descarta barras del navegador)
    function tieneDivisoresVerticales(ya, yb) {
        if (yb - ya < 20) return false;
        const yaI = ya + 6, ybI = yb - 6;
        const st = Math.max(1, Math.floor((ybI - yaI) / 40));
        let colsOk = 0;
        for (let c = 1; c <= 6; c++) {
            const cx = vx[c];
            let hits = 0, tot = 0;
            for (let y = yaI; y < ybI; y += st) {
                const row = y * W;
                if (isNeutral[row + cx] || (cx > 0 && isNeutral[row + cx - 1]) || (cx + 1 < W && isNeutral[row + cx + 1])) {
                    hits++;
                }
                tot++;
            }
            if (tot > 0 && hits / tot > 0.70) colsOk++;
        }
        return colsOk >= 4;
    }

    // 3. Mejor progresión aritmética de filas de semanas
    let bestSeq = [], bestSeqScore = -1;
    for (let i = 0; i < hyAll.length; i++) {
        for (let j = i + 1; j < hyAll.length; j++) {
            const d = hyAll[j] - hyAll[i];
            if (d < colW * 0.70 || d > colW * 2.50) continue;
            if (!tieneDivisoresVerticales(hyAll[i], hyAll[j])) continue;

            const seq = [hyAll[i], hyAll[j]];
            while (true) {
                const target = seq[seq.length - 1] + d;
                const tol = Math.max(5, 0.07 * d);
                let bestNxt = -1, bestDist = 1e9;
                for (let k = 0; k < hyAll.length; k++) {
                    const dist = Math.abs(hyAll[k] - target);
                    if (dist <= tol && dist < bestDist) {
                        bestDist = dist;
                        bestNxt = hyAll[k];
                    }
                }
                if (bestNxt === -1) break;
                if (!tieneDivisoresVerticales(seq[seq.length - 1], bestNxt)) break;
                seq.push(bestNxt);
            }

            const tieneCabecera = hyAll.some(y => (seq[0] - y) >= colW * 0.15 && (seq[0] - y) <= colW * 0.65);
            const score = seq.length * 10 + (tieneCabecera ? 3 : 0);
            if (score > bestSeqScore) {
                bestSeqScore = score;
                bestSeq = seq;
            }
        }
    }

    let weekYs = bestSeq.slice();
    const exactoY = weekYs.length >= 4;
    if (weekYs.length >= 2) {
        const diffs = [];
        for (let i = 1; i < weekYs.length; i++) diffs.push(weekYs[i] - weekYs[i - 1]);
        diffs.sort((a, b) => a - b);
        const medH = diffs[Math.floor(diffs.length / 2)];
        while (weekYs.length < 7 && weekYs[weekYs.length - 1] + medH * 0.40 < H) {
            weekYs.push(Math.min(H - 1, Math.round(weekYs[weekYs.length - 1] + medH)));
        }
    } else {
        const topY = Math.round(H * 0.22);
        const rowH = Math.round(H * 0.125);
        weekYs = [];
        for (let r = 0; r <= 6; r++) weekYs.push(Math.min(H - 1, topY + r * rowH));
    }

    return { vx, weekYs, colW, exacto: exactoX && exactoY };
}

// Clasificador visual estricto: separa verde menta 'L' de tarjetas celestes y pastillas azules 'DLDE'
export function mallaInspeccionarCelda(ctx, W, H, x0, y0, x1, y1) {
    const cw = Math.max(4, x1 - x0);
    const ch = Math.max(4, y1 - y0);
    const sx = Math.max(0, Math.floor(x0 + cw * 0.12));
    const sy = Math.max(0, Math.floor(y0 + ch * 0.30));
    const ex = Math.min(W, Math.floor(x0 + cw * 0.88));
    const ey = Math.min(H, Math.floor(y0 + ch * 0.88));
    const sw = ex - sx, sh = ey - sy;
    if (sw < 4 || sh < 4) return { clase: "vacio" };

    const data = ctx.getImageData(sx, sy, sw, sh).data;
    let verdeMenta = 0, textoOscuro = 0, pastillaAzul = 0, total = 0;

    for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        total++;
        if (g > 180 && (g - r) > 25 && (g - b) > 10) verdeMenta++;
        if (r < 105 && g < 105 && b < 145) textoOscuro++;
        if (b > 130 && (b - r) > 55 && r < 95) pastillaAzul++;
    }

    if (!total) return { clase: "vacio" };
    const rVerde = verdeMenta / total;
    const rOscuro = textoOscuro / total;
    const rAzul = pastillaAzul / total;

    if (rVerde > 0.25) return { clase: "descanso", rVerde, rOscuro, rAzul };
    if (rOscuro > 0.025 || rAzul > 0.08) return { clase: "turno", rVerde, rOscuro, rAzul };
    return { clase: "vacio", rVerde, rOscuro, rAzul };
}

export function mallaCrearRecorteHora(sourceCanvas, sourceCtx, x0, y0, x1, y1) {
    const W = sourceCanvas.width, H = sourceCanvas.height;
    const cw = Math.max(8, x1 - x0);
    const ch = Math.max(8, y1 - y0);
    const rx0 = Math.max(0, Math.floor(x0 + cw * 0.04));
    const rx1 = Math.min(W, Math.floor(x1 - cw * 0.04));
    const ry0 = Math.max(0, Math.floor(y0 + ch * 0.30));
    const ry1 = Math.min(H, Math.floor(y0 + ch * 0.85));
    const pw = rx1 - rx0, ph = ry1 - ry0;
    if (pw < 8 || ph < 8) return null;

    const data = sourceCtx.getImageData(rx0, ry0, pw, ph).data;
    const ink = new Uint8Array(pw * ph);
    const rowCounts = new Int32Array(ph);

    for (let y = 0; y < ph; y++) {
        let cnt = 0;
        for (let x = 0; x < pw; x++) {
            const idx = (y * pw + x) * 4;
            const r = data[idx], g = data[idx + 1], b = data[idx + 2];
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const esPastillaAzul = (b > 125 && g > 95 && r < 65);
            if (lum < 128 && !esPastillaAzul) {
                ink[y * pw + x] = 1;
                cnt++;
            }
        }
        rowCounts[y] = cnt;
    }

    const lines = [];
    for (let y = 0; y < ph; y++) {
        if (rowCounts[y] >= 2) {
            if (!lines.length || y > lines[lines.length - 1][1] + 2) {
                lines.push([y, y]);
            } else {
                lines[lines.length - 1][1] = y;
            }
        }
    }
    const valid = lines.filter(ln => (ln[1] - ln[0] + 1) >= 4);
    if (!valid.length) return null;

    const tLine = valid[0];
    const ty0 = Math.max(0, tLine[0] - 3);
    const ty1 = Math.min(ph, tLine[1] + 4);

    let minX = pw, maxX = -1;
    for (let y = ty0; y < ty1; y++) {
        for (let x = 0; x < pw; x++) {
            if (ink[y * pw + x]) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
            }
        }
    }
    if (maxX <= minX) return null;
    const tx0 = Math.max(0, minX - 2);
    const tx1 = Math.min(pw, maxX + 3);
    const bw = tx1 - tx0, bh = ty1 - ty0;

    const scale = 3;
    const pad = 16;
    const out = document.createElement("canvas");
    out.width = bw * scale + pad * 2;
    out.height = bh * scale + pad * 2;
    const octx = out.getContext("2d");
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, out.width, out.height);
    octx.fillStyle = "#000000";

    for (let y = 0; y < bh; y++) {
        for (let x = 0; x < bw; x++) {
            if (ink[(ty0 + y) * pw + (tx0 + x)]) {
                octx.fillRect(pad + x * scale, pad + y * scale, scale, scale);
            }
        }
    }

    return { canvas: out, timeBottomAbsY: ry0 + ty1 };
}

export function mallaCrearRecortePuesto(sourceCanvas, sourceCtx, x0, y0, x1, y1, timeBottomAbsY) {
    const W = sourceCanvas.width, H = sourceCanvas.height;
    const cw = Math.max(8, x1 - x0);
    const ch = Math.max(8, y1 - y0);
    const rx0 = Math.max(0, Math.floor(x0 + cw * 0.04));
    const rx1 = Math.min(W, Math.floor(x1 - cw * 0.04));
    const ry0 = Math.max(0, Math.min(H, timeBottomAbsY));
    const ry1 = Math.min(H, Math.floor(y0 + ch * 0.93));
    const pw = rx1 - rx0, ph = ry1 - ry0;
    if (pw < 8 || ph < 8) return null;

    const data = sourceCtx.getImageData(rx0, ry0, pw, ph).data;
    let blueCount = 0;
    let py0 = ph, py1 = -1, px0 = pw, px1 = -1;

    for (let y = 0; y < ph; y++) {
        for (let x = 0; x < pw; x++) {
            const idx = (y * pw + x) * 4;
            const r = data[idx], g = data[idx + 1], b = data[idx + 2];
            if (b > 120 && g > 85 && r < 65 && (b - r) > 55) {
                blueCount++;
                if (y < py0) py0 = y;
                if (y > py1) py1 = y;
                if (x < px0) px0 = x;
                if (x > px1) px1 = x;
            }
        }
    }

    let bw = 0, bh = 0, ink = null;
    if (blueCount / (pw * ph) > 0.12 && py1 > py0 + 4 && px1 > px0 + 6) {
        const yA = py0 + 2, yB = py1 - 1;
        const xA = px0 + 3, xB = px1 - 2;
        bw = Math.max(0, xB - xA);
        bh = Math.max(0, yB - yA);
        if (bw < 6 || bh < 4) return null;
        ink = new Uint8Array(bw * bh);
        let hits = 0;
        for (let y = 0; y < bh; y++) {
            for (let x = 0; x < bw; x++) {
                const idx = ((yA + y) * pw + (xA + x)) * 4;
                const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
                if (lum > 155) { ink[y * bw + x] = 1; hits++; }
            }
        }
        if (hits < 6) return null;
    } else {
        let minY = ph, maxY = -1, minX = pw, maxX = -1, hits = 0;
        const tmp = new Uint8Array(pw * ph);
        for (let y = 0; y < ph; y++) {
            for (let x = 0; x < pw; x++) {
                const idx = (y * pw + x) * 4;
                const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
                if (lum < 128) {
                    tmp[y * pw + x] = 1;
                    hits++;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                }
            }
        }
        if (hits < 6 || maxY <= minY) return null;
        const yA = Math.max(0, minY - 2), yB = Math.min(ph, maxY + 3);
        const xA = Math.max(0, minX - 2), xB = Math.min(pw, maxX + 3);
        bw = xB - xA; bh = yB - yA;
        ink = new Uint8Array(bw * bh);
        for (let y = 0; y < bh; y++) {
            for (let x = 0; x < bw; x++) {
                ink[y * bw + x] = tmp[(yA + y) * pw + (xA + x)];
            }
        }
    }

    const scale = 3;
    const pad = 14;
    const out = document.createElement("canvas");
    out.width = bw * scale + pad * 2;
    out.height = bh * scale + pad * 2;
    const octx = out.getContext("2d");
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, out.width, out.height);
    octx.fillStyle = "#000000";
    for (let y = 0; y < bh; y++) {
        for (let x = 0; x < bw; x++) {
            if (ink[y * bw + x]) octx.fillRect(pad + x * scale, pad + y * scale, scale, scale);
        }
    }
    return out;
}

export function mallaParsearHoraInicio(textoRaw) {
    const s = String(textoRaw || "").replace(/\s+/g, " ").trim();
    if (!s) return null;

    const antesGuion = s.includes(":") ? s.split("-")[0].trim() : s;

    const mNorm = antesGuion.match(/([01]?\d|2[0-3])\s*[:.;]\s*([0-5])\s*([0-9(])?/);
    if (mNorm) {
        const hh = Number(mNorm[1]);
        const m1 = mNorm[2];
        let m2 = mNorm[3] || "0";
        if (!/^\d$/.test(m2)) m2 = "0";
        return p2(hh) + ":" + m1 + m2;
    }

    const limpio4 = s.replace(/\(/g, "0");
    const m4 = limpio4.match(/\b([01]\d|2[0-3])([0-5]\d)(?:\b|-)/);
    if (m4) return m4[1] + ":" + m4[2];

    const m3 = s.match(/\b(06|07|08|12|13|14|16|19|20|21|22)([03])\b/);
    if (m3) return m3[1] + ":" + m3[2] + "0";

    return null;
}

export function mallaParsearPuesto(textoRaw) {
    const tokens = String(textoRaw || "").toUpperCase().match(/\b[A-Z]{2,5}[A-Z0-9]{0,3}\b/g) || [];
    const ignorar = new Set(["LUN", "MAR", "MIE", "JUE", "VIE", "SAB", "DOM", "SAI", "HOY"]);
    for (let i = 0; i < tokens.length; i++) {
        if (!ignorar.has(tokens[i]) && !/^\d+$/.test(tokens[i])) return tokens[i];
    }
    return "";
}

export async function mallaDetectarMesCabecera(canvas, worker, topGridY) {
    const W = canvas.width, H = canvas.height;
    const cropH = Math.min(Math.floor(H * 0.25), Math.max(30, topGridY - 12));
    if (cropH < 24) return null;

    const out = document.createElement("canvas");
    out.width = W * 2;
    out.height = cropH * 2;
    const octx = out.getContext("2d");
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(canvas, 0, 0, W, cropH, 0, 0, out.width, out.height);

    try {
        await worker.setParameters({
            tessedit_pageseg_mode: "6",
            tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzáéíóúÁÉÍÓÚ0123456789 "
        });
        const { data } = await worker.recognize(out);
        const txt = (data.text || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const mesesNorm = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
        let mesIdx = -1;
        for (let i = 0; i < mesesNorm.length; i++) {
            if (txt.includes(mesesNorm[i])) { mesIdx = i + 1; break; }
        }
        const mAnio = txt.match(/\b(202[3-9]|203[0-5])\b/);
        if (mesIdx !== -1 && mAnio) {
            return mAnio[1] + "-" + p2(mesIdx);
        }
    } catch (_) { }
    return null;
}

export async function mallaAnalizarCanvas(canvas, forzarMesUsuario = false) {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const W = canvas.width, H = canvas.height;
    const estadoBox = $("mallaOcrEstado");
    const estadoTxt = $("mallaOcrTexto");
    const estadoPct = $("mallaOcrPct");
    const estadoFill = $("mallaOcrFill");
    const avisoBox = $("mallaAvisoMes");

    estadoBox.style.display = "block";
    $("mallaResultadosBox").style.display = "none";
    avisoBox.style.display = "none";
    estadoFill.style.background = "var(--primary)";
    estadoTxt.textContent = "Detectando cuadrícula del calendario...";
    estadoPct.textContent = "8%";
    estadoFill.style.width = "8%";

    const grilla = mallaDetectarGrilla(canvas, ctx);
    const durMins = mallaParseDuracionMinutos($("mallaDuracion").value);
    const avisos = [];

    let worker = null;
    let ocrDisponible = true;
    try {
        estadoTxt.textContent = "Iniciando motor OCR...";
        estadoPct.textContent = "14%";
        estadoFill.style.width = "14%";
        const Tesseract = await mallaCargarTesseract();
        worker = await Tesseract.createWorker("eng");
    } catch (err) {
        ocrDisponible = false;
    }

    if (worker && !forzarMesUsuario && grilla.weekYs.length) {
        estadoTxt.textContent = "Verificando mes en encabezado...";
        const mesDetectado = await mallaDetectarMesCabecera(canvas, worker, grilla.weekYs[0]);
        if (mesDetectado) {
            $("mallaMes").value = mesDetectado;
            const [ay, am] = ym(mesDetectado);
            avisos.push(`✅ <strong>Mes detectado automáticamente:</strong> ${MES[am - 1]} de ${ay}.`);
        }
    }

    const mesSel = $("mallaMes").value || state.M_turnos || state.M;
    const [anio, mesNum] = ym(mesSel);
    const diasEnMes = new Date(anio, mesNum, 0).getDate();
    const primerDow = (new Date(anio, mesNum - 1, 1).getDay() + 6) % 7;

    let primeraColActiva = -1;
    if (grilla.weekYs.length >= 2) {
        for (let c = 0; c < 7; c++) {
            const insp = mallaInspeccionarCelda(ctx, W, H, grilla.vx[c], grilla.weekYs[0], grilla.vx[c + 1], grilla.weekYs[1]);
            if (insp.clase !== "vacio") { primeraColActiva = c; break; }
        }
    }
    if (primeraColActiva !== -1 && primeraColActiva !== primerDow) {
        const diasNom = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
        const sugeridos = [];
        for (let m = 1; m <= 12; m++) {
            const d1 = (new Date(anio, m - 1, 1).getDay() + 6) % 7;
            if (d1 === primeraColActiva) sugeridos.push(MES[m - 1] + " " + anio);
        }
        avisos.push(
            `⚠️ <strong>Revisa el "Mes de la malla":</strong> en la imagen la programación inicia en <strong>${diasNom[primeraColActiva]}</strong>, pero ${MES[mesNum - 1]} ${anio} inicia en ${diasNom[primerDow]}.`
            + (sugeridos.length ? ` En ${anio} inician en ${diasNom[primeraColActiva]}: <strong>${sugeridos.join(", ")}</strong>.` : "")
        );
    }

    const celdasMes = [];
    const celdasTurno = [];
    for (let dia = 1; dia <= diasEnMes; dia++) {
        const idx = primerDow + (dia - 1);
        const fila = Math.floor(idx / 7);
        const col = idx % 7;
        const fechaISO = mesSel + "-" + p2(dia);

        if (fila + 1 >= grilla.weekYs.length) {
            celdasMes.push({ f: fechaISO, dia, tipo: "omitir", e: "", s: "", nota: "", revisar: false });
            continue;
        }

        const x0 = grilla.vx[col], x1 = grilla.vx[col + 1];
        const y0 = grilla.weekYs[fila], y1 = grilla.weekYs[fila + 1];
        const insp = mallaInspeccionarCelda(ctx, W, H, x0, y0, x1, y1);

        if (insp.clase === "descanso") {
            celdasMes.push({ f: fechaISO, dia, tipo: "descanso", e: "", s: "", nota: "Descanso malla (L)", revisar: false });
        } else if (insp.clase === "turno") {
            const reg = { f: fechaISO, dia, tipo: "turno", e: "", s: "", nota: "", revisar: false };
            celdasMes.push(reg);
            celdasTurno.push({ reg, x0, y0, x1, y1 });
        } else {
            celdasMes.push({ f: fechaISO, dia, tipo: "omitir", e: "", s: "", nota: "", revisar: false });
        }
    }

    if (celdasTurno.length > 0) {
        if (ocrDisponible && worker) {
            try {
                await worker.setParameters({
                    tessedit_pageseg_mode: "7",
                    tessedit_char_whitelist: "0123456789:-("
                });

                const recortesPuesto = [];
                for (let i = 0; i < celdasTurno.length; i++) {
                    const item = celdasTurno[i];
                    const pct = Math.round(20 + ((i + 1) / celdasTurno.length) * 58);
                    estadoTxt.textContent = `Leyendo hora del día ${item.reg.dia} (${i + 1}/${celdasTurno.length})...`;
                    estadoPct.textContent = pct + "%";
                    estadoFill.style.width = pct + "%";

                    const recHora = mallaCrearRecorteHora(canvas, ctx, item.x0, item.y0, item.x1, item.y1);
                    if (recHora) {
                        const { data } = await worker.recognize(recHora.canvas);
                        const hora = mallaParsearHoraInicio(data.text);
                        if (hora) {
                            item.reg.e = hora;
                            item.reg.s = mallaSumarMinutosHora(hora, durMins);
                        } else {
                            item.reg.revisar = true;
                        }
                        const recPuesto = mallaCrearRecortePuesto(canvas, ctx, item.x0, item.y0, item.x1, item.y1, recHora.timeBottomAbsY);
                        if (recPuesto) recortesPuesto.push({ reg: item.reg, canvas: recPuesto });
                    } else {
                        item.reg.revisar = true;
                    }
                }

                if (recortesPuesto.length > 0) {
                    await worker.setParameters({
                        tessedit_pageseg_mode: "7",
                        tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
                    });
                    for (let i = 0; i < recortesPuesto.length; i++) {
                        const pct = Math.round(78 + ((i + 1) / recortesPuesto.length) * 20);
                        estadoTxt.textContent = `Leyendo puestos (${i + 1}/${recortesPuesto.length})...`;
                        estadoPct.textContent = pct + "%";
                        estadoFill.style.width = pct + "%";
                        const { data } = await worker.recognize(recortesPuesto[i].canvas);
                        const p = mallaParsearPuesto(data.text);
                        if (p) recortesPuesto[i].reg.nota = p;
                    }
                }
            } catch (err) {
                avisos.push("⚠️ Hubo una interrupción leyendo algunas horas; revisa las filas resaltadas en amarillo.");
                celdasTurno.forEach(it => { if (!it.reg.e) it.reg.revisar = true; });
            } finally {
                try { await worker.terminate(); } catch (_) { }
            }

            const sinHora = celdasTurno.filter(it => !it.reg.e).length;
            if (sinHora > 0) {
                avisos.push(`💡 ${sinHora} turno${sinHora > 1 ? "s" : ""} resaltado${sinHora > 1 ? "s" : ""} en amarillo requiere${sinHora > 1 ? "n" : ""} confirmar la hora de entrada.`);
            }
        } else {
            avisos.push("⚠️ Sin conexión a internet para el lector OCR. Se detectaron exactamente tus días de turno y descansos (L); completa la hora de entrada en las filas amarillas.");
            celdasTurno.forEach(item => { item.reg.revisar = true; });
        }
    } else if (worker) {
        try { await worker.terminate(); } catch (_) { }
    }

    estadoBox.style.display = "none";
    if (avisos.length) {
        avisoBox.className = avisos.every(a => a.startsWith("✅")) ? "malla-ok-box" : "malla-warn-box";
        avisoBox.innerHTML = avisos.join("<br>");
        avisoBox.style.display = "block";
    }

    mallaRenderizarTabla(celdasMes);
}

// ---- Consistencia al recargar la malla ----
export function mallaHuella(tipo, e, s) { return tipo === "turno" ? { t: "turno", e, s } : { t: tipo }; }
export function mallaMismaHuella(a, b) { return Boolean(a && b && a.t === b.t && (a.t !== "turno" || (a.e === b.e && a.s === b.s))); }
export function mallaHuellaDeDia(d) { const t = d.tipo || "turno"; return t === "turno" ? { t, e: d.e, s: d.s } : { t }; }
export function mallaDiaEditado(d) { return !d.prog || typeof d.sinComp === "boolean" || !mallaMismaHuella(d.prog, mallaHuellaDeDia(d)); }
export function mallaDescDia(d) {
    const t = d.tipo || "turno";
    return t === "turno" ? `${d.e}–${d.s}` : (t === "descanso" ? "Libre" : (t === "ausencia" ? "Ausencia" : "Incap."));
}
export function mallaHoyStr() { const h = new Date(); return h.getFullYear() + "-" + p2(h.getMonth() + 1) + "-" + p2(h.getDate()); }
export function mallaClasificar(fStr, N) {
    const d = obtenerDiaPorFecha(fStr);
    if (!d) return { estado: "nuevo", dia: null };
    if (mallaMismaHuella(mallaHuellaDeDia(d), N)) return { estado: "igual", dia: d };
    if (!mallaDiaEditado(d)) return { estado: "actualizar", dia: d };
    if (d.prog && mallaMismaHuella(d.prog, N)) return { estado: "protegido", dia: d };
    return { estado: "conflicto", dia: d };
}

// Lee la fila, clasifica y pinta la celda "Tu registro"
export function mallaPintarEstadoFila(tr) {
    const cel = tr.querySelector(".malla-estado");
    if (!cel) return;
    const tipo = tr.querySelector(".malla-sel-tipo").value;
    const e = tr.querySelector(".malla-in-e").value, s = tr.querySelector(".malla-in-s").value;
    tr.classList.remove("malla-row-conf");
    if (tipo === "omitir") { tr.dataset.estado = "omitir"; cel.innerHTML = '<span style="opacity:.6">— Se omite</span>'; return; }
    const { estado, dia } = mallaClasificar(tr.dataset.fecha, mallaHuella(tipo, e, s));
    const accPrev = tr.querySelector(".malla-sel-accion") ? tr.querySelector(".malla-sel-accion").value : null;
    tr.dataset.estado = estado;
    if (estado === "nuevo") cel.innerHTML = '🆕 Nuevo';
    else if (estado === "igual") cel.innerHTML = '✓ Sin cambios';
    else if (estado === "actualizar") cel.innerHTML = `♻️ Actualiza <small style="opacity:.75">(antes ${esc(mallaDescDia(dia))})</small>`;
    else if (estado === "protegido") cel.innerHTML = `🔒 Conserva tus ajustes <small style="opacity:.75">(${esc(mallaDescDia(dia))})</small>`;
    else {
        tr.classList.add("malla-row-conf");
        const tDia = dia.tipo || "turno";
        const defecto = accPrev || ((tr.dataset.fecha < mallaHoyStr() || tDia === "ausencia" || tDia === "incapacidad") ? "conservar" : "malla");
        cel.innerHTML = `⚠️ Tienes ${esc(mallaDescDia(dia))}<br><select class="malla-sel-accion">
            <option value="conservar" ${defecto === "conservar" ? "selected" : ""}>🔒 Conservar mío</option>
            <option value="malla" ${defecto === "malla" ? "selected" : ""}>📥 Usar malla</option></select>`;
        cel.querySelector(".malla-sel-accion").onchange = mallaActualizarContador;
    }
}

export function mallaRenderizarTabla(registros) {
    const tbody = $("mallaTablaBody");
    tbody.innerHTML = "";

    registros.forEach(reg => {
        const dow = new Date(reg.f + "T12:00:00").getDay();
        const esDomOFest = dow === 0 || Boolean(esFestivoColombia(reg.f));
        const tr = document.createElement("tr");
        tr.dataset.fecha = reg.f;
        if (reg.revisar) tr.className = "malla-row-warn";

        tr.innerHTML = `
            <td style="font-weight:700; white-space:nowrap; ${esDomOFest ? "color:#ef4444;" : ""}">${reg.dia} <small style="font-weight:500; opacity:0.75">${"DLMXJVS"[dow]}</small></td>
            <td>
                <select class="malla-sel-tipo">
                    <option value="turno" ${reg.tipo === "turno" ? "selected" : ""}>💼 Turno</option>
                    <option value="descanso" ${reg.tipo === "descanso" ? "selected" : ""}>🏖️ Libre (L)</option>
                    <option value="ausencia" ${reg.tipo === "ausencia" ? "selected" : ""}>🚫 Ausencia</option>
                    <option value="incapacidad" ${reg.tipo === "incapacidad" ? "selected" : ""}>🩺 Incap.</option>
                    <option value="omitir" ${reg.tipo === "omitir" ? "selected" : ""}>— Omitir</option>
                </select>
            </td>
            <td><input type="time" class="malla-in-e" value="${esc(reg.e)}" ${reg.tipo !== "turno" ? "disabled" : ""}></td>
            <td><input type="time" class="malla-in-s" value="${esc(reg.s)}" ${reg.tipo !== "turno" ? "disabled" : ""}></td>
            <td><input type="text" class="malla-in-nota" value="${esc(reg.nota)}" placeholder="Ej. DLDE"></td>
            <td class="malla-estado" style="font-size:11px; line-height:1.3"></td>
        `;

        const selTipo = tr.querySelector(".malla-sel-tipo");
        const inE = tr.querySelector(".malla-in-e");
        const inS = tr.querySelector(".malla-in-s");

        selTipo.onchange = () => {
            const esTurno = selTipo.value === "turno";
            inE.disabled = !esTurno;
            inS.disabled = !esTurno;
            if (!esTurno) tr.classList.remove("malla-row-warn");
            if (esTurno && inE.value && !inS.value) {
                inS.value = mallaSumarMinutosHora(inE.value, mallaParseDuracionMinutos($("mallaDuracion").value));
            }
            mallaPintarEstadoFila(tr);
            mallaActualizarContador();
        };

        inE.onchange = () => {
            if (inE.value) {
                inS.value = mallaSumarMinutosHora(inE.value, mallaParseDuracionMinutos($("mallaDuracion").value));
                tr.classList.remove("malla-row-warn");
            }
            mallaPintarEstadoFila(tr);
            mallaActualizarContador();
        };

        inS.onchange = () => {
            mallaPintarEstadoFila(tr);
            mallaActualizarContador();
        };

        tbody.appendChild(tr);
        mallaPintarEstadoFila(tr);
    });

    mallaActualizarContador();
    $("mallaResultadosBox").style.display = "block";
}

export function mallaActualizarContador() {
    let t1 = 0, l1 = 0, t2 = 0, l2 = 0;
    const cEst = { nuevo: 0, actualizar: 0, protegido: 0, igual: 0, conflicto: 0 };
    $("mallaTablaBody").querySelectorAll("tr").forEach(tr => {
        const dia = Number(tr.dataset.fecha.slice(8));
        const v = tr.querySelector(".malla-sel-tipo").value;
        if (dia <= 15) {
            if (v === "turno") t1++;
            else if (v === "descanso") l1++;
        } else {
            if (v === "turno") t2++;
            else if (v === "descanso") l2++;
        }
        const est = tr.dataset.estado;
        if (est && Object.prototype.hasOwnProperty.call(cEst, est)) cEst[est]++;
    });
    const durMins = mallaParseDuracionMinutos($("mallaDuracion").value);
    $("mallaResumenDetectado").textContent = `1ª Q: ${t1}T / ${l1}L · 2ª Q: ${t2}T / ${l2}L (Total: ${t1 + t2} turnos, ${l1 + l2} libres)`;
    $("btnRecalcularSalidasMalla").textContent = "🔄 Recalcular salidas (+" + mallaFormatearMinutosHM(durMins) + ")";
    const resConsEl = $("mallaResumenConsistencia");
    if (resConsEl) {
        const partes = [];
        if (cEst.nuevo > 0) partes.push(`🆕 ${cEst.nuevo} nuevos`);
        if (cEst.actualizar > 0) partes.push(`♻️ ${cEst.actualizar} se actualizan`);
        if (cEst.protegido > 0) partes.push(`🔒 ${cEst.protegido} con tus ajustes`);
        if (cEst.igual > 0) partes.push(`✓ ${cEst.igual} sin cambios`);
        if (cEst.conflicto > 0) partes.push(`⚠️ ${cEst.conflicto} cambiaron (revisa)`);
        resConsEl.textContent = partes.join(" · ");
    }
}

export function initMallaUI() {
    if ($("btnAbrirMalla")) $("btnAbrirMalla").onclick = () => mallaAbrirModal(false);
    if ($("btnAdjuntarMallaRapido")) $("btnAdjuntarMallaRapido").onclick = () => mallaAbrirModal(true);
    if ($("modalMallaCerrarX")) $("modalMallaCerrarX").onclick = mallaCerrarModal;
    if ($("modalMallaCancelar")) $("modalMallaCancelar").onclick = mallaCerrarModal;
    if ($("modalMalla")) {
        $("modalMalla").addEventListener("click", e => {
            if (e.target === $("modalMalla")) mallaCerrarModal();
        });
    }

    const mallaDropZone = $("dropZoneMalla");
    const mallaInputFile = $("inputFileMalla");
    if (mallaDropZone && mallaInputFile) {
        mallaDropZone.onclick = () => mallaInputFile.click();
        mallaDropZone.ondragover = e => { e.preventDefault(); mallaDropZone.classList.add("dragover"); };
        mallaDropZone.ondragleave = () => mallaDropZone.classList.remove("dragover");
        mallaDropZone.ondrop = e => {
            e.preventDefault();
            mallaDropZone.classList.remove("dragover");
            if (e.dataTransfer.files && e.dataTransfer.files[0]) mallaProcesarArchivo(e.dataTransfer.files[0]);
        };
        mallaInputFile.onchange = e => {
            if (e.target.files && e.target.files[0]) mallaProcesarArchivo(e.target.files[0]);
            e.target.value = "";
        };
    }

    if ($("mallaMes")) {
        $("mallaMes").addEventListener("change", () => {
            if (mallaUltimoCanvas && $("modalMalla").classList.contains("open")) {
                mallaAnalizarCanvas(mallaUltimoCanvas, true);
            }
        });
    }

    window.addEventListener("paste", e => {
        if (!$("modalMalla") || !$("modalMalla").classList.contains("open")) return;
        const items = (e.clipboardData || (e.originalEvent && e.originalEvent.clipboardData) || {}).items || [];
        for (let i = 0; i < items.length; i++) {
            if (items[i].type && items[i].type.indexOf("image") === 0) {
                const blob = items[i].getAsFile();
                if (blob) mallaProcesarArchivo(blob);
                break;
            }
        }
    });

    if ($("btnRecalcularSalidasMalla")) {
        $("btnRecalcularSalidasMalla").onclick = () => {
            const durMins = mallaParseDuracionMinutos($("mallaDuracion").value);
            $("mallaTablaBody").querySelectorAll("tr").forEach(tr => {
                if (tr.querySelector(".malla-sel-tipo").value === "turno") {
                    const e = tr.querySelector(".malla-in-e").value;
                    if (RX_HORA.test(e)) tr.querySelector(".malla-in-s").value = mallaSumarMinutosHora(e, durMins);
                    mallaPintarEstadoFila(tr);
                }
            });
            mallaActualizarContador();
            mostrarToast("Salidas recalculadas con +" + mallaFormatearMinutosHM(durMins));
        };
    }

    if ($("mallaDuracion")) {
        $("mallaDuracion").addEventListener("change", mallaActualizarContador);
    }

    if ($("btnConfirmarImportMalla")) {
        $("btnConfirmarImportMalla").onclick = () => {
            const filas = $("mallaTablaBody").querySelectorAll("tr");
            let nuevos = 0, actualizados = 0, protegidos = 0, conservados = 0, sinCambios = 0, huellas = 0, omitidosPorHora = 0;

            filas.forEach(tr => {
                const fStr = tr.dataset.fecha;
                const tipo = tr.querySelector(".malla-sel-tipo").value;
                if (tipo === "omitir") return;

                const e = tr.querySelector(".malla-in-e").value;
                const s = tr.querySelector(".malla-in-s").value;
                const nota = tr.querySelector(".malla-in-nota").value.trim().slice(0, 60);

                if (tipo === "turno" && (!RX_HORA.test(e) || !RX_HORA.test(s) || e === s)) {
                    omitidosPorHora++;
                    return;
                }

                const N = mallaHuella(tipo, e, s);
                const { estado, dia } = mallaClasificar(fStr, N);
                if (estado === "igual") {
                    if (dia && !dia.prog) { dia.prog = N; huellas++; }
                    sinCambios++;
                    return;
                }
                if (estado === "protegido") {
                    protegidos++;
                    return;
                }
                if (estado === "conflicto") {
                    const sel = tr.querySelector(".malla-sel-accion");
                    if (!sel || sel.value !== "malla") {
                        conservados++;
                        return;
                    }
                }

                const m = fStr.slice(0, 7);
                const q = Number(fStr.slice(8)) <= 15 ? 1 : 2;
                const k = K(m, q);
                const r = state.S.q[k] || (state.S.q[k] = { h: {}, otras: 0, bono: 0, dias: [] });

                r.dias = (r.dias || []).filter(d => d.f !== fStr);
                if (tipo === "turno") {
                    const sinCompPrev = (dia && (!dia.tipo || dia.tipo === "turno") && typeof dia.sinComp === "boolean") ? dia.sinComp : undefined;
                    r.dias.push({
                        f: fStr,
                        tipo: "turno",
                        e,
                        s,
                        ...(nota ? { nota } : {}),
                        ...(typeof sinCompPrev === "boolean" ? { sinComp: sinCompPrev } : {}),
                        prog: N
                    });
                } else if (tipo === "descanso") {
                    r.dias.push({ f: fStr, tipo: "descanso", nota: nota || "Descanso malla (L)", prog: N });
                } else if (tipo === "ausencia") {
                    r.dias.push({ f: fStr, tipo: "ausencia", nota, descSal: true, descAux: true, prog: N });
                } else if (tipo === "incapacidad") {
                    r.dias.push({ f: fStr, tipo: "incapacidad", pct: 66.67, nota, descAux: true, prog: N });
                }
                r.dias.sort((a, b) => (a.f < b.f ? -1 : 1));
                if (estado === "nuevo") nuevos++;
                else actualizados++;
            });

            const totalConservados = protegidos + conservados;
            if (nuevos + actualizados + huellas === 0) {
                if (omitidosPorHora && sinCambios + totalConservados === 0) {
                    mostrarToast("⚠️ Completa las horas de entrada antes de guardar");
                    return;
                }
                mallaCerrarModal();
                mostrarToast("✓ Tu calendario ya coincide con esta malla" + (totalConservados ? ` · ${totalConservados} días con tus ajustes conservados` : ""));
                return;
            }

            const mesImport = $("mallaMes").value || state.M_turnos || state.M;
            state.M_turnos = mesImport;
            if ($("mesTurnos")) $("mesTurnos").value = mesImport;
            try { LS.setItem("ultimo_mes_turnos", mesImport); } catch (_) { }

            guardar(true);
            pintarGrid();
            jornadas();
            uiHooks.pintar();
            uiHooks.historial();
            uiHooks.cargarDetalles();
            mallaCerrarModal();
            const partes = [];
            if (nuevos > 0) partes.push(`${nuevos} nuevos`);
            if (actualizados > 0) partes.push(`${actualizados} actualizados`);
            if (totalConservados > 0) partes.push(`${totalConservados} con tus ajustes conservados`);
            const resumenMsg = partes.length ? partes.join(" · ") : `${huellas} verificados`;
            mostrarToast(`✅ Malla aplicada: ${resumenMsg}` + (omitidosPorHora ? ` · ${omitidosPorHora} sin hora` : ""));
        };
    }
}
