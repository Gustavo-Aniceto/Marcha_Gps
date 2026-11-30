// Renderiza docs/arte/login-cena.html (carros do Car Kit da Kenney, CC0) e salva a imagem da tela de entrar.
// Uso: node login-render.mjs <pasta-do-repo> <saida.jpg>   (precisa de three, playwright e sharp instalados)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import sharp from 'sharp';

const require = createRequire(import.meta.url);
const [repo, out, query = ''] = process.argv.slice(2);
const threeDir = path.dirname(path.dirname(require.resolve('three')));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const file = u === '/' ? path.join(repo, 'docs/arte/login-cena.html')
    : u.startsWith('/three/') ? path.join(threeDir, u.slice(7))
    : u.startsWith('/models/') ? path.join(repo, 'app/public/models/car', u.slice(8)) : null;
  if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(4173);

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
page.on('console', (m) => console.log('[pagina]', m.text()));
page.on('pageerror', (e) => console.log('[erro]', e.message));
await page.goto('http://localhost:4173/' + query);
await page.waitForFunction(() => window.__pronto === true, null, { timeout: 120000 });
const png = await page.locator('canvas').screenshot();
await sharp(png).resize(1200).jpeg({ quality: 78, mozjpeg: true }).toFile(out);
console.log('ok', out, fs.statSync(out).size);
await browser.close();
server.close();
