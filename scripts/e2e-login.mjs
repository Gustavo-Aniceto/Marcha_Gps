// Teste de ponta a ponta da tela de entrar (conta de teste @example.com).
// Uso: node e2e-login.mjs <chromium|webkit> <url> <email> <pasta-saida>
// Espera o código aparecer em <pasta-saida>/otp.txt (colocado de fora, lido do banco).
import fs from 'node:fs';
import { chromium, webkit, devices } from 'playwright';

const [engine, base, email, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const log = (...a) => { const l = a.join(' '); console.log(l); fs.appendFileSync(`${out}/log.txt`, l + '\n'); };
const shot = (page, n) => page.screenshot({ path: `${out}/${n}.png` });
const browser = await (engine === 'webkit' ? webkit : chromium).launch();
const ctx = await browser.newContext({ ...(engine === 'webkit' ? devices['iPhone 13'] : devices['Pixel 7']), locale: 'pt-BR' });
const page = await ctx.newPage();
page.on('pageerror', (e) => log('[erro da página]', e.message));

await page.goto(`${base}/entrar`);
await page.getByText('Continuar com Google').waitFor();
await page.getByRole('textbox', { name: 'E-mail' }).fill(email);
await page.getByRole('button', { name: /Receber código/ }).click();
await page.getByText('Confere seu e-mail').waitFor({ timeout: 20000 });
log('codigo pedido');
await shot(page, '1-codigo');

// código errado: avisa e limpa
await page.keyboard.type('000000');
await page.getByText(/Código errado/).waitFor({ timeout: 15000 });
log('codigo errado ok');
await shot(page, '2-errado');

// espera o código certo
for (let i = 0; i < 240 && !fs.existsSync(`${out}/otp.txt`); i++) await page.waitForTimeout(500);
const otp = fs.readFileSync(`${out}/otp.txt`, 'utf8').trim();
await page.keyboard.type(otp); // entra sozinho ao completar
await page.waitForURL(/convite/, { timeout: 30000 });
await page.getByText(/Não achamos conta/).waitFor({ timeout: 15000 });
log('entrou e caiu no convite (conta nova) ok');
await shot(page, '3-convite');

// nome de usuário: limpa enquanto digita e valida
await page.getByPlaceholder('ex.: vini.fixa').fill('Ví Ã');
log('username limpo =', await page.getByPlaceholder('ex.: vini.fixa').inputValue());
await page.getByPlaceholder('ex.: vini.fixa').blur();
await shot(page, '4-nome');

// sai: a tela de entrar mostra o último acesso
await page.getByRole('button', { name: /Sair e entrar com outra conta/ }).click();
await page.getByText(/ÚLTIMO ACESSO NESTE APARELHO/).waitFor({ timeout: 15000 });
log('ultimo acesso aparece ok');
log('email preenchido =', await page.getByRole('textbox', { name: 'E-mail' }).inputValue());
await shot(page, '5-ultimo-acesso');

// recarrega: continua indo pra entrar (não pro convite)
await page.goto(`${base}/`);
await page.waitForURL(/entrar/, { timeout: 15000 });
log('abrir de novo cai em entrar ok');

// volta do Google com erro vira aviso
await page.goto(`${base}/entrar?error=access_denied`);
await page.getByText(/cancelou o login com o Google/).waitFor({ timeout: 15000 });
await page.waitForTimeout(500);
const search = new URL(page.url()).search;
if (search.includes('error')) throw new Error('endereço ficou com ?error: ' + search);
log('aviso do google ok; endereço limpo');
await shot(page, '6-google-cancelado');
await browser.close();
log('FIM OK');
