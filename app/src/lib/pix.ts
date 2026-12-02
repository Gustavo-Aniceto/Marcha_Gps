// Pix "copia e cola" (BR Code estático) do apoio ao desenvolvedor. Puro: o app só mostra o código e o QR;
// o dinheiro vai direto pro banco do dono, o app nunca vê pagamento.

/** Chave Pix aleatória do dono do app (chave pública: serve só pra receber). */
export const PIX_KEY = '011056eb-567a-4969-b69d-511a8648a8cc';
export const PIX_AMOUNT = 10; // reais
export const PIX_NAME = 'MARCHA GPS';
export const PIX_CITY = 'SAO PAULO';

function field(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

/** CRC16/CCITT-FALSE (poly 0x1021, início 0xFFFF), como o Banco Central pede. */
export function crc16(text: string): string {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function plain(s: string, max: number): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().slice(0, max);
}

export function pixPayload(opts: { key?: string; amount?: number; name?: string; city?: string } = {}): string {
  const key = (opts.key ?? PIX_KEY).trim();
  const amount = opts.amount ?? PIX_AMOUNT;
  if (!key || key.length > 77) throw new Error('chave Pix inválida');
  if (!(amount > 0) || amount > 99999999) throw new Error('valor inválido');
  const body =
    field('00', '01') +
    field('01', '11') +
    field('26', field('00', 'br.gov.bcb.pix') + field('01', key)) +
    field('52', '0000') +
    field('53', '986') +
    field('54', amount.toFixed(2)) +
    field('58', 'BR') +
    field('59', plain(opts.name ?? PIX_NAME, 25) || 'APP') +
    field('60', plain(opts.city ?? PIX_CITY, 15) || 'BRASIL') +
    field('62', field('05', '***')) +
    '6304';
  return body + crc16(body);
}

export function brl(amount: number): string {
  return `R$ ${amount.toFixed(2).replace('.', ',')}`;
}

/** Vantagens de quem apoia (vitalícias). `app` = o app já entrega; `manual` = o dono entrega combinando com a pessoa. */
export const SUPPORT_PERKS: { icon: string; title: string; sub: string; mode: 'app' | 'manual' }[] = [
  { icon: 'shield', title: 'Selo de apoiador', sub: 'Aparece no seu perfil, pra sempre.', mode: 'app' },
  { icon: 'heart', title: 'Moldura dourada na foto', sub: 'No perfil e no cartão que abre ao tocar no seu carro.', mode: 'app' },
  { icon: 'trophy', title: 'Nome no mural dos apoiadores', sub: 'Só aparece se você quiser; dá pra sair quando quiser.', mode: 'app' },
  { icon: 'ticket', title: '+5 convites', sub: 'Todo mundo começa com 5; quem apoia ganha mais 5 pra levar a equipe e os amigos.', mode: 'app' },
  { icon: 'chat', title: 'Grupo de apoiadores', sub: 'Vota nas próximas novidades antes de todo mundo.', mode: 'manual' },
  { icon: 'map', title: 'Cores e pintura exclusivas', sub: 'Pro seu carrinho no mapa e na garagem.', mode: 'manual' },
  { icon: 'pulse', title: 'Nome nos vídeos e eventos', sub: 'Um "apoio: @você" nas próximas edições.', mode: 'manual' },
];
