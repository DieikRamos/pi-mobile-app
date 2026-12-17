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
  const rx = rounded ? 112 : 0;
  const t = (512 - 512 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
    <rect width="512" height="512" rx="${rx}" fill="#17191D"/>
    ${rounded ? '<rect x="6" y="6" width="500" height="500" rx="106" fill="none" stroke="#2C3037" stroke-width="4"/>' : ""}
    <g transform="translate(${t} ${t}) scale(${scale})">
      <g fill="none" stroke="#A99AFB" stroke-linecap="round" stroke-linejoin="round">
        <path d="M126 182 V142 Q126 108 160 108 H312 Q346 108 346 142 V182" stroke-width="20"/>
        <path d="M158 136 L178 150 L158 164" stroke-width="15"/>
        <path d="M194 164 H224" stroke-width="15"/>
        <path d="M368 96 Q390 120 368 144" stroke-width="18"/>
        <path d="M400 74 Q436 120 400 166" stroke-width="18"/>
        <path d="M112 238 H400" stroke-width="40"/>
        <path d="M176 238 Q164 330 126 402" stroke-width="40"/>
        <path d="M316 238 V340 Q316 384 360 384 Q380 384 396 370" stroke-width="40"/>
      </g>
    </g>
  </svg>`;
}

function htmlFor(markup, size, transparent) {
  return `<!doctype html><html><head><style>
    html,body{margin:0;padding:0;background:${transparent ? "transparent" : "#101113"};}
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
