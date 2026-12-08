import assert from 'node:assert/strict';
import { test } from 'node:test';

test('host can see and cancel a queued match on an idle court while fun games are paused', async t => {
  const control = { addEventListener() {}, setAttribute() {} };
  const root = { querySelector: selector => ['#theme-toggle', '.skip', '#logout'].includes(selector) ? control : null,
    querySelectorAll: () => [] };
  const globals = {
    document: { querySelector: selector => selector === '#app' ? root : null,
      documentElement: { dataset: {} }, getElementById: () => null },
    location: { hash: '#sesi' },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {}, setInterval() {},
    fetch: async () => ({ ok: true, json: async () => ({
      players: [], signup: { date: '2026-12-08', playerIds: [] },
      sessions: [{ id: 's', date: '2026-12-08', activeCourts: [1, 2, 3], tournamentCourts: [3],
        registered: [], attendance: {}, regularPaused: true, matches: [
          { id: 'queued', court: 2, status: 'queued', teams: [[{ id: 'p', display: 'Queued player' }], []],
            replacementRequests: ['p'], confirmedReplacements: [] },
        ] }],
    }) }),
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  const { host } = await import('../public/host.js');
  await host();
  assert.match(root.innerHTML, /<h3>Lapangan 2<\/h3>/);
  assert.match(root.innerHTML, /Antrean 1.*Dijeda.*Queued player.*cancelMatch.*Batalkan/);
  assert.doesNotMatch(root.innerHTML, /startMatch|data-edit-queue|data-move-queue|confirmReplacement|dismissReplacement|Susun laga/);

  await t.test('pairing refresh keeps eligible picks and requires a replacement for an ineligible pick', async () => {
    const { tournamentPage } = await import('../public/tournament.js');
    const tournament = { id: 't', format: 'single', status: 'running', courts: [2],
      teams: [{ id: 1, name: 'Tim A', players: ['a', 'b', 'c', 'd'] }, { id: 2, name: 'Tim B', players: ['e', 'f', 'g', 'h'] }],
      names: Object.fromEntries(Array.from('abcdefgh', id => [id, id.toUpperCase()])),
      matches: [{ id: 1, stage: 'Final', sides: [1, 2], sources: [{ team: 1 }, { team: 2 }], legs: [], status: 'ready', matchRevision: '2:' }],
    };
    const session = { id: 's', date: '2026-12-08', activeCourts: [1, 2], attendance: {}, matches: [], pastTournaments: [], tournament };
    const draft = { action: 'tournamentPairs', tournamentId: 't', matchId: 1, pairs: [['d', 'old'], ['g', 'f']] };
    const html = tournamentPage([session], [], true, draft);
    const selections = [...html.matchAll(/<select[^>]*name="pair[01]"[^>]*>(.*?)<\/select>/g)];
    assert.equal(selections.length, 4);
    assert.ok(selections.every(([select]) => select.includes(' required>')));
    assert.deepEqual(selections.map(([, options]) => /<option value="([^"]+)"[^>]* selected>/.exec(options)?.[1]), ['d', undefined, 'g', 'f']);
    assert.match(selections[1][1], /^<option value="">Pilih pemain<\/option>/);
    draft.pairs[0][1] = 'd';
    const repeated = [...tournamentPage([session], [], true, draft).matchAll(/<select[^>]*name="pair0"[^>]*>(.*?)<\/select>/g)];
    assert.doesNotMatch(repeated[1][1], / selected>/);
  });
});
