// Teste de ponta a ponta do modo evento: fundador abre o QR do evento; pessoa nova usa o código, entra, faz o
// tutorial; o celular do fundador mostra "@fulano entrou" e troca o QR sozinho.
// Uso: node e2e-modo-evento.mjs <url> <emailFundador> <conviteFundador> <emailNovo> <pasta-saida>
// Espera de fora: <saida>/otp-A.txt, <saida>/otp-B.txt (códigos do e-mail) e <saida>/equipe-ok (fundador numa equipe com evento).
import fs from 'node:fs';
import { chromium, devices } from 'playwright';

const [base, emailA, codeA, emailB, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const log = (...a) => { const l = a.join(' '); console.log(l); fs.appendFileSync(`${out}/log.txt`, l + '\n'); };
const waitFile = async (page, f) => { for (let i = 0; i < 400 && !fs.existsSync(`${out}/${f}`); i++) await page.waitForTimeout(500); };
const browser = await chromium.launch();
const mk = async () => {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'pt-BR',
    geolocation: { latitude: -23.5614, longitude: -46.6559, accuracy: 10 }, permissions: ['geolocation'] });
  const p = await ctx.newPage(); p.on('pageerror', (e) => log('[erro da página]', e.message)); return p;
};

async function signup(page, email, code, tag, name) {
  await page.goto(`${base}/inicio?codigo=${code}`);
  await page.getByText('Continuar com Google').waitFor({ timeout: 30000 });
  await page.getByRole('textbox', { name: 'E-mail' }).fill(email);
  await page.getByRole('button', { name: /Receber código/ }).click();
  await page.getByText('Confere seu e-mail').waitFor({ timeout: 20000 });
  fs.writeFileSync(`${out}/pediu-${tag}`, '1');
  await waitFile(page, `otp-${tag}.txt`);
  await page.keyboard.type(fs.readFileSync(`${out}/otp-${tag}.txt`, 'utf8').trim());
  await page.getByPlaceholder('ex.: vini.fixa').waitFor({ timeout: 30000 });
  await page.getByPlaceholder('ex.: vini.fixa').fill(name);
  await page.getByRole('button', { name: 'Entrar no Marcha GPS' }).click();
  await page.getByText(/1 de \d+/).waitFor({ timeout: 30000 });
  const total = Number((await page.getByText(/1 de \d+/).textContent()).match(/de (\d+)/)[1]);
  for (let i = 1; i < total; i++) { await page.getByRole('button', { name: 'Próximo' }).click(); await page.waitForTimeout(200); }
  await page.getByRole('button', { name: 'Começar' }).click();
  await page.getByLabel('Para onde? Buscar destino').waitFor({ timeout: 30000 });
}

const A = await mk();
await signup(A, emailA, codeA, 'A', 'e2e evento fund');
log('fundador entrou');
fs.writeFileSync(`${out}/precisa-equipe`, '1');
await waitFile(A, 'equipe-ok');
await A.goto(`${base}/equipes`);
await A.getByRole('button', { name: 'Modo evento (convites)' }).click();
await A.getByText('Qual evento?').waitFor({ timeout: 20000 });
await A.getByRole('button', { name: /Usar no evento Noite Kanjo x Vulto/ }).click();
const qr = A.getByLabel(/QR do convite/);
await qr.waitFor({ timeout: 20000 });
const code1 = (await qr.getAttribute('aria-label')).match(/[0-9A-F]{4}-[0-9A-F]{4}/)[0];
log('QR do evento na tela, código', code1);
await A.screenshot({ path: `${out}/1-qr.png` });

const B = await mk();
await signup(B, emailB, code1, 'B', 'e2e evento novo');
log('pessoa nova entrou e fez o tutorial');

await A.getByText(/entrou ✓/).waitFor({ timeout: 20000 });
log('celular do fundador mostra:', await A.getByText(/entrou ✓/).textContent());
await A.getByLabel(/QR do convite/).waitFor();
const code2 = (await A.getByLabel(/QR do convite/).getAttribute('aria-label')).match(/[0-9A-F]{4}-[0-9A-F]{4}/)[0];
log('QR trocou sozinho?', code2 !== code1, code2);
log('contador:', await A.getByText(/ENTROU|ENTRARAM/).first().textContent());
await A.screenshot({ path: `${out}/2-proximo.png` });
log('FIM OK');
await browser.close();
