// Render the film: open index.html in headless Chromium, ask window.renderOut(t)
// for every frame, and pipe the pixels to ffmpeg. Usage:
//   node render.js                 full film, 30 fps -> out/film.mp4
//   node render.js still 40 80 ... stills at those seconds -> out/stills/
//   node render.js sheet           contact sheet of the film -> out/sheet.png
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const CHROME = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const FPS = 30;
const OUT = path.join(ROOT, 'out');
fs.mkdirSync(OUT, { recursive: true });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wav': 'audio/wav' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
page.on('pageerror', e => console.error('PAGE ERROR:', e.message));
page.on('console', m => { if (m.type() === 'error') console.error('CONSOLE:', m.text()); });
await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'load' });
await page.waitForFunction('window.renderReady === true', { timeout: 60000 });
const duration = await page.evaluate(() => window.VO.duration);

async function frameAt(t) {
  await page.evaluate(tt => window.renderOut(tt), t);
  return page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1080, height: 1920 } });
}

const mode = process.argv[2] || 'film';
if (mode === 'still') {
  const dir = path.join(OUT, 'stills'); fs.mkdirSync(dir, { recursive: true });
  for (const s of process.argv.slice(3)) {
    fs.writeFileSync(path.join(dir, `t${s}.png`), await frameAt(parseFloat(s)));
    console.log('still', s);
  }
} else if (mode === 'sheet') {
  // Contact sheet: one frame per 3 s, with its second in the corner (the check loop)
  const dir = path.join(OUT, 'sheet_frames'); fs.mkdirSync(dir, { recursive: true });
  const times = [];
  for (let t = 0.5; t < duration; t += 3) times.push(t);
  const files = [];
  for (const t of times) {
    const f = path.join(dir, `f${String(Math.round(t * 10)).padStart(4, '0')}.png`);
    fs.writeFileSync(f, await frameAt(t));
    files.push(f);
  }
  const cols = 9;
  const rows = Math.ceil(files.length / cols);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap(f => ['-i', f]),
    '-filter_complex', files.map((_, i) => `[${i}:v]scale=180:320,setsar=1[v${i}]`).join(';') + ';' +
      files.map((_, i) => `[v${i}]`).join('') + `xstack=inputs=${files.length}:layout=` +
      files.map((_, i) => `${(i % cols) * 180}_${Math.floor(i / cols) * 320}`).join('|') + '[out]',
    '-map', '[out]', path.join(OUT, 'sheet.png')]);
  console.log('sheet rows', rows, 'frames', files.length, times.map(t => t.toFixed(1)).join(' '));
} else {
  const total = Math.round(duration * FPS);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-i', path.join(ROOT, 'audio/mix.wav'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '18',
    '-c:a', 'aac', '-b:a', '192k', '-shortest', path.join(OUT, 'film.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < total; i++) {
    ff.stdin.write(await frameAt(i / FPS));
    if (i % 300 === 0) console.log('frame', i, '/', total);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  console.log('wrote', path.join(OUT, 'film.mp4'));
}
await browser.close();
server.close();
