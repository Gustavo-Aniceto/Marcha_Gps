// Guia "instalar no celular" (o Marcha GPS roda como site instalável). Puro: recebe o que o navegador diz
// e devolve os passos certos pro aparelho. Quem está no computador ou já instalou não vê nada.

export type InstallKind = 'installed' | 'ios-safari' | 'ios-outro' | 'android-chrome' | 'android-outro' | 'desktop';

export interface InstallEnv { ua: string; standalone: boolean; touchMac?: boolean }

export interface InstallGuide {
  kind: Exclude<InstallKind, 'installed' | 'desktop'>;
  title: string;
  text: string;
  steps: string[];
}

// navegadores dentro de outros apps (Instagram, Facebook, WhatsApp...) não instalam
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|Line\/|MicroMessenger|TikTok|Snapchat|GSA\/|Twitter|LinkedInApp|; wv\)/i;

export function installKind(env: InstallEnv): InstallKind {
  if (env.standalone) return 'installed';
  const ua = env.ua || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || !!env.touchMac;
  if (ios) {
    const safari = /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(ua) && !IN_APP.test(ua);
    return safari ? 'ios-safari' : 'ios-outro';
  }
  if (/Android/.test(ua)) {
    const chrome = /Chrome\//.test(ua) && !/SamsungBrowser|OPR\/|EdgA|Firefox|UCBrowser/.test(ua) && !IN_APP.test(ua);
    return chrome ? 'android-chrome' : 'android-outro';
  }
  return 'desktop';
}

const WHY = 'Instalado, o app abre em tela cheia, recebe aviso no celular e o mapa carrega mais rápido.';
const REENTER = 'Abra o Marcha GPS pelo ícone novo e entre de novo com o mesmo Google ou e-mail.';

/** Passos pro aparelho; null = não precisa mostrar (computador ou já instalado). `canPrompt`: o Chrome deixou instalar com um toque. */
export function installGuide(kind: InstallKind, canPrompt = false): InstallGuide | null {
  switch (kind) {
    case 'ios-safari':
      return {
        kind, title: 'Instale no iPhone', text: WHY,
        steps: [
          'Toque no botão Compartilhar (o quadrado com a seta pra cima), embaixo na tela.',
          'Role e toque em “Adicionar à Tela de Início”, depois em “Adicionar”.',
          REENTER,
        ],
      };
    case 'ios-outro':
      return {
        kind, title: 'Abra no Safari pra instalar', text: WHY,
        steps: [
          'Este navegador não instala. Copie o endereço marchagps.com.br e abra no Safari.',
          'No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.',
          REENTER,
        ],
      };
    case 'android-chrome':
      return {
        kind, title: 'Instale no Android', text: WHY,
        steps: canPrompt
          ? ['Toque no botão “Instalar agora” aqui embaixo e confirme.', REENTER]
          : [
            'Toque nos três pontinhos ⋮, no canto de cima do Chrome.',
            'Toque em “Instalar app” (ou “Adicionar à tela inicial”) e confirme.',
            REENTER,
          ],
      };
    case 'android-outro':
      return {
        kind, title: 'Abra no Chrome pra instalar', text: WHY,
        steps: [
          'Este navegador não instala. Copie o endereço marchagps.com.br e abra no Chrome.',
          'No Chrome, toque em ⋮ e depois em “Instalar app”.',
          REENTER,
        ],
      };
    default:
      return null;
  }
}
