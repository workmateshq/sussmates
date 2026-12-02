// Sussmates sound: noir effects synthesised with the Web Audio API (typewriter keys, flashbulb and shutter, rubber
// stamps, a brassy sting) plus the podium golf clap recording. One mute toggle, remembered on this device.
(function (root) {
  const MUTE_KEY = 'sussmates-muted';
  let ac = null;
  let out = null;
  let muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* private mode */ }

  function ctx() {
    if (!ac) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      ac = new Ctx({ latencyHint: 'interactive' });
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.ratio.value = 4;
      comp.connect(ac.destination);
      out = ac.createGain();
      out.gain.value = muted ? 0 : 0.8;
      out.connect(comp);
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  }
  // Browsers only allow sound after a tap or key press.
  ['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, () => { if (!ac || ac.state !== 'running') ctx(); }, true));
  const ready = () => !muted && ac && ac.state === 'running';

  function env(t, peak, attack, decay, dest = out) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(dest);
    return g;
  }
  function tone(t, type, f0, f1, dur, peak, attack = 0.005) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(env(t, peak, attack, dur));
    o.start(t);
    o.stop(t + attack + dur + 0.05);
    return o;
  }
  let noiseBuf = null;
  function noise(t, dur, type, freq, peak, q = 1) {
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    src.connect(f).connect(env(t, peak, 0.002, dur));
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  const sfx = {
    hover() { tone(ac.currentTime, 'sine', 1700, 1500, 0.03, 0.04, 0.002); },
    // A typewriter key: a sharp clack with a little body (bell: the carriage return's ding).
    key(bell = false) {
      const t = ac.currentTime;
      noise(t, 0.025, 'bandpass', 2600 + Math.random() * 900, 0.32, 1.4);
      tone(t, 'square', 180, 120, 0.02, 0.06, 0.001);
      if (bell) tone(t + 0.03, 'sine', 2637, 2637, 0.5, 0.06, 0.002);
    },
    click() { sfx.key(); },
    // A few keys in a burst (a line being typed).
    typing(n = 6) {
      for (let i = 0; i < n; i++) setTimeout(() => { if (ready()) sfx.key(); }, i * (55 + Math.random() * 45));
    },
    // The countdown: a deep wooden knock; the last one higher.
    tick(n) {
      const t = ac.currentTime;
      tone(t, 'sine', n === 1 ? 520 : 330, n === 1 ? 480 : 300, 0.12, 0.28, 0.002);
      noise(t, 0.03, 'lowpass', 900, 0.25, 1);
    },
    // FREEZE: a flashbulb (a whine and a pop) and the camera shutter.
    shutter() {
      const t = ac.currentTime;
      tone(t, 'sine', 1800, 5200, 0.08, 0.05, 0.004);
      noise(t + 0.06, 0.12, 'highpass', 3000, 0.4, 0.6);
      noise(t + 0.06, 0.09, 'bandpass', 2400, 0.4, 0.9);
      tone(t + 0.06, 'square', 2200, 1400, 0.012, 0.12, 0.001);
      tone(t + 0.13, 'square', 1800, 1200, 0.012, 0.1, 0.001);
    },
    // A heavy rubber stamp on paper.
    stamp() {
      const t = ac.currentTime;
      tone(t, 'sine', 110, 45, 0.25, 0.7, 0.002);
      noise(t, 0.07, 'lowpass', 1100, 0.45, 0.8);
      noise(t + 0.01, 0.035, 'highpass', 3800, 0.16, 0.7);
    },
    // Opening the manila folder: a papery swish.
    folder() {
      const t = ac.currentTime;
      noise(t, 0.22, 'bandpass', 1600, 0.16, 0.6);
      noise(t + 0.05, 0.18, 'highpass', 4200, 0.06, 0.5);
    },
    // The reveal: a low, smoky muted-brass minor chord.
    sting() {
      const t = ac.currentTime + 0.02;
      [[110, 0.09], [130.81, 0.07], [164.81, 0.06], [196, 0.05]].forEach(([f, p], i) => {
        const o = ac.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        const lp = ac.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(400, t);
        lp.frequency.linearRampToValueAtTime(1300, t + 0.4);
        lp.frequency.linearRampToValueAtTime(500, t + 1.8);
        o.connect(lp).connect(env(t + i * 0.03, p, 0.06, 1.9));
        o.start(t);
        o.stop(t + 2.2);
      });
    },
    // Busted: two short police-siren swoops.
    busted() {
      const t = ac.currentTime;
      [0, 0.45].forEach((d) => tone(t + d, 'triangle', 700, 1050, 0.4, 0.07, 0.03));
    },
    // The Mole got away: a sly walking-bass slide down.
    escaped() {
      const t = ac.currentTime;
      [[196, 0], [174.61, 0.16], [155.56, 0.32], [130.81, 0.5]].forEach(([f, d]) => tone(t + d, 'triangle', f, f * 0.98, 0.18, 0.2, 0.01));
    },
    points() { tone(ac.currentTime, 'sine', 880, 1320, 0.08, 0.08, 0.003); },
  };

  // Recorded sounds (sound/*.mp3).
  const samples = {};
  const loading = {};
  function load(name) {
    const a = ctx();
    if (!a) return Promise.resolve(null);
    if (!loading[name]) {
      loading[name] = fetch(`sound/${name}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
        .then((ab) => new Promise((res, rej) => a.decodeAudioData(ab, res, rej)))
        .then((b) => { samples[name] = b; return b; })
        .catch(() => { delete loading[name]; return null; });
    }
    return loading[name];
  }
  let playing = [];
  let podiumToken = 0;
  const WINNER_VO_DELAY = 2.2;

  const Audio = {
    get muted() { return muted; },
    setMuted(on) {
      muted = !!on;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* private mode */ }
      if (out && ac) out.gain.setTargetAtTime(muted ? 0 : 0.8, ac.currentTime, 0.02);
      if (muted && root.speechSynthesis) root.speechSynthesis.cancel();
    },
    play(name, ...args) {
      if (!ready() || !sfx[name]) return;
      try { sfx[name](...args); } catch (err) { console.warn('Sound failed', name, err); }
    },
    preload(names = []) { ['golf-clap', ...names].forEach(load); },
    // A short recorded effect, if it's loaded (returns false otherwise).
    sample(name, level = 1) {
      const buf = samples[name];
      if (!ready() || !buf) return false;
      const src = ac.createBufferSource();
      src.buffer = buf;
      const g = ac.createGain();
      g.gain.value = level;
      src.connect(g).connect(out);
      src.start();
      return true;
    },
    // A voiceover from `offset` seconds in (late joiners pick it up mid-way). Returns stop(); the sound toggle
    // mutes it like everything else.
    voice(name, offset = 0) {
      let src = null;
      let gain = null;
      let stopped = false;
      const asked = performance.now();
      load(name).then((buf) => {
        const a = ctx();
        // Still loading when it was due: pick it up where it should be by now, so it stays in time with the screen.
        offset += (performance.now() - asked) / 1000;
        if (stopped || !buf || !a || offset >= buf.duration - 0.3) return;
        src = a.createBufferSource();
        src.buffer = buf;
        gain = a.createGain();
        gain.gain.value = 1.1;
        src.connect(gain).connect(out);
        src.start(a.currentTime + 0.02, Math.max(0, offset));
      });
      return () => {
        stopped = true;
        if (!src || !ac) return;
        const n = ac.currentTime;
        gain.gain.setValueAtTime(gain.gain.value, n);
        gain.gain.linearRampToValueAtTime(0.0001, n + 0.25);
        try { src.stop(n + 0.3); } catch { /* already stopped */ }
      };
    },
    // The podium: the golf clap, then (when there's a real winner) the winner voiceover a couple of seconds in,
    // with the clap dipping under it. Waits for the files and wakes the audio up so the voiceover always plays.
    async podium(voName) {
      Audio.stopPodium();
      const token = podiumToken;
      const a = ctx();
      if (!a) return;
      if (a.state !== 'running') await a.resume().catch(() => {});
      const [clap, vo] = await Promise.all([load('golf-clap'), voName ? load(voName) : null]);
      if (token !== podiumToken || !ready()) return;
      const t = a.currentTime + 0.05;
      const clapGain = a.createGain();
      clapGain.connect(out);
      if (vo) {
        const v = t + WINNER_VO_DELAY;
        clapGain.gain.setValueAtTime(1, v - 0.2);
        clapGain.gain.linearRampToValueAtTime(0.25, v + 0.15);
      }
      const voGain = a.createGain();
      voGain.gain.value = 1.1;
      voGain.connect(out);
      [[clap, t, clapGain], [vo, t + WINNER_VO_DELAY, voGain]].forEach(([buf, at, dest]) => {
        if (!buf) return;
        const src = a.createBufferSource();
        src.buffer = buf;
        src.connect(dest);
        src.start(at);
        playing.push(src);
      });
    },
    stopPodium() {
      podiumToken += 1;
      playing.forEach((s) => { try { s.stop(); } catch { /* done */ } });
      playing = [];
    },
    wake: ctx,
  };

  root.SussmatesAudio = Audio;
})(window);
