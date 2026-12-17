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

const DEFS = `
  <defs>
    <radialGradient id="bg" cx="50%" cy="0%" r="120%">
      <stop offset="0%" stop-color="#24203f"/>
      <stop offset="55%" stop-color="#12121b"/>
      <stop offset="100%" stop-color="#0b0b11"/>
    </radialGradient>
    <linearGradient id="stroke" gradientUnits="userSpaceOnUse" x1="128" y1="128" x2="384" y2="384">
      <stop offset="0%" stop-color="#c4b5fd"/>
      <stop offset="100%" stop-color="#7c6cf2"/>
    </linearGradient>
  </defs>`;

const GLYPH = `
  <g fill="none" stroke="url(#stroke)" stroke-width="40" stroke-linecap="round" stroke-linejoin="round">
    <path d="M128 186 H388"/>
    <path d="M196 186 V350"/>
    <path d="M316 186 V312 C316 344 340 356 372 344"/>
  </g>
  <circle cx="392" cy="388" r="22" fill="#8b7cf6"/>`;

function legacySvg(round) {
  const bg = round
    ? '<circle cx="256" cy="256" r="256" fill="url(#bg)"/>'
    : '<rect width="512" height="512" rx="116" fill="url(#bg)"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${DEFS}${bg}${GLYPH}</svg>`;
}

function foregroundSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${DEFS}${GLYPH}</svg>`;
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
  await page.setContent(`<!doctype html><html><head><style>html,body{margin:0;background:${transparent ? "transparent" : "#0b0b11"}}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${svg}</body></html>`);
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
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0B0B11</color>\n</resources>\n`,
  );
}
await browser.close();
