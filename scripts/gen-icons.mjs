#!/usr/bin/env node
/**
 * Generates the PNG app icons from the SVG mark using headless Chrome.
 *   node scripts/gen-icons.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "web", "public", "icons");

function svg({ rounded = true, scale = 1 } = {}) {
  const rx = rounded ? 116 : 0;
  const t = (512 - 512 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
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
    </defs>
    <rect width="512" height="512" rx="${rx}" fill="url(#bg)"/>
    ${rounded ? '<rect x="6" y="6" width="500" height="500" rx="110" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="2"/>' : ""}
    <g transform="translate(${t} ${t}) scale(${scale})">
      <g fill="none" stroke="url(#stroke)" stroke-width="40" stroke-linecap="round" stroke-linejoin="round">
        <path d="M128 186 H388"/>
        <path d="M196 186 V350"/>
        <path d="M316 186 V312 C316 344 340 356 372 344"/>
      </g>
      <circle cx="392" cy="388" r="22" fill="#8b7cf6"/>
    </g>
  </svg>`;
}

function htmlFor(markup, size, transparent) {
  return `<!doctype html><html><head><style>
    html,body{margin:0;padding:0;background:${transparent ? "transparent" : "#0b0b11"};}
    svg{display:block;width:${size}px;height:${size}px;}
  </style></head><body>${markup}</body></html>`;
}

const targets = [
  { file: "icon-192.png", size: 192, svg: svg(), transparent: true },
  { file: "icon-512.png", size: 512, svg: svg(), transparent: true },
  { file: "apple-touch-icon.png", size: 180, svg: svg({ rounded: false }), transparent: false },
  { file: "icon-maskable-512.png", size: 512, svg: svg({ rounded: false, scale: 0.82 }), transparent: false },
];

const executablePath = process.env.CHROME_PATH || (fs.existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const browser = await chromium.launch({ executablePath, args: executablePath ? ["--no-sandbox"] : [] });
fs.mkdirSync(OUT_DIR, { recursive: true });
for (const target of targets) {
  const page = await browser.newPage({ viewport: { width: target.size, height: target.size }, deviceScaleFactor: 1 });
  await page.setContent(htmlFor(target.svg, target.size, target.transparent));
  await page.screenshot({ path: path.join(OUT_DIR, target.file), omitBackground: target.transparent });
  await page.close();
  console.log("wrote", path.join(OUT_DIR, target.file));
}
await browser.close();
