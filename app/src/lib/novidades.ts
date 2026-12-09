// "O que há de novo": uma lista das funcionalidades que chegam a cada atualização. O app mostra o que a pessoa ainda
// não viu (uma vez só) e guarda o histórico na tela Novidades. REGRA DA CASA: toda atualização com algo que o usuário
// nota ganha uma entrada AQUI (no topo da lista) antes de subir. Texto simples, em português, sem jargão.
import type { IconName } from '../components/Icon';

export interface Novidade {
  id: string;            // único e estável (AAAA-MM-DD-assunto); o mais novo fica no topo
  date: string;          // AAAA-MM-DD
  title: string;
  text: string;          // o que é e pra que serve, em 1–2 frases
  where?: string;        // onde achar ("Garagem > Cuidados")
  icon: IconName;
  link?: string;         // rota interna pro botão "Ver agora"
}

export const NOVIDADES: Novidade[] = [
  { id: '2026-12-09-toque-que-responde', date: '2026-12-09', icon: 'check', title: 'Botões que respondem ao seu toque',
    text: 'Os botões agora encolhem de leve quando você aperta, mostram carregando, um check quando deu certo e tremem se der erro. Não dá mais pra publicar duas vezes com dois toques rápidos. Curtir, interruptores e o menu do mapa têm animação, e copiar mostra "Copiado". Apagar conta e apagar os códigos do carro pedem pra segurar o botão. Apagar um post ou um gasto dá 5 segundos pra Desfazer. A foto do post mostra a porcentagem do envio. Vibra no Chrome do Android; no iPhone o navegador não deixa vibrar.',
    where: 'Em todo o app' },
  { id: '2026-12-08-painel-obd', date: '2026-12-08', icon: 'car', title: 'Painel esportivo pro monitoramento do carro',
    text: 'Nos Dados ao vivo do Diagnóstico, toque em Modo exibição: abre um painel em tela cheia com relógios de rotação, água, bateria e combustível, números dos demais sensores, picos e avisos de temperatura. A tela fica acesa e dá pra deixar o celular fixo como monitor. Tem o visual Esportivo e o Digital (números grandes), e funciona deitado.',
    where: 'Garagem > Diagnóstico > Dados ao vivo', link: '/garagem' },
  { id: '2026-12-08-diagnostico', date: '2026-12-08', icon: 'car', title: 'Diagnóstico do carro pelo OBD',
    text: 'Ligue um adaptador OBD (ELM327 Bluetooth BLE) na porta do carro e veja os códigos de falha em português, a luz da injeção e dados ao vivo. Mostra também a prontidão para inspeção e o relatório pra mandar pro mecânico. Cada leitura fica no seu histórico. Por enquanto liga no Chrome do Android.',
    where: 'Garagem > Diagnóstico', link: '/garagem' },
  { id: '2026-12-08-aviso-troca', date: '2026-12-08', icon: 'clock', title: 'Aviso de troca chegando, mesmo com o app fechado',
    text: 'Quando estiver perto da próxima troca (óleo, pastilhas, bateria...), você recebe uma notificação com quanto falta em km e em dias. Ative as notificações em Conta. Atualize o km do carro na Ficha para o aviso por km ser certeiro.',
    where: 'Garagem > Cuidados', link: '/garagem' },
  { id: '2026-12-08-busca', date: '2026-12-08', icon: 'search', title: 'Busca de destino muito melhor',
    text: 'Agora você pode buscar por CEP, por "posto", "farmácia" ou "oficina" (mostra os mais perto de você) e colar coordenadas ou o link do Google Maps. Entende abreviações (R., Av.), acha mais endereços com número e, se o número não existir no mapa, leva até a rua e avisa. Casa e Trabalho agora aparecem em 3D no mapa.',
    where: 'Mapa > Para onde?', link: '/destino' },
  { id: '2026-12-08-cuidados', date: '2026-12-08', icon: 'clock', title: 'Cuidados do carro',
    text: 'Marque óleo, filtros, pastilhas, bateria e outros cuidados. O app avisa quando estiver chegando a hora de trocar (por km ou por tempo) e quando vencer.',
    where: 'Garagem > Cuidados', link: '/garagem' },
  { id: '2026-12-05-drift', date: '2026-12-05', icon: 'trophy', title: 'Drift mais forte',
    text: 'A potência (cv) agora muda a velocidade de verdade até 1000 cv, segurar a curva não solta mais sozinho e passar perto da parede em drift dá pontos extras.',
    where: 'Jogos > Drift', link: '/jogo-drift' },
  { id: '2026-12-04-favoritos', date: '2026-12-04', icon: 'home', title: 'Casa e Trabalho no mapa',
    text: 'Salve sua casa e seu trabalho (e lugares favoritos) e vá até eles num toque. Só você vê.',
    where: 'Mapa > ☰ > Favoritos', link: '/favoritos' },
  { id: '2026-12-04-musica', date: '2026-12-04', icon: 'music', title: 'Spotify sem sair do mapa',
    text: 'Um atalho pequeno no canto do mapa abre o player do Spotify e você volta pro mapa sem perder a navegação.',
    where: 'Mapa, ícone de música no canto' },
  { id: '2026-12-04-sugestoes', date: '2026-12-04', icon: 'search', title: 'Sugestões ao digitar o destino',
    text: 'Enquanto você escreve o endereço, o app já sugere lugares que podem ser o que você procura.',
    where: 'Mapa > Destino', link: '/destino' },
  { id: '2026-12-04-mao-unica', date: '2026-12-04', icon: 'car', title: 'Carrinho certo em rua de mão única',
    text: 'O carrinho agora aponta pro lado certo em ruas de mão única, em vez de ficar de lado ou ao contrário.',
    where: 'Mapa' },
];

export const LATEST_NOVIDADE = NOVIDADES[0].id;

/** O que a pessoa ainda não viu (mais novo primeiro). Primeira vez / marcador desconhecido: só as 3 mais recentes. */
export function novidadesPendentes(lastSeen: string | null, all: Novidade[] = NOVIDADES, max = 5): Novidade[] {
  const i = lastSeen ? all.findIndex((n) => n.id === lastSeen) : -1;
  const list = i === -1 ? all.slice(0, 3) : all.slice(0, i);
  return list.slice(0, max);
}

export function dataBR(iso: string): string { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; }
