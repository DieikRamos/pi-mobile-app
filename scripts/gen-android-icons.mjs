#!/usr/bin/env node
/**
 * Generates Android launcher icons (legacy + adaptive foreground) from the
 * Pi Mobile SVG mark into the Capacitor Android res folder.
 *   node scripts/gen-android-icons.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const RES = path.join(ROOT, "native", "android", "app", "src", "main", "res");

const GLYPH = `
  <g fill="none" stroke="#A99AFB" stroke-linecap="round" stroke-linejoin="round">
    <path d="M126 182 V142 Q126 108 160 108 H312 Q346 108 346 142 V182" stroke-width="20"/>
    <path d="M158 136 L178 150 L158 164" stroke-width="15"/>
    <path d="M194 164 H224" stroke-width="15"/>
    <path d="M368 96 Q390 120 368 144" stroke-width="18"/>
    <path d="M400 74 Q436 120 400 166" stroke-width="18"/>
    <path d="M112 238 H400" stroke-width="40"/>
    <path d="M176 238 Q164 330 126 402" stroke-width="40"/>
    <path d="M316 238 V340 Q316 384 360 384 Q380 384 396 370" stroke-width="40"/>
  </g>`;

function legacySvg(round) {
  const bg = round
    ? '<circle cx="256" cy="256" r="256" fill="#17191D"/>'
    : '<rect width="512" height="512" rx="112" fill="#17191D"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${bg}${GLYPH}</svg>`;
}

// Adaptive icon foreground layers are 108dp, of which launchers show only the
// central 72dp and guarantee 66dp for safe content. Keep the glyph comfortably
// inside that visible tile instead of filling the tile edge to edge.
const FOREGROUND_SCALE = 0.7;
const GLYPH_CENTER = { x: 259.6, y: 243 };

function foregroundSvg() {
  const tx = 256 - GLYPH_CENTER.x * FOREGROUND_SCALE;
  const ty = 256 - GLYPH_CENTER.y * FOREGROUND_SCALE;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${FOREGROUND_SCALE})">${GLYPH}</g></svg>`;
}

const densities = [
  { dir: "mipmap-mdpi", legacy: 48, foreground: 108 },
  { dir: "mipmap-hdpi", legacy: 72, foreground: 162 },
  { dir: "mipmap-xhdpi", legacy: 96, foreground: 216 },
  { dir: "mipmap-xxhdpi", legacy: 144, foreground: 324 },
  { dir: "mipmap-xxxhdpi", legacy: 192, foreground: 432 },
];

const executablePath = process.env.CHROME_PATH || (fs.existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const browser = await chromium.launch({ executablePath, args: executablePath ? ["--no-sandbox"] : [] });

async function render(svg, size, transparent, outPath) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html><head><style>html,body{margin:0;background:${transparent ? "transparent" : "#101113"}}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${svg}</body></html>`);
  await page.screenshot({ path: outPath, omitBackground: transparent });
  await page.close();
}

for (const density of densities) {
  const dir = path.join(RES, density.dir);
  if (!fs.existsSync(dir)) continue;
  await render(legacySvg(false), density.legacy, false, path.join(dir, "ic_launcher.png"));
  await render(legacySvg(true), density.legacy, false, path.join(dir, "ic_launcher_round.png"));
  await render(foregroundSvg(), density.foreground, true, path.join(dir, "ic_launcher_foreground.png"));
  console.log("wrote icons for", density.dir);
}

const bgFile = path.join(RES, "values", "ic_launcher_background.xml");
if (fs.existsSync(bgFile)) {
  fs.writeFileSync(
    bgFile,
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#17191D</color>\n</resources>\n`,
  );
}
await browser.close();
