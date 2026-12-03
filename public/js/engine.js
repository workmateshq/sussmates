// Authoritative Sussmates room logic: a webcam social-deduction game in a 1940s interrogation room.
//
// Each case: everyone gets a private dossier (DOSSIER): the detectives get the real prompt and gesture, the
// Mole(s) get a blank file and have to fake it. Then a synchronised 3-2-1-FREEZE
// (COUNTDOWN) on the host's clock, and everyone holds the gesture to camera while the room inspects the lineup and
// clicks a mugshot to accuse someone (HOLD). The REVEAL stamps the real prompt, the decoy, the Mole(s) and who
// accused whom, and scores it. After the last case, the FINAL verdict (results).
//
// Players see each other through small camera frames (a few a second) that the host relays, plus a sharper photo
// of everyone taken at FREEZE. Neither goes through the phase payloads: they're their own 'frames' and 'snap'
// events, so a vote doesn't resend pictures.
//
// Runs in the host's browser (window.SussmatesEngine) and in Node for tests (require). It knows nothing about
// networking: the caller supplies broadcast(event, data) and send(playerId, event, data). Deadlines are on the
// host's clock (now()).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cases.js'));
  else root.SussmatesEngine = factory(root.SussmatesCases);
})(typeof self !== 'undefined' ? self : this, (Cases) => {
  const TICK_RATE = 10; // phase checks per second
  const MAX_PLAYERS = 8;
  const MIN_PLAYERS = 1; // solo works, as practice
  const SCORING_PLAYERS = 3; // a Mole and two detectives; fewer is practice (no Mole, no points)
  const PRACTICE_HOLD_MS = 10000; // practice: just you (or two of you) holding the pose
  const CASES_DEFAULT = 6;
  const CASES_MIN = 5;
  const CASES_MAX = 8;
  const INTRO_MS = 32000; // how to play, over the 31 s voiceover (the host can skip it)
  const VERDICT_VOS = 3; // sound/busted-01..03 and escaped-01..03, each taking turns (the host picks, so everyone hears the same); winner-01..03 at the podium (client.js)
  const DOSSIER_MS = 12000; // read your file (it moves on early once everyone's ready)
  const COUNTDOWN_MS = 3600; // 3, 2, 1, FREEZE! (FREEZE lands at the end)
  const HOLD_MS = 25000; // hold the pose, inspect the lineup, accuse someone
  const ALL_ACCUSED_MS = 3000; // once every player has accused someone, a few more seconds then the reveal
  const REVEAL_MS = 20000; // the verdict, then time to argue about it (Continue moves on)
  const BOARD_MS = 5000; // the crime board (running totals) between cases
  const FRAME_MS = 400; // how often the host relays camera frames
  const MAX_FRAME_CHARS = 40000; // a small lineup frame (a 192x144 WebP is ~4-8k)
  const MAX_SNAP_CHARS = 140000; // the FREEZE photo
  const CATCH_POINTS = 100; // a detective who accused a Mole
  const UNANIMOUS_BONUS = 100; // every detective accused a Mole
  const ESCAPE_POINTS = 200; // a Mole who wasn't busted
  const FRAME_POINTS = 100; // the Moles framed an innocent (a detective was the clear most accused)
  const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const PLAYER_COLORS = ['#C8102E', '#D4A017', '#6E8FAF', '#8C6A4F', '#7A8C5E', '#A0526D', '#B87333', '#5E7C8A', '#9C8A5A', '#6B5B95', '#8A9A9A', '#B5651D'];
  const NAME_MAX = 16;

  const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;
  const sanitizeName = (name) => {
    if (typeof name !== 'string') return '';
    const clean = name.replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim();
    return Array.from(clean).slice(0, NAME_MAX).join('').trim();
  };
  const IMAGE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;
  const sanitizeImage = (s, max) => (typeof s === 'string' && s.length <= max && IMAGE.test(s) ? s : null);

  const randInt = (n, random = Math.random) => Math.floor(random() * n);
  function shuffle(list, random = Math.random) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = randInt(i + 1, random);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function generateRoomCode(isTaken = () => false) {
    for (let attempt = 0; attempt < 1000; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) code += ROOM_CODE_ALPHABET[randInt(ROOM_CODE_ALPHABET.length)];
      if (!isTaken(code)) return code;
    }
    throw new Error('Unable to allocate a unique room code');
  }

  // How many Moles: one for up to 6 players, two for 7 or 8.
  const moleCount = (players) => (players >= 7 ? 2 : 1);

  // Scores a case. accusations: Map accuser -> target. Moles are busted when they're among the most accused (the
  // k-th highest count, k = number of Moles) with at least one accusation. Returns the reveal's numbers.
  function scoreCase({ players, moles, accusations }) {
    const votes = Object.fromEntries(players.map((id) => [id, 0]));
    accusations.forEach((target) => { if (target in votes) votes[target] += 1; });
    const counts = Object.values(votes).sort((a, b) => b - a);
    const bar = counts[Math.min(moles.length, counts.length) - 1] || 0;
    const busted = moles.filter((id) => votes[id] > 0 && votes[id] >= bar);
    const detectives = players.filter((id) => !moles.includes(id));
    const points = Object.fromEntries(players.map((id) => [id, 0]));
    const caught = detectives.filter((id) => moles.includes(accusations.get(id)));
    caught.forEach((id) => { points[id] += CATCH_POINTS; });
    const unanimous = detectives.length > 0 && caught.length === detectives.length;
    if (unanimous) detectives.forEach((id) => { points[id] += UNANIMOUS_BONUS; });
    moles.filter((id) => !busted.includes(id)).forEach((id) => { points[id] += ESCAPE_POINTS; });
    // Framed: one detective clearly took the most accusations.
    const top = Math.max(0, ...Object.values(votes));
    const topIds = players.filter((id) => votes[id] === top);
    const framed = top > 0 && topIds.length === 1 && !moles.includes(topIds[0]) ? topIds[0] : null;
    if (framed) moles.forEach((id) => { points[id] += FRAME_POINTS; });
    return { votes, busted, caught, unanimous, framed, points };
  }

  // Most points wins (ties share it). Also the Most Wanted: who drew the most accusations across the game.
  function standingsOf(totals) {
    const standings = totals.slice().sort((a, b) => b.total - a.total || a.number - b.number);
    const top = standings.length ? standings[0].total : 0;
    const winnerIds = top > 0 ? standings.filter((r) => r.total === top).map((r) => r.id) : [];
    const most = Math.max(0, ...totals.map((t) => t.accused || 0));
    const mostWanted = most > 0 ? totals.filter((t) => (t.accused || 0) === most).map((t) => t.id) : [];
    return { standings, winnerIds, mostWanted };
  }

  class GameRoom {
    /**
     * @param {string} code room code
     * @param {object} hooks broadcast(event, data), send(playerId, event, data), optional setInterval/clearInterval,
     *   random, now() (the host clock, ms), maxPlayers, introMs
     */
    constructor(code, hooks) {
      this.code = code;
      this.broadcast = hooks.broadcast;
      this.send = hooks.send;
      this.setInterval = hooks.setInterval || ((fn, ms) => setInterval(fn, ms));
      this.clearInterval = hooks.clearInterval || ((id) => clearInterval(id));
      this.random = hooks.random || Math.random;
      this.now = hooks.now || (() => Date.now());
      this.introMs = hooks.introMs;
      this.maxPlayers = Math.min(MAX_PLAYERS, hooks.maxPlayers || MAX_PLAYERS);
      this.hostId = null;
      this.members = new Map(); // id -> { id, role: 'player'|'crowd', number, name, color, seq }
      this.seq = 0;
      this.started = false;
      this.loop = null;
      this.game = 0;
      this.phase = null; // 'intro' | 'dossier' | 'countdown' | 'hold' | 'reveal' | 'board' | 'results' | null
      this.phaseEndsAt = 0;
      this.phaseMs = 0;
      this.order = []; // players in this game, P1 first
      this.caseNo = 0;
      this.cases = CASES_DEFAULT;
      this.deck = [];
      this.current = null; // { ref, prompt, decoy, action, pack, moles }
      this.moleTurns = new Map(); // id -> times they've been a Mole this game
      this.ready = new Set(); // dossier / reveal: pressed Ready / Continue
      this.accusations = new Map(); // this case: accuser -> target
      this.snaps = new Map(); // this case: id -> FREEZE photo
      this.frames = new Map(); // latest camera frame per player
      this.dirtyFrames = new Set(); // updated since the last relay
      this.lastFrameRelay = 0;
      this.result = null;
      this.totals = new Map(); // id -> { id, name, number, color, total, accused, moleTurns, escapes }
      this.options = {};
      this.voCount = { busted: 0, escaped: 0 };
    }

    get players() {
      return [...this.members.values()].filter((m) => m.role === 'player').sort((a, b) => a.number - b.number);
    }

    get crowd() {
      return [...this.members.values()].filter((m) => m.role === 'crowd').sort((a, b) => a.seq - b.seq);
    }

    isPlaying(id) {
      return this.order.includes(id) && this.members.has(id);
    }

    pickName(preferredName, exceptId = null) {
      const used = new Set([...this.members.values()].filter((m) => m.id !== exceptId).map((m) => m.name.toLowerCase()));
      const base = sanitizeName(preferredName) || 'Suspect';
      if (!used.has(base.toLowerCase())) return base;
      for (let n = 2; ; n++) {
        const name = `${Array.from(base).slice(0, NAME_MAX - String(n).length - 1).join('').trim()} ${n}`;
        if (!used.has(name.toLowerCase())) return name;
      }
    }

    // Before a game the first 8 get a seat; everyone else (and anyone arriving mid-game) watches from the crowd.
    join(id, preferredName) {
      if (this.members.has(id)) return { ok: false, error: 'Already in this room.' };
      const players = this.players;
      const member = { id, name: this.pickName(preferredName), seq: ++this.seq };
      if (!this.started && players.length < this.maxPlayers) {
        const taken = new Set(players.map((p) => p.number));
        let number = 1;
        while (taken.has(number)) number++;
        Object.assign(member, { role: 'player', number, color: PLAYER_COLORS[number - 1] });
      } else {
        Object.assign(member, { role: 'crowd', number: null, color: '#8a8a8a' });
      }
      this.members.set(id, member);
      if (!this.hostId) this.hostId = id;
      return { ok: true, payload: { playerId: id, ...this.lobbyPayload() } };
    }

    announceJoin(id) {
      this.broadcastLobby();
      if (!this.started) return;
      this.send(id, 'gameStarted', this.gamePayload());
      // A returning player (same id) gets their dossier, the gallery the case, and both the pictures so far.
      this.sendDossier(id);
      this.snaps.forEach((data, pid) => this.send(id, 'snap', { case: this.caseNo, id: pid, data }));
      if (this.frames.size) this.send(id, 'frames', Object.fromEntries(this.frames));
    }

    leave(id) {
      if (!this.members.get(id)) return;
      this.members.delete(id);
      this.frames.delete(id);
      if (this.members.size === 0) {
        this.destroy();
        return;
      }
      if (this.hostId === id) this.hostId = this.nextHostId();
      if (!this.started) this.fillSlots();
      else this.afterLeave();
      this.broadcastLobby();
    }

    afterLeave() {
      const left = this.order.filter((id) => this.members.has(id));
      if (!left.length) return this.endGame();
      // Accusations at someone who's gone stay on the record; theirs are dropped.
      [...this.accusations.keys()].forEach((a) => { if (!this.members.has(a)) this.accusations.delete(a); });
      if (this.phase === 'dossier' && this.allReady()) return this.beginCountdown();
      this.broadcastPhase();
    }

    fillSlots() {
      for (let number = 1; number <= this.maxPlayers; number++) {
        if (this.players.some((p) => p.number === number)) continue;
        const promoted = this.crowd[0];
        if (!promoted) return;
        Object.assign(promoted, { role: 'player', number, color: PLAYER_COLORS[number - 1] });
      }
    }

    nextHostId() {
      const next = this.players[0] || this.crowd[0];
      return next ? next.id : null;
    }

    rename(id, name) {
      const m = this.members.get(id);
      if (!m || !sanitizeName(name)) return false;
      m.name = this.pickName(name, id);
      const t = this.totals.get(id);
      if (t) t.name = m.name;
      this.broadcastLobby();
      if (this.started) this.broadcastPhase();
      return true;
    }

    // The host starts a game.
    // options.cases: 5-8 (default 6); options.pack: a pack id or 'all'; options.action: an action id or 'mix';
    // options.holdSeconds / dossierSeconds: shorter timers (testing); options.intro === false skips the intro;
    // options.minPlayers: a lower minimum (testing).
    start(requesterId, options = {}) {
      if (this.started || requesterId !== this.hostId) return false;
      const min = Number.isFinite(options.minPlayers) ? Math.max(1, options.minPlayers) : MIN_PLAYERS;
      if (this.players.length < min) return false;
      const packs = Cases.PACK_IDS.includes(options.pack) ? [options.pack] : Cases.PACK_IDS;
      const actions = Cases.ACTION_IDS.includes(options.action) ? [options.action] : Cases.ACTION_IDS;
      const clamp = (v, lo, hi, d) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
      this.options = {
        pack: packs.length === 1 ? packs[0] : 'all',
        action: actions.length === 1 ? actions[0] : 'mix',
        holdMs: clamp(options.holdSeconds, 5, 60, HOLD_MS / 1000) * 1000,
        dossierMs: clamp(options.dossierSeconds, 3, 30, DOSSIER_MS / 1000) * 1000,
      };
      this.cases = clamp(Math.round(options.cases), CASES_MIN, CASES_MAX, CASES_DEFAULT);
      this.practice = this.players.length < SCORING_PLAYERS;
      if (this.practice) this.options.holdMs = Math.min(this.options.holdMs, PRACTICE_HOLD_MS);
      this.deck = this.buildDeck(packs, actions);
      this.game += 1;
      this.started = true;
      this.order = this.players.map((p) => p.id);
      this.caseNo = 0;
      this.moleTurns = new Map(this.order.map((id) => [id, 0]));
      this.totals = new Map(this.players.map((m) => [m.id, { id: m.id, name: m.name, number: m.number, color: m.color, total: 0, accused: 0, moleTurns: 0, escapes: 0 }]));
      this.result = null;
      this.frames.clear();
      const introMs = options.intro === false ? 0 : (this.introMs ?? INTRO_MS);
      if (introMs > 0) this.setPhase('intro', introMs, false);
      else this.beginCase(false);
      this.broadcast('gameStarted', this.gamePayload());
      if (this.phase === 'dossier') this.sendDossiers();
      this.stopLoop();
      this.loop = this.setInterval(() => this.gameTick(), 1000 / TICK_RATE);
      return true;
    }

    // A shuffled deck; in a mix, the actions take turns so two cases in a row never use the same gesture.
    buildDeck(packs, actions) {
      const all = shuffle(Cases.listCases({ packs, actions }), this.random);
      if (actions.length === 1) return all;
      const byAction = new Map(actions.map((a) => [a, all.filter((c) => c.action === a)]));
      const turnOrder = shuffle(actions, this.random);
      const out = [];
      while (out.length < all.length) {
        let added = false;
        turnOrder.forEach((a) => {
          const next = byAction.get(a).shift();
          if (next) { out.push(next); added = true; }
        });
        if (!added) break;
      }
      return out;
    }

    /**
     * Input from anyone in the room:
     *   { type: 'rename', name }
     *   { type: 'skipIntro' } the host skips the intro.
     *   { type: 'ready', case } read the dossier.
     *   { type: 'accuse', case, target } accuse a player (or target null: take it back), while holding the pose.
     *   { type: 'next', case } Continue at the reveal (the host moves on at once; others once everyone has).
     *   { type: 'frame', data } a small camera frame for the lineup.
     *   { type: 'snap', case, data } the FREEZE photo.
     */
    input(id, msg) {
      if (msg && msg.type === 'rename') return this.rename(id, msg.name);
      if (!msg || typeof msg !== 'object' || !this.started) return false;
      if (msg.type === 'frame') return this.frame(id, msg.data);
      if (msg.type === 'skipIntro') return this.skipIntro(id);
      if (msg.case !== undefined && msg.case !== this.caseNo) return false;
      if (msg.type === 'ready') return this.markReady(id);
      if (msg.type === 'accuse') return this.accuse(id, msg.target);
      if (msg.type === 'next') return this.next(id);
      if (msg.type === 'snap') return this.snap(id, msg.data);
      return false;
    }

    skipIntro(id) {
      if (this.phase !== 'intro' || id !== this.hostId) return false;
      this.beginCase();
      return true;
    }

    // ---------- A case ----------

    setPhase(phase, ms, announce = true) {
      this.phase = phase;
      this.phaseMs = ms;
      this.phaseEndsAt = this.now() + ms;
      if (announce) this.broadcastPhase();
    }

    // Moles: whoever's been the Mole least so far, at random among them.
    pickMoles() {
      const here = this.order.filter((id) => this.members.has(id));
      if (this.practice) return [];
      const n = Math.min(moleCount(here.length), Math.max(1, here.length - 1));
      const ranked = shuffle(here, this.random).sort((a, b) => (this.moleTurns.get(a) || 0) - (this.moleTurns.get(b) || 0));
      return ranked.slice(0, n);
    }

    beginCase(announce = true) {
      this.order = this.order.filter((id) => this.members.has(id));
      if (!this.order.length || this.caseNo >= this.cases) return this.endGame();
      if (!this.deck.length) this.deck = this.buildDeck(Cases.PACK_IDS, Cases.ACTION_IDS);
      const ref = this.deck.shift();
      const c = Cases.caseAt(ref);
      this.caseNo += 1;
      const moles = this.pickMoles();
      moles.forEach((id) => {
        this.moleTurns.set(id, (this.moleTurns.get(id) || 0) + 1);
        const t = this.totals.get(id);
        if (t) t.moleTurns += 1;
      });
      this.current = { ref, action: ref.action, pack: ref.pack, prompt: c.prompt, decoy: c.decoy, moles };
      this.ready = new Set();
      this.accusations = new Map();
      this.snaps = new Map();
      this.result = null;
      this.setPhase('dossier', this.options.dossierMs || DOSSIER_MS, announce);
      if (announce) this.sendDossiers();
    }

    // Each player's private case file: the real prompt, or (for the Mole) a blank file.
    // The gallery (watching, not playing) gets the real case too, like a TV audience in on it — but not who
    // the Mole is.
    dossierFor(id) {
      const c = this.current;
      if (!c || !this.members.has(id)) return null;
      if (!this.order.includes(id)) return { case: this.caseNo, role: 'gallery', action: c.action, prompt: c.prompt, moles: c.moles.length, practice: this.practice, partners: [] };
      const mole = c.moles.includes(id);
      // The Mole gets nothing: no gesture, no question. They have to watch the others and fake it.
      return {
        case: this.caseNo,
        role: mole ? 'mole' : 'detective',
        action: mole ? null : c.action,
        prompt: mole ? null : c.prompt,
        moles: c.moles.length,
        practice: this.practice,
        partners: mole ? c.moles.filter((m) => m !== id).map((m) => this.memberInfo(m)) : [],
      };
    }

    sendDossier(id) {
      if (!this.current || !['dossier', 'countdown', 'hold'].includes(this.phase)) return;
      const d = this.dossierFor(id);
      if (d) this.send(id, 'dossier', d);
    }

    sendDossiers() {
      this.members.forEach((_, id) => this.sendDossier(id));
    }

    allReady() {
      const here = this.order.filter((id) => this.members.has(id));
      return here.length > 0 && here.every((id) => this.ready.has(id));
    }

    markReady(id) {
      if (this.phase !== 'dossier' || !this.isPlaying(id) || this.ready.has(id)) return false;
      this.ready.add(id);
      if (this.allReady()) this.beginCountdown();
      else this.broadcastPhase();
      return true;
    }

    beginCountdown() {
      this.setPhase('countdown', COUNTDOWN_MS);
    }

    beginHold() {
      this.setPhase('hold', this.options.holdMs || HOLD_MS);
    }

    accuse(id, target) {
      if (this.phase !== 'hold' || !this.isPlaying(id) || this.practice) return false;
      if (target === null) {
        this.accusations.delete(id);
        this.broadcastPhase();
        return true;
      }
      if (target === id || !this.order.includes(target)) return false;
      this.accusations.set(id, target);
      const here = this.order.filter((pid) => this.members.has(pid));
      if (here.every((pid) => this.accusations.has(pid))) this.phaseEndsAt = Math.min(this.phaseEndsAt, this.now() + ALL_ACCUSED_MS);
      this.broadcastPhase();
      return true;
    }

    snap(id, data) {
      if (!['countdown', 'hold'].includes(this.phase) || !this.isPlaying(id)) return false;
      const clean = sanitizeImage(data, MAX_SNAP_CHARS);
      if (!clean) return false;
      this.snaps.set(id, clean);
      this.broadcast('snap', { case: this.caseNo, id, data: clean });
      return true;
    }

    // Lineup frames: kept per player and relayed in batches (only while there's a lineup to look at).
    frame(id, data) {
      // Live frames only until FREEZE; after that the lineup is everyone's FREEZE photo.
      if (!this.isPlaying(id) || !['dossier', 'countdown'].includes(this.phase)) return false;
      const clean = sanitizeImage(data, MAX_FRAME_CHARS);
      if (!clean) return false;
      this.frames.set(id, clean);
      this.dirtyFrames.add(id);
      return true;
    }

    relayFrames() {
      if (!this.dirtyFrames.size) return;
      const batch = {};
      this.dirtyFrames.forEach((id) => { if (this.frames.has(id)) batch[id] = this.frames.get(id); });
      this.dirtyFrames.clear();
      this.lastFrameRelay = this.now();
      if (Object.keys(batch).length) this.broadcast('frames', batch);
    }

    reveal() {
      const c = this.current;
      const players = this.order.slice();
      const scored = scoreCase({ players, moles: c.moles, accusations: this.accusations });
      players.forEach((id) => {
        const t = this.totals.get(id);
        if (!t) return;
        t.total += scored.points[id];
        t.accused += scored.votes[id];
      });
      c.moles.filter((id) => !scored.busted.includes(id)).forEach((id) => { const t = this.totals.get(id); if (t) t.escapes += 1; });
      this.result = {
        case: this.caseNo,
        action: c.action,
        pack: c.pack,
        prompt: c.prompt,
        decoy: c.decoy,
        moles: c.moles.slice(),
        accusations: Object.fromEntries(this.accusations),
        practice: this.practice,
        ...scored,
      };
      // The detective's line over the verdict: caught, or got away (none in practice).
      if (!this.practice && c.moles.length) {
        const kind = scored.busted.length ? 'busted' : 'escaped';
        this.result.vo = `${kind}-0${(this.voCount[kind]++ % VERDICT_VOS) + 1}`;
      }
      this.ready = new Set();
      this.setPhase('reveal', REVEAL_MS);
    }

    next(id) {
      // Practice: nobody to accuse, so the host can end the hold early.
      if (this.phase === 'hold' && this.practice && id === this.hostId) { this.reveal(); return true; }
      if (this.phase !== 'reveal') return false;
      if (id !== this.hostId && !this.isPlaying(id)) return false;
      this.ready.add(id);
      if (id === this.hostId || this.allReady()) this.afterReveal();
      else this.broadcastPhase();
      return true;
    }

    // After a verdict: the crime board, or after the last case straight to the final verdict.
    afterReveal() {
      if (this.caseNo >= this.cases) return this.endGame();
      this.setPhase('board', BOARD_MS);
    }

    endGame() {
      this.stopLoop();
      this.started = false;
      this.phase = 'results';
      this.current = null;
      this.frames.clear();
      this.fillSlots();
      const over = { game: this.game, ...standingsOf([...this.totals.values()]) };
      this.broadcast('gameOver', over);
      this.broadcastLobby();
    }

    gameTick() {
      if (!this.started) return;
      const now = this.now();
      if (now - this.lastFrameRelay >= FRAME_MS) this.relayFrames();
      if (now < this.phaseEndsAt) return;
      if (this.phase === 'intro') this.beginCase();
      else if (this.phase === 'dossier') this.beginCountdown();
      else if (this.phase === 'countdown') this.beginHold();
      else if (this.phase === 'hold') this.reveal();
      else if (this.phase === 'reveal') this.afterReveal();
      else if (this.phase === 'board') this.beginCase();
    }

    destroy() {
      this.stopLoop();
      this.started = false;
    }

    stopLoop() {
      if (this.loop !== null) this.clearInterval(this.loop);
      this.loop = null;
    }

    // ---------- Payloads ----------

    serializeMember(m) {
      return { id: m.id, role: m.role, number: m.number, name: m.name, color: m.color };
    }

    memberInfo(id) {
      const m = this.members.get(id) || this.totals.get(id);
      return m ? { id, name: m.name, color: m.color, number: m.number } : { id, name: 'Gone', color: '#8a8a8a', number: null };
    }

    // What everyone sees. The prompts and roles stay private (the dossiers) until the reveal.
    phasePayload() {
      const p = {
        phase: this.phase, case: this.caseNo, cases: this.cases, now: this.now(), phaseEndsAt: this.phaseEndsAt, phaseMs: this.phaseMs,
        totals: [...this.totals.values()].map((t) => ({ ...t })), lineup: this.order.slice(), options: { ...this.options }, practice: !!this.practice,
      };
      // The gesture stays secret (the Mole mustn't see it) until the verdict, which carries it in the result.
      if (this.current && this.phase !== 'intro') {
        p.pack = this.current.pack;
        p.moleCount = this.current.moles.length;
      }
      if (this.phase === 'dossier' || this.phase === 'reveal') p.ready = [...this.ready];
      if (this.phase === 'hold') p.accusations = Object.fromEntries(this.accusations);
      if (this.phase === 'reveal' && this.result) p.result = this.result;
      if (this.phase === 'board' && this.result) p.gained = this.result.points;
      return p;
    }

    broadcastPhase() {
      this.broadcast('phase', this.phasePayload());
    }

    lobbyPayload() {
      return {
        roomCode: this.code,
        hostId: this.hostId,
        started: this.started,
        players: this.players.map((m) => this.serializeMember(m)),
        crowd: this.crowd.map((m) => this.serializeMember(m)),
      };
    }

    gamePayload() {
      return { game: this.game, ...this.lobbyPayload(), ...this.phasePayload() };
    }

    broadcastLobby() {
      this.broadcast('lobbyUpdate', this.lobbyPayload());
    }
  }

  return {
    GameRoom,
    generateRoomCode,
    standingsOf,
    scoreCase,
    moleCount,
    sanitizeName,
    sanitizeImage,
    TICK_RATE,
    MAX_PLAYERS,
    MIN_PLAYERS,
    SCORING_PLAYERS,
    PRACTICE_HOLD_MS,
    CASES_DEFAULT,
    CASES_MIN,
    CASES_MAX,
    INTRO_MS,
    VERDICT_VOS,
    DOSSIER_MS,
    COUNTDOWN_MS,
    HOLD_MS,
    ALL_ACCUSED_MS,
    REVEAL_MS,
    BOARD_MS,
    FRAME_MS,
    MAX_FRAME_CHARS,
    MAX_SNAP_CHARS,
    CATCH_POINTS,
    UNANIMOUS_BONUS,
    ESCAPE_POINTS,
    FRAME_POINTS,
    PLAYER_COLORS,
    NAME_MAX,
  };
});
