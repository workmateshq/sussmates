(() => {
  const net = window.SussmatesNet.createNet();
  const Engine = window.SussmatesEngine;
  const Audio = window.SussmatesAudio;
  const Camera = window.SussmatesCamera;
  const Cases = window.SussmatesCases;
  const PARAMS = new URLSearchParams(location.search);
  const DEBUG = PARAMS.has('debug');
  // The host's case deck, plus ?debug&hold=N / &dossier=N (shorter timers), &nointro and &min=N (fewer players).
  const startOptions = () => {
    const o = { cases: Number($('deck-cases').value), pack: $('deck-pack').value, action: $('deck-action').value };
    if (DEBUG && PARAMS.has('hold')) o.holdSeconds = Number(PARAMS.get('hold')) || undefined;
    if (DEBUG && PARAMS.has('dossier')) o.dossierSeconds = Number(PARAMS.get('dossier')) || undefined;
    if (DEBUG && PARAMS.has('nointro')) o.intro = false;
    if (DEBUG && PARAMS.has('min')) o.minPlayers = Number(PARAMS.get('min')) || 1;
    return o;
  };
  const MIN_PLAYERS = DEBUG && PARAMS.has('min') ? Number(PARAMS.get('min')) || 1 : Engine.MIN_PLAYERS;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const play = (name, ...args) => Audio.play(name, ...args);
  // Screen readers hear phase changes and results.
  function announce(text) {
    const live = $('live');
    live.textContent = '';
    setTimeout(() => { live.textContent = text; }, 60);
  }

  const state = {
    playerId: null,
    hostId: null,
    linkRoom: false, // entered via a link like /sussmates/mate: no room code UI
    lobby: { players: [], crowd: [], started: false },
    game: null, // { id, totals }
    phase: null, // the latest phase payload from the host
    over: null, // the latest results
    away: false, // pressed Home mid-game: still in the room, not watching
  };

  // ---------- Sound effects and voice on/off ----------
  function applySoundPrefs() {
    const on = !Audio.muted;
    const btn = $('sfx-toggle');
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('off', !on);
    btn.title = `Sound effects ${on ? 'on' : 'off'} (click to turn ${on ? 'off' : 'on'})`;
  }
  $('sfx-toggle').addEventListener('click', (e) => {
    Audio.setMuted(!Audio.muted);
    applySoundPrefs();
    if (e.detail) e.currentTarget.blur();
  });
  applySoundPrefs();

  // ---------- Camera: you in the lineup (cut out of your background) ----------
  const CAM_KEY = 'sussmates-camera';
  let camWanted = true;
  try { camWanted = localStorage.getItem(CAM_KEY) !== 'off'; } catch { /* private mode */ }
  const CAM_TEXT = {
    off: 'Sussmates is played on camera: the lineup sees a few small frames a second of you, cut out of your background.',
    starting: 'Starting your camera...',
    live: "Looking good. Sit back so your hands are in shot too.",
    plain: "Looking good. Sit back so your hands are in shot too.",
    blocked: "Camera blocked, so you'll be an avatar (and very suspicious). Allow the camera in your browser's address bar.",
    none: "No camera found, so you'll be an avatar (and very suspicious).",
  };
  function renderCam() {
    const s = Camera.status;
    const shown = s === 'off' && !camWanted ? 'Camera off: you play as your avatar.' : CAM_TEXT[s] || '';
    $('cam-status').textContent = shown;
    $('cam-face').classList.toggle('live', Camera.on);
    $('cam-btn').hidden = s === 'starting';
    $('cam-btn').textContent = Camera.on ? 'Turn camera off' : s === 'blocked' || s === 'none' ? 'Try again' : 'Turn camera on';
    $('cam-btn').classList.toggle('ghost', Camera.on);
    $('cam-btn').classList.toggle('amber', !Camera.on);
    const m = me();
    $('cam-face').style.setProperty('--pc', m ? m.color : '');
    const name = (m && m.name) || savedName() || 'Player';
    if ($('cam-fallback').dataset.name !== name) {
      $('cam-fallback').dataset.name = name;
      $('cam-fallback').innerHTML = avatarImg(name);
    }
    const t = $('cam-toggle');
    t.classList.toggle('off', !Camera.on);
    t.setAttribute('aria-pressed', String(Camera.on));
    t.title = `Camera ${Camera.on ? 'on' : 'off'} (click to turn ${Camera.on ? 'off' : 'on'})`;
  }
  async function startCamera() {
    camWanted = true;
    try { localStorage.setItem(CAM_KEY, 'on'); } catch { /* private mode */ }
    const p = Camera.start();
    renderCam();
    await p;
    renderCam();
  }
  function stopCamera() {
    camWanted = false;
    try { localStorage.setItem(CAM_KEY, 'off'); } catch { /* private mode */ }
    Camera.stop();
    renderCam();
  }
  $('cam-btn').addEventListener('click', () => (Camera.on ? stopCamera() : startCamera()));
  $('cam-toggle').addEventListener('click', (e) => {
    if (Camera.on) stopCamera();
    else startCamera();
    if (e.detail) e.currentTarget.blur();
  });
  // The lobby preview runs while the lobby is on screen.
  // The lobby preview runs while the lobby is on screen: in the mugshot box and in your own player tile.
  (function previewLoop() {
    requestAnimationFrame(previewLoop);
    // The mugshot preview lives in the name pop-up.
    if ($('name-overlay').classList.contains('show')) Camera.drawPreview($('lobby-cam'));
    if ($('room-view').style.display !== 'block' || $('lobby-card').style.display === 'none') return;
    const slot = document.querySelector('#slots .slot.you .avatar');
    if (!slot) return;
    let cam = slot.querySelector('canvas.slot-cam');
    if (Camera.on && !cam) {
      cam = document.createElement('canvas');
      cam.className = 'slot-cam';
      cam.width = cam.height = 96;
      cam.setAttribute('aria-hidden', 'true');
      slot.append(cam);
    } else if (!Camera.on && cam) {
      cam.remove();
      cam = null;
    }
    slot.classList.toggle('live', !!cam);
    if (cam) Camera.drawPreview(cam);
  })();
  // If this site already has camera permission, start it straight away in the lobby (no button press needed).
  let camAutoTried = false;
  function autoStartCamera() {
    if (camAutoTried || !camWanted || Camera.on) return;
    camAutoTried = true;
    if (!navigator.permissions || !navigator.permissions.query) return;
    navigator.permissions.query({ name: 'camera' }).then((r) => { if (r.state === 'granted') startCamera(); }).catch(() => {});
  }

  // ---------- Avatars ----------
  // DiceBear's "Initial Face" (CC0, https://www.dicebear.com/styles/initial-face/), seeded by name so everyone
  // sees the same face, in a disc of the player's colour.
  const avatarUrl = (name) => `https://api.dicebear.com/10.x/initial-face/svg?seed=${encodeURIComponent(name || 'Player')}`;
  const avatarImg = (name, cls = '', color = '') => `<img class="av ${cls}" src="${avatarUrl(name)}" alt="" draggable="false" decoding="async"${color ? ` style="--pc:${color}"` : ''}>`;
  function replay(el, cls) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  // ---------- Lobby ----------

  function showError(msg) { $('error-msg').textContent = msg || ''; }
  const isHost = () => state.playerId && state.playerId === state.hostId;
  const everyone = () => [...state.lobby.players, ...state.lobby.crowd];
  const me = () => everyone().find((m) => m.id === state.playerId);
  const nameOf = (m) => (m && m.id === state.playerId ? 'You' : (m && m.name) || 'Someone');
  const PREVIEW = { id: 'preview', number: 1, name: 'You', color: Engine.PLAYER_COLORS[0] };

  function buildSlots() {
    $('slots').replaceChildren(...Array.from({ length: Engine.MAX_PLAYERS }, (_, i) => i + 1).map((n) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.innerHTML = `<span class="slot-num">P${n}</span><span class="avatar" aria-hidden="true"></span><span class="slot-name"></span><span class="slot-tag"></span>`;
      return slot;
    }));
  }
  function slotTag(p, isYou) {
    if (!p || p === PREVIEW) return '';
    return [isYou && 'You', !state.linkRoom && p.id === state.hostId && 'Host'].filter(Boolean).join(' · ');
  }
  function renderSlots() {
    const players = state.playerId ? state.lobby.players : [PREVIEW];
    [...$('slots').children].forEach((slot, i) => {
      const p = players.find((pl) => pl.number === i + 1);
      const isYou = p && (p.id === state.playerId || p === PREVIEW);
      const key = p ? `${p.id}|${p.name}` : '';
      if (slot.dataset.key !== key) {
        slot.dataset.key = key;
        slot.classList.toggle('filled', !!p);
        slot.classList.toggle('you', !!isYou);
        slot.classList.toggle('editable', !!isYou && p !== PREVIEW);
        if (isYou && p !== PREVIEW) slot.title = 'Change your name or camera';
        else slot.removeAttribute('title');
        slot.style.setProperty('--pc', p ? p.color : '#ccc');
        slot.querySelector('.avatar').innerHTML = p ? avatarImg(p === PREVIEW ? savedName() || p.name : p.name) : '<span class="av av-empty"></span>';
        slot.querySelector('.slot-name').textContent = p ? p.name : 'Open seat';
      }
      slot.querySelector('.slot-tag').textContent = slotTag(p, isYou);
    });
    const crowd = state.lobby.crowd;
    $('crowd-line').hidden = !state.playerId || !crowd.length;
    $('crowd-line').innerHTML = `<b>Crowd: ${crowd.length}</b> `
      + crowd.map((m) => `<span class="chip${m.id === state.playerId ? ' you' : ''}">${esc(m.name)}${m.id === state.playerId ? ' (you)' : ''}</span>`).join('');
  }

  function applyLobby(payload) {
    state.hostId = payload.hostId;
    state.lobby = { players: payload.players || [], crowd: payload.crowd || [], started: !!payload.started };
    $('setup-view').style.display = 'none';
    $('room-view').style.display = 'block';
    $('room-code-txt').textContent = payload.roomCode;
    autoStartCamera();
    Audio.preload();
    renderCam();
    $('lobby-card').classList.toggle('link-room', state.linkRoom);
    renderSlots();
    const count = state.lobby.players.length;
    const host = everyone().find((m) => m.id === state.hostId);
    const need = Math.max(0, MIN_PLAYERS - count);
    $('start-btn').disabled = need > 0;
    const practice = count < Engine.SCORING_PLAYERS;
    $('start-btn').textContent = need ? `Needs ${need} more suspect${need === 1 ? '' : 's'}` : count === 1 ? 'Start solo practice' : practice ? 'Start practice (2 players)' : `Start the interrogation (${count})`;
    const canStart = isHost() && !state.lobby.started;
    $('start-btn').hidden = !canStart;
    $('deck').hidden = !canStart;
    $('rejoin-btn').style.display = state.lobby.started && state.away ? 'block' : 'none';
    let wait = '';
    if (state.lobby.started) wait = state.away ? 'A game is on right now.' : '';
    else if (!isHost()) wait = `Waiting for ${host ? host.name : 'the host'} to start...`;
    if (!state.lobby.started && me() && me().role === 'crowd') wait = `You're in the gallery: you'll watch the lineup. ${wait}`;
    $('wait-msg').textContent = wait;
    $('room-code-txt').classList.toggle('long', payload.roomCode.length > 6);
    $('share-link').value = shareLink(payload.roomCode);
    history.replaceState(null, '', `${basePath()}?room=${encodeURIComponent(payload.roomCode.toLowerCase())}`);
    if (state.game) renderChips();
    updateResultsButtons();
  }

  function showLobby() {
    clearGameScreens();
    $('game-view').style.display = 'none';
    $('lobby-card').style.display = 'block';
    document.body.classList.remove('in-game');
  }
  function enterGame() {
    $('lobby-card').style.display = 'none';
    $('game-view').style.display = 'flex';
    document.body.classList.add('in-game');
  }
  // Directory the game is served from, e.g. "/sussmates/" on GitHub Pages or "/" locally.
  const basePath = () => location.pathname.replace(/[^/]*$/, '');
  const shareLink = (roomCode) => `${location.origin}${basePath()}${roomCode.toLowerCase()}`;

  function resetToSetup() {
    history.replaceState(null, '', basePath());
    state.linkRoom = false;
    $('lobby-card').classList.remove('link-room');
    state.playerId = null;
    state.hostId = null;
    state.lobby = { players: [], crowd: [], started: false };
    state.game = null;
    state.phase = null;
    state.away = false;
    renderSlots();
    $('room-view').style.display = 'none';
    $('setup-view').style.display = 'block';
    showLobby();
  }
  function setConnecting(connecting) {
    if (connecting) showError('');
    $('connecting-hint').textContent = 'Connecting...';
    $('connecting-hint').style.display = connecting ? 'block' : 'none';
  }
  function handleJoinResponse(res) {
    setConnecting(false);
    if (!res.ok) {
      if (state.linkRoom || $('room-view').style.display === 'block') resetToSetup();
      return showError(res.error);
    }
    showError('');
    state.playerId = res.playerId;
    applyLobby(res);
  }

  // ---------- Your name ----------
  // Everyone picks their name in a pop-up when creating, joining or opening a room link (filled in with the
  // last one used on this device).
  const NAME_KEY = 'sussmates-name';
  function savedName() {
    try { return Engine.sanitizeName(localStorage.getItem(NAME_KEY) || ''); } catch { return ''; }
  }
  function saveName(name) {
    const clean = Engine.sanitizeName(name);
    try { localStorage.setItem(NAME_KEY, clean); } catch { /* private mode */ }
    net.setName(clean);
    return clean;
  }
  net.setName(savedName());
  let afterName = null;
  function withName(then, editing = false) {
    afterName = then;
    $('name-kicker').textContent = editing ? 'Edit your identification' : 'Welcome to the precinct';
    $('name-submit').textContent = editing ? 'Save' : "Let's go";
    $('name-modal-input').value = editing && me() ? me().name : savedName();
    $('name-overlay').classList.add('show');
    renderCam();
    autoStartCamera();
    setTimeout(() => { $('name-modal-input').focus(); $('name-modal-input').select(); }, 50);
  }
  function cancelName() {
    afterName = null;
    $('name-overlay').classList.remove('show');
  }
  $('name-overlay').addEventListener('click', (e) => { if (e.target === $('name-overlay')) cancelName(); });
  $('name-modal-input').addEventListener('keydown', (e) => { if (e.key === 'Escape') cancelName(); });
  $('name-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = Engine.sanitizeName($('name-modal-input').value);
    if (!name) return $('name-modal-input').focus();
    saveName(name);
    $('name-overlay').classList.remove('show');
    const then = afterName;
    afterName = null;
    if (then) then();
  });

  // Your own tile in the lobby: change your name or camera.
  $('slots').addEventListener('click', (e) => {
    const slot = e.target.closest('.slot.editable');
    if (!slot || !state.playerId) return;
    withName(() => {
      if (me() && me().name !== savedName()) net.emit('input', { type: 'rename', name: savedName() });
    }, true);
  });

  $('create-btn').addEventListener('click', () => withName(() => {
    setConnecting(true);
    net.emit('createRoom', handleJoinResponse);
  }));
  $('join-btn').addEventListener('click', () => {
    const code = $('room-input').value.trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) return showError('Enter a 4-letter room code.');
    // Like a room link: join the room if someone's hosting it (including its backup slots), otherwise open it
    // and host it, so shared rooms like MATE always work.
    withName(() => {
      setConnecting(true);
      net.emit('enterRoom', code, handleJoinResponse);
    });
  });
  $('room-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('join-btn').click(); });

  // Menu sounds on the home screen, lobby and name prompt.
  const UI_TARGETS = '.btn';
  ['lobby-card', 'name-overlay'].forEach((id) => {
    const root = $(id);
    let hovered = null;
    root.addEventListener('pointerover', (e) => {
      const el = e.target.closest(UI_TARGETS);
      if (el === hovered) return;
      hovered = el;
      if (el && !el.disabled && e.pointerType === 'mouse') play('hover');
    });
    root.addEventListener('pointerleave', () => { hovered = null; });
    root.addEventListener('click', (e) => {
      const el = e.target.closest(UI_TARGETS);
      if (el && !el.disabled) play('click');
    });
  });

  // The case deck: how many cases, which pack and which gestures (the host picks in the lobby).
  function buildDeck() {
    $('deck-pack').innerHTML = `<option value="all">All three packs</option>${Cases.PACKS.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}`;
    $('deck-action').innerHTML = `<option value="mix">Shuffle all six</option>${Cases.ACTIONS.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}`;
  }
  $('start-btn').addEventListener('click', () => {
    Audio.wake();
    net.emit('startGame', startOptions());
  });
  $('again-btn').addEventListener('click', () => {
    Audio.wake();
    net.emit('startGame', startOptions());
  });
  $('rejoin-btn').addEventListener('click', () => {
    Audio.wake();
    state.away = false;
    $('rejoin-btn').style.display = 'none';
    enterGame();
    if (state.phase && state.game) applyPhase(state.phase, true);
    if (state.phase && state.phase.phase === 'results' && state.over) showResults(state.over);
  });
  $('leave-btn').addEventListener('click', () => {
    Audio.stopPodium();
    net.emit('leaveRoom');
    resetToSetup();
  });
  $('exit-btn').addEventListener('click', () => {
    Audio.stopPodium();
    state.over = null;
    showLobby();
    applyLobby({ ...state.lobby, hostId: state.hostId, roomCode: $('room-code-txt').textContent });
  });
  // Home: back to the lobby (still in the room; the show goes on until you press "Back to the show").
  $('game-home').addEventListener('click', () => {
    state.away = !!state.lobby.started;
    showLobby();
    $('rejoin-btn').style.display = state.away ? 'block' : 'none';
  });
  $('home-btn').addEventListener('click', () => {
    net.emit('leaveRoom');
    resetToSetup();
  });

  net.on('lobbyUpdate', (payload) => applyLobby(payload));
  net.on('disconnect', (reason) => {
    resetToSetup();
    showError(reason || 'Disconnected.');
  });
  net.on('status', (text) => {
    if ($('connecting-hint').style.display === 'block') $('connecting-hint').textContent = text;
    if ($('reconnect-hint').style.display === 'block') $('reconnect-hint').textContent = text;
  });
  net.on('reconnecting', (message) => {
    state.game = null;
    state.phase = null;
    state.away = false;
    showLobby();
    $('start-btn').hidden = true;
    $('deck').hidden = true;
    $('rejoin-btn').style.display = 'none';
    showError('');
    $('reconnect-hint').textContent = message;
    $('reconnect-hint').style.display = 'block';
  });
  net.on('rejoined', (res) => {
    $('reconnect-hint').style.display = 'none';
    handleJoinResponse(res);
  });

  $('copy-btn').addEventListener('click', async () => {
    const input = $('share-link');
    try {
      await navigator.clipboard.writeText(input.value);
    } catch {
      input.select();
      document.execCommand('copy');
    }
    $('copy-btn').textContent = 'Copied!';
    setTimeout(() => { $('copy-btn').textContent = 'Copy link'; }, 1500);
  });

  // Apps that embed the game pass their own session id as ?group=<id>; it's hashed into a 4-letter code.
  const GROUP_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  function groupRoom(id) {
    if (!id) return null;
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < id.length; i++) {
      const ch = id.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    let hash = 4294967296 * (2097151 & h2) + (h1 >>> 0);
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += GROUP_LETTERS[hash % GROUP_LETTERS.length];
      hash = Math.floor(hash / GROUP_LETTERS.length);
    }
    return code;
  }
  // Links like /sussmates/mate (or ?room=mate) open that room: join it if someone is hosting, otherwise host it.
  function enterRoomFromUrl() {
    const requested = PARAMS.get('room') || groupRoom(PARAMS.get('group'));
    if (!requested) return;
    if (!window.SussmatesNet.normaliseRoomName(requested)) {
      history.replaceState(null, '', basePath());
      return showError('Room names are 2-16 letters, numbers or dashes.');
    }
    state.linkRoom = true;
    $('lobby-card').classList.add('link-room');
    withName(() => {
      setConnecting(true);
      net.emit('enterRoom', requested, handleJoinResponse);
    });
  }



  // ---------- Game: phases from the host ----------

  net.on('gameStarted', (payload) => {
    Audio.stopPodium();
    state.away = false;
    state.over = null;
    state.game = { id: payload.game, totals: payload.totals || [] };
    applyLobby(payload);
    $('reconnect-hint').style.display = 'none';
    enterGame();
    if ((payload.lineup || []).includes(state.playerId) && camWanted && !Camera.on) startCamera();
    applyPhase(payload, true);
  });
  net.on('phase', (p) => {
    if (!state.game) return;
    applyPhase(p);
  });
  net.on('dossier', (d) => {
    cs.dossier = d;
    if (state.phase) renderDossier(state.phase);
  });
  net.on('frames', (batch) => {
    Object.entries(batch || {}).forEach(([id, data]) => { cs.frames[id] = data; });
    paintFrames();
  });
  net.on('snap', ({ case: c, id, data }) => {
    if (!state.phase || c !== state.phase.case) return;
    cs.snaps[id] = data;
    const tile = tileOf(id);
    if (tile) {
      tile.querySelector('.mug-freeze img').src = data;
      tile.classList.add('has-freeze');
    }
  });
  net.on('gameOver', (over) => {
    state.over = over;
    state.phase = { phase: 'results' };
    state.lobby.started = false;
    if (state.away) return;
    showResults(over);
  });

  // This case on this screen: the private file, the pictures and timers.
  const cs = { key: null, dossier: null, frames: {}, snaps: {}, timers: [], froze: false, lastFrame: 0, step: null, discussing: false, peeked: false };
  const later = (ms, fn) => cs.timers.push(setTimeout(fn, Math.max(0, ms)));
  const clearTimers = () => { cs.timers.forEach(clearTimeout); cs.timers = []; };
  const inLineup = (p) => !!(p && p.lineup && p.lineup.includes(state.playerId));
  const memberById = (id) => everyone().find((m) => m.id === id) || ((state.phase && state.phase.totals) || []).find((t) => t.id === id) || { id, name: 'Gone', color: '#777' };
  const tileOf = (id) => document.querySelector(`#lineup .mug[data-id="${CSS.escape(id)}"]`);

  function hideOverlays() {
    document.querySelectorAll('#game-view .overlay').forEach((o) => o.classList.remove('show'));
  }
  function clearGameScreens() {
    hideOverlays();
    clearTimers();
    $('case-view').hidden = true;
    $('countdown').classList.remove('show');
  }

  function applyPhase(p, force = false) {
    state.phase = p;
    if (p.totals) state.game.totals = p.totals;
    if (state.away) return;
    renderChips();
    if (p.phase === 'intro') {
      $('case-view').hidden = true;
      return showIntro(p);
    }
    hideIntro();
    if (['dossier', 'countdown', 'hold', 'reveal'].includes(p.phase)) showCase(p, force);
  }

  function renderChips() {
    const totals = ((state.game && state.game.totals) || []).slice().sort((a, b) => a.number - b.number);
    const chips = $('chips');
    chips.classList.toggle('many', totals.length > 6);
    chips.replaceChildren(...totals.map((t) => {
      const chip = document.createElement('div');
      chip.className = `chip-p${t.id === state.playerId ? ' you' : ''}`;
      chip.style.setProperty('--pc', t.color);
      chip.innerHTML = `${avatarImg(t.name, 'chip-av')}<span class="name">${esc(t.id === state.playerId ? 'You' : t.name)}</span><span class="score">${t.total}</span>`;
      return chip;
    }));
    const crowd = state.lobby.crowd.length;
    if (crowd) {
      const chip = document.createElement('div');
      chip.className = 'chip-p crowd';
      chip.textContent = `Gallery: ${crowd}`;
      chips.append(chip);
    }
  }

  // ---------- The briefing ----------
  const INTRO_RULES = [
    [1, 'Everyone gets a secret case file. Press and hold it to read (it stays sealed if you\'re screen-sharing).'],
    [6, 'One of you is the Mole. Their file has a different question, so they\'re faking it.'],
    [11, 'On 3, 2, 1, FREEZE, do the gesture to your camera and hold it.'],
    [16, 'Watch the lineup for late movers, wrong fingers and shifty eyes. Click a mugshot to accuse.'],
    [21, 'Detectives score for catching the Mole. The Mole scores for slipping away, or framing an innocent.'],
  ];
  let introKey = null;
  function showIntro(p) {
    $('intro-overlay').classList.add('show');
    $('intro-skip').hidden = !isHost();
    const key = `${state.game.id}:${p.phaseEndsAt}`;
    if (introKey === key) return;
    introKey = key;
    const started = p.phaseEndsAt - p.phaseMs;
    const elapsed = Math.max(0, (net.hostNow() - started) / 1000);
    $('intro-rules').replaceChildren(...INTRO_RULES.map(([at, text]) => {
      const li = document.createElement('li');
      li.textContent = text;
      li.style.animationDelay = `${Math.max(0, at - elapsed)}s`;
      return li;
    }));
    $('intro-cta').textContent = 'Trust nobody.';
    $('intro-cta').style.animationDelay = `${Math.max(0, 25 - elapsed)}s`;
    const bar = $('intro-progress');
    bar.style.transition = 'none';
    bar.style.width = `${Math.min(100, (elapsed * 1000 / p.phaseMs) * 100)}%`;
    void bar.offsetWidth;
    bar.style.transition = `width ${Math.max(0, p.phaseMs / 1000 - elapsed)}s linear`;
    bar.style.width = '100%';
    play('typing', 10);
  }
  function hideIntro() {
    $('intro-overlay').classList.remove('show');
    introKey = null;
  }
  $('intro-skip').addEventListener('click', () => net.emit('input', { type: 'skipIntro' }));

  // ---------- The gesture: silhouettes (your LEFT is on the left of your own mirrored picture) ----------
  const HAND = '#e3b04b';
  function gestureSvg(action) {
    const body = '<circle cx="50" cy="38" r="15" fill="currentColor"/><path d="M18 100c2-22 15-34 32-34s30 12 32 34z" fill="currentColor"/>';
    const hand = (x, y) => `<rect x="${x - 7}" y="${y - 8}" width="14" height="16" rx="5" fill="${HAND}"/>`;
    const pieces = {
      raise_hand: `<path d="M28 74 L24 20" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>${hand(24, 14)}`,
      count_fingers: `<g stroke="${HAND}" stroke-width="3.4" stroke-linecap="round"><path d="M44 72V60M49 72V57M54 72V58M59 72V61"/></g>${hand(51, 78)}`,
      thumbs_vote: `<path d="M50 70V58" stroke="${HAND}" stroke-width="5" stroke-linecap="round"/>${hand(50, 78)}`,
      cover_left_eye: `<path d="M24 80 L40 40" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>${hand(43, 35)}`,
      cover_left_ear: `<path d="M20 82 L30 46" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>${hand(33, 40)}`,
      cover_mouth: `<path d="M30 82 L46 52" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>${hand(50, 46)}`,
    };
    const leftTag = /left/.test(action) ? '<text x="4" y="18" font-size="16" font-family="Oswald, sans-serif" font-weight="700" fill="#c8102e">L</text>' : '';
    return `<svg viewBox="0 0 100 100">${body}${pieces[action] || ''}${leftTag}</svg>`;
  }

  // ---------- A case ----------
  const PHASE_TITLE = {
    dossier: 'Read your case file',
    countdown: 'Get into position...',
    hold: 'Hold the pose! Find the Mole.',
    reveal: 'The verdict',
  };

  function showCase(p, force) {
    $('case-view').hidden = false;
    const key = `${state.game.id}:${p.case}`;
    if (cs.key !== key) {
      clearTimers();
      cs.key = key;
      cs.snaps = {};
      cs.froze = false;
      cs.step = null;
      cs.discussing = false;
      cs.peeked = false;
      if (cs.dossier && cs.dossier.case !== p.case) cs.dossier = null;
      buildLineup(p);
      $('verdict').hidden = true;
      setSealed(true);
      play('folder');
    }
    if (cs.step !== p.phase || force) {
      const from = cs.step;
      cs.step = p.phase;
      if (p.phase === 'countdown') announce('3, 2, 1, freeze! Do the gesture and hold it.');
      if (p.phase === 'hold' && from !== 'hold') freezeFlash();
      if (p.phase === 'reveal') runReveal(p);
    }
    $('case-no').innerHTML = `Case <b>${p.case}</b> of ${p.cases}`;
    $('case-phase').textContent = PHASE_TITLE[p.phase] || '';
    const a = Cases.action(p.action);
    if (a) {
      $('action-icon').innerHTML = gestureSvg(a.id);
      $('action-name').textContent = a.name;
      $('action-help').textContent = a.help;
    }
    renderDossier(p);
    renderLineup(p);
    const playing = inLineup(p);
    const ready = (p.ready || []).includes(state.playerId);
    $('ready-btn').hidden = !(p.phase === 'dossier' && playing && !ready);
    $('practice-done').hidden = !(p.phase === 'hold' && p.practice && isHost());
    $('case-help').innerHTML = !playing && p.phase !== 'reveal' ? "You're in the gallery: watch the lineup and spot the Mole."
      : p.phase === 'dossier' ? (ready ? `Ready. Waiting for the others (${(p.ready || []).length}/${p.lineup.length})...` : 'Read your file, then get your hand ready. It starts on FREEZE.')
        : p.phase === 'countdown' ? 'On FREEZE: do it and hold it.'
          : p.phase === 'hold' && p.practice ? 'Hold the pose and check how you look on camera. Real games have a Mole to catch here.'
          : p.phase === 'hold' ? (p.accusations && p.accusations[state.playerId] ? `You accused <b>${esc(memberById(p.accusations[state.playerId]).name)}</b>. Click another mugshot to change your mind.` : 'Keep holding the pose. Click a mugshot to accuse your suspect.')
            : '';
  }

  function buildLineup(p) {
    const box = $('lineup');
    box.classList.toggle('many', p.lineup.length > 6);
    box.classList.toggle('lots', p.lineup.length > 9);
    box.replaceChildren(...p.lineup.map((id, i) => {
      const m = memberById(id);
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = `mug${id === state.playerId ? ' me' : ''}`;
      tile.dataset.id = id;
      tile.style.setProperty('--pc', m.color);
      tile.setAttribute('aria-label', `${m.name}${id === state.playerId ? ' (you)' : ''}`);
      const live = id === state.playerId ? '<canvas class="mug-live" width="320" height="240"></canvas>' : '<img class="mug-live" alt="">';
      tile.innerHTML = `<span class="mug-flash"></span><span class="mug-tag" aria-hidden="true">Suspect</span><span class="mug-wall"></span><span class="mug-avatar">${avatarImg(m.name)}</span>${live}
        <span class="mug-freeze"><img alt=""><small>At freeze</small></span>
        <span class="mug-plate"><b>No. ${String(1000 + (m.number || i + 1) * 37).slice(-4)}</b> ${esc(id === state.playerId ? `${m.name} (you)` : m.name)}</span>
        <span class="mug-tick" aria-hidden="true">Ready</span>
        <span class="mug-votes"></span>
        <span class="mug-stamp" aria-hidden="true"></span>
        <span class="mug-points"></span>`;
      tile.addEventListener('click', () => accuse(id));
      return tile;
    }));
    paintFrames();
    requestAnimationFrame(fitLineup);
  }

  // The biggest mugshots that fit: try every column count for the space under the brief.
  function fitLineup() {
    const box = $('lineup');
    const n = box.children.length;
    if (!n || $('case-view').hidden) return;
    const zoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
    const width = box.clientWidth;
    const top = box.getBoundingClientRect().top;
    // At the verdict the evidence and crime board need room below.
    const height = Math.max(240, innerHeight / zoom - top / zoom - ($('verdict').hidden ? 110 : 300));
    const gap = 12;
    let best = { cols: 1, w: 0 };
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      const w = Math.min((width - gap * (cols - 1)) / cols, ((height - gap * (rows - 1)) / rows) * 4 / 3);
      if (w > best.w) best = { cols, w };
    }
    box.style.setProperty('--cols', best.cols);
    box.style.setProperty('--tile', `${Math.floor(best.w)}px`);
  }
  window.addEventListener('resize', fitLineup);

  function paintFrames() {
    Object.entries(cs.frames).forEach(([id, data]) => {
      if (id === state.playerId) return;
      const tile = tileOf(id);
      if (!tile) return;
      const img = tile.querySelector('img.mug-live');
      if (img.getAttribute('src') !== data) img.src = data;
      tile.classList.add('has-live');
    });
  }

  function renderLineup(p) {
    const accusations = p.phase === 'hold' ? p.accusations || {} : p.phase === 'reveal' && p.result ? p.result.accusations : {};
    const mine = accusations[state.playerId];
    const canAccuse = p.phase === 'hold' && inLineup(p);
    const by = {};
    Object.entries(accusations).forEach(([a, t]) => { (by[t] = by[t] || []).push(a); });
    document.querySelectorAll('#lineup .mug').forEach((tile) => {
      const id = tile.dataset.id;
      tile.disabled = !canAccuse || id === state.playerId;
      tile.classList.toggle('ready', p.phase === 'dossier' && (p.ready || []).includes(id));
      tile.classList.toggle('suspect', !!mine && mine === id);
      tile.classList.toggle('lamp', p.phase === 'hold' || p.phase === 'countdown');
      const accusers = by[id] || [];
      const box = tile.querySelector('.mug-votes');
      const sig = accusers.join(',');
      if (box.dataset.sig !== sig) {
        box.dataset.sig = sig;
        box.innerHTML = accusers.length ? `<b>${accusers.length}</b>${accusers.map((a) => avatarImg(memberById(a).name, 'vote-av', memberById(a).color)).join('')}` : '';
      }
    });
  }

  function accuse(id) {
    const p = state.phase;
    if (!p || p.phase !== 'hold' || !inLineup(p) || id === state.playerId) return;
    const current = p.accusations && p.accusations[state.playerId];
    const target = current === id ? null : id;
    net.emit('input', { type: 'accuse', case: p.case, target });
    // Show it straight away; the host's update follows.
    const accusations = { ...(p.accusations || {}) };
    if (target) accusations[state.playerId] = target;
    else delete accusations[state.playerId];
    if (state.phase === p) {
      state.phase = { ...p, accusations };
      showCase(state.phase);
    }
    play(target ? 'stamp' : 'click');
  }

  // ---------- Your case file (sealed until you press and hold; a quick tap keeps it open) ----------
  function setSealed(sealed) {
    $('dossier').classList.toggle('sealed', sealed);
    $('dossier-seal').textContent = sealed ? 'Press and hold to unseal' : 'Tap to seal it again';
    $('dossier').setAttribute('aria-expanded', String(!sealed));
  }
  function renderDossier(p) {
    const d = cs.dossier && cs.dossier.case === p.case ? cs.dossier : null;
    const box = $('dossier');
    const playing = inLineup(p);
    box.hidden = p.phase === 'reveal' || !playing;
    box.classList.toggle('mole', !!d && d.role === 'mole');
    if (!d) {
      $('dossier-role').textContent = 'Case file';
      $('dossier-text').textContent = 'Waiting for your file...';
      $('dossier-note').textContent = '';
      $('dossier-stamp').textContent = 'TOP SECRET';
      return;
    }
    const full = Cases.fullText(d.action, d.prompt);
    if (d.practice) {
      $('dossier-stamp').textContent = 'PRACTICE';
      $('dossier-role').textContent = 'Practice case';
      $('dossier-text').textContent = full;
      $('dossier-note').textContent = `No Mole this time. Do it on FREEZE and check your pose in the lineup. (The Mole would have had: "${Cases.fullText(d.action, d.decoy)}")`;
      return;
    }
    if (d.role === 'mole') {
      $('dossier-stamp').textContent = 'THE MOLE';
      $('dossier-role').textContent = "You're the Mole";
      $('dossier-text').textContent = `The detectives got a different question. Your cover story: ${full}`;
      $('dossier-note').textContent = `Keep your alibi straight on camera: blend in, then point the finger at someone else.${d.partners.length ? ` Your accomplice: ${d.partners.map((m) => m.name).join(', ')}.` : ''}`;
    } else {
      $('dossier-stamp').textContent = 'EYES ONLY';
      $('dossier-role').textContent = 'Detective';
      $('dossier-text').textContent = full;
      $('dossier-note').textContent = `${d.moles > 1 ? `${d.moles} of these mugs have` : 'One of these mugs has'} a different file. Do it on FREEZE, hold it, and watch who's faking.`;
    }
  }
  let peekStart = 0;
  let peekOpen = false;
  function unseal() {
    if (!$('dossier').classList.contains('sealed')) return;
    setSealed(false);
    if (!cs.peeked) { cs.peeked = true; play('typing', 8); } else play('folder');
  }
  $('dossier').addEventListener('pointerdown', (e) => {
    peekStart = performance.now();
    peekOpen = !$('dossier').classList.contains('sealed');
    unseal();
    try { $('dossier').setPointerCapture(e.pointerId); } catch { /* fine */ }
  });
  const endPeek = () => {
    if (!peekStart) return;
    const held = performance.now() - peekStart;
    peekStart = 0;
    // A long press was a peek: seal it again. A quick tap toggles it.
    if (held > 350 || peekOpen) setSealed(true);
  };
  $('dossier').addEventListener('pointerup', endPeek);
  $('dossier').addEventListener('pointercancel', endPeek);
  $('dossier').addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) unseal(); } });
  $('dossier').addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') setSealed(true); });

  // Practice: the host ends the hold when they're happy with their pose.
  $('practice-done').addEventListener('click', () => {
    const p = state.phase;
    if (!p || p.phase !== 'hold') return;
    net.emit('input', { type: 'next', case: p.case });
    $('practice-done').hidden = true;
    play('key', true);
  });

  $('ready-btn').addEventListener('click', () => {
    const p = state.phase;
    if (!p || p.phase !== 'dossier') return;
    net.emit('input', { type: 'ready', case: p.case });
    $('ready-btn').hidden = true;
    play('key', true);
  });

  // ---------- 3, 2, 1, FREEZE ----------
  let lastCount = null;
  function runCountdown(p) {
    const left = p.phaseEndsAt - net.hostNow();
    const n = left > 2400 ? 3 : left > 1200 ? 2 : left > 0 ? 1 : 0;
    if (n && lastCount !== `${cs.key}:${n}`) {
      lastCount = `${cs.key}:${n}`;
      $('countdown-num').textContent = String(n);
      $('countdown').classList.add('show');
      replay($('countdown-num'), 'pop');
      play('tick', n);
    }
    if (left <= 0) snapFreeze(p);
  }
  function snapFreeze(p) {
    if (cs.froze) return;
    cs.froze = true;
    $('countdown').classList.add('show');
    $('countdown-num').textContent = 'FREEZE!';
    replay($('countdown-num'), 'pop');
    setTimeout(() => $('countdown').classList.remove('show'), 1000);
    play('shutter');
    replay($('flash'), 'go');
    if (!inLineup(p) || !Camera.on) return;
    // A beat after FREEZE, so hands have arrived.
    setTimeout(() => {
      const data = Camera.lineupImage(360, Engine.MAX_SNAP_CHARS - 4000);
      if (data) net.emit('input', { type: 'snap', case: p.case, data });
    }, 350);
  }
  function freezeFlash() {
    if (!cs.froze && state.phase) snapFreeze(state.phase);
    document.querySelectorAll('#lineup .mug').forEach((t) => replay(t, 'flashed'));
  }

  // ---------- The reveal ----------
  function runReveal(p) {
    const r = p.result;
    if (!r) return;
    $('countdown').classList.remove('show');
    const elapsed = Math.max(0, (net.hostNow() - (p.phaseEndsAt - p.phaseMs)) / 1000);
    const k = elapsed < 1 ? 1 : 0; // late arrivals see it settled
    $('verdict').hidden = false;
    requestAnimationFrame(fitLineup);
    $('verdict-prompt').textContent = Cases.fullText(r.action, r.prompt);
    $('verdict-decoy').textContent = Cases.fullText(r.action, r.decoy);
    $('decoy-tag').textContent = r.practice ? 'The Mole would have had' : "The Mole's cover story";
    $('verdict-banner').innerHTML = '';
    $('crimeboard').innerHTML = '';
    if (k) play('sting');
    const tiles = () => [...document.querySelectorAll('#lineup .mug')];
    later(k * 1500, () => {
      tiles().forEach((tile) => {
        const id = tile.dataset.id;
        const mole = r.moles.includes(id);
        const stamp = tile.querySelector('.mug-stamp');
        tile.classList.add('revealed');
        tile.classList.toggle('is-mole', mole);
        tile.classList.toggle('busted', r.busted.includes(id));
        tile.classList.toggle('framed', r.framed === id);
        stamp.textContent = r.practice ? 'Practice' : mole ? (r.busted.includes(id) ? 'Guilty' : 'The Mole') : r.framed === id ? 'Framed' : 'Clean';
        replay(stamp, 'thud');
      });
      if (k && !r.practice) play(r.busted.length ? 'busted' : 'escaped');
      if (k) later(250, () => play('stamp'));
    });
    later(k * 2800, () => {
      const names = (ids) => ids.map((id) => (id === state.playerId ? 'You' : memberById(id).name)).join(' & ');
      const were = (ids) => (ids.length > 1 || ids[0] === state.playerId ? 'were' : 'was');
      const escaped = r.moles.filter((id) => !r.busted.includes(id));
      const lines = [];
      if (r.practice) {
        const short = Engine.SCORING_PLAYERS - p.lineup.length;
        lines.push(`<b>Practice case.</b> No Mole, no points. Invite ${short > 1 ? `${short} more mates` : 'one more mate'} to play for real.`);
      }
      if (r.busted.length) lines.push(`<b>Busted!</b> ${esc(names(r.busted))} ${were(r.busted)} the Mole.`);
      if (escaped.length) lines.push(`<b>Got away!</b> ${esc(names(escaped))} ${were(escaped)} the Mole and slipped out the back.`);
      if (r.unanimous) lines.push(`Unanimous bust: +${Engine.UNANIMOUS_BONUS} to every detective.`);
      if (r.framed) lines.push(`${esc(names([r.framed]))} got framed: +${Engine.FRAME_POINTS} to the Mole.`);
      $('verdict-banner').innerHTML = lines.map((l) => `<p>${l}</p>`).join('');
      tiles().forEach((tile) => {
        const pts = r.points[tile.dataset.id] || 0;
        tile.querySelector('.mug-points').textContent = pts ? `+${pts}` : '';
      });
      renderCrimeboard(p);
      if (k && (r.points[state.playerId] || 0) > 0) play('points');
      announce(`${$('verdict-banner').textContent} The real case: ${$('verdict-prompt').textContent}`);
    });
    later(k * 4200, () => { cs.discussing = true; });
  }

  function renderCrimeboard(p) {
    const r = p.result;
    const rows = (p.totals || []).slice().sort((a, b) => b.total - a.total || a.number - b.number);
    $('crimeboard').innerHTML = `<p class="board-title">The crime board</p>${rows.map((t, i) => `<div class="board-row" style="--pc:${t.color};animation-delay:${0.06 * i}s">`
      + `<span class="pl">${i + 1}</span>${avatarImg(t.name, 'board-av', t.color)}<span class="nm">${esc(t.id === state.playerId ? `${t.name} (you)` : t.name)}</span>`
      + `<span class="gain">${r.points[t.id] ? `+${r.points[t.id]}` : ''}</span><span class="tot">${t.total}</span></div>`).join('')}`;
  }

  // The corner: the countdown; at the reveal, Continue for players (the host moves everyone on at once).
  function tickCorner(p) {
    const clock = $('clock');
    const btn = $('next-btn');
    const left = Math.max(0, p.phaseEndsAt - net.hostNow());
    const secs = Math.ceil(left / 1000);
    if (p.phase === 'reveal' && cs.discussing && inLineup(p)) {
      clock.textContent = '';
      btn.hidden = false;
      $('next-secs').textContent = String(Math.max(1, secs));
      const ready = p.ready || [];
      const waiting = !isHost() && ready.includes(state.playerId);
      $('next-label').textContent = waiting ? `Ready ${ready.length}/${p.lineup.length}` : 'Continue';
      btn.classList.toggle('waiting', waiting);
      btn.disabled = waiting;
    } else {
      btn.hidden = true;
      clock.textContent = p.phase === 'countdown' ? '' : String(secs);
      clock.classList.toggle('panic', p.phase === 'hold' && secs <= 5);
    }
  }
  $('next-btn').addEventListener('click', () => {
    const p = state.phase;
    if (!p || p.phase !== 'reveal') return;
    if (isHost()) $('next-btn').hidden = true;
    net.emit('input', { type: 'next', case: p.case });
  });

  // Every frame: your own live mugshot, the clock, the countdown, and a small picture to the host a few times a second.
  (function caseLoop() {
    requestAnimationFrame(caseLoop);
    const p = state.phase;
    if (!p || state.away || $('case-view').hidden) return;
    const mine = document.querySelector('#lineup .mug.me canvas.mug-live');
    if (mine) {
      const on = Camera.drawLineup(mine);
      mine.closest('.mug').classList.toggle('has-live', on);
    }
    if (p.phase === 'countdown') runCountdown(p);
    tickCorner(p);
    const now = performance.now();
    if (inLineup(p) && Camera.on && now - cs.lastFrame >= Engine.FRAME_MS) {
      cs.lastFrame = now;
      const data = Camera.lineupImage(192, Engine.MAX_FRAME_CHARS - 2000);
      if (data) net.emit('input', { type: 'frame', data });
    }
  })();

  // Black and white (on by default), remembered on this device.
  const BW_KEY = 'sussmates-bw';
  let bw = true;
  try { bw = localStorage.getItem(BW_KEY) !== 'off'; } catch { /* private mode */ }
  function applyBw() {
    document.body.classList.toggle('noir-bw', bw);
    $('bw-toggle').setAttribute('aria-pressed', String(bw));
    $('bw-toggle').classList.toggle('off', !bw);
    $('bw-toggle').title = `Black and white ${bw ? 'on' : 'off'} (click for ${bw ? 'colour' : 'black and white'})`;
  }
  $('bw-toggle').addEventListener('click', (e) => {
    bw = !bw;
    try { localStorage.setItem(BW_KEY, bw ? 'on' : 'off'); } catch { /* private mode */ }
    applyBw();
    if (e.detail) e.currentTarget.blur();
  });
  applyBw();

  // Rain running down the window.
  (function weather() {
    const c = $('weather');
    const ctx = c.getContext('2d');
    if (reduceMotion()) return;
    const drops = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), v: 0.004 + Math.random() * 0.01, l: 10 + Math.random() * 26 }));
    let last = 0;
    (function frame(t) {
      requestAnimationFrame(frame);
      if (t - last < 33) return;
      last = t;
      if (c.width !== innerWidth || c.height !== innerHeight) { c.width = innerWidth; c.height = innerHeight; }
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.strokeStyle = 'rgba(200, 210, 220, 0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      drops.forEach((d) => {
        d.y += d.v;
        if (d.y > 1.05) { d.y = -0.05; d.x = Math.random(); }
        const x = d.x * c.width;
        const y = d.y * c.height;
        ctx.moveTo(x, y);
        ctx.lineTo(x - d.l * 0.12, y + d.l);
      });
      ctx.stroke();
    })(0);
  })();

  // ---------- Final verdict ----------
  function updateResultsButtons() {
    $('again-btn').style.display = isHost() ? 'block' : 'none';
    const host = everyone().find((m) => m.id === state.hostId);
    $('results-wait').textContent = isHost() ? '' : `${host ? host.name : 'The host'} can reopen the case.`;
  }
  function showResults({ standings, winnerIds, mostWanted }) {
    clearGameScreens();
    const winners = standings.filter((r) => winnerIds.includes(r.id));
    let title = standings.length < Engine.SCORING_PLAYERS ? 'Practice over. Round up 3 or more suspects to play for real.' : 'Nobody scored. The whole precinct is under investigation.';
    if (winners.length === 1) title = winners[0].id === state.playerId ? "You're the Chief Detective!" : `${winners[0].name} is the Chief Detective!`;
    else if (winners.length > 1) title = `A tie! ${winners.map((w) => nameOf(w)).join(' & ')} share the badge.`;
    $('results-title').textContent = title;
    const places = standings.map((r, i) => (i && r.total === standings[i - 1].total ? null : i + 1));
    for (let i = 1; i < places.length; i++) if (places[i] === null) places[i] = places[i - 1];
    const ranked = standings.map((r, i) => ({ ...r, place: places[i] }));
    const display = ranked.length >= 2 ? [ranked[1], ranked[0], ...ranked.slice(2)] : ranked;
    const HEIGHTS = { 1: 150, 2: 112, 3: 84, 4: 62 };
    $('podium').classList.toggle('many', display.length > 5);
    $('podium').replaceChildren(...display.map((r, i) => {
      const step = document.createElement('div');
      step.className = 'step';
      step.style.setProperty('--pc', r.color);
      step.style.animationDelay = `${0.15 * (display.length - i)}s`;
      step.innerHTML = `<span class="avatar">${avatarImg(r.name, r.place === 1 ? 'hello' : '')}</span><span class="who">${esc(nameOf(r))}</span>`
        + `<div class="block" style="height:${HEIGHTS[r.place] || 50}px"><span class="place">${r.place}</span><span class="avg">${r.total}</span></div>`;
      return step;
    }));
    const smooth = standings.filter((r) => r.escapes > 0).sort((a, b) => b.escapes - a.escapes)[0];
    const wanted = standings.filter((r) => (mostWanted || []).includes(r.id));
    $('awards').innerHTML = [
      wanted.length && `<div class="award wanted"><span>Most Wanted</span><b>${esc(wanted.map(nameOf).join(' & '))}</b><small>${wanted[0].accused} accusation${wanted[0].accused === 1 ? '' : 's'}</small></div>`,
      smooth && `<div class="award smooth"><span>Smoothest Mole</span><b>${esc(nameOf(smooth))}</b><small>got away ${smooth.escapes} time${smooth.escapes === 1 ? '' : 's'}</small></div>`,
    ].filter(Boolean).join('');
    updateResultsButtons();
    $('results-overlay').classList.add('show');
    play('stamp');
    if (winners.length) confetti();
    Audio.podium(null);
    announce(`${title} ${standings.map((r) => `${r.name} ${r.total}`).join(', ')}.`);
  }

  function confetti() {
    const box = $('confetti');
    if (reduceMotion()) return;
    const colours = ['#f1ead8', '#e3b04b', '#8d8a82', '#c8102e', '#2b2b2b'];
    for (let i = 0; i < 120; i++) {
      const c = document.createElement('div');
      c.className = 'confetto';
      c.style.left = `${Math.random() * 100}%`;
      c.style.background = colours[i % colours.length];
      c.style.setProperty('--dx', `${(Math.random() - 0.5) * 300}px`);
      c.style.setProperty('--rot', `${Math.random() * 1440 - 720}deg`);
      c.style.animationDuration = `${2.4 + Math.random() * 2.2}s`;
      c.style.animationDelay = `${Math.random() * 0.8}s`;
      box.append(c);
    }
    setTimeout(() => box.replaceChildren(), 5600);
  }

  if (DEBUG) {
    window.__sussmatesDebug = { state, net, cs, Audio, Camera, accuse };
    $('debug-info').hidden = false;
    setInterval(() => { $('debug-info').textContent = `${(state.playerId || '-').slice(-6)} ${state.phase ? state.phase.phase : '-'} c${state.phase ? state.phase.case || 0 : 0} ${cs.dossier ? cs.dossier.role : ''}`; }, 500);
  }

  buildSlots();
  renderSlots();
  buildDeck();
  enterRoomFromUrl();
})();
