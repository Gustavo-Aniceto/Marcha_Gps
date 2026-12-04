# Marcha GPS — decisões do produto

Protótipo das telas: https://claude.ai/artifact/UYsUewuuw3KkM5jdFJ7oj2

## Conceito
GPS com cara de videogame pra quem curte carro. Slogan: **"Carros modificados e originais"** (não usar "cena rebaixada"/"carros rebaixados" como slogan). **Vale em todas as regiões** (não só SP, Guarulhos e Itaquá, onde começou): aviso do Radar, busca, equipes e importação de lombadas/radares funcionam em qualquer cidade.

## Acesso e confiança
- Entrada só por **convite**; quem convida é o padrinho e responde pelo convidado.
- **Todo convite vale uma vez só, pra sempre** (principalmente o de fundador): usou, ninguém mais usa, nem se a conta de quem usou for apagada. Se duas pessoas tentarem ao mesmo tempo, só uma entra.
- **Quem recebeu o link do convite** já cai com o código preenchido e conferido, direto na tela de login. **Quem tenta entrar sem código** vê: "Infelizmente a entrada é só com convite. Não foi dessa vez, mas busque um membro do Marcha GPS e peça o seu convite" (na primeira tela e na de escolher o nome).
- **Ordem do primeiro acesso:** 1) digita o código do convite (o app confere sem login); 2) entra com Google ou com um código de 6 números que chega no e-mail (sem senha); 3) escolhe o nome de usuário. Quem já é membro toca em "Já sou membro · Entrar".
- **Convite só dá acesso ao app.** Dois tipos: código de fundador (só o Adm Master gera; quem usa pode registrar uma equipe) e convite pro app (quem é verificado em alguma equipe gera, gasta 1 dos convites, vale 7 dias). Nenhum convite coloca ninguém em equipe.
- **Entrar numa equipe = pedir.** Na página da equipe (ou na lista "Equipes da cena") a pessoa toca em "Pedir pra entrar" (mensagem opcional). Quem aprova é o fundador ou admin daquela equipe; quem aprovou vira o padrinho. Recusado só pede de novo depois de 7 dias. Um pedido aberto por equipe.
- **Equipe de qualquer cidade:** no pedido a pessoa escreve a cidade (ex.: Campinas, Recife) e o banco cria a cidade.
- **Registrar equipe** só quem entrou com código de fundador que ainda não virou equipe (ou o Adm Master).
- **Página da equipe** no jeito das páginas do Facebook: capa, foto (logo), bio (até 600 letras) e Instagram, editados pelo fundador/admin. Fotos sobem pelo serviço de fotos como tipo `post`.
- **Verificação do membro** depois de aprovado: 2 membros confirmam que conhecem + check-in presencial (QR escaneado por admin). Sem isso: não vê localização da equipe nem entra em comboio.
- Só o **Adm Master** (dono do app) libera equipes novas. **Código de fundador não vence** e fica ligado pra sempre à equipe que nasceu dele: na aba Equipes o master vê a lista de códigos (livre / quem usou / pedido em análise / nome da equipe). O dono da equipe manda nome, cidade, Instagram, nº de membros, fotos de prova e faz chamada de vídeo.

## Tela de entrar
- Foto dos carros do próprio app à noite (feita com os carros 3D livres do app, sem foto de ninguém) com o ícone e o nome do app, nas telas de convite e de entrar.
- Entra com **Google** ou **código no e-mail** (sem senha). Mostra **"Último acesso neste aparelho"** (Google ou e-mail, com o e-mail meio escondido e há quanto tempo) e o selo "Último usado" no botão. Quem já entrou no aparelho abre direto na tela de entrar.
- E-mail errado é avisado na hora ("Falta o @", "Confere o final") e erro de digitação comum vira sugestão ("Você quis dizer ...@gmail.com?"). O código tem 6 casinhas, entra sozinho ao completar ou colar, e só dá pra pedir outro depois de 45 s.
- Código de convite aceita O no lugar de 0 e I/L no lugar de 1; pela metade, diz quanto falta. Quem entrou com um e-mail sem conta vê "Não achamos conta com esse e-mail" e o botão pra sair e entrar com outro.

## Primeiro acesso
- Depois de escolher o nome de usuário, abre um **tutorial** curto (10 telas: boas-vindas, garagem, rota, várias paradas/Waze, avisar, quem vê, Cena ao vivo, equipes, SOS, feed). Na primeira vez é obrigatório (sem "Pular"); depois dá pra rever pelo menu ☰ → "Como usar o app".
- **Instalar no celular:** se o app ainda está no navegador do celular, a primeira tela do tutorial (logo depois do login) ensina a instalar: iPhone/Safari (Compartilhar → Adicionar à Tela de Início), Android/Chrome (botão "Instalar agora" quando o Chrome libera, senão ⋮ → Instalar app) e, dentro do Instagram/WhatsApp/outro navegador, "abra no Safari/Chrome". Avisa pra entrar de novo pelo ícone (no iPhone o app instalado não herda o login do Safari). Não aparece no computador nem pra quem já instalou. Lógica em `src/lib/installGuide.ts` (testada); `installInfo()`/`promptInstall()` em `pwa.web.ts`.
- Toda tela tem **voltar**; se a pessoa abriu direto na tela (link ou app recarregado), o voltar leva pro mapa (ou pra aba Equipes, nas telas de equipe).

## Carro
- Cadastro por **fotos** (frente, traseira, laterais, roda; mínimo 3). IA reconhece modelo, ano, cor, altura e aro; o app usa o modelo 3D da base e ajusta.
- **Montar pelo foto (feito):** na garagem a pessoa manda de 1 a 3 fotos do carro; uma IA com visão (Gemma 4 no Workers AI da Cloudflare, plano grátis, ~8 de 10 mil "neurônios"/dia por análise) diz tipo de carroceria, cor, marca, modelo, vidro, aerofólio e se está rebaixado. O app monta o carrinho com isso; a pessoa confere, ajusta se quiser e salva. As fotos ficam guardadas no carro (R2). Limite: 4 análises por minuto e 20 por dia por pessoa.
- **Tipo do carrinho no mapa:** hatch, sedã, perua, picape, picape grande, SUV, esportivo e van/Kombi, em 17 cores (desenhos próprios, vista de cima, estilo desenho). Vidro (fumê/limo) e aerofólio aparecem no desenho. É esse carrinho que aparece no mapa, na Cena e no perfil.
- **Garagem em 4 abas** (Oficina | Ficha | Gastos | Carro):
  - **Oficina:** tabuleiro 10x10 em 3D isométrico onde a pessoa monta a garagem de verdade e deixa o carro (o mesmo carrinho do mapa) lá dentro. Peças: elevador (2 casas; só o carro pode ficar em cima), bancada de ferramentas, pneus, caixa de peças, estante, geladeira, letreiro neon, bandeira, planta; 4 pisos; até 40 peças; carro e elevador podem girar. Toque no carro abre a ficha dele. No perfil de qualquer um aparece a garagem montada.
  - **Ficha:** km, potência hoje, câmbio, detalhes; "A base aguenta o sonho?" (OK/Revisar/Não sei vira pendência da fase 0); dinamômetro (1ª medição = "antes", mostra o ganho); **modificações por fase** (0 Base, 1 Rodas, 2 Suspensão, 3 Estética, 4 Motor, 5 Interior, 6 Outras) com situação **Quero / Guardada / No carro**, previsto x realizado e quem faz; "valor real estimado" = FIPE + gasto no que já está instalado.
  - **Gastos:** combustível, manutenção, seguro, IPVA/taxas, pedágio, estacionamento, lavagem, multa, outro; por mês, com o total e a parte de cada tipo. Sem comparação entre pessoas.
  - **Privacidade:** valores, km, potência, gastos e dinamômetro são **só do dono** (RLS). Quem abre o perfil vê só a oficina montada e o **nome** das mods que já estão no carro (dá pra esconder na ficha). Entra no "baixar meus dados" e some junto com a conta.
- **Vários carros:** até 5 na garagem. Só um fica "no mapa" por vez (é ele que aparece no GPS, na Cena e no perfil). Quem tem mais de um carro, ao abrir o app, responde **"Com qual carro você vai sair?"**. Dá pra trocar na Garagem ("Usar este no mapa"). O perfil mostra os outros carros da garagem.
- **Garagem** em 3D: altura, tipo de suspensão, aro, posição da roda, cambagem, cor, vidro, aerofólio, neon. Checa fitment e monta a lista de peças da base (marca "Serve" / "Atenção").

## Mapa
- **Modo GPS no visual que o público já conhece de app de trânsito** (pra quem vem de outro app achar familiar): barra preta da manobra em cima (seta, distância e nome da rua em azul), rota roxa, nome da rua atual numa etiqueta embaixo do carro, barra de baixo com horário de chegada, tempo e distância (trocar destino, voz, encerrar), velocímetro redondo embaixo à esquerda, botão amarelo de avisar embaixo à direita, botão redondo de localização, menu (☰) em cima à esquerda. Parado: barra "Para onde?" embaixo.
- Mapa noite grafite azulado (ruas cinza, rodovias azuladas, parques verdes) ou dia claro (ruas brancas com contorno). Prédios planos e discretos (mapa limpo); o carro fica mais pra baixo da tela pra ver o caminho à frente; ângulo padrão 50°. O usuário escolhe 3D/2D, ângulo (20–88°) e raio de visão (40–220 m).
- **Cena ao vivo** (fica no visual 2D cinza, aprovado): o mapa inteiro com o carrinho montado de quem escolheu aparecer, **e o seu carro** (com o seu @, pelo seu GPS). Sem demarcação nem filtro de cidade; filtro por Todos / Minhas equipes / cada equipe. Tocar num carro (o seu também) abre o cartão do perfil da pessoa (ver Feed).
- Quem pode ver a Cena: membro verificado de alguma equipe **ou o Adm Master** (`can_view_scene()`).
- Dá pra estar em **mais de uma equipe**. Visibilidade: **Fantasma** / **Minhas equipes** (todas juntas **ou uma equipe só**: as outras não te veem) / **Cena ao vivo**. Na Cena, o filtro vai de Todos / Minhas equipes / cada equipe. Na Cena ao vivo: posição aproximada (~500 m) por padrão para quem não é da equipe, atraso opcional, some ao parar 10 min, só membros verificados veem, zonas privadas (casa/trabalho) escondem até da equipe.

## Navegação
- "Para onde?" busca endereço ou lugar (Brasil inteiro, puxando pra perto de você) e já sai navegando: linha da rota, próxima manobra com seta e distância, "depois: …", tempo restante, distância e horário de chegada.
- **Recalcula sozinho** quando sai da rota (2 leituras seguidas a mais de ~40 m, com folga se o GPS estiver ruim), quando fica muito longe (120 m) ou quando anda na contramão da rota por 3 leituras. Espera pelo menos 8 s entre recálculos e, se falhar, continua mostrando a rota antiga.
- **Voz em português** com 400 m e na hora da manobra (dá pra deixar mudo). Tela não apaga enquanto navega.
- **Movimento liso:** o carro desliza entre as leituras do GPS e o mapa anda junto (sem trancos); navegando, o carro anda em cima da linha da rota. Os outros carros também deslizam. A linha roxa some no trecho que já ficou pra trás. Mais rápido = mapa mais afastado pra ver longe; chegando devagar numa conversão, aproxima. Aparece "GPS fraco" / "Sem sinal de GPS" quando o sinal piora. Tema **Automático** (padrão): claro do nascer ao pôr do sol, escuro à noite.
- **Mapa leve:** os avisos do Radar são desenhados como camada do próprio mapa (não um elemento por aviso); de longe só aparecem os confirmados e os radares. Navegando, a barra de abas some, o mapa ocupa a tela toda e só aparecem os avisos que estão em cima da rota.
- **App leve pra abrir:** o login carrega só o português (o app ficou de 8 MB pra 3 MB) e os arquivos do app ficam guardados no celular depois da primeira vez.
- **Visual sofisticado (grafite):** fundo quase preto, cartões bem arredondados em camadas de cinza, bordas sutis, chips redondos, ícones de linha fina (sem emoji), títulos na fonte do celular e o verde-limão só nos destaques, no estilo dos painéis de frota/operação. A fonte "de corrida" ficou só no logo.
- **Visual conhecido:** perfil no jeito das redes sociais (foto à esquerda, posts / equipes / carros à direita), setinha de voltar igual em todas as telas, cores da equipe em bolinhas. Em tablet as telas ficam numa coluna no meio.
- **Girar com dois dedos:** o giro padrão do MapLibre quase não pegava no celular (exige torção grande). No navegador o giro de dois dedos é nosso (`src/lib/twist.ts`, começa com ~6° e acompanha sem pular; zoom e inclinação continuam do MapLibre). Girar solta a câmera do carro como arrastar.
- **Mapa solto como no Waze:** arrastar, girar ou dar zoom solta a câmera do carro e aparece "Voltar pro carro". Navegando, volta sozinho depois de 15 s sem mexer. Botão "ver a rota inteira" mostra o caminho todo na tela.
- O mapa principal mostra **todo mundo que `visible_cars()` libera** (não só a equipe): o banco já aplica fantasma, só-equipe, posição aproximada, atraso e zonas privadas. Nome da equipe em verde, os outros em azul.
- **Filtro do mapa**: escolher quais carros aparecem (todos / só minhas equipes / nenhum), quais avisos (radares, lombadas e valetas, buracos, blitz, alagamento) e "só os confirmados". Fica salvo no celular. Só limpa o mapa: navegando, o alerta de radar e de obstáculo continua.
- Avisos no mapa são **ícones** (radar, lombada, valeta, buraco, blitz, alagamento etc.) num círculo laranja, não etiqueta de texto. Não confirmado fica meio apagado.
- **Velocímetro** no canto do mapa com a sua velocidade (do GPS ou calculada pelo movimento). Com radar à frente (até 400 m; navegando, até 500 m na rota) aparece a placa com o limite e a distância; passou do limite, o velocímetro fica vermelho. Só aparece pra própria pessoa: velocidade não é guardada nem comparada (regra de não premiar velocidade).
- Radar no mapa mostra a placa com a velocidade ao lado do ícone. Quem avisa um radar escolhe a velocidade da placa (ou "não sei"); radar sem velocidade ganha a de quem confirmar depois.
- Durante a rota, o alerta laranja mostra o próximo obstáculo **em cima da rota** que pega no seu carro (pela altura da garagem) e radares com a velocidade.
- Fontes gratuitas do OpenStreetMap: busca pelo Photon (Komoot) e rotas pelo Valhalla (FOSSGIS), passando pelo nosso serviço com login, cache e limite. Se o uso crescer, a troca é só no serviço (Valhalla próprio ou pago), sem atualizar o app.
- **Rota que desvia** do que pega no seu carro (lombada alta, valeta, buraco… pela altura da garagem): o app procura sozinho um caminho alternativo, mas **nunca troca sem perguntar**. Aparece "Tem N obstáculos nesse caminho que pegam no seu carro · Achei outro caminho que desvia · +X min" com **Trocar rota** / **Manter caminho** (e a voz pergunta). Só oferece se desviar de algo e não for muito mais demorado (até 5 min a mais, ou até 50% do tempo que falta, nunca mais de 20 min). Uma pergunta por destino; sem resposta em 30 s, mantém. Se aceitou, os recálculos continuam desviando.

## Equipes
- Fundador/admin/staff cria **eventos** só com nome, **dia no calendário**, **horário** (hora e minutos), duração, **local por busca de endereço** (não precisa estar lá) e quem vê. Não escolhe tipo (fica como encontro).
- **Página da equipe:** cada equipe tem a sua página (capa, foto, bio, cidade, Instagram, fundador, membros, próximos eventos, botão "Pedir pra entrar" e, pro fundador/admin, os pedidos esperando), separada do perfil pessoal de quem fundou. O fundador continua com o perfil dele normal; no perfil aparecem as equipes (★ nas que fundou).
- Cada código de fundador vira **uma equipe só**; um pedido em aberto por vez. Quem quer entrar numa equipe que já existe pede pela página dela. O **Adm Master também pode ter a própria equipe** (pede e aprova) e usar o app como qualquer um.
- **Tema da equipe**: cor e formato dos botões. Aparece na tela/feed/rank da equipe e nas etiquetas do mapa. Cor escura é clareada automaticamente para leitura. Avisos de segurança continuam laranja para todos.
- **Prova de presença: "fazer a mídia"**: foto pela câmera do app (galeria não vale), no local e no horário do evento; o app confere se o carro bate com a garagem. Vale +50 XP na equipe; admin pode contestar em 24 h.

## Feed (rede social da cena)
- Posts com texto e foto, no **Geral** ou só pra equipe. Cada post mostra a foto de perfil, o @ e o carro do autor (da garagem).
- Curtir (muda na hora), comentar (tela do post), compartilhar, apagar o próprio post; o dono do post pode apagar comentários nele.
- **Tocar num carrinho no mapa** (Cena ao vivo ou GPS, inclusive o seu) abre um cartão com a foto e o @ da pessoa, o carrinho que ela montou (pela IA ou na mão), até 3 fotos reais do carro, tempo desde a última posição e o botão **Ver perfil completo**. Só aparece quem o `visible_cars()` já liberou.
- Perfil de cada um: foto, carro montado e o mural com abas **Tudo / Fotos do carro (em grade) / Enquetes**. No próprio perfil (e no feed) dá pra postar: **post** (texto e foto), **foto do carro** (foto obrigatória) ou **enquete** (pergunta + 2 a 4 opções). Próximos eventos em cartões no topo do feed.
- Enquete: voto secreto (só o total e a % aparecem), dá pra trocar o voto; o resultado aparece depois de votar (o autor sempre vê). Enquete só nasce pela `create_poll()`.

## Ranks
- **Rank de patente é interno de cada equipe** (só a equipe vê; sem disputa entre equipes). XP vem de: evento com mídia +50, rolê em comboio +30, convidado verificado +40.
- **Radar é soma geral** de todo mundo que usa o app, em qualquer cidade: pontos só por aviso confirmado por 3 pessoas. Buraco/Lombada alta/Valeta +15, Blitz/Rua ruim/Alagamento +10, Radar +5, confirmar aviso de outro +3. Aviso falso tira pontos. Blitz expira em 1 h, alagamento em 6 h, o resto em 7 dias sem confirmação.

## Dados de obstáculos
- Importação **automática toda semana** (o serviço de rotas tenta de hora em hora; os 12 quadrados da área onde o app começou e, em qualquer outra região, os quadrados de ~22 km por onde a galera anda ou traça rota (o app marca sozinho; sem guardar quem marcou); cada quadrado só é baixado de novo depois de 6 dias; se o Overpass estiver fora, tenta outro servidor e de novo depois) + script manual. OpenStreetMap (traffic_calming, highway=speed_camera) + radares da ANTT (rodovias concedidas, ex.: Dutra, Ayrton Senna). Duplicados a menos de 15 m são juntados; cada ponto leva a cidade; tudo entra como "não confirmado". Script: `scripts/import_obstacles.py`.
- **Radares oficiais** (com a velocidade da placa), atualizados sozinhos a cada 6 dias: CET-SP (todos os radares da cidade de São Paulo), DER-SP (rodovias estaduais de SP) e ANTT (rodovias federais concedidas, no Brasil todo). Entram já confirmados. Nas cidades sem lista aberta de radares valem os do OpenStreetMap e os avisos da galera.
- Não usar dados do Waze/Google (termos de uso).

## Adm Master
- Fica discreto: só **donos de equipe** (fundadores verificados) veem quem é o Adm Master, pela função `master_contact()`. Pros outros o perfil dele aparece como um membro comum; a tabela de perfis não mostra a marca de master nem os convites de ninguém (cada um vê os próprios dados por `my_profile()`).

## Conta, notificações e privacidade
- Aba **Conta**: editar perfil (nome, bio, foto; o @ não muda), notificações, privacidade e dados, atalhos (Ranks, câmera do mapa, tutorial) e **Sair da conta**.
- Notificações dentro do app (bolinha na aba Conta). O **Adm Master** recebe as equipes novas pedidas; o fundador/admin recebe pedidos pra entrar; a pessoa recebe aprovação/recusa, verificação, evento novo das equipes, comentário no post e convite usado. Dá pra desligar por assunto (Equipes, Eventos, Social). Também chegam no celular com o app fechado, se a pessoa ligar (ver Notificações no celular).
- Privacidade: **baixar meus dados** (arquivo .json com perfil, carros, equipes, posts, comentários, avisos, presenças e zonas privadas) e **apagar a conta** (digitando o @; fundador de equipe com membros precisa passar a equipe antes). Velocidade nunca é guardada.

## Eventos e equipes
- Painel de eventos com capa, data, equipe, cidade, local e descrição; **Confirmar presença** e, se a pessoa não é da equipe, **Pedir pra entrar** (o fundador aprova). Evento "aberto pra cena" aparece pra todo mundo; "só a equipe" só pros membros.
- **Descobrir equipes**: capa grande com a logo por cima, nome, fundador, cidade, membros, próximo evento e bio. "Pedir pra entrar" abre a página da equipe já no pedido, com recado opcional pro fundador e os 3 passos (você pede → a equipe aprova → verificação no rolê).
- **Foto e capa da equipe**: fundador, admin e staff trocam direto pelo botão de câmera na capa e na logo (salva na hora, sem precisar entrar em "Editar página"). Sem foto, aparece um cartão chamando pra pôr logo e capa.

## Garagem: ficha FIPE e carro 3D
- Depois da foto, a IA diz marca/modelo e o app abre a **ficha da tabela FIPE** já no modelo certo: a pessoa escolhe versão e ano e confirma. A ficha (código FIPE, versão, ano, combustível, preço médio) fica no carro e aparece no perfil.
- **Carros 3D do Car Kit da Kenney** (licença CC0, uso livre): hatch, sedã, perua, picape, SUV, esportivo e van/Kombi, no estilo "brinquedo" bem acabado. A cor da garagem pinta a lataria, o vidro fumê/limo escurece os vidros, rebaixado desce a carroceria e a cambagem inclina as rodas; o tamanho segue o modelo (Gol, Opala...). Crédito na tela Conta.
- O carro 3D segue o **formato do modelo e da geração** (Gol quadrado, bolinha, G5; Opala, Fusca, Kombi, Celta, Onix, HB20, Saveiro, S10, Civic etc., ~80 modelos), pela marca/modelo/versão da ficha FIPE e pelo ano. Desenho nosso, feito das medidas. Carro 3D realista igual aos apps grandes só com modelos 3D comprados/licenciados um por um.
- Barra de baixo **flutuante com fundo de vidro** (pílula, item ativo destacado).
- O carrinho do mapa virou **3D de verdade** (desenhado a partir da garagem: tipo, cor, vidro, aerofólio, aro, altura, cambagem, neon), visto de cima na diagonal e girando com a direção. Não usamos desenhos de jogos (direitos autorais e resolução baixa).

## Dezembro: SOS, roteiro, convites e equipe
- **Convites:** o Adm Master tem convites ilimitados e gera em lote pra campanha (ex.: quem seguir no Instagram ganha acesso antecipado), cada um vale 30 dias pra uma pessoa. Todo fundador tem 30 convites. Todo convite tem QR: a pessoa aponta a câmera e cai no app com o código.
- **Falha na checagem da sessão não desloga:** se a consulta de quem está logado falhar (rede, servidor ocupado, 429/5xx), o app tenta de novo (até 3 vezes) e, se ainda não souber, mantém quem já estava logado. Só 401/403 ou resposta vazia contam como deslogado (`sessionOutcome` em `authUrl.ts`). Antes, qualquer falha jogava a pessoa na tela de entrar.
- **Entrada lembrada:** quem já entrou no aparelho abre direto na tela de entrar (Google ou e-mail), mostrando como entrou da última vez. O código de convite só é pedido na primeira vez.
- **SOS:** fica no menu ☰ do mapa (não tem botão solto, pra ninguém apertar sem querer) e pra enviar é preciso **segurar** o botão vermelho. Bati, quebrou ou preciso de ajuda + recado. Todo mundo das equipes da pessoa (menos bloqueados) recebe na hora com o lugar exato, mesmo no modo fantasma, e pode tocar em "Estou indo" (quem pediu vê). Quem pediu (ou admin) encerra em "Tá tudo bem"; fecha sozinho em 12 h. Até 5 por dia. A tela lembra de ligar 192/193/190 se tiver ferido.
- **Várias paradas:** em "Para onde?" o "+ Parada" monta um roteiro (até 10); o app leva de uma em uma e segue sozinho. Botão de roteiro na navegação: + Parada, Waze (abre na próxima parada, o link do Waze só aceita um destino) e Google Maps (abre com todas). Com o Waze na frente, o celular não manda a posição pro Marcha (limite do site instalável; só o app da loja resolve).
- **Celular deitado:** o mapa gira junto e a tela se arruma (manobra à esquerda, avisos à direita).
- **Aviso de lombada/valeta:** arrastar pra cima tira do mapa (o próximo continua aparecendo).
- **Tutorial obrigatório** pra quem é novo (sem "Pular" na primeira vez). Ganhou os passos de várias paradas/Waze e SOS.
- **Números:** fundador/admin vê os números só da própria equipe (Conta > Números da minha equipe). Moderação e Números do app continuam só do Adm Master.
- **Equipe organizada:** cartão da equipe, atalhos em quadradinhos e seções que abrem e fecham; o que pede ação (pedidos pra entrar, comboios) já começa aberto. A parte do Adm Master ganhou uma aba própria.
- **Modo evento:** no encontro, o master, o fundador ou o staff abre Equipes > "Modo evento (convites)" e mostra o QR no próprio celular. Cada pessoa escaneia e ganha o próprio convite; quando ela usa, aparece "@fulano entrou" e o próximo QR sozinho (tela fica acesa). Se o convite é de um evento, quem entra já fica com presença confirmada nele. Evento em collab: ao criar, marca a "Equipe parceira" e os fundadores das duas equipes podem distribuir. Cada convite gasta 1 dos convites do fundador (30); o master não tem limite.
- **Racha/disputa entre carros na rua: não.** Foi pedido e recusado (crime de trânsito e regra do app de não premiar velocidade). Alternativas possíveis: duelo de estilo (voto no carro mais bem montado) ou desafio em evento de pista autorizado.

## Fora do escopo
- Nada que premie racha/velocidade na rua (ranking por velocidade, "puxada" entre carros). Competição só no Modo Pista, em local autorizado.

## Tech
- App: React Native (Expo), publicado **primeiro como site instalável (PWA)** em `https://marchagps.com.br` pra rodar em qualquer celular sem loja. A pessoa abre no navegador e usa "Adicionar à tela inicial". O mesmo código continua gerando o app nativo pra quando for pra Play Store/App Store.
- Limite do PWA: o navegador só manda a localização com o app **aberto na tela**. Se a pessoa bloqueia o celular ou troca de app, o carrinho dela some do mapa da equipe depois de 10 min (regra já existente). Compartilhar em segundo plano fica pro app nativo.
- Mapa: **MapLibre** (`@maplibre/maplibre-react-native`) + mapas gratuitos do **OpenFreeMap**. Mapbox descartado por custo. Dois visuais: navegação no estilo de app de trânsito (noite grafite ou dia claro, câmera inclinada, prédios planos) e **Cena ao vivo em 2D cinza-escuro** pra ver os carros. Plano B se o OpenFreeMap sair do ar: hospedar os próprios tiles (PMTiles) só da região.
- Banco: **Neon** (Postgres, região São Paulo) com a Data API.
- Fotos: **Cloudflare R2** com um Worker que confere o login (o armazenamento do Neon não existe na região de São Paulo).
- **Login: Neon Auth** (27/11/2026, saiu o Clerk): fica tudo no mesmo lugar (usuários no próprio banco), grátis até 60 mil usuários ativos por mês e **sem precisar de domínio próprio**. Entradas: Google e código no e-mail. Facebook saiu (o Neon Auth não tem; ninguém tinha entrado por ele). O app fala com o login pelo próprio endereço (`/api/auth`), senão o iPhone não mantém a pessoa logada.
- **Contas de antes da troca** entram de novo uma vez (Google ou código no mesmo e-mail) e voltam com tudo: perfil, carros, equipes, posts. O e-mail já é próprio (Resend, ver Domínio e e-mail próprios). Falta só as credenciais próprias do Google (hoje usa as do Neon, que mostram "Neon" na tela do Google).

## Segurança da comunidade
- **Bloquear:** no perfil da pessoa ou no ⋯ de um post. Vale pros dois lados: vocês param de ver posts, comentários e o carro um do outro no mapa. A pessoa não é avisada. Os avisos do Radar continuam aparecendo (são segurança de todo mundo). Lista e desbloquear em Conta > Privacidade e dados.
- **Denunciar** post, comentário, perfil ou aviso do Radar, com motivo (ofensivo, perigoso, golpe, expõe alguém, spam, não existe, outro). Quem denunciou nunca aparece. **3 pessoas diferentes** denunciando um post/comentário: ele some até o Adm Master decidir. O master recebe notificação na primeira denúncia e decide em Conta > Moderação: **manter** (volta a aparecer) ou **remover** (post/comentário apagado, aviso sai do Radar, perfil perde foto e bio); quem postou é avisado. Até 20 denúncias por dia por pessoa.
- **Termos de uso** (regras da comunidade, trânsito em primeiro lugar, 18+) e **Política de privacidade** (o que guardamos, pra quê, com quem, por quanto tempo, direitos da LGPD) abrem sem login: /termos e /privacidade. E-mail de contato: contato@marchagps.com.br.

## Cargo Staff
- Dentro de cada equipe, entre membro e admin. **Só o fundador nomeia** (Membro / Staff / Admin na lista de membros).
- Staff pode: criar eventos e comboios (e editar o que criou), aprovar ou recusar quem pede pra entrar (e recebe o aviso), fazer o check-in de presença (QR) e editar a página da equipe.
- Staff não pode: mudar cargos, tirar membros, passar a equipe, mexer no tema, contestar mídia nem apagar post dos outros.

## Comboio
- Fundador, admin ou staff começa o comboio com nome e destino; os membros verificados da equipe recebem o aviso e entram.
- Entrar no comboio = sua posição aparece **só pra quem está no comboio** (mesmo no modo fantasma), enquanto ele durar ou até você sair. Zona privada e bloqueio continuam valendo.
- Mostra quem está junto, quem chegou, quem está sem sinal e **quem ficou pra trás** (mais de 1,5 km atrás do primeiro, em linha reta até o destino) pra galera esperar. Nada de velocidade nem "quem chegou primeiro".
- Botão **Ir pro destino** abre a navegação. Quem criou (ou admin) encerra; fecha sozinho em 12 h; no máximo 3 abertos por equipe.
- XP de "rolê em comboio" ainda não conta (fica pra depois, com regra contra comboio de mentira).

## Notificações no celular
- Liga em Conta > Notificações > "Avisar neste celular". Vão os mesmos avisos do app (respeitando o que a pessoa escolheu receber), em até 1 minuto. Aviso com mais de 30 min sem ir não vai mais.
- Android (Chrome) funciona direto; iPhone só com o app instalado na tela de início (iOS 16.4+).

## Sem internet
- O app abre sem internet (casca guardada) e o mapa mostra os pedaços já vistos.
- Ao calcular a rota, o app baixa o mapa em volta dela; se o sinal cair, continua guiando pela rota guardada e só recalcula quando a internet voltar. Se o app fechar no meio, ao abrir de novo a rota continua (até 3 h).

## Convite por link
- O convite vai com link (`marchagps.com.br/c/CÓDIGO`): no WhatsApp aparece a prévia ("Fulano da Equipe X te convidou pro Marcha GPS") e o toque já abre o app com o código preenchido. Código de fundador não mostra quem mandou (o master fica discreto).

## Números do app (Adm Master)
- Conta > Números do app: pessoas (na conta, usaram na semana/hoje, no mapa agora, verificados, com carro, com notificação), cadastros dos últimos 14 dias, Radar, comunidade e as 10 equipes mais ativas em 30 dias (posts, eventos, check-ins, comboios, gente nova).

## Saúde do app
- Erro que acontece no app vai sozinho pro servidor (sem dado pessoal; token e e-mail são apagados da mensagem). Repetidos viram uma linha com contagem e quantas pessoas pegaram. Ficam 30 dias.
- De hora em hora o servidor checa banco, busca, rotas, mapa, site e login. Caiu ou voltou: o Adm Master recebe notificação. Tudo em Conta > Moderação > Saúde do app.


## Sugestões e dúvidas
- Conta > **Sugestões e dúvidas** (também no menu ☰ do mapa): a pessoa escolhe o tipo (sugestão, dúvida, problema, elogio), escreve de 5 a 1000 letras e envia. Até 5 por dia. Só o Adm Master lê; a resposta aparece na própria tela ("Minhas mensagens") e chega como notificação (sempre, mesmo com notificação desligada).
- O **Adm Master** recebe um aviso a cada mensagem e tem a **caixa** em Conta > Mensagens (bolinha com quantas esperam): Abertas / Respondidas / Arquivadas; responde, marca como vista ou arquiva.
- Entra no "baixar meus dados" e sai junto quando a conta é apagada. Só dá pra mandar logado (quem ainda não tem convite não tem canal aqui).

## Ajude o desenvolvedor (apoio por Pix)
- Conta > **Ajude o desenvolvedor** (e menu ☰): Pix de R$ 10 com QR e copia e cola (BR Code estático, `src/lib/pix.ts`, chave aleatória do dono; valor e chave são constantes ali). O app nunca vê pagamento: a pessoa paga no banco, toca em "Já fiz o Pix" (vira uma mensagem `elogio` na caixa do Adm Master) e o master confere no extrato e libera por **@** na própria tela (`master_add_supporter`).
- Vantagens **vitalícias** entregues pelo app: selo "apoiador" + moldura dourada (perfil e cartão do mapa, `public_profile().supporter`), nome no mural (a pessoa escolhe, `set_wall_visibility`) e **+5 convites** (só na primeira liberação; todo mundo começa com 5, então quem apoia chega a 10). Entregues na mão pelo dono: grupo de apoiadores (votar novidades), cores/pintura exclusivas, nome nos vídeos e eventos.
- **Regra de produto:** apoio nunca compra posição no mapa, modo fantasma, pontos do Radar, ranking de velocidade nem muda aviso de segurança (laranja). Só reconhecimento e visual.
- Tabela `supporters` (RLS: cada um só lê a própria; mural e selo só por funções). Entra em `my_data_export` e sai com a conta.
- **Convites:** toda conta nova começa com **5** convites (default da coluna; contas antigas subiram pra pelo menos 5). Quem apoia ganha **mais 5** (uma vez).
- **Sugestão de apoio no mapa** (`SupportNudge`, regras puras em `src/lib/supportNudge.ts`): nunca no começo. Só aparece depois de 3 dias de conta, tutorial feito e 6 dias diferentes de uso, 40 s depois de abrir o mapa, e nunca navegando, com cartão/menu/filtro aberto, nem pra quem já apoia. "Agora não" some por 21 dias; "Não mostrar mais" é pra sempre. Estado só no aparelho (`marcha.apoio.sugestao`).

## Domínio e e-mail próprios (03/12/2026)
- O app agora vive em **https://marchagps.com.br** (Cloudflare na frente, Vercel hospedando). O endereço antigo `marcha-gps.vercel.app` continua abrindo, mas links de convite, login e checagens usam o domínio novo.
- **Código de login por e-mail** sai de `entrar@marchagps.com.br` (Resend, domínio verificado, ligado ao Neon Auth por SMTP). Se um dia falhar, o Neon volta pro remetente padrão dele.
- **Contato:** `contato@marchagps.com.br` encaminha pro e-mail do dono (Cloudflare Email Routing). Aparece nos Termos e na Privacidade.
- Pendente do lado do dono: credenciais próprias do Google (tela do Google ainda mostra "Neon") e desligar o Clerk depois que as 3 contas antigas reconectarem.

## Auditoria de segurança e otimização (03/12/2026)
- **Banco:** todas as tabelas têm RLS; o papel anônimo não lê nenhuma tabela; funções `SECURITY DEFINER` todas com `search_path` fixo; `profiles` só deixa editar 3 colunas. Corrigido: `cars.photo_paths` aceitava qualquer texto (agora até 3 fotos, só da própria pessoa: trigger `cars_check_photos`); o anônimo não executa mais `check_invite` (só o Worker, pelo usuário importador); 13 índices novos nas chaves estrangeiras (migration 32).
- **Site:** cabeçalhos de segurança na Vercel (nosniff, sem iframe, referrer, permissões de câmera/GPS só do próprio site). Falta uma CSP (testar primeiro em modo "só relatar").
- **Clerk:** o cadastro público foi fechado nas duas instâncias (desenvolvimento e produção). Quem já tinha conta continua; ninguém novo entra por lá.
- **Domínio:** `_dmarc` criado (`p=quarantine`). Plugin "organization" do Neon Auth desligado (o app não usa). `pg_stat_statements` instalado no Neon: as consultas mais lentas hoje são só as importações de radares/lombadas (~0,3 s, de hora em hora).
- **Pendentes:** CSP do site (começar em modo "só relatar"); `visible_cars()` ainda devolve todo mundo do Brasil (filtrar por área quando crescer).

## Checklist de segurança e otimização (03/12/2026, tarde)
- **Links de notificação**: só caminho interno (`safeInternalLink`, também no `sw.js`); nunca redireciona pra site de fora. HSTS ligado na Vercel.
- **Admin**: toda função `master_*`, `create_invites_batch`, `resolve_report`, `review_crew_request`, `reply_feedback` checa `is_master`; `supporters` só tem SELECT do próprio (premium não se libera sem o master). Teste `db/tests/99p`. Login é sem senha (Google/código), então não há senha padrão; 2 etapas = o próprio login do Google/e-mail.
- **Fotos** (`workers/fotos/src/imageSafe.ts`): servidor reescreve JPEG/PNG/WebP só com o que desenha a imagem (tira EXIF/GPS, comentários, o que vem depois do fim da imagem = "programa disfarçado"/zip), recusa lado > 6000 px ou > 24 MP e WebP animado; teto do corpo 3 MB. SVG, PDF e zip nem são aceitos (só jpg/png/webp). App reduz em degraus até caber em 300 KB (`SHRINK_STEPS`). Saída segue JPEG (Safari não gera WebP no canvas).
- **Login**: `/auth` no `marcha-gps-api` tem limite por IP (x-forwarded-for, porque pela Vercel o cf-connecting-ip é igual pra todo mundo) e por e-mail: 3 códigos/10 min por e-mail, 10/10 min por IP; 15 erros por IP ou 8 por e-mail bloqueiam 15 min (`FailureGate`). Limites são em memória por isolate (fracos entre servidores).
- **Spam no banco** (migration 33): `enforce_rate` (posts 20/h 80/dia, comentários 60/h, curtidas 200/h, pedidos de equipe 3/h, pedidos pra entrar 10/h, RSVP 60/h) e `enforce_total` (zonas 20, mods 500, gastos 3000, dyno 200). Textos já tinham limite de tamanho nos checks.
- **Listagens**: `crew_leaderboard` com teto de 200 (migration 34).
- **Alertas** (migration 35): `check_anomalies()` chamada de hora em hora pelo Worker avisa o master (push junto) de pico de contas, denúncias, convites, erros, mensagens; repete só depois de 6 h. Lentidão: serviço nosso > 1 s e de terceiros > 3 s vira "lento" em `record_health` (confirma com segunda medida). Sentry NÃO conectado: precisa de conta/DSN; `/erro` + painel Saúde cobrem o essencial.
- **pg_stat_statements** foi movida pro schema `monitoramento` (fora da Data API; no `public` o PUBLIC podia chamá-la). Consulta: `select * from monitoramento.pg_stat_statements`.
- **Carga (k6, sandbox Vercel)**: 100 usuários virtuais no site: 0 erro, mediana 2,4 ms; sob carga de um IP só a Vercel mostra o "Security Checkpoint" (403 de desafio), então a capacidade do site não se mede de um IP. Workers com 1000 usuários virtuais: 19,6 mil requisições a ~450/s, 100% 200, p95 ~125 ms (push) e ~310 ms (página de convite, incluindo ida e volta dos EUA). Cache de 30 s na prévia do convite.
- **Dependências** (`npm audit`, sem lockfile no repo): 0 críticas; app 6 altas + 6 moderadas e wrangler 3 altas, todas de ferramentas de build/deploy (CLI do Expo, postcss, tar, minimatch). Corrigir pede Expo 54 → 58: deixado pra depois do lançamento.
- Botões: auditoria achou 1 só-ícone sem rótulo (avatar do comentário); corrigido.
- Vídeo do acesso antecipado: versão WebM gerada (4,9 MB); MP4 fica pra WhatsApp/Instagram.
- **Oficina: mover o carro.** Botão "Mexer no carro" abre a edição já com o carro escolhido; setas diagonais (`movedBy` em `garageBoard.ts`) andam uma casa, ou toca numa casa vazia. Mesmas regras de encaixe do banco.
- **Oficina: mecânico e carro de partida.** Boneco (`Mechanic` em `GarageBoard.tsx`, lógica pura em `src/lib/garageWorker.ts`) anda pelas casas livres (BFS) e faz uma ação em cada peça (polir o carro, ferramenta, pneu...); só enfeite, não grava nada, some na edição, respeita "reduzir movimento". Aparece também na garagem pública. Garagem vazia + pessoa com carro: `starterItems()` deixa o carro ativo no elevador com a oficina montada, uma vez só. Com mais de um carro (até 5) os outros ficam no chão ao lado, em posições fixas (`STARTER_SLOTS`), todos cabem e o teste confere 1 a 5 carros (`marcha.garagem.inicial` no aparelho).
- **Oficina: elevador e carro 2x2.** Carro e elevador ocupam 2x2 casas (migration 36 refaz `save_garage()`); `rot` só diz pra onde a frente aponta / sentido dos trilhos. Carro desenhado maior (`CAR_SCALE` = 1/18 casa por unidade do desenho; carros grandes passam um pouco das 2 casas). Elevador de 4 postes, parte da frente desenhada depois do carro.
- **Oficina: acabamento.** Paredes com degradê e juntas de painel, piso com brilho, faixa amarela em volta do elevador, sombra de contato nas peças, bordas de luz nas caixas, brilho neon em degradê radial, carro com degradê na lataria, lateral escurecendo pra baixo e feixe de farol/lanterna no chão. Tudo em SVG (vale na web e no app).
- **Oficina: carro 3D de verdade (navegador).** `useGarageCarImage` (`garageCar3d.web.ts`) pede ao estúdio do `car3d.ts` uma imagem do carro (modelo Kenney CC0 quando já baixou) com câmera isométrica de 30° (`ISO_ELEV_DEG`, `ISO_REL` 135°/225° pra frente no +x/+y); `GarageCarImage.web.tsx` cola como `<image>` no SVG no ponto do chão (`METERS_PER_CELL` = 2,3 m por casa, `PX_PER_METER`). Sem WebGL (ou no app nativo) cai no desenho em SVG de antes. Mecânico desenhado a 78% pra ficar na escala do carro. O navegador de nuvem não tem WebGL, então a conferência visual é no celular.
- **Minijogos (arrancada e drift virtuais).** Telas `app/jogos.tsx` (menu + rankings), `jogo-arrancada.tsx`, `jogo-drift.tsx`; entrada na Garagem (aba Oficina) e em Conta. Lógica pura em `src/lib/dragRace.ts` e `driftPhysics.ts` (testadas em `__tests__/minijogos.test.ts`). **Os jogos usam o carro da própria pessoa**: aparência da garagem e potência (cv) da ficha (`car_sheets.power_hp`, que continua só do dono; sem cv a tela pergunta e grava na ficha, ou joga com 150 cv). A potência só muda a simulação (limitada a 40–1000 cv; 400 cv é a referência; pneu limita a aceleração) e **não vai pro ranking nem pro banco**; o que decide é habilidade (reação, troca de marcha na faixa verde; ângulo e sequência no drift), e nada vem do GPS nem da velocidade real (regra: nada que premie velocidade na rua; tempo real de pista continua só em evento do tipo `pista`). Como o cv é declarado pela pessoa, o ranking mistura carros e não dá pra conferir; é diversão entre amigos (se virar problema: ranking por classe de potência). Banco (migrations 37 e 38): `game_best` (só o melhor de cada pessoa por jogo; leitura só do dono), `game_runs` (registro curto só pra limitar volume, 2 dias), `submit_game_score(jogo, valor)` (recusa valor fora da faixa possível: arrancada 8–60 s, drift 0–200 mil; 120/h e 600/dia) e `game_leaderboard(jogo, 'equipe'|'geral')` (equipe = quem divide equipe verificada comigo; sem bloqueados nos dois sentidos; até 30). Entra em `my_data_export` e na política de privacidade. O rival da arrancada é a **sua puxada anterior** (fantasma ao lado, tempo guardado só no aparelho em `src/lib/lastRun.ts`; na primeira vez usa o seu melhor do ranking). Ranking de equipes (migration 39): `game_crew_leaderboard(jogo)` = melhor marca entre membros verificados de cada equipe ativa (sem bloqueados), aba "Equipes" no `GameBoard`. Troca de marcha realista (`dragRace.ts`): `shiftQuality` por rotação (perfeita/boa/cedo/muito cedo/tarde) com tempo de embreagem 0,07–0,24 s, giro que cai até casar com a próxima marcha, ponteiro tremendo no corte e aviso na tela. Potência no jogo: vem da ficha, mas a pessoa pode **ajustar só pro jogo** (−50/−10/+10/+50, 40–1000 cv; `useGameCar.setHpOverride`, guardado no aparelho por carro, não grava na ficha) e tem efeito na arrancada e no drift; como já era autodeclarada, o ranking continua sendo diversão entre amigos (saída futura: ranking por classe de potência). Desenhos de pista (migration 40): cada desenho tem o **próprio ranking**; a chave do jogo é `jogo` (padrão) ou `jogo:desenho` (`src/lib/gameLayouts.ts`; `game_valid()` no banco tem a mesma lista). Arrancada: ¼ de milha (padrão), ⅛ (`oitava`, 201 m) e ½ milha (`meia`, 804 m), com piso/teto de tempo por distância; Drift: Arena (padrão), `oito`, `slalom`, `rosca`, `trevo` (cones em `DRIFT_LAYOUTS`). Desenho novo = incluir nas duas listas + migration. Cores (`gameTracks.ts`, `TrackPicker`, escolha só no aparelho por `useTrack`): Autódromo, Rua neon, Deserto, Aeroporto e Chuva; **só visual**, a física e o ranking são os mesmos em todas (por isso o tempo/pontos valem igual). Hub `jogos.tsx` com cards ilustrados (`GameArt.tsx`) e "Seu melhor" (`game_best`). Ponto de volta antes dos jogos: commit 596085b (tag `pre-minijogos` só local; o deploy fica na Vercel).

- **Entrada direta (migration 41, 04/12/2026).** Quem tem conta entra em qualquer equipe ativa na hora (`request_join_crew`/`join_crew`) e já é membro **verificado**: sem pedido pra aprovar, sem "2 membros confirmam que conhecem", sem foto nem check-in. `crew_join_requests` fica só de registro (status `approved`); a staff recebe aviso "@fulano entrou". Quem estava pendente virou verificado. `vouch_member`/`admin_checkin` continuam no banco mas não são mais exigidos (check-in segue contando como presença nos números). Privacidade: quem entra numa equipe passa a poder ver quem dela escolheu aparecer e receber SOS/comboio; o que protege é a escolha de cada um (Fantasma / uma equipe / todas, zonas privadas, bloqueio). Não existe "seguir pessoas" no app.
- **Visibilidade padrão = Cena ao vivo (migrations 42 e 43).** Todo mundo aparece assim que entra, contas novas e as que já existiam (pedido do dono em 04/12/2026). Cada um muda quando quiser em Conta > visibilidade (aviso na aba Equipes). Posição aproximada pra quem não é da equipe, zonas privadas e bloqueio continuam valendo.
- **Código único de campanha (migration 43).** O Adm Master cria UM código que várias pessoas usam (`create_shared_invite(max, dias, nome)`, até 1000; fecha sozinho no limite). `invite_uses` guarda quem usou e quando; `master_invites()` lista tudo com os usados marcados (Equipes > Adm). Convite individual segue valendo 1 pessoa (`max_uses = 1`).
