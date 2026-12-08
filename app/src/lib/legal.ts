// Termos de uso e política de privacidade (textos das páginas /termos e /privacidade).
// Linguagem simples, de propósito. Quando mudar algo que afete os dados, atualize a data.
// Não é parecer jurídico: vale passar por um advogado antes de abrir pro público grande.

export const LEGAL_UPDATED = '8 de dezembro de 2026';

/** E-mail de contato sobre privacidade (LGPD). Enquanto não houver, a página mostra o caminho pelo app. */
export const CONTACT_EMAIL: string | null = 'contato@marchagps.com.br';

export interface LegalSection { title: string; items: string[] }

export const PRIVACY: LegalSection[] = [
  {
    title: 'Quem somos',
    items: [
      'O Marcha GPS é um app pra quem curte carro, modificado ou original, de qualquer cidade do Brasil: mapa, rotas que avisam o que pega no seu carro, avisos da galera, equipes e feed.',
      'O responsável pelos seus dados é o Marcha GPS (o dono do app, chamado de Adm Master dentro do app).',
    ],
  },
  {
    title: 'O que guardamos',
    items: [
      'Conta: o e-mail (e nome/foto, se você entrar com Google) fica no serviço de login (Neon Auth), guardado no nosso próprio banco, separado do resto.',
      'Perfil: nome de usuário, nome, bio, foto, quem te convidou e a data em que você entrou.',
      'Carros: marca, modelo, ano, cor, medidas (altura, aro, suspensão etc.), fotos que você manda e a ficha FIPE que você escolher.',
      'Minijogos (arrancada e drift): só o seu melhor resultado de cada jogo e quantas partidas jogou, pra aparecer no ranking da sua equipe e no geral. O jogo roda no seu aparelho, usa a potência (cv) que você pôs na ficha do carro só pra simular (ela não vai pro ranking) e não usa o GPS nem a velocidade do seu carro de verdade.',
      'Garagem: como você montou a oficina em 3D (peças e onde estão), a ficha do carro (km, potência, câmbio, anotações), as modificações que você quer fazer ou já fez (com valores previstos e gastos), os gastos que você lança (combustível, manutenção, seguro etc.), as medições de dinamômetro e os cuidados do carro (óleo, filtros, pastilhas, bateria etc., com o intervalo e a data/km da última troca, pra avisar quando chegar a hora) e os diagnósticos do carro (quando você liga um adaptador OBD: códigos de falha, se a luz da injeção estava acesa, km e chassi/VIN; a leitura é feita no seu celular e não guardamos velocidade nem dados ao vivo). Valores, km, potência e gastos ficam só com você; quem abre o seu perfil vê apenas a oficina montada e o NOME das modificações que já estão no carro (você pode esconder isso na ficha).',
      'Localização: só enquanto o app está aberto e você não está no modo fantasma (ou está num comboio). Guardamos a última posição e um histórico curto de 15 minutos (usado pro atraso opcional na Cena ao vivo). Ao parar de compartilhar, o histórico é apagado. A velocidade nunca vai pro servidor.',
      'O que você publica: posts, fotos, comentários, curtidas, votos em enquete (secretos), avisos do Radar (com o local), confirmações, presença em eventos e fotos de "fazer a mídia".',
      'Lugares salvos (casa, trabalho, favoritos e checkpoints): o nome, o tipo e a coordenada dos lugares que você marca. Só você vê; não vão pro mapa nem pra equipe.',
      'Equipes: de quais equipes você faz parte, quando você entrou, verificações e convites.',
      'Mensagens pro Marcha GPS: o que você escreve em "Sugestões e dúvidas" (tipo, texto, data) e a resposta. Só você e o Adm Master leem. Saem junto quando você apaga a conta.',
      'Apoio ao desenvolvedor: o Pix é feito no aplicativo do seu banco, fora do Marcha GPS, e o app nunca vê dados de pagamento. Quando você avisa que apoiou, guardamos só a data e se você quer aparecer no mural. O selo vale enquanto a conta existir e sai junto quando você apaga a conta.',
      'Segurança e moderação: quem você bloqueou, denúncias que você fez e as que recebeu.',
      'Comboio: de quais comboios você participou (entrada e saída). Ao entrar num comboio sua posição vai pro servidor mesmo no modo fantasma, só enquanto você estiver nele.',
      'SOS (pedido de ajuda): quando você pede, guardamos o tipo (batida, carro quebrado, ajuda), o recado e o lugar exato, e mandamos pra todo mundo das suas equipes (menos quem você bloqueou), mesmo no modo fantasma. Enquanto o pedido estiver aberto (até 12 h ou até você encerrar), a posição é atualizada com o app aberto. Também guardamos quem disse que estava indo.',
      'Notificações no celular: se você ligar, guardamos o endereço que o navegador gera pra receber os avisos naquele aparelho (sem número de telefone). Desligou ou o aparelho saiu: apagamos.',
      'Uso: a última vez que você abriu o app (pra contar quantas pessoas usam; nunca aparece pra ninguém).',
      'No seu aparelho: o app guarda o mapa por onde você passou e a rota em andamento, pra funcionar sem internet, e como você entrou da última vez (Google ou e-mail, com o e-mail), pra tela de entrar mostrar. Fica só no seu celular.',
      'Proteção contra abuso: pra segurar spam e tentativas de adivinhar o código de entrada, o servidor olha por alguns minutos o seu endereço de internet e o e-mail digitado. Isso fica só na memória do servidor, não vai pro banco e some sozinho.',
      'Fotos: ao enviar, o app e o servidor tiram da imagem os metadados (como a localização do GPS e o modelo do celular) e qualquer coisa que não seja a imagem em si.',
      'Erros do app: quando algo quebra, o app manda a mensagem do erro, a tela, o navegador/celular e a sua conta (se estiver logado). Fica 30 dias, só pra consertar o app.',
    ],
  },
  {
    title: 'Pra que usamos',
    items: [
      'Fazer o app funcionar: mostrar o seu carro pra quem você escolheu, calcular rotas, avisar obstáculos e radares, montar o feed e as equipes.',
      'Manter a comunidade segura: convites, verificação de membros, bloqueio, denúncias e moderação.',
      'Consertar e melhorar o app (erros e saúde dos serviços).',
      'Não vendemos seus dados, não mostramos anúncio e não fazemos perfil pra propaganda.',
    ],
  },
  {
    title: 'Quem vê o quê',
    items: [
      'Sua posição: só quem você escolher (Fantasma, Minhas equipes ou Cena ao vivo). Pra quem não é da sua equipe a posição é aproximada (~500 m) por padrão; zonas privadas (casa, trabalho) te escondem de todo mundo. Quem você bloqueou não vê seu carro. No comboio, quem está nele vê a posição exata de quem está nele (menos dentro de zona privada).',
      'Posts do Geral: qualquer pessoa com conta no app. Posts da equipe: só a equipe.',
      'Seu perfil (foto, @, nome, bio, carro e equipes): quem tem conta no app.',
      'Quem denunciou nunca aparece pra pessoa denunciada.',
    ],
  },
  {
    title: 'Com quem compartilhamos',
    items: [
      'Só com os serviços que fazem o app rodar, cada um pra sua parte: Neon (banco de dados e login, em São Paulo), Cloudflare (fotos, nosso servidor e a IA que reconhece o carro pela foto; a foto vai só pra essa análise), Vercel (site do app), Resend (envia o código de entrada pro seu e-mail; ele recebe só o seu e-mail e o código).',
      'Busca de endereço e rotas: o lugar buscado e os pontos da rota passam pelo nosso servidor até o Photon (Komoot) e o Valhalla (FOSSGIS), sem o seu nome ou conta.',
      'Mapa: os quadradinhos do mapa vêm do OpenFreeMap (dados do OpenStreetMap), que vê o endereço de internet de quem baixa.',
      'Alguns desses serviços guardam dados fora do Brasil (por exemplo, nos Estados Unidos), com as proteções que eles oferecem.',
      'Notificações no celular: o aviso vai criptografado pelo serviço de notificação do seu navegador (Google, Apple, Mozilla ou Microsoft), que não consegue ler o conteúdo.',
      'Autoridades: só se a lei obrigar.',
    ],
  },
  {
    title: 'Por quanto tempo',
    items: [
      'Enquanto sua conta existir. Ao apagar a conta, somem perfil, carros, garagem, ficha, modificações, gastos, posts, comentários, resultados dos jogos, posições, bloqueios e denúncias que você fez.',
      'Histórico de posição: 15 minutos. Erros do app: 30 dias. Avisos do Radar que você fez continuam no mapa sem o seu nome (são segurança de todo mundo).',
    ],
  },
  {
    title: 'Seus direitos (LGPD)',
    items: [
      'Ver e baixar seus dados: Conta > Privacidade e dados > Baixar meus dados.',
      'Corrigir: edite perfil e carros no app.',
      'Apagar: Conta > Privacidade e dados > Apagar minha conta (apaga também o login).',
      'Parar de compartilhar a localização: modo Fantasma, a qualquer hora.',
      'Tirar dúvida, pedir informação sobre o uso dos dados ou reclamar: pelo contato abaixo. Você também pode reclamar na ANPD (Autoridade Nacional de Proteção de Dados).',
    ],
  },
  {
    title: 'Idade',
    items: ['O Marcha GPS é pra maiores de 18 anos.'],
  },
];

export const TERMS: LegalSection[] = [
  {
    title: 'O combinado',
    items: [
      'Ao usar o Marcha GPS você concorda com estes termos e com a política de privacidade. O app é pra maiores de 18 anos.',
      'A entrada é por convite. Quem convida é padrinho e responde pelo convidado na comunidade.',
    ],
  },
  {
    title: 'Trânsito em primeiro lugar',
    items: [
      'Respeite as leis de trânsito, a sinalização e a velocidade da via. O app não substitui sua atenção: não mexa no celular dirigindo; peça pro passageiro ou pare o carro.',
      'Rotas, radares, lombadas e avisos podem estar errados ou desatualizados. Na dúvida, vale o que está na rua.',
      'O app não premia velocidade. Racha, manobra perigosa e "pega" na rua são proibidos aqui.',
    ],
  },
  {
    title: 'Regras da comunidade',
    items: [
      'Sem xingamento, ameaça, assédio, preconceito ou ódio.',
      'Sem expor ninguém: nada de placa, endereço, foto ou dado de outra pessoa sem ela querer.',
      'Sem golpe, venda suspeita, pedido de Pix ou link estranho. Sem spam.',
      'Sem conteúdo sexual, violento ou que incentive crime.',
      'Avisos do Radar têm que ser de verdade. Aviso falso de propósito tira pontos e pode tirar você do app.',
      'Poste só fotos suas ou que você tem direito de usar.',
    ],
  },
  {
    title: 'Denúncia e bloqueio',
    items: [
      'Dá pra denunciar post, comentário, perfil ou aviso (⋯ no post, "Denunciar" no comentário ou no perfil) e bloquear quem incomoda. Quem você bloqueia some pra você e você some pra ela (posts, comentários e o carro no mapa).',
      'Quando 3 pessoas diferentes denunciam um post ou comentário, ele fica escondido até o Adm Master decidir. O Adm Master pode manter ou remover o conteúdo e avisa quem postou.',
      'Quem quebra as regras pode ter conteúdo removido, perder convites, sair de equipe ou ter a conta encerrada.',
    ],
  },
  {
    title: 'Seu conteúdo',
    items: [
      'O que você posta continua seu. Você deixa o Marcha GPS mostrar isso dentro do app pras pessoas que podem ver, enquanto estiver publicado.',
      'Você pode apagar seus posts e comentários quando quiser.',
    ],
  },
  {
    title: 'O app',
    items: [
      'O app é gratuito e pode mudar, ficar fora do ar ou ganhar e perder funções. Avisamos no app quando mudar algo importante destes termos.',
      'Mapas: © colaboradores do OpenStreetMap. Carros 3D: Car Kit da Kenney (CC0).',
    ],
  },
];
