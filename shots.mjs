// Take the three screenshots of this game, from the game's own code in a real browser.
// It serves game/ on a local port with serve.ts, opens each deterministic scene at 1280x800,
// waits for the scene to paint, and saves JPEGs into screenshots/. Query strings match shots.json.
//
//   node shots.mjs            (uses node's built-in playwright if installed, else the npx cache)
//
// Each URL, ?shot=start|play|end&seed=1, is a scene the game stages from its seed through its own
// rules (scene.js), so the same URL always shows the same frame. Nothing here edits pixels.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.SHOT_PORT ?? 8137);
const BASE = `http://localhost:${PORT}`;

const SCENES = [
  { name: '1-play.jpg', query: '?shot=play&seed=1' },
  { name: '2-start.jpg', query: '?shot=start&seed=1' },
  { name: '3-end.jpg', query: '?shot=end&seed=1' },
];

/** Find a Playwright install: the repo's own, or the npx cache that already has it. */
function loadPlaywright() {
  const candidates = [
    '',
    '/srv/golf/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/',
    '/tmp/opencode/node_modules/playwright/',
  ];
  for (const base of candidates) {
    try {
      const require = createRequire(base ? join(base, 'noop.js') : join(here, 'noop.js'));
      return require('playwright');
    } catch {
      // try next
    }
  }
  throw new Error('playwright not found; install it or run with an npx cache that has it');
}

function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(here, 'serve.ts'), '--port', String(PORT)], {
      cwd: here,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let started = false;
    child.stdout.on('data', (buf) => {
      if (!started && String(buf).includes(String(PORT))) {
        started = true;
        resolve(child);
      }
    });
    child.stderr.on('data', (buf) => process.stderr.write(buf));
    child.on('exit', (code) => {
      if (!started) reject(new Error(`serve.ts exited (${code})`));
    });
    setTimeout(() => {
      if (!started) {
        started = true;
        resolve(child);
      }
    }, 1500);
  });
}

async function main() {
  const outDir = join(here, 'screenshots');
  if (!existsSync(outDir)) mkdirSync(outDir);
  // Remove old screenshots so we never keep a stale frame.
  for (const f of readdirSync(outDir)) {
    if (/\.(jpe?g|png)$/i.test(f)) {
      try {
        statSync(join(outDir, f));
        await import('node:fs').then((fs) => fs.unlinkSync(join(outDir, f)));
      } catch {
        // ignore
      }
    }
  }

  const server = await startServer();
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  const written = [];
  try {
    for (const scene of SCENES) {
      await page.goto(BASE + '/' + scene.query, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__shotReady === true, { timeout: 12000 });
      await page.waitForTimeout(120);
      const path = join(outDir, scene.name);
      await page.screenshot({ path, type: 'jpeg', quality: 90 });
      written.push({ name: scene.name, bytes: statSync(path).size });
    }
  } finally {
    await browser.close();
    server.kill();
  }

  if (errors.length > 0) {
    throw new Error('page errors: ' + errors.join(' | '));
  }
  for (const w of written) console.log(`${w.name}  ${(w.bytes / 1024).toFixed(1)} KiB`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
