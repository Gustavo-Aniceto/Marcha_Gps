import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appUrl, embedHeight, embedUrl, linkProblem, parseSpotify } from '../spotify.ts';

const ID = '37i9dQZF1DXcBWIGoYBM5M';

test('lê link normal, com idioma e com parâmetros', () => {
  assert.deepEqual(parseSpotify(`https://open.spotify.com/playlist/${ID}?si=abc`), { type: 'playlist', id: ID });
  assert.deepEqual(parseSpotify(`  https://open.spotify.com/intl-pt/track/${ID}  `), { type: 'track', id: ID });
  assert.deepEqual(parseSpotify(`spotify:album:${ID}`), { type: 'album', id: ID });
});

test('recusa o que não é Spotify', () => {
  assert.equal(parseSpotify('https://youtube.com/watch?v=1'), null);
  assert.equal(parseSpotify('https://open.spotify.com/user/fulano'), null);
  assert.equal(parseSpotify('https://evil.com/?https://open.spotify.com/track/' + ID), null);
});

test('embed e app', () => {
  const r = parseSpotify(`https://open.spotify.com/track/${ID}`)!;
  assert.ok(embedUrl(r).startsWith(`https://open.spotify.com/embed/track/${ID}`));
  assert.equal(appUrl(r), `spotify:track:${ID}`);
  assert.equal(embedHeight(r), 152);
  assert.equal(embedHeight({ type: 'playlist', id: ID }), 352);
});

test('mensagens de problema', () => {
  assert.match(linkProblem('')!, /Cole/);
  assert.match(linkProblem('https://spotify.link/abc')!, /curto/);
  assert.match(linkProblem('oi')!, /reconheci/);
  assert.equal(linkProblem(`https://open.spotify.com/track/${ID}`), null);
});
