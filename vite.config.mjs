import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = __dirname;
const srcDir = path.resolve(rootDir, "src");
const distDir = path.resolve(rootDir, "dist");

const MIME_TYPES = {
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".json": "application/manifest+json",
    ".js": "application/javascript"
};

function pwaAssetsAndSyncPlugin() {
    return {
        name: "pwa-assets-and-sync-outputs",
        configureServer(server) {
            server.middlewares.use((req, res, next) => {
                const urlPath = (req.url || "").split("?")[0];
                if (urlPath === "/manifest.json" || urlPath === "/sw.js" || urlPath.startsWith("/icons/")) {
                    const rel = urlPath.replace(/^\/+/, "");
                    const full = path.resolve(rootDir, rel);
                    if (full.startsWith(rootDir) && fs.existsSync(full) && fs.statSync(full).isFile()) {
                        const ext = path.extname(full).toLowerCase();
                        res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
                        fs.createReadStream(full).pipe(res);
                        return;
                    }
                }
                next();
            });
        },
        closeBundle() {
            const builtHtmlPath = path.join(distDir, "index.html");
            if (!fs.existsSync(builtHtmlPath)) return;
            const html = fs.readFileSync(builtHtmlPath, "utf8");
            fs.writeFileSync(path.join(rootDir, "index.html"), html, "utf8");
            fs.writeFileSync(path.join(rootDir, "Control de Ingresos_Talma.html"), html, "utf8");
        }
    };
}

export default defineConfig({
    root: srcDir,
    envDir: rootDir,
    cacheDir: path.resolve(rootDir, "node_modules/.vite"),
    publicDir: false,
    build: {
        outDir: distDir,
        emptyOutDir: true
    },
    plugins: [
        viteSingleFile({ removeViteModuleLoader: true }),
        pwaAssetsAndSyncPlugin()
    ]
});
