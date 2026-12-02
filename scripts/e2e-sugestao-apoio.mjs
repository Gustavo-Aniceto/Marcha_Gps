// Teste da sugestão de apoio no mapa: conta nova começa com 5 convites e NÃO vê a sugestão; depois de 10 dias de conta e 6 usos, ela aparece.
// -> caixa de mensagens -> responde -> a pessoa vê a resposta.
// Uso: node e2e-sugestao-apoio.mjs <url> <email> <convite> <pasta-saida>
// Espera de fora: <saida>/otp.txt e <saida>/master-ok (a conta virou Adm Master).
import fs from 'node:fs';
import { chromium, devices } from 'playwright';

const [base, email, code, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const log = (...a) => { const l = a.join(' '); console.log(l); fs.appendFileSync(`${out}/log.txt`, l + '\n'); };
const shot = (page, n) => page.screenshot({ path: `${out}/${n}.png` });
const waitFile = async (page, f) => { for (let i = 0; i < 400 && !fs.existsSync(`${out}/${f}`); i++) await page.waitForTimeout(500); };
const must = (cond, msg) => { if (!cond) { log('FALHOU:', msg); process.exitCode = 1; } else log('ok:', msg); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'pt-BR',
  geolocation: { latitude: -23.5614, longitude: -46.6559, accuracy: 10 }, permissions: ['geolocation'] });
const page = await ctx.newPage();
page.on('pageerror', (e) => log('[erro da página]', e.message));
page.on('response', (r) => { if (r.status() >= 400) log('[http]', r.status(), r.request().method(), r.url().slice(0, 140)); });
page.on('console', (m) => { if (m.type() === 'error') log('[console]', m.text().slice(0, 200)); });

await page.goto(`${base}/inicio?codigo=${code}`);
await page.getByText('Continuar com Google').waitFor({ timeout: 30000 });
await page.getByRole('textbox', { name: 'E-mail' }).fill(email);
await page.getByRole('button', { name: /Receber código/ }).click();
await page.getByText('Confere seu e-mail').waitFor({ timeout: 20000 });
fs.writeFileSync(`${out}/pediu-codigo`, '1');
await waitFile(page, 'otp.txt');
await page.keyboard.type(fs.readFileSync(`${out}/otp.txt`, 'utf8').trim());
await page.getByPlaceholder('ex.: vini.fixa').waitFor({ timeout: 30000 });
await page.getByPlaceholder('ex.: vini.fixa').fill('e2e nudge');
await page.getByRole('button', { name: 'Entrar no Marcha GPS' }).click();
await page.getByText(/1 de \d+/).waitFor({ timeout: 30000 });
const total = Number((await page.getByText(/1 de \d+/).textContent()).match(/de (\d+)/)[1]);
for (let i = 1; i < total; i++) { await page.getByRole('button', { name: 'Próximo' }).click(); await page.waitForTimeout(200); }
await page.getByRole('button', { name: 'Começar' }).click();
await page.getByLabel('Para onde? Buscar destino').waitFor({ timeout: 30000 });
log('entrou e fez o tutorial');

// conta nova: nada de sugestão logo no começo (espera mais que o tempo de espera do cartão)
await page.waitForTimeout(48000);
must(await page.getByText('Curtindo o Marcha GPS?').count() === 0, 'conta nova não vê a sugestão de apoio');
fs.writeFileSync(`${out}/precisa-ajuste`, '1');
await waitFile(page, 'ajuste-ok');
// já usa há dias: simula 6 usos no aparelho e recarrega o mapa
await page.evaluate(() => localStorage.setItem('marcha.apoio.sugestao', JSON.stringify({ opens: 6, lastOpenDay: '2000-01-01', lastShownAt: null, never: false })));
await page.goto(`${base}/`);
await page.getByLabel('Para onde? Buscar destino').waitFor({ timeout: 30000 });
await page.getByText('Curtindo o Marcha GPS?').waitFor({ timeout: 70000 });
must(true, 'depois de dias de uso a sugestão aparece');
await shot(page, '1-sugestao');
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('marcha.apoio.sugestao') || '{}'));
must(!!saved.lastShownAt, 'guardou que já mostrou (não repete por 21 dias)');
await page.getByRole('button', { name: 'Conhecer' }).click();
await page.getByText('Ajude o desenvolvedor').first().waitFor({ timeout: 20000 });
must(page.url().includes('/apoie'), 'Conhecer abre a tela de apoio');
await browser.close();
log('FIM');
