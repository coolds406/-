// 소리: 파일 없이 Web Audio로 직접 만든다 (용량 0, 저작권 걱정 없음).
// · 효과음: 베기·타격·활·마법(불·얼음·번개·빛·어둠·독)·회복·발소리·동전·레벨업 …
// · 환경음: 바람(지역마다 다르게), 숲의 새소리, 묘지의 까마귀, 고원의 눈보라
// · 음악: 지역마다 다른 화음으로 천천히 바뀌는 배경 음악, 보스와 싸울 때는 북소리가 붙는다
// 모바일 브라우저는 사람이 화면을 눌러야 소리를 켤 수 있으므로 unlock()을 첫 클릭에서 부른다.

type Mood = 'town' | 'forest' | 'grave' | 'frost' | 'ruins' | 'boss' | 'calm';

const MOODS: Record<Mood, { chords: number[][]; bpm: number; wave: OscillatorType; cutoff: number; bright: number; drums?: boolean }> = {
  // 화음은 MIDI 음 번호. 천천히 하나씩 넘어간다
  town: { chords: [[53, 57, 60, 65], [48, 55, 60, 64], [50, 57, 62, 65], [46, 53, 58, 62]], bpm: 60, wave: 'triangle', cutoff: 1800, bright: 0.6 },
  forest: { chords: [[50, 57, 62, 65], [46, 53, 58, 62], [48, 55, 60, 64], [45, 52, 57, 61]], bpm: 54, wave: 'triangle', cutoff: 1300, bright: 0.45 },
  grave: { chords: [[45, 52, 57, 60], [44, 51, 56, 60], [41, 48, 53, 57], [40, 47, 52, 56]], bpm: 46, wave: 'sawtooth', cutoff: 700, bright: 0.25 },
  frost: { chords: [[52, 59, 64, 67], [48, 55, 64, 67], [55, 62, 67, 71], [50, 57, 62, 66]], bpm: 50, wave: 'sine', cutoff: 2400, bright: 0.7 },
  ruins: { chords: [[40, 47, 52, 55], [41, 48, 53, 56], [38, 45, 50, 53], [40, 46, 52, 55]], bpm: 44, wave: 'sawtooth', cutoff: 600, bright: 0.2 },
  boss: { chords: [[38, 45, 50, 53], [39, 46, 51, 54], [36, 43, 48, 51], [37, 44, 49, 53]], bpm: 112, wave: 'sawtooth', cutoff: 900, bright: 0.3, drums: true },
  calm: { chords: [[53, 60, 64, 69], [50, 57, 62, 65], [55, 62, 67, 71], [48, 55, 60, 64]], bpm: 56, wave: 'triangle', cutoff: 2200, bright: 0.75 },
};
const PENTA = [0, 3, 5, 7, 10];
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class Sound {
  ctx: AudioContext | null = null;
  private master!: GainNode; private sfx!: GainNode; private music!: GainNode; private amb!: GainNode; private verb!: ConvolverNode; private verbIn!: GainNode;
  private noiseBuf!: AudioBuffer;
  private last = new Map<string, number>();
  mode: 0 | 1 | 2 = Number(localStorage.getItem('ashen:sound') ?? 0) as 0 | 1 | 2; // 0 모두 켬 · 1 음악 끔 · 2 모두 끔
  // 배경
  private mood: Mood | null = null; private nextBar = 0; private bar = 0; private padVoices: { o: OscillatorNode[]; g: GainNode }[] = [];
  private wind: { src: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode } | null = null;
  private ambT = 0; private stepT = 0;
  listener = { x: 0, z: 0 };

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.connect(c.destination);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    comp.connect(this.master);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(comp);
    this.music = c.createGain(); this.music.gain.value = 0.22; this.music.connect(comp);
    this.amb = c.createGain(); this.amb.gain.value = 0.5; this.amb.connect(comp);
    // 잔향: 짧게 감쇠하는 잡음으로 만든 충격 응답
    this.verb = c.createConvolver();
    const len = c.sampleRate * 2.2, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    this.verb.buffer = ir;
    this.verbIn = c.createGain(); this.verbIn.gain.value = 0.35;
    this.verbIn.connect(this.verb); this.verb.connect(comp);
    this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const nd = this.noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.applyMode();
  }

  setMode(m: 0 | 1 | 2) { this.mode = m; localStorage.setItem('ashen:sound', String(m)); this.applyMode(); }
  private applyMode() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.mode === 2 ? 0 : 0.85, t, 0.05);
    this.music.gain.setTargetAtTime(this.mode === 0 ? 0.22 : 0, t, 0.3);
  }

  // ───── 기본 재료 ─────
  private ok(key: string, gap = 0.04) {
    if (!this.ctx || this.mode === 2) return false;
    const now = this.ctx.currentTime, l = this.last.get(key) ?? -1;
    if (now - l < gap) return false;
    this.last.set(key, now); return true;
  }
  // 거리에 따라 작아진다
  vol(pos?: { x: number; z: number }) {
    if (!pos) return 1;
    const d = Math.hypot(pos.x - this.listener.x, pos.z - this.listener.z);
    return 1 / (1 + Math.max(0, d - 4) / 9);
  }
  private tone(f: number, dur: number, o: { type?: OscillatorType; gain?: number; to?: number; attack?: number; delay?: number; verb?: number; out?: AudioNode; lp?: number; detune?: number } = {}) {
    const c = this.ctx!, t = c.currentTime + (o.delay ?? 0);
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type ?? 'sine'; osc.frequency.setValueAtTime(f, t); if (o.detune) osc.detune.value = o.detune;
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
    const a = o.attack ?? 0.005, v = o.gain ?? 0.3;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = osc;
    if (o.lp) { const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = o.lp; osc.connect(f2); node = f2; }
    node.connect(g); g.connect(o.out ?? this.sfx);
    if (o.verb) { const s = c.createGain(); s.gain.value = o.verb; g.connect(s); s.connect(this.verbIn); }
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  private noise(dur: number, o: { type?: BiquadFilterType; f?: number; to?: number; q?: number; gain?: number; attack?: number; delay?: number; verb?: number; out?: AudioNode } = {}) {
    const c = this.ctx!, t = c.currentTime + (o.delay ?? 0);
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const fl = c.createBiquadFilter(); fl.type = o.type ?? 'bandpass'; fl.frequency.setValueAtTime(o.f ?? 1000, t); fl.Q.value = o.q ?? 1;
    if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    const g = c.createGain(), a = o.attack ?? 0.005, v = o.gain ?? 0.3;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(o.out ?? this.sfx);
    if (o.verb) { const s = c.createGain(); s.gain.value = o.verb; g.connect(s); s.connect(this.verbIn); }
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }

  // ───── 효과음 ─────
  swing(heavy = false, v = 1) { if (!this.ok('swing', 0.05)) return; this.noise(heavy ? 0.28 : 0.18, { type: 'bandpass', f: 500, to: 2600, q: 1.4, gain: 0.22 * v, attack: 0.03 }); }
  hit(crit: boolean, v = 1) {
    if (!this.ok('hit', 0.03)) return;
    this.tone(110, 0.14, { type: 'sine', to: 55, gain: 0.35 * v });
    this.noise(0.08, { type: 'lowpass', f: 1800, gain: 0.25 * v });
    if (crit) { this.tone(1760, 0.25, { type: 'triangle', gain: 0.12 * v, verb: 0.3 }); this.tone(2640, 0.18, { type: 'sine', gain: 0.08 * v }); this.noise(0.12, { type: 'highpass', f: 3000, gain: 0.12 * v }); }
  }
  hurt() { if (!this.ok('hurt', 0.12)) return; this.tone(140, 0.22, { type: 'sawtooth', to: 80, gain: 0.18, lp: 600 }); this.noise(0.1, { type: 'lowpass', f: 900, gain: 0.3 }); }
  bow(v = 1) { if (!this.ok('bow', 0.04)) return; this.tone(190, 0.16, { type: 'triangle', to: 150, gain: 0.25 * v }); this.noise(0.03, { type: 'highpass', f: 2500, gain: 0.25 * v }); this.noise(0.22, { type: 'bandpass', f: 1500, to: 3500, q: 2, gain: 0.08 * v, delay: 0.02 }); }
  bolt(v = 1) { if (!this.ok('mbolt', 0.05)) return; this.tone(620, 0.25, { type: 'sine', to: 1250, gain: 0.12 * v, verb: 0.4 }); this.tone(930, 0.2, { type: 'triangle', to: 1600, gain: 0.05 * v, delay: 0.02 }); }
  fire(v = 1) { if (!this.ok('fire', 0.06)) return; this.noise(0.5, { type: 'lowpass', f: 900, to: 300, gain: 0.3 * v, attack: 0.02 }); this.noise(0.25, { type: 'bandpass', f: 2500, q: 0.8, gain: 0.1 * v }); }
  boom(big = false, v = 1) {
    if (!this.ok('boom', 0.08)) return;
    this.tone(big ? 70 : 90, big ? 1.2 : 0.6, { type: 'sine', to: 28, gain: (big ? 0.7 : 0.45) * v });
    this.noise(big ? 1.4 : 0.7, { type: 'lowpass', f: big ? 1200 : 1600, to: 120, gain: (big ? 0.55 : 0.4) * v, verb: 0.5 });
  }
  ice(v = 1) { if (!this.ok('ice', 0.06)) return; this.noise(0.3, { type: 'highpass', f: 4000, gain: 0.18 * v }); [1568, 2093, 2637, 3136].forEach((f, i) => this.tone(f, 0.5, { type: 'sine', gain: 0.06 * v, delay: i * 0.035, verb: 0.5 })); }
  thunder(v = 1) { if (!this.ok('thunder', 0.05)) return; this.noise(0.08, { type: 'highpass', f: 1500, gain: 0.45 * v }); this.noise(0.9, { type: 'lowpass', f: 700, to: 90, gain: 0.35 * v, delay: 0.04, verb: 0.4 }); for (let i = 0; i < 4; i++) this.noise(0.03, { type: 'highpass', f: 3000, gain: 0.2 * v, delay: 0.05 + i * 0.04 * Math.random() }); }
  zap(v = 1) { if (!this.ok('zap', 0.05)) return; for (let i = 0; i < 5; i++) this.tone(800 + Math.random() * 1600, 0.05, { type: 'square', gain: 0.05 * v, delay: i * 0.03, lp: 4000 }); this.noise(0.2, { type: 'highpass', f: 2500, gain: 0.15 * v }); }
  holy(v = 1) { if (!this.ok('holy', 0.15)) return; [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 1.4, { type: 'sine', gain: 0.07 * v, attack: 0.08, delay: i * 0.04, verb: 0.8 })); this.noise(0.8, { type: 'highpass', f: 5000, gain: 0.05 * v, attack: 0.1 }); }
  dark(v = 1) { if (!this.ok('dark', 0.1)) return; this.tone(110, 0.9, { type: 'sawtooth', gain: 0.1 * v, lp: 500, attack: 0.05, to: 70, verb: 0.5 }); this.tone(116, 0.9, { type: 'sawtooth', gain: 0.08 * v, lp: 400, attack: 0.05, to: 73 }); this.noise(0.7, { type: 'bandpass', f: 600, q: 3, gain: 0.1 * v, attack: 0.1 }); }
  poison(v = 1) { if (!this.ok('poison', 0.1)) return; for (let i = 0; i < 6; i++) this.tone(200 + Math.random() * 300, 0.08, { type: 'sine', to: 500 + Math.random() * 400, gain: 0.1 * v, delay: i * 0.06 + Math.random() * 0.03 }); this.noise(0.5, { type: 'lowpass', f: 600, gain: 0.12 * v, attack: 0.05 }); }
  heal() { if (!this.ok('heal', 0.2)) return; [659, 784, 988, 1318].forEach((f, i) => this.tone(f, 0.6, { type: 'sine', gain: 0.08, delay: i * 0.07, verb: 0.6 })); }
  buff() { if (!this.ok('buff', 0.2)) return; this.noise(0.5, { type: 'bandpass', f: 300, to: 2400, q: 2, gain: 0.15, attack: 0.1 }); [392, 494, 587].forEach((f) => this.tone(f, 0.8, { type: 'triangle', gain: 0.07, attack: 0.15, verb: 0.5 })); }
  whoosh(v = 1) { if (!this.ok('whoosh', 0.08)) return; this.noise(0.35, { type: 'bandpass', f: 300, to: 1800, q: 1, gain: 0.25 * v, attack: 0.06 }); }
  shout() { if (!this.ok('shout', 0.3)) return; this.tone(160, 0.45, { type: 'sawtooth', to: 120, gain: 0.15, lp: 900, attack: 0.03, verb: 0.4 }); this.tone(240, 0.45, { type: 'sawtooth', to: 180, gain: 0.08, lp: 1200, attack: 0.03 }); }
  coin() { if (!this.ok('coin', 0.05)) return; this.tone(1318, 0.12, { type: 'square', gain: 0.05, lp: 5000 }); this.tone(1760, 0.25, { type: 'square', gain: 0.05, delay: 0.06, lp: 5000 }); }
  pickup(rarity?: string) {
    if (!this.ok('pick', 0.08)) return;
    if (rarity === 'legendary' || rarity === 'set') {
      const base = rarity === 'set' ? [784, 988, 1175, 1568] : [659, 831, 988, 1318, 1661];
      base.forEach((f, i) => this.tone(f, 1, { type: 'triangle', gain: 0.09, delay: i * 0.07, verb: 0.7 }));
    } else if (rarity === 'rare') [880, 1109, 1318].forEach((f, i) => this.tone(f, 0.5, { type: 'triangle', gain: 0.07, delay: i * 0.05, verb: 0.4 }));
    else { this.tone(420, 0.1, { type: 'triangle', gain: 0.12 }); this.noise(0.05, { type: 'bandpass', f: 2000, gain: 0.08 }); }
  }
  potion() { if (!this.ok('potion', 0.2)) return; for (let i = 0; i < 3; i++) this.tone(260, 0.12, { type: 'sine', to: 520, gain: 0.14, delay: i * 0.12 }); }
  levelup() { [523, 659, 784, 1046].forEach((f, i) => { this.tone(f, 0.9, { type: 'triangle', gain: 0.12, delay: i * 0.11, verb: 0.6 }); this.tone(f / 2, 0.9, { type: 'sine', gain: 0.08, delay: i * 0.11 }); }); }
  quest(done: boolean) { const n = done ? [587, 740, 880, 1175] : [659, 988]; n.forEach((f, i) => this.tone(f, 0.7, { type: 'triangle', gain: 0.1, delay: i * 0.12, verb: 0.6 })); }
  teleport() { if (!this.ok('tp', 0.3)) return; this.noise(0.9, { type: 'bandpass', f: 400, to: 4000, q: 3, gain: 0.15, attack: 0.2, verb: 0.5 }); this.tone(300, 0.9, { type: 'sine', to: 1200, gain: 0.08, attack: 0.2, verb: 0.5 }); }
  click() { if (!this.ok('click', 0.03)) return; this.tone(900, 0.04, { type: 'square', gain: 0.03, lp: 3000 }); }
  anvil(ok: boolean) {
    if (ok) { [1200, 1840, 2650, 3500].forEach((f, i) => this.tone(f, 1.1 - i * 0.2, { type: 'sine', gain: 0.1 / (i + 1) * 2, verb: 0.4 })); this.noise(0.05, { type: 'highpass', f: 2000, gain: 0.3 }); }
    else { this.tone(120, 0.4, { type: 'sine', to: 60, gain: 0.35 }); this.noise(0.3, { type: 'lowpass', f: 500, gain: 0.25 }); }
  }
  monsterDie(family: string, boss: boolean, v = 1) {
    if (boss) { this.boom(true); this.tone(80, 2.2, { type: 'sawtooth', to: 30, gain: 0.25, lp: 400, verb: 0.6 }); return; }
    if (!this.ok('mdie', 0.06)) return;
    if (family === 'beast') this.tone(700, 0.35, { type: 'sawtooth', to: 220, gain: 0.08 * v, lp: 1500 });
    else if (family === 'undead') for (let i = 0; i < 5; i++) this.noise(0.04, { type: 'bandpass', f: 1500 + Math.random() * 2500, q: 6, gain: 0.25 * v, delay: i * 0.05 + Math.random() * 0.03 });
    else this.tone(190, 0.3, { type: 'sawtooth', to: 90, gain: 0.12 * v, lp: 800 });
  }
  windup(v = 1) { if (!this.ok('windup', 0.3)) return; this.tone(60, 0.8, { type: 'sawtooth', gain: 0.2 * v, lp: 300, attack: 0.3, to: 45 }); }
  death() { [440, 415, 392, 330].forEach((f, i) => this.tone(f, 1.2, { type: 'triangle', gain: 0.1, delay: i * 0.35, verb: 0.8, lp: 1500 })); }
  step(surface: 'grass' | 'snow' | 'stone', run: boolean) {
    if (!this.ctx || this.mode === 2) return;
    const g = run ? 0.09 : 0.06;
    if (surface === 'snow') this.noise(0.12, { type: 'highpass', f: 2500, gain: g * 1.1, attack: 0.01 });
    else if (surface === 'stone') { this.noise(0.05, { type: 'bandpass', f: 1800, q: 2, gain: g }); this.tone(180, 0.05, { type: 'sine', gain: g * 0.8 }); }
    else this.noise(0.09, { type: 'lowpass', f: 900, gain: g * 1.2, attack: 0.01 });
  }

  // ───── 배경: 음악 · 바람 · 동물 ─────
  update(dt: number, o: { mood: Mood; wind: number; snow: boolean; birds: boolean; crows: boolean; moving: number; surface: 'grass' | 'snow' | 'stone' }) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const c = this.ctx, t = c.currentTime;
    // 바람: 잡음을 천천히 움직이는 필터로 깎는다
    if (!this.wind) {
      const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.value = 400;
      const g = c.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.amb); src.start();
      this.wind = { src, f, g };
    }
    const w = this.wind, wob = Math.sin(t * 0.23) * 0.5 + Math.sin(t * 0.61) * 0.3;
    w.f.frequency.setTargetAtTime((o.snow ? 700 : 380) * (1 + wob * 0.5), t, 0.5);
    w.g.gain.setTargetAtTime(Math.max(0.01, o.wind * (0.6 + wob * 0.4)) * (o.snow ? 0.5 : 0.35), t, 0.8);
    // 새 · 까마귀
    this.ambT -= dt;
    if (this.ambT <= 0) {
      this.ambT = 2 + Math.random() * 5;
      if (o.birds && Math.random() < 0.8) { const f0 = 2200 + Math.random() * 1600; for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) this.tone(f0, 0.08, { type: 'sine', to: f0 * (1.2 + Math.random() * 0.4), gain: 0.025, delay: i * 0.12, out: this.amb, verb: 0.4 }); }
      if (o.crows && Math.random() < 0.4) for (let i = 0; i < 2; i++) { this.tone(420, 0.28, { type: 'sawtooth', to: 300, gain: 0.03, delay: i * 0.4, lp: 1400, out: this.amb, verb: 0.6 }); this.noise(0.25, { type: 'bandpass', f: 1100, q: 4, gain: 0.04, delay: i * 0.4, out: this.amb }); }
    }
    // 발소리
    if (o.moving > 0.3) {
      this.stepT -= dt * Math.min(2.6, 0.9 + o.moving * 0.28);
      if (this.stepT <= 0) { this.stepT = 0.5; this.step(o.surface, o.moving > 3); }
    } else this.stepT = 0.1;
    // 음악
    if (o.mood !== this.mood) { this.mood = o.mood; this.nextBar = Math.max(this.nextBar, t + 0.3); this.fadePads(t); }
    if (this.mode === 0 && t >= this.nextBar - 0.1) this.playBar(this.nextBar);
  }

  private fadePads(t: number) {
    for (const v of this.padVoices) { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0.0001, t, 0.6); v.o.forEach((o) => o.stop(t + 3)); }
    this.padVoices = [];
  }

  private playBar(t0: number) {
    const c = this.ctx!, m = MOODS[this.mood ?? 'calm'];
    const beat = 60 / m.bpm, len = beat * 8;
    const chord = m.chords[this.bar % m.chords.length]; this.bar++;
    this.fadePads(t0);
    // 화음 (천천히 부풀었다 사라지는 패드)
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.18, t0 + beat * 2); g.gain.setTargetAtTime(0.0001, t0 + len - beat, beat);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = m.cutoff; lp.Q.value = 0.5;
    g.connect(lp); lp.connect(this.music);
    const sv = c.createGain(); sv.gain.value = 0.5; lp.connect(sv); sv.connect(this.verbIn);
    const oscs: OscillatorNode[] = [];
    for (const n of chord) for (const det of [-6, 6]) {
      const o = c.createOscillator(); o.type = m.wave; o.frequency.value = midi(n); o.detune.value = det;
      const og = c.createGain(); og.gain.value = 0.06; o.connect(og); og.connect(g); o.start(t0); o.stop(t0 + len + 2); oscs.push(o);
    }
    this.padVoices.push({ o: oscs, g });
    // 낮은 음
    const bass = c.createOscillator(), bg = c.createGain(); bass.type = 'sine'; bass.frequency.value = midi(chord[0] - 12);
    bg.gain.setValueAtTime(0.0001, t0); bg.gain.exponentialRampToValueAtTime(0.16, t0 + 0.4); bg.gain.setTargetAtTime(0.0001, t0 + len - beat, beat);
    bass.connect(bg); bg.connect(this.music); bass.start(t0); bass.stop(t0 + len + 2);
    // 하프처럼 퉁기는 가락 (5음계에서 무작위)
    const root = chord[0] + 12;
    for (let i = 0; i < 8; i++) {
      if (Math.random() > m.bright) continue;
      const n = root + PENTA[Math.floor(Math.random() * PENTA.length)] + (Math.random() < 0.3 ? 12 : 0);
      const tt = t0 + i * beat + (Math.random() < 0.3 ? beat / 2 : 0);
      const o = c.createOscillator(), og = c.createGain(); o.type = 'triangle'; o.frequency.value = midi(n);
      og.gain.setValueAtTime(0.0001, tt); og.gain.exponentialRampToValueAtTime(0.07, tt + 0.01); og.gain.exponentialRampToValueAtTime(0.0001, tt + beat * 1.8);
      o.connect(og); og.connect(this.music); og.connect(this.verbIn); o.start(tt); o.stop(tt + beat * 2);
    }
    // 보스: 북
    if (m.drums) for (let i = 0; i < 16; i++) {
      const tt = t0 + i * beat / 2;
      if (i % 4 === 0 || i % 8 === 6) { const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(90, tt); o.frequency.exponentialRampToValueAtTime(40, tt + 0.25); og.gain.setValueAtTime(0.5, tt); og.gain.exponentialRampToValueAtTime(0.0001, tt + 0.3); o.connect(og); og.connect(this.music); o.start(tt); o.stop(tt + 0.35); }
      if (i % 4 === 2) { const s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000; const og = c.createGain(); og.gain.setValueAtTime(0.12, tt); og.gain.exponentialRampToValueAtTime(0.0001, tt + 0.12); s.connect(f); f.connect(og); og.connect(this.music); s.start(tt, Math.random()); s.stop(tt + 0.15); }
    }
    this.nextBar = t0 + len;
  }
}

export const sound = new Sound();
export type { Mood };
