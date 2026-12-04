// Tutorial do primeiro acesso: o que cada parte do app faz, em poucas telas.
// Aparece sozinho uma vez (depois do primeiro login) e dá pra rever pelo menu ☰ do mapa.

export const TUTORIAL_KEY = 'marcha.tutorial.visto.v1';

export interface TutorialStep {
  id: string;
  title: string;
  text: string;
  /** dica curta de onde fica na tela */
  where: string;
  /** desenho 24x24 (traço) que ilustra a tela */
  icon: string;
  /** cor de destaque: neon do app, amarelo do botão de avisar ou laranja dos avisos */
  tone: 'neon' | 'report' | 'warn' | 'route';
  /** passos numerados mostrados abaixo do texto (instalar no celular) */
  list?: string[];
}

export const TUTORIAL: TutorialStep[] = [
  {
    id: 'boas-vindas', tone: 'neon', where: 'Leva 1 minuto',
    title: 'Bem-vindo ao Marcha GPS',
    text: 'O GPS dos carros modificados e originais: rota que conhece o seu carro, avisos de lombada e valeta, e a sua equipe no mapa.',
    icon: 'M12 3a7 7 0 0 0-7 7c0 5 7 11 7 11s7-6 7-11a7 7 0 0 0-7-7Z M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  },
  {
    id: 'garagem', tone: 'neon', where: 'Aba Garagem',
    title: 'Monte o carro e a garagem',
    text: 'Manda fotos e a IA monta o carrinho do mapa. Depois monte a oficina em 3D, guarde a ficha, as modificações (feitas e futuras) e os gastos do carro.',
    icon: 'M3 16v-3l2-5h14l2 5v3H3Z M7.5 17.5a2 2 0 1 0 0 .01 M16.5 17.5a2 2 0 1 0 0 .01',
  },
  {
    id: 'rota', tone: 'route', where: 'Mapa · barra “Para onde?”',
    title: 'Para onde?',
    text: 'Busca o endereço e sai navegando com voz. Se tiver lombada ou valeta que pega no seu carro, o app avisa e pergunta se você quer um caminho que desvia. Ele nunca troca sozinho.',
    icon: 'M5 19c3-6 11-2 14-14 M15 5h4v4',
  },
  {
    id: 'paradas', tone: 'route', where: 'Mapa · “Para onde?” → + Parada',
    title: 'Várias paradas e Waze',
    text: 'Monte uma sequência de destinos: o app leva de um em um. Prefere o Waze? Toque em “Waze” e ele abre já no próximo destino; o Google Maps abre com todos.',
    icon: 'M6 19a2 2 0 1 0 0-.01 M18 5a2 2 0 1 0 0-.01 M12 12a2 2 0 1 0 0-.01 M7.5 17.5 10.5 13.5 M13.5 10.5 16.5 6.5',
  },
  {
    id: 'avisar', tone: 'report', where: 'Mapa · botão amarelo',
    title: 'Avise a galera',
    text: 'Viu lombada alta, valeta, buraco, blitz ou radar? Toque no botão amarelo (com o carro parado ou pelo carona). Quando 3 pessoas confirmam, você ganha pontos no Radar.',
    icon: 'M12 3 2 20h20L12 3Z M12 10v4 M12 17v.5',
  },
  {
    id: 'quem-ve', tone: 'neon', where: 'Mapa · menu ☰ → Quem vê meu carro',
    title: 'Você escolhe quem te vê',
    text: 'Fantasma: ninguém te vê. Minhas equipes: todas as suas equipes ou só uma. Cena ao vivo: a cena toda, com posição aproximada pra quem é de fora. Casa e trabalho podem ficar escondidos.',
    icon: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  },
  {
    id: 'cena', tone: 'neon', where: 'Mapa · botão “Cena ao vivo”',
    title: 'Cena ao vivo',
    text: 'O mapa com os carros da galera que escolheu aparecer. Toque num carrinho pra ver o perfil, o carro e as fotos.',
    icon: 'M4 18a8 8 0 0 1 16 0 M8 18a4 4 0 0 1 8 0 M12 18v.01',
  },
  {
    id: 'equipes', tone: 'neon', where: 'Aba Equipes',
    title: 'Entre na sua equipe',
    text: 'Ache a sua equipe na lista e toque em “Entrar”. É direto: não precisa de aprovação, de confirmação da galera nem de check-in. Quem vê seu carro no mapa continua sendo você que escolhe.',
    icon: 'M3 20a6 6 0 0 1 12 0 M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z M16 5a3 3 0 0 1 0 6 M18 20a6 6 0 0 0-3-5.2',
  },
  {
    id: 'sos', tone: 'warn', where: 'Mapa · menu ☰ · SOS',
    title: 'SOS: chama a equipe',
    text: 'Bateu, quebrou ou precisa de ajuda? Abra o menu ☰ do mapa e toque em SOS, depois segure o botão vermelho: todo mundo das suas equipes recebe o aviso com o lugar exato, mesmo no modo fantasma. Quem estiver indo aparece pra você.',
    icon: 'M12 3 2 20h20L12 3Z M12 9v5 M12 17v.5',
  },
  {
    id: 'feed', tone: 'neon', where: 'Aba Feed',
    title: 'Feed da cena',
    text: 'Poste rolê, foto do carro e enquete, curta e comente. Os próximos eventos da equipe aparecem no topo.',
    icon: 'M4 5h16v11H8l-4 4V5Z',
  },
];

/** Tutorial do fundador: como convidar a galera sozinho (convites sem limite + QR).
 *  Abre sozinho uma vez na aba Equipes pra quem é fundador e fica no atalho "Como convidar". */
export const FOUNDER_TUTORIAL_KEY = 'marcha.tutorial.fundador.v1';

const QR_ICON = 'M4 4h6v6H4Z M14 4h6v6h-6Z M4 14h6v6H4Z M14 14h2.5v2.5 M17 20h3v-3';

export const FOUNDER_TUTORIAL: TutorialStep[] = [
  {
    id: 'f-ilimitado', tone: 'neon', where: 'Pra fundadores · 1 minuto',
    title: 'Convites sem limite',
    text: 'Como fundador, você gera quantos convites quiser pra galera da sua equipe. Cada convite vale pra uma pessoa, por 7 dias, e só dá acesso ao app.',
    icon: 'M4 8a2 2 0 0 0 0 4 2 2 0 0 1 0 4v2h16v-2a2 2 0 0 1 0-4 2 2 0 0 1 0-4V6H4v2Z M14 6v12',
  },
  {
    id: 'f-gerar', tone: 'neon', where: 'Aba Equipes · Convites pro app',
    title: 'Gere o convite',
    text: 'Leva 3 toques:',
    list: ['Abra a aba Equipes.', 'Toque em “Convites pro app” pra abrir a lista.', 'Toque em “Gerar convite”. O código novo aparece na hora.'],
    icon: 'M12 5v14 M5 12h14',
  },
  {
    id: 'f-qr', tone: 'route', where: 'Na frente de cada código',
    title: 'Mostre o QR',
    text: 'Toque no botãozinho de QR na frente do código. A pessoa aponta a câmera do celular dela e o Marcha GPS abre com o convite já preenchido. Ela só escolhe como entrar e o nome.',
    icon: QR_ICON,
  },
  {
    id: 'f-enviar', tone: 'route', where: 'Embaixo do QR',
    title: 'Ou mande pelo WhatsApp',
    text: 'Longe da pessoa? Embaixo do QR toque em “Enviar” (ou “Copiar link”). No WhatsApp aparece a prévia do convite e o toque já abre o app com o código.',
    icon: 'M5 18.5V6.5h14v10H9l-4 2Z',
  },
  {
    id: 'f-evento', tone: 'report', where: 'Equipes · Modo evento (convites)',
    title: 'No encontro: Modo evento',
    text: 'Muita gente de uma vez? Abra “Modo evento (convites)” e deixe o celular com o QR grande. Cada um escaneia, entra, e o próximo QR aparece sozinho. Quem entra pelo evento já fica com presença confirmada.',
    icon: 'M4 5.5h16V20H4Z M4 10h16 M8.5 3.5v4 M15.5 3.5v4',
  },
  {
    id: 'f-padrinho', tone: 'warn', where: 'Importante',
    title: 'Você é o padrinho',
    text: 'Quem entra pelo seu convite fica com você de padrinho: convide só quem você conhece. Pra proteger a equipe, são até 200 convites por dia. Dá pra rever este guia em Equipes › “Como convidar”.',
    icon: 'M12 3.5l7 2.5v5.5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-2.5Z M9 12l2 2 4-4',
  },
];

/** Primeira tela do tutorial quando o app ainda não está instalado no celular. */
export function installStep(g: { title: string; text: string; steps: string[] }): TutorialStep {
  return {
    id: 'instalar', tone: 'route', where: 'Antes de tudo',
    title: g.title, text: g.text, list: g.steps,
    icon: 'M12 3v12 M7 10l5 5 5-5 M5 20h14',
  };
}

/** Próximo passo (ou null no fim). */
export function nextStep(i: number): number | null {
  return i + 1 < TUTORIAL.length ? i + 1 : null;
}
