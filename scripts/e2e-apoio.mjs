// Teste de ponta a ponta de "Ajude o desenvolvedor": login -> tela com QR/Pix -> "Já fiz o Pix" -> (de fora vira master)
// -> libera o selo -> selo, mural e notificação.
// Uso: node e2e-apoio.mjs <url> <email> <convite> <pasta-saida>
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
await page.getByPlaceholder('ex.: vini.fixa').fill('e2e apoio');
await page.getByRole('button', { name: 'Entrar no Marcha GPS' }).click();
await page.getByText(/1 de \d+/).waitFor({ timeout: 30000 });
const total = Number((await page.getByText(/1 de \d+/).textContent()).match(/de (\d+)/)[1]);
for (let i = 1; i < total; i++) { await page.getByRole('button', { name: 'Próximo' }).click(); await page.waitForTimeout(200); }
await page.getByRole('button', { name: 'Começar' }).click();
await page.getByLabel('Para onde? Buscar destino').waitFor({ timeout: 30000 });
log('entrou e fez o tutorial');

// pessoa comum abre a tela de apoio
await page.goto(`${base}/conta`);
await page.getByRole('button', { name: /^Ajude o desenvolvedor/ }).click();
await page.getByText('O app é grátis e vai continuar sendo').waitFor({ timeout: 30000 });
await page.getByText('PIX · R$ 10,00').waitFor({ timeout: 10000 });
must(await page.locator('svg').count() > 3, 'QR do Pix desenhado');
await page.getByText('Ainda ninguém. Que tal ser o primeiro?').waitFor({ timeout: 20000 });
must(true, 'mural vazio no começo');
await page.getByText('Selo de apoiador').waitFor();
await shot(page, '1-apoie');
await page.getByRole('button', { name: 'Copiar Pix copia e cola' }).click();
await page.getByText(/Código Pix copiado|Segure no código/).waitFor({ timeout: 5000 });
must(true, 'copiar responde');
await page.getByRole('button', { name: 'Já fiz o Pix' }).click();
await page.getByText(/Avisei o dono do app/).waitFor({ timeout: 20000 });
must(true, '"Já fiz o Pix" manda o aviso');
must(await page.getByText('ADM MASTER').count() === 0, 'quem não é master não vê o painel de liberar');
await shot(page, '2-avisou');

// vira Adm Master (de fora) e libera o selo
fs.writeFileSync(`${out}/precisa-master`, '1');
await waitFile(page, 'master-ok');
await page.goto(`${base}/apoie`);
await page.getByText('ADM MASTER · LIBERAR APOIADOR').waitFor({ timeout: 30000 });
await page.getByLabel(/^@ da pessoa/).fill('e2e.apoio');
await page.getByRole('button', { name: /^Dar selo/ }).click();
await page.getByText('APOIADOR VITALÍCIO').waitFor({ timeout: 20000 });
must(true, 'selo liberado e cartão dourado aparece');
await page.getByText('@e2e.apoio').first().waitFor({ timeout: 20000 });
must(true, 'nome no mural');
await shot(page, '3-apoiador');
await page.getByRole('button', { name: /Meu nome aparece no mural/ }).click();
await page.getByText('Ainda ninguém. Que tal ser o primeiro?').waitFor({ timeout: 20000 });
must(true, 'sair do mural funciona');
await page.getByRole('button', { name: /Fora do mural/ }).click();
await page.getByText('@e2e.apoio').first().waitFor({ timeout: 20000 });

await page.goto(`${base}/perfil/e2e.apoio`);
await page.getByText('@e2e.apoio').first().waitFor({ timeout: 30000 });
await shot(page, '4-perfil');
await page.goto(`${base}/conta`);
await page.getByRole('button', { name: /^Notificações/ }).click();
await page.getByText('Obrigado por apoiar o Marcha GPS!').waitFor({ timeout: 20000 });
must(true, 'chegou a notificação de agradecimento');
await shot(page, '5-notificacao');
await browser.close();
log('FIM');
