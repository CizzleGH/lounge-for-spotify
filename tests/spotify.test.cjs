const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../src/tv.js'), 'utf8');
const api = { URL, document: { readyState: 'loading', addEventListener() {} } };
vm.runInNewContext(source, api);

test('Spotify shelves recognize relative and localized content links', () => {
  for (const kind of ['album', 'artist', 'track', 'episode', 'show', 'playlist', 'audiobook']) {
    assert.equal(api.itemType('/' + kind + '/123?share=true'), kind);
    assert.equal(api.itemType('https://open.spotify.com/intl-fr/' + kind + '/123'), kind);
  }
});

test('outside URLs and account routes are excluded from media shelves', () => {
  for (const link of [
    '/login',
    'javascript:void(0)',
    'https://open.spotify.com.example.com/track/1',
    '//example.com/artist/2',
    '/track/',
  ]) {
    assert.equal(api.itemType(link), '');
  }
});

test('controller arrows respect distance and direction between rows', () => {
  const tile = (left, top) => ({
    getBoundingClientRect: () => ({ left, top, width: 160, height: 190 }),
  });
  const start = tile(100, 100),
    right = tile(280, 100),
    down = tile(100, 300),
    corner = tile(280, 300);
  const list = [start, corner, right, down];
  assert.equal(api.neighbor(start, list, 'right'), right);
  assert.equal(api.neighbor(start, list, 'down'), down);
  assert.equal(api.neighbor(corner, list, 'left'), down);
  assert.equal(api.neighbor(corner, list, 'up'), right);
  assert.equal(api.neighbor(start, list, 'left'), undefined);
});
