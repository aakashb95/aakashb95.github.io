// Procedural engine, tyre and horn sounds mixed with a locally bundled pass-by.
import passUrl from "./art/pass.mp3";
let scrape, audio, master, engine, exhaust, road, filter, diesel, dieselLevel, pass, pan, gravel;
let lastCrash = 0,
  lastFlash = 0,
  lastBump = -1,
  impactNoise,
  lastHorn = -1,
  lastPass = -10,
  run;
function channel(level, output = master) {
  const gain = audio.createGain();
  gain.gain.value = level;
  gain.connect(output);
  return gain;
}
function oscillator(type, output) {
  const source = audio.createOscillator();
  source.type = type;
  source.connect(output);
  source.start();
  return source;
}
export function unlock() {
  if (!window.AudioContext) return;
  if (audio) {
    audio.resume();
    return;
  }
  audio = new AudioContext();
  master = channel(0, audio.destination);
  engine = oscillator("triangle", channel(0.04));
  exhaust = oscillator("sine", channel(0.03));
  pan = audio.createStereoPanner();
  pan.connect(master);
  dieselLevel = channel(0, pan);
  diesel = oscillator("triangle", dieselLevel);
  const buffer = audio.createBuffer(1, 2 * audio.sampleRate, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = audio.createBufferSource();
  impactNoise = buffer;
  noise.buffer = buffer;
  noise.loop = true;
  filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  road = channel(0);
  noise.connect(filter).connect(road);
  const dirt = audio.createBiquadFilter();
  dirt.type = "bandpass";
  dirt.frequency.value = 330;
  gravel = channel(0);
  noise.connect(dirt).connect(gravel);
  const metal = audio.createBiquadFilter();
  metal.type = "bandpass";
  metal.frequency.value = 1340;
  metal.Q.value = 1.7;
  scrape = channel(0);
  noise.connect(metal).connect(scrape);
  noise.start();
  // Decode the embedded effect without a network request, including on file URLs.
  const bytes = Uint8Array.from(atob(passUrl.split(",")[1]), (c) => c.charCodeAt(0));
  audio
    .decodeAudioData(bytes.buffer)
    .then((b) => {
      pass = b;
    })
    .catch(() => {});
}

// Roots Supertone and R125 specifications supply the two frequency pairs.
// The short pitch rise and harmonic mix approximate electric and air horns.
function blast(truck, offset, duration) {
  const start = audio.currentTime + offset,
    end = start + duration;
  const envelope = channel(0);
  const gain = envelope.gain;
  gain.setValueAtTime(0, start);
  gain.linearRampToValueAtTime(truck ? 0.046 : 0.065, start + 0.024);
  gain.setTargetAtTime(truck ? 0.031 : 0.05, start + 0.036, 0.09);
  gain.setTargetAtTime(0, end, 0.029);
  const wave = audio.createPeriodicWave(
    new Float32Array(10),
    new Float32Array(
      truck
        ? [0, 1, 0.86, 0.55, 0.25, 0.22, 0.15, 0.11, 0.065, 0.04]
        : [0, 1, 0.57, 0.35, 0.49, 0.26, 0.04, 0.13, 0.09, 0.07]
    )
  );
  for (const hz of truck ? [350, 500] : [405, 445]) {
    const tone = audio.createOscillator();
    tone.setPeriodicWave(wave);
    tone.frequency.setValueAtTime(hz * (truck ? 0.87 : 0.965), start);
    tone.frequency.exponentialRampToValueAtTime(hz, start + (truck ? 0.072 : 0.025));
    tone.frequency.linearRampToValueAtTime(hz * 0.992, end);
    tone.connect(envelope);
    tone.start(start);
    tone.stop(end + 0.2);
  }
}
export function honk() {
  if (!audio) return;
  blast(false, 0, 0.28);
}
// Short chassis thump and a burst of rattle, scaled by impact speed.
function thud(level) {
  const t = audio.currentTime;
  const body = channel(0.19 * level);
  const bass = audio.createOscillator();
  bass.frequency.setValueAtTime(122, t);
  bass.frequency.exponentialRampToValueAtTime(36, t + 0.12);
  body.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
  bass.connect(body);
  bass.start(t);
  bass.stop(t + 0.36);
  const noise = audio.createBufferSource();
  noise.buffer = impactNoise;
  const crunch = channel(0.34 * level);
  const tone = audio.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.setValueAtTime(2900, t);
  tone.frequency.exponentialRampToValueAtTime(240, t + 0.19);
  noise.connect(tone).connect(crunch);
  crunch.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  noise.start(t);
  noise.stop(t + 0.3);
}
function relay(on) {
  const t = audio.currentTime;
  const gain = channel(0.095),
    click = audio.createOscillator();
  click.type = "triangle";
  click.frequency.setValueAtTime(on ? 1450 : 1020, t);
  click.frequency.exponentialRampToValueAtTime(on ? 740 : 490, t + 0.029);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.053);
  click.connect(gain);
  click.start(t);
  click.stop(t + 0.06);
}
export function sound(active, s, throttle) {
  if (!audio) return;
  const t = audio.currentTime;
  master.gain.setTargetAtTime(active ? 1 : 0, t, 0.035);
  if (run !== s) {
    lastFlash = 0;
    lastCrash = 0;
    lastBump = -1;
    lastHorn = 0;
    lastPass = -10;
    run = s;
  }
  if (lastFlash !== s.flash) {
    if (active) relay(s.flash);
    lastFlash = s.flash;
  }
  if (lastBump !== s.bumpTime) {
    lastBump = s.bumpTime;
    if (active && s.time - lastBump < 0.12) thud(s.bump * 0.35);
  }
  if (s.incidents !== lastCrash) {
    lastCrash = s.incidents;
    if (active && s.time - s.hitTime < 0.2) thud(Math.max(0.35, s.kick));
  }
  if (!active) {
    lastHorn = s.horn;
    return;
  }
  if (s.horn > lastHorn && s.time - s.horn < 0.15) {
    lastHorn = s.horn;
    blast(true, 0, 0.19);
    blast(true, 0.28, 0.48);
  }
  const closest = s.traffic
    .filter((v) => ["truck", "cane", "tempo", "bus"].includes(v.kind))
    .sort((a, b) => Math.abs(a.gap + a.length) - Math.abs(b.gap + b.length))[0];
  const distance = closest ? Math.abs(closest.gap + closest.length) : 200;
  pan.pan.setTargetAtTime(closest ? Math.tanh((closest.x - s.x) / 4) : 0, t, 0.1);
  diesel.frequency.setTargetAtTime(closest ? 38 + closest.speed * 1.64 : 40, t, 0.12);
  dieselLevel.gain.setTargetAtTime(0.083 * Math.max(0, 1 - distance / 34), t, 0.12);
  if (
    pass &&
    closest &&
    !closest.played &&
    s.speed > closest.speed + 1.5 &&
    closest.gap + closest.length < 2.7 * (s.speed - closest.speed) &&
    closest.gap + closest.length > 0 &&
    s.time - lastPass > 4
  ) {
    closest.played = true;
    lastPass = s.time;
    const source = audio.createBufferSource();
    source.buffer = pass;
    source.connect(channel(0.36, pan));
    source.start();
  }
  const rpm = 31 + s.speed * 1.46 + (throttle ? 7 : 0);
  engine.frequency.setTargetAtTime(rpm, t, 0.15);
  exhaust.frequency.setTargetAtTime(rpm * 2.03, t, 0.15);
  gravel.gain.setTargetAtTime(
    s.mud * Math.min(0.32, s.speed * 0.026) * (0.82 + 0.18 * Math.sin(s.distance * 2.7)),
    t,
    0.04
  );
  scrape.gain.setTargetAtTime(s.rub * (0.24 + 0.07 * Math.sin(21 * s.distance)), t, 0.038);
  road.gain.setTargetAtTime(0.03 + s.speed * 0.01, t, 0.24);
  filter.frequency.setTargetAtTime(190 + s.speed * 28, t, 0.12);
}
