// Teste de ponta a ponta da garagem: convite -> login -> tutorial -> carro (criado de fora) -> montar a oficina
// (carro + elevador + ferramentas), salvar, recarregar -> ficha (km, mod prevista/instalada) -> gastos -> perfil público.
// Uso: node e2e-garagem.mjs <url> <email> <convite> <pasta-saida>
// Espera de fora: <saida>/otp.txt (código do e-mail) e <saida>/carro-ok (conta com um carro).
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
await page.getByPlaceholder('ex.: vini.fixa').fill('e2e garagem');
await page.getByRole('button', { name: 'Entrar no Marcha GPS' }).click();
await page.getByText(/1 de \d+/).waitFor({ timeout: 30000 });
const total = Number((await page.getByText(/1 de \d+/).textContent()).match(/de (\d+)/)[1]);
for (let i = 1; i < total; i++) { await page.getByRole('button', { name: 'Próximo' }).click(); await page.waitForTimeout(200); }
await page.getByRole('button', { name: 'Começar' }).click();
await page.getByLabel('Para onde? Buscar destino').waitFor({ timeout: 30000 });
log('entrou e fez o tutorial');

fs.writeFileSync(`${out}/precisa-carro`, '1');
await waitFile(page, 'carro-ok');

// Oficina
await page.goto(`${base}/garagem`);
await page.getByText('Sua garagem está vazia').waitFor({ timeout: 30000 });
await shot(page, '1-vazia');
await page.getByRole('button', { name: 'Colocar meu carro na garagem' }).click();
await page.getByText('Editar garagem').first().waitFor();
await page.getByRole('button', { name: /^\+ Elevador/ }).click();
await page.getByRole('button', { name: /^\+ Ferramentas/ }).click();
await page.getByRole('button', { name: /^\+ Pneus/ }).click();
await page.getByRole('button', { name: 'Piso Epóxi verde' }).click();
await shot(page, '2-editando');
must(await page.getByText('4/40 PEÇAS').count() === 1, '4 peças no tabuleiro (carro, elevador, ferramentas, pneus)');
await page.getByRole('button', { name: 'Salvar garagem' }).click();
await page.getByText('Garagem salva.').waitFor({ timeout: 20000 });
await shot(page, '3-salva');

await page.reload();
await page.getByText('4/40 PEÇAS').waitFor({ timeout: 30000 });
must(true, 'depois de recarregar, as 4 peças continuam');
await page.waitForTimeout(800);
await shot(page, '4-recarregada');
try {
  const svg = await page.evaluate(() => { const el = document.querySelector('[aria-label^="Sua garagem em 3D"]'); const sv = el && (el.tagName === 'svg' ? el : el.querySelector('svg')); return sv ? sv.outerHTML : ''; });
  fs.writeFileSync(`${out}/board.svg`, svg); log('svg do tabuleiro:', svg.length, 'bytes');
} catch (e) { log('sem svg', e.message); }

// Ficha
await page.getByRole('button', { name: 'Ficha' }).click();
await page.getByLabel('Km').waitFor({ timeout: 20000 });
await page.getByLabel('Km').fill('150000');
await page.getByLabel(/Potência hoje/).fill('120');
await page.getByRole('button', { name: 'Salvar ficha' }).click();
await page.waitForTimeout(1500);
await shot(page, '5-ficha');

const step = async (n, fn) => { try { await fn(); } catch (e) { log('FALHOU no passo', n, '-', String(e.message).split('\n')[0]); process.exitCode = 1; await shot(page, `erro-${n}`).catch(() => {}); } };
// mod prevista na fase Motor
await step('mods', async () => {
const motor = page.getByText(/Fase \d · Motor/);
await motor.click();
await page.getByLabel('Outra modificação').last().fill('Turbo teste');
await page.getByRole('button', { name: 'Adicionar', exact: true }).last().click();
await page.getByText('Turbo teste').first().waitFor({ timeout: 15000 });
must(true, 'modificação "Turbo teste" adicionada');
await page.getByText('Turbo teste').first().click();
await page.getByLabel(/Previsto \(R\$\)/).fill('4.800');
await page.getByLabel(/Gasto \(R\$\)/).fill('4.650');
await page.getByRole('button', { name: 'No carro', exact: true }).last().click();
await page.getByRole('button', { name: 'Salvar', exact: true }).click();
await page.waitForTimeout(1500);
must(await page.getByText(/R\$\s?4\.650/).count() > 0, 'valor gasto R$ 4.650 aparece na ficha');
await shot(page, '6-mods');
});

// Gastos
await step('gastos', async () => {
await page.getByRole('button', { name: 'Gastos' }).click();
await page.getByLabel(/Valor \(R\$\)/).waitFor({ timeout: 20000 });
await page.getByRole('button', { name: 'Combustível' }).click();
await page.getByLabel(/Valor \(R\$\)/).fill('89,90');
await page.getByRole('button', { name: 'Lançar' }).click();
await page.getByText(/89,90/).first().waitFor({ timeout: 15000 });
must(true, 'gasto de R$ 89,90 lançado');
await shot(page, '7-gastos');
});

// Perfil público (o próprio)
await step('perfil', async () => {
await page.goto(`${base}/perfil/e2e.garagem`);
await page.getByText(/Garagem/).first().waitFor({ timeout: 30000 });
await page.waitForTimeout(1500);
await shot(page, '8-perfil');
must(await page.getByText(/Turbo teste/).count() > 0, 'vitrine mostra o nome da mod instalada');
must(await page.getByText(/4\.650|4650/).count() === 0, 'vitrine NÃO mostra o valor gasto');
});

log('FIM');
await browser.close();
