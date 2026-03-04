import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDir, "..");
const distDir = resolve(projectRoot, "dist");
const targetDir = process.argv[2] || process.env.DEPLOY_DIR || "C:\\xampp\\htdocs\\melgar";

if (!existsSync(distDir)) {
  console.error(`[deploy] No existe dist: ${distDir}`);
  console.error("[deploy] Ejecuta primero: npm run build");
  process.exit(1);
}

if (!existsSync(targetDir)) {
  mkdirSync(targetDir, { recursive: true });
}

// Evita que queden bundles viejos en `assets` y que el navegador cargue codigo anterior.
rmSync(resolve(targetDir, "assets"), { recursive: true, force: true });

cpSync(distDir, targetDir, { recursive: true, force: true });
console.log(`[deploy] Build copiado a: ${targetDir}`);
