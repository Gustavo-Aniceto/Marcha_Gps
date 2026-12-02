// Teste de ponta a ponta das funções de dezembro: convite -> login -> tutorial obrigatório -> SOS -> várias paradas
// (Waze/Google Maps) -> equipe organizada e números da equipe -> mapa deitado.
// Uso: node e2e-ideias.mjs <url> <email> <convite> <pasta-saida>
// Espera <saida>/otp.txt (código do e-mail) e <saida>/equipe-ok (conta posta numa equipe de teste) colocados de fora.
import fs from 'node:fs';
import { chromium, devices } from 'playwright';

const [base, email, code, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const log = (...a) => { const l = a.join(' '); console.log(l); fs.appendFileSync(`${out}/log.txt`, l + '\n'); };
const shot = (page, n) => page.screenshot({ path: `${out}/${n}.png` });
const waitFile = async (page, f) => { for (let i = 0; i < 400 && !fs.existsSync(`${out}/${f}`); i++) await page.waitForTimeout(500); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'pt-BR',
  geolocation: { latitude: -23.5614, longitude: -46.6559, accuracy: 10 }, permissions: ['geolocation'] });
const page = await ctx.newPage();
page.on('pageerror', (e) => log('[erro da página]', e.message));

// convite -> login -> nome
await page.goto(`${base}/inicio?codigo=${code}`);
await page.getByText('Continuar com Google').waitFor({ timeout: 30000 });
log('convite conferido, foi pro login');
await page.getByRole('textbox', { name: 'E-mail' }).fill(email);
await page.getByRole('button', { name: /Receber código/ }).click();
await page.getByText('Confere seu e-mail').waitFor({ timeout: 20000 });
fs.writeFileSync(`${out}/pediu-codigo`, '1');
await waitFile(page, 'otp.txt');
await page.keyboard.type(fs.readFileSync(`${out}/otp.txt`, 'utf8').trim());
await page.getByPlaceholder('ex.: vini.fixa').waitFor({ timeout: 30000 });
await page.getByPlaceholder('ex.: vini.fixa').fill(`E2E ${email.split('@')[0].replace(/\D/g, '')} Teste`);
log('nome limpo =', await page.getByPlaceholder('ex.: vini.fixa').inputValue());
await page.getByRole('button', { name: 'Entrar no Marcha GPS' }).click();

// tutorial obrigatório: sem "Pular"
await page.getByText(/1 de \d+/).waitFor({ timeout: 30000 });
const total = Number((await page.getByText(/1 de \d+/).textContent()).match(/de (\d+)/)[1]);
log('tutorial abriu sozinho, passos =', total, '| tem Pular?', await page.getByText('Pular').count());
await shot(page, '1-tutorial');
for (let i = 1; i < total; i++) { await page.getByRole('button', { name: 'Próximo' }).click(); await page.waitForTimeout(250); }
await page.getByRole('button', { name: 'Começar' }).click();
await page.getByLabel('Para onde? Buscar destino').waitFor({ timeout: 30000 });
log('tutorial terminado, abriu o mapa');

// põe a conta numa equipe de teste (de fora) e recarrega
fs.writeFileSync(`${out}/precisa-equipe`, '1');
await waitFile(page, 'equipe-ok');
await page.reload();
await page.getByLabel('Para onde? Buscar destino').waitFor({ timeout: 30000 });
await page.waitForTimeout(2500);
await shot(page, '2-mapa');

// SOS
log('botão SOS solto no mapa (deve ser 0):', await page.getByRole('button', { name: /SOS: pedir ajuda/ }).count());
await page.getByRole('button', { name: 'Menu do mapa' }).click();
await page.getByRole('button', { name: /SOS: pedir ajuda/ }).click();
await page.getByText('O que aconteceu?').waitFor();
await page.getByRole('radio', { name: 'O carro quebrou' }).click();
await page.getByPlaceholder(/Recado/).fill('Teste automático, pode ignorar');
const btn = page.getByRole('button', { name: 'Avisar minhas equipes' });
await btn.click(); // toque rápido: só explica
await page.getByText(/segure o botão até enviar/).waitFor();
log('toque rápido não envia, mostra a dica; na tela ainda?', await page.getByText('O que aconteceu?').count());
await btn.hover(); await page.mouse.down(); await page.waitForTimeout(1900); await page.mouse.up(); // segurar envia
await page.getByText('Seu pedido de ajuda').waitFor({ timeout: 20000 });
log('SOS enviado, abriu a tela do pedido');
await shot(page, '3-sos');
fs.writeFileSync(`${out}/sos-enviado`, '1');
await page.goto(`${base}/`);
await page.getByText(/Seu SOS está ativo/).waitFor({ timeout: 40000 });
log('faixa do SOS aparece no mapa');
await shot(page, '4-mapa-sos');
await page.getByText(/Seu SOS está ativo/).click();
await page.getByRole('button', { name: 'Tá tudo bem, encerrar' }).click();
await page.getByText(/Encerrado/).waitFor({ timeout: 20000 });
log('SOS encerrado');

// várias paradas
await page.goto(`${base}/destino`);
const box = page.getByLabel('Buscar destino');
await box.fill('Avenida Paulista São Paulo');
await page.getByRole('button', { name: /Pôr .* como parada/ }).first().waitFor({ timeout: 30000 });
await page.getByRole('button', { name: /Pôr .* como parada/ }).first().click();
await page.getByLabel('Buscar parada').fill('Praça da Sé São Paulo');
await page.waitForTimeout(1500);
await page.getByRole('button', { name: /Pôr .* como parada/ }).first().waitFor({ timeout: 30000 });
await page.getByRole('button', { name: /Pôr .* como parada/ }).first().click();
await shot(page, '5-roteiro');
await page.getByRole('button', { name: /Ir · 2 paradas/ }).click();
await page.getByRole('button', { name: /Roteiro: paradas/ }).waitFor({ timeout: 30000 });
await page.waitForTimeout(6000);
await page.getByRole('button', { name: /Roteiro: paradas/ }).click();
await page.getByText(/ROTEIRO · 2 PARADAS/).waitFor({ timeout: 10000 });
log('navegando com roteiro de 2 paradas');
await shot(page, '6-navegando-roteiro');
const [waze] = await Promise.all([ctx.waitForEvent('page', { timeout: 10000 }), page.getByRole('link', { name: /Abrir no Waze/ }).click()]);
log('Waze abre:', waze.url().slice(0, 80));
await waze.close();
await page.getByRole('button', { name: /Roteiro: paradas/ }).click();
const [gm] = await Promise.all([ctx.waitForEvent('page', { timeout: 10000 }), page.getByRole('link', { name: /Google Maps/ }).click()]);
const gu = new URL(gm.url().includes('google.') ? gm.url() : gm.url());
log('Google Maps abre:', gu.host, '| tem paradas no meio?', /waypoints|\/dir\//.test(gm.url()));
await gm.close();

// celular deitado
await page.setViewportSize({ width: 844, height: 390 });
await page.waitForTimeout(1500);
await shot(page, '7-deitado');
await page.setViewportSize({ width: 412, height: 839 });
await page.getByRole('button', { name: /Encerrar navegação/ }).click();

// equipe organizada + números da equipe (a conta é fundadora da equipe de teste)
await page.goto(`${base}/equipes`);
await page.getByText('E2E Teste Equipe').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(1500);
await shot(page, '8-equipe');
await page.getByRole('button', { name: 'Números da equipe' }).click();
await page.getByText('Membros verificados').waitFor({ timeout: 20000 });
log('números da equipe abriram');
await shot(page, '9-numeros-equipe');
await page.goto(`${base}/conta`);
await page.getByText('Números da minha equipe').waitFor({ timeout: 20000 });
log('Conta mostra "Números da minha equipe"');
await browser.close();
log('FIM OK');
