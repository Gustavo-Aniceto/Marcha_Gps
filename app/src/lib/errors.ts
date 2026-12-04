// Códigos de erro que as funções do banco levantam -> mensagem pro usuário.

const MESSAGES: Record<string, string> = {
  not_authenticated: 'Entre na sua conta de novo.',
  'JWT expired': 'Sua sessão venceu. Entre de novo.',
  'jwt expired': 'Sua sessão venceu. Entre de novo.',
  no_profile: 'Você ainda não entrou com um convite.',
  forbidden: 'Você não tem permissão pra isso.',
  invite_not_found: 'Código de convite não encontrado.',
  invite_used: 'Esse convite já foi usado.',
  invite_expired: 'Esse convite venceu. Peça outro.',
  own_invite: 'Você não pode usar o próprio convite.',
  already_registered: 'Você já tem conta.',
  already_member: 'Você já está nessa equipe.',
  username_required: 'Escolha um nome de usuário.',
  no_invites_left: 'Seus convites acabaram.',
  invite_rate: 'Muitos convites hoje (limite de 200 por dia). Tente amanhã.',
  invalid_count: 'Escolha de 1 a 100 convites.',
  invalid_days: 'Validade de 1 a 90 dias.',
  sos_sem_equipe: 'Você ainda não está numa equipe: não tem quem avisar. Ligue 193 (bombeiros) ou 190 se for emergência.',
  sos_limite: 'Você já pediu ajuda 5 vezes hoje. Em emergência ligue 193 ou 190.',
  sos_sem_posicao: 'Não achei sua localização. Ligue o GPS e tente de novo.',
  sos_fechado: 'Esse pedido de ajuda já foi encerrado.',
  crew_not_active: 'Essa equipe está suspensa.',
  cannot_vouch_self: 'Você não pode confirmar você mesmo.',
  member_not_found: 'Membro não encontrado.',
  outside_area: 'Esse lugar está fora do mapa do Marcha GPS.',
  cidade_invalida: 'Escreve o nome da cidade da equipe (ex.: Campinas).',
  invalid_speed: 'Escolha a velocidade da placa (de 10 em 10 km/h).',
  invalid_poll: 'A enquete precisa de uma pergunta e de 2 a 4 opções (até 60 letras cada).',
  invalid_body: 'A mensagem precisa ter de 5 a 1000 letras.',
  invalid_kind: 'Escolha o tipo da mensagem.',
  limite_diario: 'Você já mandou 5 mensagens hoje. Amanhã você manda mais.',
  rate_limited: 'Muitos avisos seguidos. Espera um pouco.',
  cannot_vote_own_report: 'Esse aviso é seu: espera a galera confirmar.',
  report_not_active: 'Esse aviso não está mais ativo.',
  not_crew_member: 'Só membro verificado da equipe faz a mídia.',
  outside_event_time: 'Fora do horário do evento.',
  outside_event_area: 'Você precisa estar no local do evento.',
  already_submitted: 'Você já fez a mídia desse evento.',
  invalid_photo: 'Foto inválida. Tira de novo pelo app.',
  too_many_cars: 'Cabem até 5 carros na garagem. Tira um pra colocar outro.',
  car_not_found: 'Esse carro não está na sua garagem.',
  invalid_visibility: 'Escolha quem pode ver seu carro de novo.',
  upload_failed: 'Não deu pra enviar a foto. Confere a internet e tenta de novo.',
  photo_too_big: 'Foto muito grande (máximo 8 MB).',
  recently_rejected: 'Seu pedido foi recusado há pouco. Dá pra pedir de novo depois de 7 dias.',
  limite_de_itens: 'Você chegou no limite de 100 lugares salvos. Apague algum pra salvar outro.',
  already_reviewed: 'Esse pedido já foi respondido.',
  request_not_found: 'Pedido não encontrado.',
  bio_too_long: 'A bio ficou longa demais (perfil: até 300 letras; equipe: até 600).',
  name_too_long: 'O nome cabe até 40 letras.',
  confirm_mismatch: 'Digite o seu nome de usuário certinho pra confirmar.',
  founder_with_members: 'Você é fundador de uma equipe com membros. Passe a equipe pra alguém (ou tire os membros) antes de apagar a conta.',
  event_not_found: 'Evento não encontrado (ou só pra membros da equipe).',
  invalid_instagram: 'Instagram inválido: só o @, sem espaço (ex.: @minhaequipe).',
  message_too_long: 'A mensagem cabe até 300 letras.',
  crew_not_found: 'Equipe não encontrada.',
  contest_window_closed: 'Passou o prazo de 24 h pra contestar.',
  user_not_found: 'Não achei essa pessoa.',
  cannot_block_self: 'Você não pode bloquear você mesmo.',
  own_content: 'Isso é seu: dá pra apagar em vez de denunciar.',
  invalid_reason: 'Escolha o motivo da denúncia.',
  invalid_action: 'Ação inválida.',
  garage_full: 'A garagem está cheia (40 peças). Tira uma pra colocar outra.',
  garage_overlap: 'Tem peça fora do tabuleiro ou uma em cima da outra. Arruma e salva de novo.',
  invalid_garage: 'Não consegui salvar a garagem. Confere se o carro ainda está na sua lista e tenta de novo.',
  // genérico: fica por último (os "algo_not_found" acima ganham antes)
  not_found: 'Não achei isso. Pode ter sido apagado.',
};

// regra do banco (check) que barrou o dado -> o que a pessoa precisa arrumar
const CHECKS: Record<string, string> = {
  profiles_username_check: 'Nome de usuário: 3 a 24 letras minúsculas, números, ponto ou _.',
  cars_year_check: 'Ano do carro inválido: use 4 números (ex.: 2009).',
  cars_color_check: 'Cor inválida. Escolhe uma das cores.',
  cars_ride_height_cm_check: 'Altura inválida.',
  cars_rim_check: 'Aro inválido (13 a 22).',
  cars_camber_deg_check: 'Cambagem inválida.',
  cars_one_active_per_owner: 'Você já tem um carro ativo. Abre a garagem de novo e salva.',
  car_expenses_amount_cents_check: 'Valor inválido: coloque um valor maior que zero.',
  car_mods_title_check: 'O nome da modificação precisa ter de 2 a 80 letras.',
  car_sheets_km_check: 'Km inválido.',
  car_sheets_power_hp_check: 'Potência inválida (de 10 a 3000 cv).',
  car_dyno_power_hp_check: 'Potência inválida (de 10 a 3000 cv).',
  posts_carro_tem_foto: 'Foto do carro precisa de foto.',
};

export function friendlyError(err: unknown): string {
  const o = err && typeof err === 'object' ? (err as { message?: unknown; code?: unknown; details?: unknown }) : null;
  const raw = typeof err === 'string' ? err : o && 'message' in o ? String(o.message) : '';
  const all = `${raw} ${o?.details ? String(o.details) : ''}`;
  const code = Object.keys(MESSAGES).find((c) => raw === c || raw.includes(c));
  if (code) return MESSAGES[code];
  const check = Object.keys(CHECKS).find((c) => all.includes(c));
  if (check) return CHECKS[check];
  if (raw.includes('duplicate key') && raw.includes('username')) return 'Esse nome de usuário já existe.';
  if (raw.includes('row-level security') || o?.code === '42501') return 'O banco não deixou salvar isso com a sua conta. Sai e entra de novo; se continuar, me manda print.';
  if (/Failed to fetch|Network request failed|NetworkError|Load failed/i.test(raw)) return 'Sem conexão com o servidor. Confere a internet e tenta de novo.';
  // erro desconhecido: mostra o código pra dar pra descobrir o que foi
  const tech = [o?.code ? String(o.code) : null, raw ? raw.slice(0, 120) : null].filter(Boolean).join(': ');
  return tech ? `Deu ruim. Tenta de novo. (${tech})` : 'Deu ruim. Tenta de novo.';
}
