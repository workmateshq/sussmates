const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../public/js/engine.js');
const Cases = require('../public/js/cases.js');

const { GameRoom, scoreCase, standingsOf, moleCount, DOSSIER_MS, COUNTDOWN_MS, HOLD_MS, ALL_ACCUSED_MS, REVEAL_MS, INTRO_MS, MAX_PLAYERS, FRAME_MS, CATCH_POINTS, UNANIMOUS_BONUS, ESCAPE_POINTS, FRAME_POINTS } = E;

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRoom({ introMs = 0, maxPlayers, seed = 7 } = {}) {
  const sent = [];
  let tickFn = null;
  let clock = 1000;
  const room = new GameRoom('TEST', {
    broadcast: (ev, data) => sent.push({ to: '*', ev, data }),
    send: (to, ev, data) => sent.push({ to, ev, data }),
    setInterval: (fn) => { tickFn = fn; return 1; },
    clearInterval: () => { tickFn = null; },
    random: seeded(seed),
    now: () => clock,
    introMs,
    maxPlayers,
  });
  const advance = (ms) => { clock += ms; if (tickFn) tickFn(); };
  const last = (ev) => [...sent].reverse().find((m) => m.ev === ev);
  return { room, sent, last, advance, now: () => clock };
}
function startedGame(players = 4, options = {}, roomOptions = {}) {
  const ctx = makeRoom(roomOptions);
  for (let i = 1; i <= players; i++) ctx.room.join(`p${i}`, `P${i}`);
  assert.ok(ctx.room.start('p1', options));
  return ctx;
}
const toEnd = (ctx) => ctx.advance(ctx.room.phaseEndsAt - ctx.now());
const ids = (n) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const dossierOf = (ctx, id) => [...ctx.sent].reverse().find((m) => m.ev === 'dossier' && m.to === id).data;
const IMG = 'data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=';


test('the case deck: 3 packs x 6 actions, every case has a real prompt and a different decoy', () => {
  assert.equal(Cases.PACKS.length, 3);
  assert.deepEqual(Cases.ACTION_IDS, ['raise_hand', 'count_fingers', 'thumbs_vote', 'cover_left_eye', 'cover_left_ear', 'cover_mouth']);
  const all = Cases.listCases();
  assert.ok(all.length >= 100, `${all.length} cases`);
  const seen = new Set();
  all.forEach((ref) => {
    const c = Cases.caseAt(ref);
    assert.ok(c.prompt && c.decoy && c.prompt !== c.decoy, JSON.stringify(ref));
    assert.ok(!seen.has(c.prompt.toLowerCase()), `duplicate: ${c.prompt}`);
    seen.add(c.prompt.toLowerCase());
  });
  assert.equal(Cases.fullText('raise_hand', "you've ever sung in the car"), "Raise your hand if you've ever sung in the car.");
});

test('Moles: one for up to 6 players, two from 7', () => {
  assert.deepEqual([3, 4, 6, 7, 8].map(moleCount), [1, 1, 1, 2, 2]);
});

test('up to 8 get a seat, the rest watch', () => {
  assert.equal(MAX_PLAYERS, 8);
  const ctx = makeRoom();
  for (let i = 1; i <= 10; i++) ctx.room.join(`p${i}`, `P${i}`);
  assert.equal(ctx.room.players.length, 8);
  assert.equal(ctx.room.crowd.length, 2);
  assert.ok(ctx.room.start('p1'));
  assert.equal(ctx.room.practice, false);
});

test('solo practice: no Mole, a short hold the host can end, no points', () => {
  const ctx = makeRoom();
  ctx.room.join('p1', 'A');
  assert.ok(ctx.room.start('p1', { intro: false }));
  assert.equal(ctx.room.practice, true);
  assert.deepEqual(ctx.room.current.moles, []);
  const d = dossierOf(ctx, 'p1');
  assert.equal(d.role, 'detective');
  assert.equal(d.practice, true);
  ctx.room.input('p1', { type: 'ready', case: 1 });
  toEnd(ctx);
  assert.equal(ctx.room.phase, 'hold');
  assert.ok(ctx.room.phaseEndsAt - ctx.now() <= E.PRACTICE_HOLD_MS);
  assert.equal(ctx.room.input('p1', { type: 'accuse', case: 1, target: 'p1' }), false);
  ctx.room.input('p1', { type: 'next', case: 1 });
  assert.equal(ctx.room.phase, 'reveal');
  assert.equal(ctx.last('phase').data.result.practice, true);
  assert.equal(ctx.room.totals.get('p1').total, 0);
});

test('the gallery gets the case (the real prompt), but not who the Mole is', () => {
  const ctx = startedGame(4, { intro: false });
  ctx.room.join('g1', 'Watcher');
  ctx.room.announceJoin('g1');
  const f = dossierOf(ctx, 'g1');
  assert.equal(f.role, 'gallery');
  assert.equal(f.prompt, ctx.room.current.prompt);
  assert.equal(f.action, ctx.room.current.action);
  assert.ok(!JSON.stringify(f).includes(ctx.room.current.moles[0]), 'no Mole in the gallery file');
});

test('a case: private dossiers (the Mole gets nothing), ready ends it early, then 3-2-1-FREEZE and the hold', () => {
  const ctx = startedGame(4);
  assert.equal(ctx.room.phase, 'dossier');
  assert.equal(ctx.room.phaseEndsAt - ctx.now(), DOSSIER_MS);
  const phase = ctx.last('phase') || ctx.last('gameStarted');
  assert.ok(!JSON.stringify(phase.data).includes(ctx.room.current.prompt), 'the prompt is not public');
  const files = ids(4).map((id) => dossierOf(ctx, id));
  const moles = files.filter((f) => f.role === 'mole');
  assert.equal(moles.length, 1);
  moles.forEach((f) => { assert.equal(f.prompt, null); assert.equal(f.action, null); });
  files.filter((f) => f.role === 'detective').forEach((f) => { assert.equal(f.prompt, ctx.room.current.prompt); assert.equal(f.action, ctx.room.current.action); });
  assert.equal(phase.data.action, undefined, 'the gesture is not public either');
  ids(4).forEach((id) => ctx.room.input(id, { type: 'ready', case: 1 }));
  assert.equal(ctx.room.phase, 'countdown');
  assert.equal(ctx.room.phaseEndsAt - ctx.now(), COUNTDOWN_MS);
  toEnd(ctx);
  assert.equal(ctx.room.phase, 'hold');
  assert.equal(ctx.room.phaseEndsAt - ctx.now(), HOLD_MS);
});

test('accusing: not yourself, can change your mind, and everyone accusing cuts the hold short', () => {
  const ctx = startedGame(4, { intro: false });
  toEnd(ctx);
  toEnd(ctx);
  assert.equal(ctx.room.phase, 'hold');
  assert.equal(ctx.room.input('p1', { type: 'accuse', case: 1, target: 'p1' }), false);
  assert.ok(ctx.room.input('p1', { type: 'accuse', case: 1, target: 'p2' }));
  assert.ok(ctx.room.input('p1', { type: 'accuse', case: 1, target: 'p3' }));
  assert.deepEqual(ctx.last('phase').data.accusations, { p1: 'p3' });
  ['p2', 'p3', 'p4'].forEach((id) => ctx.room.input(id, { type: 'accuse', case: 1, target: 'p1' }));
  assert.ok(ctx.room.phaseEndsAt - ctx.now() <= ALL_ACCUSED_MS);
  toEnd(ctx);
  assert.equal(ctx.room.phase, 'reveal');
});

test('scoring: detectives who catch the Mole, a unanimous bonus, the Mole escaping and framing', () => {
  const players = ['a', 'b', 'c', 'd'];
  // Everyone on the Mole (d): caught, unanimous.
  let r = scoreCase({ players, moles: ['d'], accusations: new Map([['a', 'd'], ['b', 'd'], ['c', 'd'], ['d', 'a']]) });
  assert.deepEqual(r.busted, ['d']);
  assert.equal(r.unanimous, true);
  assert.equal(r.points.a, CATCH_POINTS + UNANIMOUS_BONUS);
  assert.equal(r.points.d, 0);
  // The room piles on b (innocent): d escapes and framed b.
  r = scoreCase({ players, moles: ['d'], accusations: new Map([['a', 'b'], ['c', 'b'], ['d', 'b'], ['b', 'd']]) });
  assert.deepEqual(r.busted, []);
  assert.equal(r.framed, 'b');
  assert.equal(r.points.d, ESCAPE_POINTS + FRAME_POINTS);
  assert.equal(r.points.b, CATCH_POINTS, 'b still caught the Mole');
  // A tie at the top with the Mole in it: busted.
  r = scoreCase({ players, moles: ['d'], accusations: new Map([['a', 'd'], ['b', 'c'], ['c', 'b'], ['d', 'a']]) });
  assert.deepEqual(r.busted, ['d']);
  assert.equal(r.framed, null);
  // Nobody accuses anyone: the Mole slips away.
  r = scoreCase({ players, moles: ['d'], accusations: new Map() });
  assert.deepEqual(r.busted, []);
  assert.equal(r.points.d, ESCAPE_POINTS);
  // Two Moles: busted if among the two most accused.
  const six = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  r = scoreCase({ players: six, moles: ['f', 'g'], accusations: new Map([['a', 'f'], ['b', 'f'], ['c', 'g'], ['d', 'g'], ['e', 'a'], ['f', 'a'], ['g', 'b']]) });
  assert.deepEqual(r.busted.sort(), ['f', 'g']);
});

test('the reveal: the real prompt, the decoy, the Moles, who accused whom, and the totals', () => {
  const ctx = startedGame(4, { intro: false });
  toEnd(ctx);
  toEnd(ctx);
  const mole = ctx.room.current.moles[0];
  ids(4).filter((id) => id !== mole).forEach((id) => ctx.room.input(id, { type: 'accuse', case: 1, target: mole }));
  toEnd(ctx);
  assert.equal(ctx.room.phase, 'reveal');
  const r = ctx.last('phase').data.result;
  assert.equal(r.prompt, ctx.room.current.prompt);
  assert.equal(r.decoy, ctx.room.current.decoy);
  assert.deepEqual(r.moles, [mole]);
  assert.deepEqual(r.busted, [mole]);
  assert.equal(r.unanimous, true);
  ids(4).filter((id) => id !== mole).forEach((id) => assert.equal(ctx.room.totals.get(id).total, CATCH_POINTS + UNANIMOUS_BONUS));
  assert.equal(ctx.room.totals.get(mole).accused, 3);
  assert.equal(r.vo, 'busted-01', 'the caught line');
});

test('verdict voiceovers take turns: busted-01..03 and escaped-01..03', () => {
  const ctx = startedGame(4, { intro: false, cases: 8 });
  const vos = [];
  for (let c = 1; c <= 8; c++) {
    toEnd(ctx); toEnd(ctx); toEnd(ctx); // nobody accuses: the Mole escapes every time
    vos.push(ctx.last('phase').data.result.vo);
    toEnd(ctx); toEnd(ctx);
  }
  assert.deepEqual(vos, ['escaped-01', 'escaped-02', 'escaped-03', 'escaped-01', 'escaped-02', 'escaped-03', 'escaped-01', 'escaped-02']);
});

test('Continue: the host moves on at once; anyone else once every player has', () => {
  const ctx = startedGame(3, { intro: false });
  toEnd(ctx); toEnd(ctx); toEnd(ctx);
  assert.equal(ctx.room.phase, 'reveal');
  ctx.room.input('p2', { type: 'next', case: 1 });
  assert.equal(ctx.room.phase, 'reveal');
  ctx.room.input('p1', { type: 'next', case: 1 });
  assert.equal(ctx.room.phase, 'board', 'the crime board');
  assert.deepEqual(ctx.last('phase').data.gained, ctx.room.result.points);
  toEnd(ctx);
  assert.equal(ctx.room.phase, 'dossier');
  assert.equal(ctx.room.caseNo, 2);
});

test('a whole game: 6 cases (5-8 by choice), every player is the Mole fairly, a mixed deck never repeats a gesture back to back', () => {
  const ctx = startedGame(6, { intro: false, cases: 6 });
  const actions = [];
  for (let c = 1; c <= 6; c++) {
    assert.equal(ctx.room.caseNo, c);
    actions.push(ctx.room.current.action);
    toEnd(ctx); toEnd(ctx); toEnd(ctx); toEnd(ctx); toEnd(ctx);
  }
  assert.equal(ctx.room.phase, 'results');
  const over = ctx.last('gameOver').data;
  assert.equal(over.standings.length, 6);
  assert.ok(Array.isArray(over.mostWanted));
  actions.slice(1).forEach((a, i) => assert.notEqual(a, actions[i]));
  assert.deepEqual([...ctx.room.moleTurns.values()], [1, 1, 1, 1, 1, 1], 'everyone was the Mole once');
  assert.equal(startedGame(3, { cases: 99 }).room.cases, 8);
});

test('a chosen pack and action', () => {
  const ctx = startedGame(4, { intro: false, pack: 'office', action: 'cover_mouth' });
  for (let c = 1; c <= 3; c++) {
    assert.equal(ctx.room.current.pack, 'office');
    assert.equal(ctx.room.current.action, 'cover_mouth');
    toEnd(ctx); toEnd(ctx); toEnd(ctx); toEnd(ctx); toEnd(ctx);
  }
});

test('camera: lineup frames are relayed in batches; the FREEZE photo goes out once', () => {
  const ctx = startedGame(3, { intro: false });
  assert.ok(ctx.room.input('p2', { type: 'frame', data: IMG }));
  assert.equal(ctx.room.input('p2', { type: 'frame', data: 'javascript:alert(1)' }), false);
  ctx.advance(FRAME_MS);
  assert.deepEqual(ctx.last('frames').data, { p2: IMG });
  toEnd(ctx);
  assert.ok(ctx.room.input('p3', { type: 'snap', case: 1, data: IMG }));
  toEnd(ctx);
  assert.equal(ctx.room.phase, 'hold');
  assert.equal(ctx.room.input('p2', { type: 'frame', data: IMG }), false, 'no live frames after FREEZE');
  assert.deepEqual(ctx.last('snap').data, { case: 1, id: 'p3', data: IMG });
  assert.ok(!JSON.stringify(ctx.last('phase').data).includes('base64'), 'pictures never ride in the phase');
});

test('leavers and late joiners: a returning player gets their dossier; leavers do not stall the dossier', () => {
  const ctx = startedGame(4, { intro: false });
  ctx.room.join('late', 'Late');
  ctx.room.announceJoin('late');
  assert.equal(ctx.room.members.get('late').role, 'crowd');
  ['p1', 'p2', 'p3'].forEach((id) => ctx.room.input(id, { type: 'ready', case: 1 }));
  ctx.room.leave('p4');
  assert.equal(ctx.room.phase, 'countdown');
});

test('the intro: the host can skip it', () => {
  const ctx = startedGame(3, {}, { introMs: null });
  assert.equal(ctx.room.phase, 'intro');
  assert.equal(ctx.room.phaseEndsAt - ctx.now(), INTRO_MS);
  assert.equal(ctx.room.input('p2', { type: 'skipIntro' }), false);
  assert.ok(ctx.room.input('p1', { type: 'skipIntro' }));
  assert.equal(ctx.room.phase, 'dossier');
  assert.ok(dossierOf(ctx, 'p1'));
});

test('Most Wanted: whoever drew the most accusations', () => {
  const { mostWanted, winnerIds } = standingsOf([
    { id: 'a', number: 1, total: 300, accused: 1 },
    { id: 'b', number: 2, total: 100, accused: 4 },
  ]);
  assert.deepEqual(winnerIds, ['a']);
  assert.deepEqual(mostWanted, ['b']);
});
