import { MAX_RESPALDO } from "./config.js";
import { state, LS, $, uiHooks } from "./state.js";
import { K, mover, sig, esPagoMensual, etiq, fecha, hoyISO, mostrarToast, pedirConfirmacion, descargar, copiarTexto } from "./utils.js";
import { sanear, migrarBono, guardar } from "./datos.js";
import { liquidar } from "./calculos.js";

// =============================================================
// SINCRONIZACIÓN ENTRE DISPOSITIVOS, QR, GIST Y RESPALDOS
// =============================================================

export function bytesToBase64Url(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlToBytes(str) {
    let b64 = str.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
}

export async function comprimirPayload(obj) {
    const json = JSON.stringify(obj);
    if (window.CompressionStream) {
        const stream = new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"));
        const buf = await new Response(stream).arrayBuffer();
        return "gz_" + bytesToBase64Url(new Uint8Array(buf));
    }
    return "b64_" + btoa(unescape(encodeURIComponent(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function descomprimirPayload(raw) {
    let s = (raw || "").trim();
    if (!s) throw new Error("No se ha ingresado ningún código.");

    // Limpiar posibles prefijos de chat estilo WhatsApp ("[12:30, ...] Nombre: ") antes de cercas markdown
    s = s.replace(/^\[.*?\]\s*[^:]*:\s*/, "").trim();
    // Extraer bloque monospaciado si se copió el mensaje completo de WhatsApp o cercas markdown
    const fenceMatch = s.match(/```[a-z]*\s*([\s\S]*?)\s*```/i);
    if (fenceMatch && fenceMatch[1]) {
        s = fenceMatch[1].trim();
    } else {
        s = s.replace(/^```[a-z]*\s*/i, "").replace(/\s*```$/i, "").trim();
    }
    s = s.replace(/^`+|`+$/g, "").trim();
    s = s.replace(/^["']+|["']+$/g, "").trim();
    s = s.replace(/^\[.*?\]\s*[^:]*:\s*/, "").trim();

    // Si se pegó una URL completa que contiene #sync= o ?sync=
    if (s.includes("#sync=")) {
        s = s.split("#sync=")[1].split("&")[0];
    } else if (s.includes("?sync=")) {
        s = s.split("?sync=")[1].split("&")[0];
    }

    // Si es JSON en texto plano directamente
    if (s.startsWith("{") && s.endsWith("}")) {
        try {
            return JSON.parse(s);
        } catch (e) {
            throw new Error("El texto JSON no tiene un formato válido.");
        }
    }

    let tienePrefijo = false;
    let esGzip = false;

    if (s.startsWith("INGRESOS_")) {
        s = s.slice(9);
        tienePrefijo = true;
    } else if (s.startsWith("TALMA_")) {
        s = s.slice(6);
        tienePrefijo = true;
    } else if (s.startsWith("gz_")) {
        s = s.slice(3);
        tienePrefijo = true;
        esGzip = true;
    } else if (s.startsWith("b64_")) {
        s = s.slice(4);
        tienePrefijo = true;
    }

    s = s.replace(/\s+/g, "").trim();
    if (!s) throw new Error("El código de sincronización está vacío.");

    let bytes;
    try {
        bytes = base64UrlToBytes(s);
    } catch (e) {
        throw new Error("El código parece estar incompleto o contiene caracteres no reconocidos. Asegúrate de copiar todo el bloque sin cortar texto.");
    }

    if (!bytes || !bytes.length) {
        throw new Error("El código de sincronización no contiene datos válidos.");
    }

    const esCabeceraGzip = (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b);

    if (esCabeceraGzip || esGzip) {
        if (window.DecompressionStream) {
            try {
                const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
                const texto = await new Response(stream).text();
                return JSON.parse(texto);
            } catch (e) {
                throw new Error("No se pudieron descomprimir los datos. Es muy probable que el código esté incompleto o cortado al copiarlo de WhatsApp. Por favor cópialo nuevamente completo.");
            }
        } else {
            throw new Error("Tu navegador actual no soporta descompresión GZIP automática. Prueba exportando e importando una 'Copia de Seguridad (JSON)'.");
        }
    }

    try {
        let bin = "";
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        const textoPlano = decodeURIComponent(escape(bin));
        if (textoPlano.trim().startsWith("{")) {
            return JSON.parse(textoPlano);
        }
    } catch (_) { }

    if (!tienePrefijo) {
        throw new Error("El código de sincronización parece estar incompleto o cortado (falta el encabezado del código). Asegúrate de copiar todo el texto sin omitir partes.");
    }

    throw new Error("No se pudo interpretar el formato del código de sincronización.");
}

export async function procesarCodigoSync(rawCode, origen = "Código") {
    if (!rawCode || !rawCode.trim()) {
        mostrarToast("⚠️ Pega primero un código de sincronización válido");
        return;
    }
    try {
        const data = await descomprimirPayload(rawCode);
        const res = sanear(data);
        if (!res) {
            alert("El formato del código de sincronización no es válido o no corresponde a esta aplicación.");
            return;
        }
        const nPer = Object.keys(res.S.q).length;
        const nDias = Object.values(res.S.q).reduce((a, r) => a + (r.dias || []).length, 0);
        pedirConfirmacion(
            "Sincronizar datos (" + origen + ")",
            `Se aplicarán ${nPer} períodos y ${nDias} turnos/novedades transferidos.`
            + (res.omitidos ? ` Se omitirán ${res.omitidos} registros no válidos.` : "")
            + " ¿Deseas reemplazar los datos de este dispositivo con los transferidos?",
            () => {
                state.S = res.S;
                migrarBono(res.bonoLegado);
                uiHooks.aplicarCfgUI();
                guardar(true);
                uiHooks.cargar();
                mostrarToast("¡Datos sincronizados con éxito!");
            },
            "Sincronizar"
        );
    } catch (e) {
        alert("⚠️ Error al sincronizar:\n\n" + e.message + "\n\n💡 Sugerencia: En el dispositivo donde tienes tus datos, presiona 'Copiar Código' o 'Enviar por WhatsApp' y transfiérelo sin modificar.");
    }
}

// 2. Opción Código QR (Generador SVG nativo)
export const QRCodeLib = (function () {
    function QR8bitByte(data) { this.mode = 4; this.data = data; }
    QR8bitByte.prototype = {
        getLength: function () { return this.data.length; },
        write: function (buffer) { for (let i = 0; i < this.data.length; i++) buffer.put(this.data.charCodeAt(i), 8); }
    };
    const QRMath = {
        glog: function (n) { if (n < 1) throw new Error("glog(" + n + ")"); return QRMath.LOG_TABLE[n]; },
        gexp: function (n) { while (n < 0) n += 255; while (n >= 255) n -= 255; return QRMath.EXP_TABLE[n]; },
        EXP_TABLE: new Array(256),
        LOG_TABLE: new Array(256)
    };
    for (let i = 0; i < 8; i++) QRMath.EXP_TABLE[i] = 1 << i;
    for (let i = 8; i < 256; i++) QRMath.EXP_TABLE[i] = QRMath.EXP_TABLE[i - 4] ^ QRMath.EXP_TABLE[i - 5] ^ QRMath.EXP_TABLE[i - 6] ^ QRMath.EXP_TABLE[i - 8];
    for (let i = 0; i < 255; i++) QRMath.LOG_TABLE[QRMath.EXP_TABLE[i]] = i;

    function QRPolynomial(num, shift) {
        let offset = 0;
        while (offset < num.length && num[offset] == 0) offset++;
        this.num = new Array(num.length - offset + shift);
        for (let i = 0; i < num.length - offset; i++) this.num[i] = num[i + offset];
    }
    QRPolynomial.prototype = {
        get: function (i) { return this.num[i]; },
        getLength: function () { return this.num.length; },
        multiply: function (e) {
            const num = new Array(this.getLength() + e.getLength() - 1).fill(0);
            for (let i = 0; i < this.getLength(); i++) {
                for (let j = 0; j < e.getLength(); j++) {
                    num[i + j] ^= QRMath.gexp(QRMath.glog(this.get(i)) + QRMath.glog(e.get(j)));
                }
            }
            return new QRPolynomial(num, 0);
        },
        mod: function (e) {
            if (this.getLength() - e.getLength() < 0) return this;
            const ratio = QRMath.glog(this.get(0)) - QRMath.glog(e.get(0));
            const num = new Array(this.getLength());
            for (let i = 0; i < this.getLength(); i++) num[i] = this.get(i);
            for (let i = 0; i < e.getLength(); i++) num[i] ^= QRMath.gexp(QRMath.glog(e.get(i)) + ratio);
            return new QRPolynomial(num, 0).mod(e);
        }
    };

    function QRRSBlock(totalCount, dataCount) { this.totalCount = totalCount; this.dataCount = dataCount; }
    const RS_BLOCK_TABLE_L = [
        [[1, 26, 19]], [[1, 44, 34]], [[1, 70, 55]], [[1, 100, 80]], [[1, 134, 108]],
        [[2, 86, 68]], [[2, 98, 78]], [[2, 121, 97]], [[2, 146, 116]], [[2, 86, 68], [2, 87, 69]],
        [[4, 101, 81]], [[2, 116, 92], [2, 117, 93]], [[4, 133, 107]], [[3, 145, 115], [1, 146, 116]],
        [[5, 109, 87], [1, 110, 88]], [[5, 122, 98], [1, 123, 99]], [[1, 135, 107], [5, 136, 108]],
        [[5, 150, 120], [1, 151, 121]], [[3, 141, 113], [4, 142, 114]], [[3, 135, 107], [5, 136, 108]]
    ];

    QRRSBlock.getRSBlocks = function (typeNumber) {
        const row = RS_BLOCK_TABLE_L[typeNumber - 1];
        const list = [];
        for (let i = 0; i < row.length; i++) {
            const count = row[i][0], total = row[i][1], dCount = row[i][2];
            for (let j = 0; j < count; j++) list.push(new QRRSBlock(total, dCount));
        }
        return list;
    };

    function QRBitBuffer() { this.buffer = []; this.length = 0; }
    QRBitBuffer.prototype = {
        get: function (i) { return ((this.buffer[Math.floor(i / 8)] >>> (7 - i % 8)) & 1) == 1; },
        put: function (num, length) { for (let i = 0; i < length; i++) this.putBit(((num >>> (length - i - 1)) & 1) == 1); },
        putBit: function (bit) {
            const bufIndex = Math.floor(this.length / 8);
            if (this.buffer.length <= bufIndex) this.buffer.push(0);
            if (bit) this.buffer[bufIndex] |= (0x80 >>> (this.length % 8));
            this.length++;
        }
    };

    const ALIGN_POS = [
        [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
        [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
        [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66],
        [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78],
        [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90]
    ];

    function QRCode(typeNumber) {
        this.typeNumber = typeNumber;
        this.errorCorrectLevel = 1;
        this.modules = null;
        this.moduleCount = 0;
        this.dataList = [];
    }
    QRCode.prototype = {
        addData: function (data) { this.dataList.push(new QR8bitByte(data)); },
        isDark: function (r, c) { return this.modules[r][c]; },
        make: function () {
            this.moduleCount = this.typeNumber * 4 + 17;
            this.modules = new Array(this.moduleCount);
            for (let r = 0; r < this.moduleCount; r++) this.modules[r] = new Array(this.moduleCount).fill(null);
            this.setupPositionProbePattern(0, 0);
            this.setupPositionProbePattern(this.moduleCount - 7, 0);
            this.setupPositionProbePattern(0, this.moduleCount - 7);
            this.setupPositionAdjustPattern();
            this.setupTimingPattern();
            this.setupTypeInfo(false, 0);
            if (this.typeNumber >= 7) this.setupTypeNumber(false);
            const data = this.createData();
            this.mapData(data, 0);
        },
        setupPositionProbePattern: function (r, c) {
            for (let rd = -1; rd <= 7; rd++) {
                if (r + rd <= -1 || this.moduleCount <= r + rd) continue;
                for (let cd = -1; cd <= 7; cd++) {
                    if (c + cd <= -1 || this.moduleCount <= c + cd) continue;
                    this.modules[r + rd][c + cd] =
                        (0 <= rd && rd <= 6 && (cd == 0 || cd == 6)) ||
                        (0 <= cd && cd <= 6 && (rd == 0 || rd == 6)) ||
                        (2 <= rd && rd <= 4 && 2 <= cd && cd <= 4);
                }
            }
        },
        setupTimingPattern: function () {
            for (let i = 8; i < this.moduleCount - 8; i++) {
                if (this.modules[i][6] === null) this.modules[i][6] = (i % 2 == 0);
                if (this.modules[6][i] === null) this.modules[6][i] = (i % 2 == 0);
            }
        },
        setupPositionAdjustPattern: function () {
            const pos = ALIGN_POS[this.typeNumber - 1];
            for (let i = 0; i < pos.length; i++) {
                for (let j = 0; j < pos.length; j++) {
                    const r = pos[i], c = pos[j];
                    if (this.modules[r][c] !== null) continue;
                    for (let rd = -2; rd <= 2; rd++) {
                        for (let cd = -2; cd <= 2; cd++) {
                            this.modules[r + rd][c + cd] = (Math.abs(rd) == 2 || Math.abs(cd) == 2 || (rd == 0 && cd == 0));
                        }
                    }
                }
            }
        },
        setupTypeInfo: function (test, maskPattern) {
            const data = (this.errorCorrectLevel << 3) | maskPattern;
            let bits = data << 10;
            while (QRMath.glog(bits) >= QRMath.glog(0x537)) {
                bits ^= (0x537 << (QRMath.glog(bits) - QRMath.glog(0x537)));
            }
            const mod = ((data << 10) | bits) ^ 0x5412;
            for (let i = 0; i < 15; i++) {
                const bit = !test && ((mod >> i) & 1) == 1;
                if (i < 6) this.modules[i][8] = bit;
                else if (i < 8) this.modules[i + 1][8] = bit;
                else this.modules[this.moduleCount - 15 + i][8] = bit;
                if (i < 8) this.modules[8][this.moduleCount - i - 1] = bit;
                else if (i < 9) this.modules[8][15 - i - 1 + 1] = bit;
                else this.modules[8][15 - i - 1] = bit;
            }
            this.modules[this.moduleCount - 8][8] = !test;
        },
        setupTypeNumber: function () {
            let bits = this.typeNumber << 12;
            while (QRMath.glog(bits) >= QRMath.glog(0x1f25)) {
                bits ^= (0x1f25 << (QRMath.glog(bits) - QRMath.glog(0x1f25)));
            }
            const mod = (this.typeNumber << 12) | bits;
            for (let i = 0; i < 18; i++) {
                const bit = ((mod >> i) & 1) == 1;
                this.modules[Math.floor(i / 3)][i % 3 + this.moduleCount - 8 - 3] = bit;
                this.modules[i % 3 + this.moduleCount - 8 - 3][Math.floor(i / 3)] = bit;
            }
        },
        createData: function () {
            const rsBlocks = QRRSBlock.getRSBlocks(this.typeNumber);
            const buffer = new QRBitBuffer();
            for (let i = 0; i < this.dataList.length; i++) {
                const data = this.dataList[i];
                buffer.put(data.mode, 4);
                buffer.put(data.getLength(), this.typeNumber < 10 ? 8 : 16);
                data.write(buffer);
            }
            let totalDataCount = 0;
            for (let i = 0; i < rsBlocks.length; i++) totalDataCount += rsBlocks[i].dataCount;
            if (buffer.length + 4 <= totalDataCount * 8) buffer.put(0, 4);
            while (buffer.length % 8 != 0) buffer.putBit(false);
            while (true) {
                if (buffer.length >= totalDataCount * 8) break;
                buffer.put(0xEC, 8);
                if (buffer.length >= totalDataCount * 8) break;
                buffer.put(0x11, 8);
            }
            return this.createBytes(buffer, rsBlocks);
        },
        createBytes: function (buffer, rsBlocks) {
            let offset = 0;
            let maxDcCount = 0, maxEcCount = 0;
            const dcdata = new Array(rsBlocks.length);
            const ecdata = new Array(rsBlocks.length);
            for (let r = 0; r < rsBlocks.length; r++) {
                const dcCount = rsBlocks[r].dataCount;
                const ecCount = rsBlocks[r].totalCount - dcCount;
                maxDcCount = Math.max(maxDcCount, dcCount);
                maxEcCount = Math.max(maxEcCount, ecCount);
                dcdata[r] = new Array(dcCount);
                for (let i = 0; i < dcdata[r].length; i++) dcdata[r][i] = 0xff & buffer.buffer[i + offset];
                offset += dcCount;
                let rsPoly = new QRPolynomial([1], 0);
                for (let i = 0; i < ecCount; i++) rsPoly = rsPoly.multiply(new QRPolynomial([1, QRMath.gexp(i)], 0));
                const rawPoly = new QRPolynomial(dcdata[r], rsPoly.getLength() - 1);
                const modPoly = rawPoly.mod(rsPoly);
                ecdata[r] = new Array(rsPoly.getLength() - 1);
                for (let i = 0; i < ecdata[r].length; i++) {
                    const modIndex = i + modPoly.getLength() - ecdata[r].length;
                    ecdata[r][i] = (modIndex >= 0) ? modPoly.get(modIndex) : 0;
                }
            }
            let totalCodeCount = 0;
            for (let i = 0; i < rsBlocks.length; i++) totalCodeCount += rsBlocks[i].totalCount;
            const data = new Array(totalCodeCount);
            let index = 0;
            for (let i = 0; i < maxDcCount; i++) {
                for (let r = 0; r < rsBlocks.length; r++) if (i < dcdata[r].length) data[index++] = dcdata[r][i];
            }
            for (let i = 0; i < maxEcCount; i++) {
                for (let r = 0; r < rsBlocks.length; r++) if (i < ecdata[r].length) data[index++] = ecdata[r][i];
            }
            return data;
        },
        mapData: function (data, maskPattern) {
            let inc = -1, row = this.moduleCount - 1, bitIndex = 7, byteIndex = 0;
            for (let col = this.moduleCount - 1; col > 0; col -= 2) {
                if (col == 6) col--;
                while (true) {
                    for (let c = 0; c < 2; c++) {
                        if (this.modules[row][col - c] === null) {
                            let dark = false;
                            if (byteIndex < data.length) dark = (((data[byteIndex] >>> bitIndex) & 1) == 1);
                            const mask = (row + col - c) % 2 == 0;
                            if (mask) dark = !dark;
                            this.modules[row][col - c] = dark;
                            bitIndex--;
                            if (bitIndex == -1) { byteIndex++; bitIndex = 7; }
                        }
                    }
                    row += inc;
                    if (row < 0 || this.moduleCount <= row) {
                        row -= inc;
                        inc = -inc;
                        break;
                    }
                }
            }
        },
        toSVG: function (size = 240) {
            const count = this.moduleCount;
            let path = "";
            for (let r = 0; r < count; r++) {
                for (let c = 0; c < count; c++) {
                    if (this.isDark(r, c)) path += `M${c},${r}h1v1h-1z `;
                }
            }
            return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${count} ${count}" width="${size}" height="${size}" style="background:#fff; border-radius:10px; padding:10px; box-shadow:var(--shadow-md)"><path fill="#000" d="${path}"/></svg>`;
        }
    };

    function generateSVG(text, size = 240) {
        const len = text.length;
        const cap = [17, 32, 53, 78, 106, 134, 154, 192, 230, 271, 321, 367, 425, 458, 520, 586, 644, 718, 792, 858];
        let type = 1;
        while (type <= 20 && cap[type - 1] < len) type++;
        if (type > 20) throw new Error("Texto demasiado largo para el generador QR (" + len + " bytes, máx 858)");
        const qr = new QRCode(type);
        qr.addData(text);
        qr.make();
        return qr.toSVG(size);
    }

    return { generateSVG };
})();

export async function sincronizarGistSubir(silent = false) {
    const token = $("gistToken").value.trim() || LS.getItem("sync_gist_token");
    if (!token) {
        if (!silent) alert("Ingresa primero tu Personal Access Token de GitHub con permiso 'gist'.");
        return false;
    }
    let gistId = $("gistId").value.trim() || LS.getItem("sync_gist_id");
    const payload = { app: "control-ingresos-laborales", actualizado: new Date().toISOString(), cfg: state.S.cfg, q: state.S.q };
    const bodyData = {
        description: "Control de Ingresos Laborales - Respaldo privado",
        files: {
            "control_ingresos.json": { content: JSON.stringify(payload, null, 2) }
        }
    };
    try {
        let res;
        if (gistId) {
            res = await fetch("https://api.github.com/gists/" + gistId, {
                method: "PATCH",
                headers: { "Authorization": "Bearer " + token, "Accept": "application/vnd.github+json", "Content-Type": "application/json" },
                body: JSON.stringify(bodyData)
            });
        } else {
            bodyData.public = false;
            res = await fetch("https://api.github.com/gists", {
                method: "POST",
                headers: { "Authorization": "Bearer " + token, "Accept": "application/vnd.github+json", "Content-Type": "application/json" },
                body: JSON.stringify(bodyData)
            });
        }
        if (!res.ok) throw new Error("GitHub respondió con error: " + res.status);
        const json = await res.json();
        if (json.id && json.id !== gistId) {
            gistId = json.id;
            $("gistId").value = gistId;
            LS.setItem("sync_gist_id", gistId);
        }
        if (!silent) mostrarToast("¡Guardado en tu GitHub Gist privado!");
        return true;
    } catch (e) {
        if (!silent) alert("Error al subir a GitHub: " + e.message);
        return false;
    }
}

let autoSyncTimer = null;
export function autoSyncCheck() {
    if (LS.getItem("sync_gist_auto") === "1" && LS.getItem("sync_gist_token") && LS.getItem("sync_gist_id")) {
        clearTimeout(autoSyncTimer);
        autoSyncTimer = setTimeout(() => {
            sincronizarGistSubir(true).catch(() => { });
        }, 1500);
    }
}

export async function checkUrlSync() {
    const hash = window.location.hash;
    if (hash && hash.startsWith("#sync=")) {
        const raw = hash.slice(6);
        try {
            history.replaceState(null, "", window.location.pathname + window.location.search);
        } catch (_) { window.location.hash = ""; }
        await procesarCodigoSync(raw, "Código QR / Enlace");
    }
}

export function initSyncUI() {
    if ($("btnExportarJson")) {
        $("btnExportarJson").onclick = () => {
            const respaldo = { app: "control-ingresos-laborales", exportado: new Date().toISOString(), cfg: state.S.cfg, q: state.S.q };
            descargar("control_ingresos_respaldo_" + hoyISO() + ".json", JSON.stringify(respaldo, null, 2), "application/json");
            mostrarToast("Copia de seguridad descargada");
        };
    }

    if ($("btnImportarTrigger") && $("importFileInput")) {
        $("btnImportarTrigger").onclick = () => $("importFileInput").click();
        $("importFileInput").onchange = e => {
            const file = e.target.files[0];
            e.target.value = "";
            if (!file) return;
            if (file.size > MAX_RESPALDO) {
                alert("El archivo es demasiado grande para ser un respaldo válido (máximo 5 MB).");
                return;
            }
            const reader = new FileReader();
            reader.onload = ev => {
                let res = null;
                try {
                    res = sanear(JSON.parse(ev.target.result));
                } catch (err) {
                    alert("El archivo no es un JSON válido.");
                    return;
                }
                if (!res) {
                    alert("El archivo no tiene el formato válido de respaldo.");
                    return;
                }
                const nPer = Object.keys(res.S.q).length;
                const nDias = Object.values(res.S.q).reduce((a, r) => a + (r.dias || []).length, 0);
                pedirConfirmacion(
                    "Restaurar copia de seguridad",
                    `Se reemplazarán TODOS los datos de este dispositivo por los del respaldo: ${nPer} períodos y ${nDias} turnos.`
                    + (res.omitidos ? ` Se omitirán ${res.omitidos} registros no válidos.` : "")
                    + " Si tienes datos recientes, exporta primero una copia.",
                    () => {
                        state.S = res.S;
                        migrarBono(res.bonoLegado);
                        uiHooks.aplicarCfgUI();
                        guardar(true);
                        uiHooks.cargar();
                        mostrarToast("Datos restaurados con éxito");
                    },
                    "Restaurar"
                );
            };
            reader.onerror = () => alert("No se pudo leer el archivo.");
            reader.readAsText(file);
        };
    }

    if ($("btnExportarCsv")) {
        $("btnExportarCsv").onclick = () => {
            const mensual = esPagoMensual();
            const pagos = new Set();
            Object.keys(state.S.q).forEach(k => {
                const m = k.slice(0, 7);
                if (mensual) {
                    pagos.add(K(m, 1));
                    pagos.add(K(mover(m, 1), 1));
                } else {
                    pagos.add(k);
                    const s = sig(m, +k.slice(8));
                    pagos.add(K(s[0], s[1]));
                }
            });
            if (!pagos.size) {
                mostrarToast("No hay períodos para exportar");
                return;
            }

            const celda = v => typeof v === "number" ? String(Math.round(v)) : '"' + String(v).replace(/"/g, '""') + '"';
            const filas = [["Período", "Fecha de pago", "Turnos", "Descansos", "Ausencias", "Incapacidades", "Salario del período", "Horas extra", "Recargos", "Bonificación",
                "Auxilio de transporte", "Salud", "Pensión", "Fondo de solidaridad", "Otras deducciones", "Total deducciones", "Neto a pagar"]];

            [...pagos].sort().forEach(k => {
                const m = k.slice(0, 7);
                const q = +k.slice(8);
                const y = m.slice(0, 4);
                const c = liquidar(m, q);
                filas.push([etiq(m, q) + " de " + y, fecha(m, q) + " de " + y, (c.aj && c.aj.nTurnos) || 0, (c.aj && c.aj.nDescansos) || 0, (c.aj && c.aj.nAusencias) || 0, (c.aj && c.aj.nIncapacidades) || 0, c.salAjustado, c.e.ex, c.e.rc, c.bono,
                    c.ax, c.sa, c.pe, c.so, c.otras, c.ded, c.neto]);
            });

            const csv = "\uFEFF" + filas.map(f => f.map(celda).join(";")).join("\r\n");
            descargar("historial_ingresos_" + hoyISO() + ".csv", csv, "text/csv;charset=utf-8");
            mostrarToast("Archivo CSV descargado");
        };
    }

    if ($("btnBorrarTodo")) {
        $("btnBorrarTodo").onclick = () => {
            pedirConfirmacion(
                "¿Borrar TODOS los datos?",
                "Esto eliminará todas las jornadas, historial y configuraciones registradas en este dispositivo.",
                () => {
                    LS.removeItem("ingresos_q");
                    LS.removeItem("ingresos_q_respaldo_danado");
                    LS.removeItem("sync_gist_token");
                    LS.removeItem("sync_gist_id");
                    LS.removeItem("sync_gist_auto");
                    location.reload();
                }
            );
        };
    }

    document.querySelectorAll(".sync-tab-btn").forEach(btn => {
        btn.onclick = () => {
            document.querySelectorAll(".sync-tab-btn").forEach(b => b.classList.remove("active"));
            document.querySelectorAll(".sync-panel").forEach(p => p.style.display = "none");
            btn.classList.add("active");
            const target = $(btn.dataset.tab);
            if (target) target.style.display = "block";
        };
    });

    if ($("btnCopiarCodigoSync")) {
        $("btnCopiarCodigoSync").onclick = async () => {
            try {
                const payload = { app: "control-ingresos-laborales", exportado: new Date().toISOString(), cfg: state.S.cfg, q: state.S.q };
                const codigo = await comprimirPayload(payload);
                $("inputCodigoSync").value = codigo;
                $("inputCodigoSync").select();
                const copiado = await copiarTexto(codigo);
                if (copiado) {
                    mostrarToast("¡Código copiado al portapapeles!");
                } else {
                    mostrarToast("Código generado en la casilla. Cópialo o compártelo.");
                }
            } catch (e) {
                mostrarToast("Error al generar código: " + e.message);
            }
        };
    }

    if ($("btnCompartirSync")) {
        $("btnCompartirSync").onclick = async () => {
            try {
                const payload = { app: "control-ingresos-laborales", exportado: new Date().toISOString(), cfg: state.S.cfg, q: state.S.q };
                const codigo = await comprimirPayload(payload);
                $("inputCodigoSync").value = codigo;

                const textoCompartir = `*Código de Sincronización Mis Ingresos*\nCopia todo el bloque de abajo y pégalo en la opción 'Sincronizar' de tu otro dispositivo:\n\n` + "```\n" + codigo + "\n```";

                if (navigator.share) {
                    try {
                        await navigator.share({
                            title: "Código de Sincronización - Control de Ingresos",
                            text: textoCompartir
                        });
                        mostrarToast("¡Compartido con éxito!");
                        return;
                    } catch (err) {
                        if (err.name === "AbortError") return;
                    }
                }

                const urlWa = "https://api.whatsapp.com/send?text=" + encodeURIComponent(textoCompartir);
                window.open(urlWa, "_blank");
            } catch (e) {
                mostrarToast("Error al compartir: " + e.message);
            }
        };
    }

    if ($("btnPegarClipSync")) {
        $("btnPegarClipSync").onclick = async () => {
            if (navigator.clipboard && navigator.clipboard.readText) {
                try {
                    const txt = await navigator.clipboard.readText();
                    if (txt && txt.trim()) {
                        $("inputCodigoSync").value = txt.trim();
                        mostrarToast("Código pegado del portapapeles");
                        return;
                    }
                } catch (_) { }
            }
            $("inputCodigoSync").focus();
            mostrarToast("Mantén presionado sobre la casilla y elige 'Pegar'");
        };
    }

    if ($("btnPegarCodigoSync")) {
        $("btnPegarCodigoSync").onclick = () => {
            procesarCodigoSync($("inputCodigoSync").value, "Portapapeles");
        };
    }

    if ($("btnGenerarQR")) {
        $("btnGenerarQR").onclick = async () => {
            try {
                const payload = { app: "control-ingresos-laborales", cfg: state.S.cfg, q: state.S.q };
                const codigo = await comprimirPayload(payload);

                const esLocalFile = window.location.protocol === "file:";
                const url = esLocalFile
                    ? ""
                    : (window.location.origin + window.location.pathname + "#sync=" + codigo);

                const contenidoQR = url || codigo;

                if (contenidoQR.length > 850) {
                    alert("Tu historial tiene demasiados períodos para un solo código QR (" + contenidoQR.length + " caracteres). Por favor usa la pestaña 'Por Código' o 'Copia de Seguridad (JSON)' para transferir todos tus datos sin límites.");
                    return;
                }

                const svg = QRCodeLib.generateSVG(contenidoQR, 260);
                $("qrSvgWrapper").innerHTML = svg;

                const descEl = $("modalQRDesc");
                if (descEl) {
                    if (esLocalFile) {
                        descEl.innerHTML = "⚠️ Estás ejecutando la aplicación como archivo local (<code>file://</code>). Tu celular no puede abrir un enlace a tu disco de PC. Escanea este código con una app lectora de QR para <strong>copiar el código</strong>, o usa la pestaña <strong>Por Código</strong> para enviártelo por WhatsApp en un toque.";
                    } else {
                        descEl.textContent = "Apunta con la cámara de tu celular a este código para abrir la app y transferir tus datos.";
                    }
                }

                $("btnCopiarLinkQR").onclick = async () => {
                    const ok = await copiarTexto(url || codigo);
                    mostrarToast(ok ? "¡Copiado al portapapeles!" : "No se pudo copiar automáticamente");
                };
                $("modalQR").classList.add("open");
            } catch (e) {
                alert("No se pudo generar el código QR: " + e.message);
            }
        };
    }
    if ($("modalQRCerrar")) $("modalQRCerrar").onclick = () => $("modalQR").classList.remove("open");

    const savedToken = LS.getItem("sync_gist_token") || "";
    const savedGistId = LS.getItem("sync_gist_id") || "";
    const savedAutoSync = LS.getItem("sync_gist_auto") === "1";
    if ($("gistToken")) {
        $("gistToken").value = savedToken;
        $("gistToken").addEventListener("change", () => {
            LS.setItem("sync_gist_token", $("gistToken").value.trim());
        });
    }
    if ($("gistId")) {
        $("gistId").value = savedGistId;
        $("gistId").addEventListener("change", () => {
            LS.setItem("sync_gist_id", $("gistId").value.trim());
        });
    }
    if ($("chkAutoSyncGist")) {
        $("chkAutoSyncGist").checked = savedAutoSync;
        $("chkAutoSyncGist").addEventListener("change", () => {
            LS.setItem("sync_gist_auto", $("chkAutoSyncGist").checked ? "1" : "0");
        });
    }

    if ($("btnSubirNube")) $("btnSubirNube").onclick = () => sincronizarGistSubir(false);

    if ($("btnDescargarNube")) {
        $("btnDescargarNube").onclick = async () => {
            const token = $("gistToken").value.trim() || LS.getItem("sync_gist_token");
            const gistId = $("gistId").value.trim() || LS.getItem("sync_gist_id");
            if (!token || !gistId) {
                alert("Ingresa tu Token de GitHub y el ID del Gist para descargar.");
                return;
            }
            try {
                const res = await fetch("https://api.github.com/gists/" + gistId, {
                    headers: { "Authorization": "Bearer " + token, "Accept": "application/vnd.github+json" }
                });
                if (!res.ok) throw new Error("GitHub respondió con error: " + res.status);
                const json = await res.json();
                const file = json.files && json.files["control_ingresos.json"];
                if (!file || !file.content) throw new Error("El Gist no contiene el archivo control_ingresos.json");
                const data = JSON.parse(file.content);
                const san = sanear(data);
                if (!san) throw new Error("El contenido del Gist no tiene el formato válido");
                const nPer = Object.keys(san.S.q).length;
                const nDias = Object.values(san.S.q).reduce((a, r) => a + (r.dias || []).length, 0);
                pedirConfirmacion(
                    "Descargar desde GitHub Gist",
                    `Se encontraron ${nPer} períodos y ${nDias} turnos en la nube. ¿Deseas aplicar estos datos en este dispositivo?`,
                    () => {
                        state.S = san.S;
                        migrarBono(san.bonoLegado);
                        uiHooks.aplicarCfgUI();
                        guardar(true);
                        uiHooks.cargar();
                        mostrarToast("¡Datos descargados de la nube con éxito!");
                    },
                    "Descargar"
                );
            } catch (e) {
                alert("Error al descargar de GitHub: " + e.message);
            }
        };
    }
}
