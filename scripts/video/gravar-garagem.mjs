// Grava as telas novas da garagem (oficina, ficha, mods, gastos, perfil) pro vídeo de divulgação.
// Uso: node gravar-garagem.mjs <url> <email> <convite> <pasta-saida>
// Espera de fora: <saida>/otp.txt (código do e-mail) e <saida>/dados-ok (conta com a garagem populada pelo banco).
import fs from 'node:fs';
import { chromium } from 'playwright';
const [base, email, code, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const log = (...a) => { const l = a.join(' '); console.log(l); fs.appendFileSync(`${out}/log.txt`, l + '\n'); };
const waitFile = async (page, f) => { for (let i = 0; i < 600 && !fs.existsSync(`${out}/${f}`); i++) await page.waitForTimeout(500); };
const USER = 'dudu.fixa';
const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 432, height: 960 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, locale: 'pt-BR',
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  geolocation: { latitude: -22.9008, longitude: -47.0572, accuracy: 8 }, permissions: ['geolocation'], timezoneId: 'America/Sao_Paulo' });
const page = await ctx.newPage();
page.on('pageerror', (e) => log('[erro da página]', e.message));
const shot = async (n, wait = 2500) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88 }); log('tela', n); };
const step = async (nome, fn) => { try { await fn(); } catch (e) { log('[falhou]', nome, String(e).split('\n')[0]); await page.screenshot({ path: `${out}/erro-${nome}.jpg`, type: 'jpeg', quality: 70 }).catch(() => {}); } };

await page.goto(`${base}/inicio?codigo=${code}`);
await page.getByText('Continuar com Google').waitFor({ timeout: 30000 });
await page.getByRole('textbox', { name: 'E-mail' }).fill(email);
await page.getByRole('button', { name: /Receber código/ }).click();
await page.getByText('Confere seu e-mail').waitFor({ timeout: 20000 });
fs.writeFileSync(`${out}/pediu-codigo`, '1');
await waitFile(page, 'otp.txt');
await page.keyboard.type(fs.readFileSync(`${out}/otp.txt`, 'utf8').trim());
await page.getByPlaceholder('ex.: vini.fixa').waitFor({ timeout: 30000 });
await page.getByPlaceholder('ex.: vini.fixa').fill(USER);
await page.getByRole('button', { name: 'Entrar no Marcha GPS' }).click();
await page.getByText(/1 de \d+/).waitFor({ timeout: 30000 });
const total = Number((await page.getByText(/1 de \d+/).textContent()).match(/de (\d+)/)[1]);
for (let i = 1; i < total; i++) { await page.getByRole('button', { name: 'Próximo' }).click(); await page.waitForTimeout(200); }
await page.getByRole('button', { name: 'Começar' }).click();
await page.getByLabel('Para onde? Buscar destino').waitFor({ timeout: 30000 });
log('entrou');
fs.writeFileSync(`${out}/precisa-dados`, '1');
await waitFile(page, 'dados-ok');

await step('oficina', async () => {
  await page.goto(`${base}/garagem`);
  await page.getByText(/\/40 PEÇAS/).waitFor({ timeout: 30000 });
  await shot('12-oficina', 4000);
});
await step('ficha', async () => {
  await page.getByRole('button', { name: 'Ficha' }).click();
  await page.getByText('Modificações por fase').waitFor({ timeout: 20000 });
  await shot('13-ficha', 2500);
  await page.getByText('Modificações por fase').scrollIntoViewIfNeeded();
  await page.evaluate(() => { const el = [...document.querySelectorAll('div')].find((d) => d.textContent === 'Modificações por fase'); if (el) el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -20); });
  await shot('14-mods', 1500);
});
await step('gastos', async () => {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('button', { name: 'Gastos' }).click();
  await page.getByRole('button', { name: 'Mês anterior' }).waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: 'Mês anterior' }).click();
  await shot('15-gastos', 2500);
});
await step('perfil', async () => {
  await page.goto(`${base}/perfil/${USER}`);
  await page.getByText('Garagem', { exact: true }).first().waitFor({ timeout: 30000 });
  await shot('16-perfil', 4000);
});
log('FIM OK');
await browser.close();
