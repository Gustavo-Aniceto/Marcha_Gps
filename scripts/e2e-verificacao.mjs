// Teste de ponta a ponta da verificação de membro: fundador entra, vê o membro em verificação com o que falta,
// toca "Confirmo que conheço" e vê o retorno; o botão vira "Você já confirmou".
// Uso: node e2e-verificacao.mjs <url> <email> <convite> <pasta-saida>
// Espera <saida>/otp.txt e <saida>/equipe-ok (conta posta como fundador numa equipe de teste) colocados de fora.
import fs from 'node:fs';
import { chromium, devices } from 'playwright';

const [base, email, code, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const log = (...a) => { const l = a.join(' '); console.log(l); fs.appendFileSync(`${out}/log.txt`, l + '\n'); };
const shot = (page, n) => page.screenshot({ path: `${out}/${n}.png`, fullPage: true });
const waitFile = async (page, f) => { for (let i = 0; i < 400 && !fs.existsSync(`${out}/${f}`); i++) await page.waitForTimeout(500); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'pt-BR',
  geolocation: { latitude: -23.5614, longitude: -46.6559, accuracy: 10 }, permissions: ['geolocation'] });
const page = await ctx.newPage();
page.on('pageerror', (e) => log('[erro da página]', e.message));

// code '-' = conta já existe: entra direto
await page.goto(code === '-' ? `${base}/entrar` : `${base}/inicio?codigo=${code}`);
await page.getByText('Continuar com Google').waitFor({ timeout: 30000 });
await page.getByRole('textbox', { name: 'E-mail' }).fill(email);
await page.getByRole('button', { name: /Receber código/ }).click();
await page.getByText('Confere seu e-mail').waitFor({ timeout: 20000 });
fs.writeFileSync(`${out}/pediu-codigo`, '1');
await waitFile(page, 'otp.txt');
await page.keyboard.type(fs.readFileSync(`${out}/otp.txt`, 'utf8').trim());
if (code !== '-') {
await page.getByPlaceholder('ex.: vini.fixa').waitFor({ timeout: 30000 });
await page.getByPlaceholder('ex.: vini.fixa').fill(`E2E ${email.split('@')[0].replace(/\D/g, '')} Fund`);
await page.getByRole('button', { name: 'Entrar no Marcha GPS' }).click();
await page.getByText(/1 de \d+/).waitFor({ timeout: 30000 });
const total = Number((await page.getByText(/1 de \d+/).textContent()).match(/de (\d+)/)[1]);
for (let i = 1; i < total; i++) { await page.getByRole('button', { name: 'Próximo' }).click(); await page.waitForTimeout(200); }
await page.getByRole('button', { name: 'Começar' }).click();
}
await page.getByLabel('Para onde? Buscar destino').waitFor({ timeout: 30000 });
log('entrou e terminou o tutorial');

fs.writeFileSync(`${out}/precisa-equipe`, '1');
await waitFile(page, 'equipe-ok');
await page.goto(`${base}/equipes`);
const sec = page.getByRole('button', { name: /^Membros, / });
await sec.waitFor({ timeout: 30000 });
log('seção Membros:', await sec.getAttribute('aria-label'));
await sec.click();
await page.getByText(/Confirmações 0 de 1/).waitFor({ timeout: 15000 }).catch(async (e) => { await shot(page, 'falhou'); throw e; });
log('mostra o progresso:', (await page.getByText(/Confirmações 0 de 1/).textContent()).replace(/\n/g, ' | '));
log('tem botão de check-in pro fundador?', await page.getByRole('button', { name: /Fazer check-in/ }).count());
await shot(page, '1-antes');
await page.getByRole('button', { name: 'Confirmo que conheço' }).click();
await page.getByText(/Confirmação registrada/).waitFor({ timeout: 15000 });
log('retorno depois de confirmar: ok');
await page.getByText('Você já confirmou que conhece ✓').waitFor({ timeout: 15000 });
log('botão virou "Você já confirmou"; progresso:', (await page.getByText(/Confirmações 1 de 1/).textContent()).replace(/\n/g, ' | '));
await shot(page, '2-depois');
log('FIM OK');
await browser.close();
