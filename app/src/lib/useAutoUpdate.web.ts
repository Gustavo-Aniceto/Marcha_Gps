// Site instalável: confere se saiu versão nova e recarrega sozinho quando é seguro, sem a pessoa perder onde estava.
import { useEffect } from 'react';
import { APP_VERSION } from './reportErrors';
import { canTry, isNewer, parseVersion, safeToReload } from './updateLogic.ts';

const TRY_KEY = 'marcha.atualizacao';
const CHECK_EVERY = 90_000;

function read<T>(k: string): T | null { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) as T : null; } catch { return null; } }

function banner(text: string) {
  try {
    const d = document.createElement('div');
    d.textContent = text;
    d.setAttribute('role', 'status');
    d.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:99999;background:#14171A;color:#C6FF3D;'
      + 'border:1px solid #C6FF3D;border-radius:999px;padding:10px 16px;font:600 14px system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.5)';
    document.body.appendChild(d);
  } catch { /* sem tela: segue */ }
}

export function useAutoUpdate(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || APP_VERSION === 'dev') return;
    let latest: string | null = null;
    let lastTouch = Date.now();
    let reloading = false;
    const touch = () => { lastTouch = Date.now(); };
    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));

    async function check() {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const v = parseVersion(await res.json());
        if (isNewer(APP_VERSION, v)) { latest = v; tryApply(); }
      } catch { /* sem internet: tenta depois */ }
    }

    function moment() {
      const a = document.activeElement as HTMLElement | null;
      const typing = !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable);
      return {
        hidden: document.hidden, idleMs: Date.now() - lastTouch, typing,
        game: /^\/jogo-/.test(location.pathname),
        navigating: !!localStorage.getItem('marcha.navegacao.ativa'),
      };
    }

    function tryApply() {
      if (reloading || !latest || !navigator.onLine) return;
      if (!canTry(read(TRY_KEY), latest, Date.now())) return;
      const m = moment();
      if (!safeToReload(m)) return;
      reloading = true;
      try { localStorage.setItem(TRY_KEY, JSON.stringify({ v: latest, at: Date.now() })); } catch { /* segue */ }
      // mesma URL: a tela volta como estava; a rota em andamento já fica guardada no aparelho
      if (m.hidden) location.reload();
      else { banner('Atualizando o Marcha GPS…'); setTimeout(() => location.reload(), 1200); }
    }

    const onVis = () => { if (document.hidden) tryApply(); else check(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', check);
    const t1 = setInterval(check, CHECK_EVERY);
    const t2 = setInterval(tryApply, 5000);
    const first = setTimeout(check, 8000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch));
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', check);
      clearInterval(t1); clearInterval(t2); clearTimeout(first);
    };
  }, [enabled]);
}
