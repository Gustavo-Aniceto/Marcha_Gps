// Teste de ponta a ponta de "Sugestões e dúvidas": convite -> login -> tutorial -> manda mensagem -> (de fora vira master)
// -> caixa de mensagens -> responde -> a pessoa vê a resposta.
// Uso: node e2e-sugestoes.mjs <url> <email> <convite> <pasta-saida>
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
await page.getByPlaceholder('ex.: vini.fixa').fill('e2e sugestoes');
await page.getByRole('button', { name: 'Entrar no Marcha GPS' }).click();
await page.getByText(/1 de \d+/).waitFor({ timeout: 30000 });
const total = Number((await page.getByText(/1 de \d+/).textContent()).match(/de (\d+)/)[1]);
for (let i = 1; i < total; i++) { await page.getByRole('button', { name: 'Próximo' }).click(); await page.waitForTimeout(200); }
await page.getByRole('button', { name: 'Começar' }).click();
await page.getByLabel('Para onde? Buscar destino').waitFor({ timeout: 30000 });
log('entrou e fez o tutorial');

// pessoa comum: manda uma mensagem
await page.goto(`${base}/conta`);
await page.getByRole('button', { name: 'Sugestões e dúvidas' }).click();
await page.getByText('Fala direto com quem faz o Marcha GPS').waitFor({ timeout: 30000 });
await shot(page, '1-formulario');
must(await page.getByRole('button', { name: 'Enviar' }).isDisabled?.().catch(() => false) !== undefined, 'tela abriu');
await page.getByRole('button', { name: 'Dúvida' }).click();
await page.getByLabel(/Sua mensagem/).fill('oi');
await page.getByText(/mínimo 5/).waitFor({ timeout: 5000 });
must(true, 'mensagem curta mostra o aviso de mínimo');
await page.getByLabel(/Sua mensagem/).fill('Como eu coloco o meu carro no mapa da equipe?');
await page.getByRole('button', { name: 'Enviar', exact: true }).click();
await page.getByText(/Mensagem enviada/).waitFor({ timeout: 20000 });
await page.getByText('Como eu coloco o meu carro no mapa da equipe?').first().waitFor({ timeout: 20000 });
must(await page.getByText('Enviada ·').count() >= 1, 'a mensagem aparece em "Minhas mensagens" como enviada');
await shot(page, '2-enviada');

// vira Adm Master (de fora) e abre a caixa
fs.writeFileSync(`${out}/precisa-master`, '1');
await waitFile(page, 'master-ok');
await page.goto(`${base}/conta`);
await page.getByRole('button', { name: /^Mensagens/ }).waitFor({ timeout: 30000 });
await shot(page, '3-conta-master');
await page.getByRole('button', { name: /^Mensagens/ }).click();
await page.getByText('Sugestões e dúvidas da galera').last().waitFor({ timeout: 30000 });
await page.getByRole('button', { name: 'Respondidas' }).waitFor({ timeout: 30000 });
await page.getByText('Como eu coloco o meu carro no mapa da equipe?').last().waitFor({ timeout: 20000 });
await shot(page, '4-caixa');
must(true, 'a caixa do master mostra a mensagem');
await page.getByRole('button', { name: 'Responder', exact: true }).click();
await page.getByLabel(/^Resposta/).fill('Toca em Garagem e depois em "Usar este no mapa". Quem é verificado na equipe aparece pra galera.');
await page.getByRole('button', { name: 'Enviar resposta' }).click();
await page.getByText('Nenhuma mensagem esperando.').waitFor({ timeout: 20000 });
must(true, 'respondida sai da aba Abertas');
await page.getByRole('button', { name: 'Respondidas' }).click();
await page.getByText(/Toca em Garagem/).last().waitFor({ timeout: 20000 });
await shot(page, '5-respondidas');

// a pessoa (mesma conta) vê a resposta e a notificação
await page.goto(`${base}/fale-conosco`);
await page.getByText('Resposta do Marcha GPS').first().waitFor({ timeout: 30000 });
must(await page.getByText('Respondida ·').count() >= 1, 'a resposta aparece em "Minhas mensagens"');
await shot(page, '6-resposta');
await page.goto(`${base}/conta`);
await page.getByRole('button', { name: /^Notificações/ }).click();
await page.getByText('O Marcha GPS respondeu sua mensagem').waitFor({ timeout: 20000 });
must(true, 'chegou a notificação da resposta');
await shot(page, '7-notificacao');
await browser.close();
log('FIM');
