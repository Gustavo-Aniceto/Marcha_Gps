// Grava as telas do app pro vídeo de divulgação (Reels), com uma conta de teste já criada.
// Uso: node gravar.mjs <url> <email> <pasta-saida>   (espera <saida>/otp.txt colocado de fora)
// Telas em JPEG 1080x2400 (celular 432x960 em 2,5x).
import fs from 'node:fs';
import { chromium } from 'playwright';

const [base, email, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const log = (...a) => { const l = a.join(' '); console.log(l); fs.appendFileSync(`${out}/log.txt`, l + '\n'); };
const browser = await chromium.launch();
const estado = `${out}/estado.json`;
const temEstado = fs.existsSync(estado);
const ctx = await browser.newContext({ ...(temEstado ? { storageState: estado } : {}),
  viewport: { width: 432, height: 960 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, locale: 'pt-BR',
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  geolocation: { latitude: -22.9008, longitude: -47.0572, accuracy: 8 }, permissions: ['geolocation'], timezoneId: 'America/Sao_Paulo',
});
// mapa no visual noite (fica melhor no vídeo)
await ctx.addInitScript(() => { try { localStorage.setItem('marcha.mapCamera', JSON.stringify({ theme: 'noite', threeD: true, pitch: 60, radiusM: 90 })); } catch {} });
const page = await ctx.newPage();
const step = async (nome, fn) => { try { await fn(); } catch (e) { log('[falhou]', nome, String(e).split('\n')[0]); await page.screenshot({ path: `${out}/erro-${nome}.jpg`, type: 'jpeg', quality: 70 }).catch(() => {}); } };
page.on('pageerror', (e) => log('[erro da página]', e.message));
const shot = async (n, wait = 2500) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88 }); log('tela', n); };

if (!temEstado) {
// 1) tela de entrar (deslogado)
await page.goto(`${base}/entrar`);
await page.getByText('Continuar com Google').waitFor({ timeout: 30000 });
await shot('01-entrar', 3000);

// login com código no e-mail
await page.getByRole('textbox', { name: 'E-mail' }).fill(email);
await page.getByRole('button', { name: /Receber código/ }).click();
await page.getByText('Confere seu e-mail').waitFor({ timeout: 20000 });
fs.writeFileSync(`${out}/pediu-codigo`, '1');
for (let i = 0; i < 400 && !fs.existsSync(`${out}/otp.txt`); i++) await page.waitForTimeout(500);
await page.keyboard.type(fs.readFileSync(`${out}/otp.txt`, 'utf8').trim());
await page.getByLabel('Para onde? Buscar destino').waitFor({ timeout: 40000 });
await ctx.storageState({ path: estado });
} else {
  await page.goto(`${base}/`);
  await page.getByLabel('Para onde? Buscar destino').waitFor({ timeout: 40000 });
}



// 3) roteiro com paradas e navegação
await step('roteiro', async () => {
  await page.goto(`${base}/destino`);
  await page.getByLabel('Buscar destino').fill('Lagoa do Taquaral Campinas');
  await page.getByRole('button', { name: /Pôr .* como parada/ }).first().waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: /Pôr .* como parada/ }).first().click();
  await page.waitForTimeout(1200);
  const box2 = page.getByLabel(/Buscar (parada|destino)/).first();
  for (const q of ['Estação Cultura Campinas', 'Bosque dos Jequitibás Campinas']) {
    await page.waitForTimeout(2500);
    await box2.fill(q);
    const mais = page.getByRole('button', { name: /Pôr .* como parada/ }).first();
    if (await mais.waitFor({ timeout: 12000 }).then(() => true).catch(() => false)) { await mais.click(); break; }
  }
  await shot('03-roteiro', 1500);
  await page.getByRole('button', { name: /^Ir/ }).first().click();
  await page.getByRole('button', { name: /Roteiro: paradas/ }).waitFor({ timeout: 30000 });
  await shot('04-navegando', 8000);
  await page.getByRole('button', { name: /Roteiro: paradas/ }).click();
  await shot('05-roteiro-waze', 1500);
  await page.getByRole('button', { name: /Roteiro: paradas/ }).click();
  await page.getByRole('button', { name: /Encerrar navegação/ }).click().catch(() => {});
  await page.waitForTimeout(1500);
});

// 4) garagem 3D
await step('garagem', async () => { await page.goto(`${base}/garagem`); await shot('06-garagem', 9000); });

// 5) equipes
await step('equipes', async () => { await page.goto(`${base}/equipes`); await shot('07-equipes', 5000); });

// 6) SOS (menu ☰ -> SOS)
await step('sos', async () => {
  await page.goto(`${base}/`);
  await page.getByLabel('Para onde? Buscar destino').waitFor({ timeout: 30000 });
  await shot('02-mapa', 7000);
  await page.getByRole('button', { name: 'Menu do mapa' }).click();
  await shot('08-menu-sos', 1200);
  await page.getByRole('button', { name: /SOS: pedir ajuda/ }).click();
  await page.getByText('O que aconteceu?').waitFor();
  await page.getByRole('radio', { name: 'O carro quebrou' }).click();
  await shot('09-sos', 1200);
});

// 7) feed
await step('feed', async () => {
  await page.goto(`${base}/feed`);
  await page.getByText('Rolê Noturno', { exact: true }).first().click({ timeout: 15000 });
  await shot('10-feed', 4000);
});
await step('evento', async () => {
  await page.goto(`${base}/convite-evento`);
  await page.getByRole('button', { name: /Usar no evento/ }).first().click();
  await page.getByLabel(/QR do convite/).waitFor({ timeout: 20000 });
  await shot('11-modo-evento', 1500);
});

log('FIM OK');
await browser.close();
