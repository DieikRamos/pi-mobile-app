#!/usr/bin/env node
/**
 * Installs the Pi Mobile extension into the user's pi settings so every pi
 * session loads it automatically.
 *
 *   node scripts/install-extension.mjs          # add to ~/.pi/agent/settings.json
 *   node scripts/install-extension.mjs --remove # remove it again
 *
 * It only appends the extension directory to the `extensions` array (keeping a
 * timestamped backup of settings.json first) — no other settings are touched.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const EXT_DIR = path.join(ROOT, "extension");
const SETTINGS_FILE = process.env.PI_SETTINGS_FILE || path.join(os.homedir(), ".pi", "agent", "settings.json");
const remove = process.argv.includes("--remove");

let settings = {};
if (fs.existsSync(SETTINGS_FILE)) {
  const raw = fs.readFileSync(SETTINGS_FILE, "utf8");
  try {
    settings = JSON.parse(raw);
  } catch (err) {
    console.error(`Não consegui ler ${SETTINGS_FILE}: ${err.message}`);
    process.exit(1);
  }
  const backup = `${SETTINGS_FILE}.bak-pi-mobile-${Date.now()}`;
  fs.copyFileSync(SETTINGS_FILE, backup);
  console.log("backup:", backup);
} else {
  fs.mkdirSync(path.dirname(SETTINGS_FILE), { recursive: true });
}

const current = Array.isArray(settings.extensions) ? settings.extensions : [];
const filtered = current.filter((entry) => {
  const value = typeof entry === "string" ? entry : entry?.source;
  if (typeof value !== "string") return true;
  return path.resolve(path.dirname(SETTINGS_FILE), value) !== EXT_DIR;
});

if (remove) {
  settings.extensions = filtered;
  if (settings.extensions.length === 0) delete settings.extensions;
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2) + "\n");
  console.log(`Extensão removida de ${SETTINGS_FILE}`);
} else {
  settings.extensions = [...filtered, EXT_DIR];
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2) + "\n");
  console.log(`Extensão registrada em ${SETTINGS_FILE}:`);
  console.log(" ", EXT_DIR);
  console.log("\nAbra o pi normalmente — a extensão sobe o hub sozinha.");
  console.log("Dentro do pi, rode /mobile para ver o link e o código do celular.");
}
