// Synthesized sound with the Web Audio API: every kick, whistle, tackle and the crowd are made from
// oscillators and noise at run time, so the game ships no audio files. Browsers only allow audio
// after a gesture, so unlock() is called on the first click or key.
export function createSound() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let crowdFilter = null;
  let unlocked = false;
  let muted = false;

  function ensure() {
    if (ctx !== null) return ctx;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);

    const noise = ctx.createBufferSource();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < data.length; i += 1) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[i] = (seed / 0x7fffffff) * 2 - 1;
    }
    noise.buffer = buffer;
    noise.loop = true;
    crowdFilter = ctx.createBiquadFilter();
    crowdFilter.type = 'bandpass';
    crowdFilter.frequency.value = 520;
    crowdFilter.Q.value = 0.7;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.0;
    noise.connect(crowdFilter);
    crowdFilter.connect(crowdGain);
    crowdGain.connect(master);
    noise.start();
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume();
    unlocked = true;
  }

  function tone(freq, duration, type, volume, slideTo) {
    if (!unlocked || muted) return;
    const c = ensure();
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  function burst(duration, volume, freq, q) {
    if (!unlocked || muted) return;
    const c = ensure();
    const t = c.currentTime;
    const src = c.createBufferSource();
    const buffer = c.createBuffer(1, Math.floor(c.sampleRate * duration), c.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 98765;
    for (let i = 0; i < data.length; i += 1) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[i] = ((seed / 0x7fffffff) * 2 - 1) * (1 - i / data.length);
    }
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = c.createGain();
    gain.gain.value = volume;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
  }

  function kick(power) {
    tone(210 - power * 70, 0.12, 'triangle', 0.5 + power * 0.2, 90);
    burst(0.08, 0.28, 1400, 1.2);
  }

  function shot() {
    tone(300, 0.16, 'sawtooth', 0.34, 120);
    burst(0.12, 0.4, 1800, 0.9);
  }

  function tackle() {
    burst(0.16, 0.5, 300, 0.6);
    tone(120, 0.14, 'square', 0.22, 60);
  }

  function whistle(long) {
    const c = ensure();
    const t = c.currentTime;
    const dur = long ? 0.9 : 0.4;
    const osc = c.createOscillator();
    const mod = c.createOscillator();
    const modGain = c.createGain();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = 2100;
    mod.frequency.value = 22;
    modGain.gain.value = 90;
    mod.connect(modGain);
    modGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.3, t + 0.02);
    gain.gain.setValueAtTime(0.3, t + dur - 0.05);
    gain.gain.linearRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    mod.start(t);
    osc.stop(t + dur + 0.02);
    mod.stop(t + dur + 0.02);
  }

  function cheer(strength) {
    if (!unlocked || muted) return;
    const c = ensure();
    const t = c.currentTime;
    crowdGain.gain.cancelScheduledValues(t);
    crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
    crowdGain.gain.linearRampToValueAtTime(0.5 * strength, t + 0.18);
    crowdFilter.frequency.setValueAtTime(700, t);
    crowdFilter.frequency.linearRampToValueAtTime(1400, t + 0.4);
    crowdGain.gain.linearRampToValueAtTime(0.16 * strength, t + 2.2);
    crowdGain.gain.linearRampToValueAtTime(0.04, t + 4.0);
    tone(392, 0.5, 'triangle', 0.12, 523);
    tone(523, 0.6, 'triangle', 0.1, 660);
  }

  function ambience() {
    if (!unlocked || muted) return;
    const c = ensure();
    const t = c.currentTime;
    crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
    crowdGain.gain.linearRampToValueAtTime(0.05, t + 1.2);
  }

  function setMute(value) {
    muted = value;
    if (master) master.gain.value = muted ? 0 : 0.6;
  }

  function toggleMute() {
    setMute(!muted);
    return muted;
  }

  return { unlock, kick, shot, tackle, whistle, cheer, ambience, toggleMute, isMuted: () => muted };
}
