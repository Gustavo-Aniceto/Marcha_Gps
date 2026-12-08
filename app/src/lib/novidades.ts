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
