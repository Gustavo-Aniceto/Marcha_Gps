// Entra de novo numa conta de teste já criada e confere a vitrine pública da garagem no perfil (link direto, com ponto no nome).
// Uso: node e2e-perfil.mjs <url> <email> <username> <pasta-saida>   (espera <saida>/otp.txt)
import fs from 'node:fs';
import { chromium, devices } from 'playwright';
const [base, email, username, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const log = (...a) => { const l = a.join(' '); console.log(l); fs.appendFileSync(`${out}/log2.txt`, l + '\n'); };
const waitFile = async (page, f) => { for (let i = 0; i < 400 && !fs.existsSync(`${out}/${f}`); i++) await page.waitForTimeout(500); };
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'pt-BR' });
const page = await ctx.newPage();
await page.goto(`${base}/entrar`);
await page.getByRole('textbox', { name: 'E-mail' }).fill(email);
await page.getByRole('button', { name: /Receber código/ }).click();
await page.getByText('Confere seu e-mail').waitFor({ timeout: 20000 });
fs.writeFileSync(`${out}/pediu-codigo2`, '1');
await waitFile(page, 'otp.txt');
await page.keyboard.type(fs.readFileSync(`${out}/otp.txt`, 'utf8').trim());
await page.getByLabel('Para onde? Buscar destino').waitFor({ timeout: 40000 });
log('entrou');
const r = await page.goto(`${base}/perfil/${username}`);
log('status do link direto:', r.status());
await page.getByText(/Garagem/).first().waitFor({ timeout: 30000 });
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/8-perfil.png`, fullPage: true });
log('vitrine mostra a mod instalada:', await page.getByText(/Turbo teste/).count() > 0);
log('vitrine mostra valor gasto (deve ser false):', await page.getByText(/4\.650|4650/).count() > 0);
log('FIM2');
await browser.close();
