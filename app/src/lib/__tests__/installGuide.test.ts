import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installGuide, installKind } from '../installGuide.ts';

const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0 Mobile/15E148 Safari/604.1';
const IPHONE_INSTA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0';
const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const ANDROID_SAMSUNG = 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/24.0 Chrome/117.0.0.0 Mobile Safari/537.36';
const ANDROID_WEBVIEW = 'Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.0.0 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

test('instalar: reconhece o aparelho e o navegador', () => {
  assert.equal(installKind({ ua: IPHONE_SAFARI, standalone: false }), 'ios-safari');
  assert.equal(installKind({ ua: IPHONE_CHROME, standalone: false }), 'ios-outro');
  assert.equal(installKind({ ua: IPHONE_INSTA, standalone: false }), 'ios-outro');
  // iPad no modo "site de computador" se apresenta como Mac, mas tem toque
  assert.equal(installKind({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15', standalone: false, touchMac: true }), 'ios-safari');
  assert.equal(installKind({ ua: ANDROID_CHROME, standalone: false }), 'android-chrome');
  assert.equal(installKind({ ua: ANDROID_SAMSUNG, standalone: false }), 'android-outro');
  assert.equal(installKind({ ua: ANDROID_WEBVIEW, standalone: false }), 'android-outro');
  assert.equal(installKind({ ua: DESKTOP, standalone: false }), 'desktop');
});

test('instalar: já instalado ou computador não mostra guia', () => {
  assert.equal(installKind({ ua: IPHONE_SAFARI, standalone: true }), 'installed');
  assert.equal(installGuide('installed'), null);
  assert.equal(installGuide('desktop'), null);
});

test('instalar: todo guia tem passos curtos e avisa pra entrar de novo', () => {
  for (const k of ['ios-safari', 'ios-outro', 'android-chrome', 'android-outro'] as const) {
    for (const prompt of [false, true]) {
      const g = installGuide(k, prompt)!;
      assert.ok(g.steps.length >= 2 && g.steps.length <= 3, k);
      for (const s of g.steps) assert.ok(s.length <= 120, `${k}: ${s}`);
      assert.ok(g.steps[g.steps.length - 1].includes('entre de novo'), k);
      assert.ok(g.title.length <= 32, k);
    }
  }
  assert.ok(installGuide('android-chrome', true)!.steps[0].includes('Instalar agora'));
  assert.ok(installGuide('android-chrome', false)!.steps[0].includes('⋮'));
});
