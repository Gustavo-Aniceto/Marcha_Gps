// Telas de jogo (segurar botão por muito tempo): no iPhone/Safari o toque longo abre a lupa e o menu "Copiar".
// Enquanto a tela está aberta, desliga seleção de texto, menu de contexto e callout em tudo, menos em campos de digitar.
import { useEffect } from 'react';

export function useNoSelect() {
  useEffect(() => {
    const style = document.createElement('style');
    style.setAttribute('data-no-select', '1');
    style.textContent = `
      html, body, #root, #root * { -webkit-touch-callout: none !important; -webkit-user-select: none !important; user-select: none !important; -webkit-tap-highlight-color: transparent; }
      input, textarea { -webkit-user-select: text !important; user-select: text !important; }
      #root [role="button"], #root svg { touch-action: manipulation; }
    `;
    document.head.appendChild(style);
    const stop = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA)$/.test(t.tagName)) return;
      e.preventDefault();
    };
    document.addEventListener('contextmenu', stop);
    document.addEventListener('selectstart', stop);
    return () => {
      style.remove();
      document.removeEventListener('contextmenu', stop);
      document.removeEventListener('selectstart', stop);
    };
  }, []);
}
