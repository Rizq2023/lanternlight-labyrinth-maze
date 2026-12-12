// audio.js — tiny WebAudio synth, no sound files.
// One job: every sound Porcelain Tide makes — an original pentatonic
// music loop plus blips. Nothing sounds until the player presses a key
// or clicks, which keeps browser autoplay rules happy.

let audioCtx = null;
let muted = false;

function ensureAudio() {
  if (!audioCtx) {
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctor();
    } catch (err) {
      audioCtx = null;
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  startMusic();
  return audioCtx;
}

function tone(freq, dur, type, vol, delay) {
  if (muted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const startAt = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, startAt);
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(vol || 0.12, startAt + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + dur + 0.05);
}

function arpeggio(notes, dur, type, vol, gap) {
  notes.forEach((freq, i) => tone(freq, dur, type, vol, i * gap));
}

const sfx = {
  step() { tone(180, 0.05, 'triangle', 0.03); },
  shard() { arpeggio([880, 1320], 0.16, 'sine', 0.09, 0.06); },
  oil() { arpeggio([520, 660], 0.15, 'sine', 0.08, 0.08); },
  key() { arpeggio([660, 990], 0.12, 'square', 0.055, 0.07); },
  door() { arpeggio([140, 210], 0.28, 'sawtooth', 0.06, 0.12); },
  bell() { arpeggio([1180, 1560], 0.45, 'sine', 0.08, 0.05); },
  compass() { arpeggio([740, 1108], 0.11, 'sine', 0.075, 0.08); },
  caught() { arpeggio([110, 82], 0.38, 'sawtooth', 0.13, 0.1); },
  exit() { arpeggio([523, 659, 784], 0.22, 'sine', 0.11, 0.12); },
  floor() { arpeggio([392, 523], 0.2, 'triangle', 0.09, 0.1); },
  win() { arpeggio([523, 659, 784, 1046], 0.3, 'sine', 0.11, 0.14); },
  lose() { arpeggio([330, 262, 196], 0.35, 'triangle', 0.09, 0.16); },
};


// Original music loop: slow pentatonic plucks over a soft bass pulse,
// like water dripping in a kiln garden. Scheduled with a lookahead timer.
let musicTimer = null;
let musicStarting = false;
let musicStep = 0;
const MELODY = [523.25, 587.33, 659.25, 783.99, 880, 783.99, 659.25, 587.33,
  523.25, 440, 523.25, 659.25, 587.33, 523.25, 392, 440];
const BASS = [130.81, 196, 146.83, 196];
function startMusic() {
  if (musicTimer || musicStarting || muted || !audioCtx) return;
  musicStarting = true;
  const tick = () => {
    if (muted) return;
    const note = MELODY[musicStep % MELODY.length];
    tone(note, 0.55, 'triangle', 0.045);
    if (musicStep % 4 === 0) tone(BASS[(musicStep / 4) % BASS.length], 1.4, 'sine', 0.05);
    if (musicStep % 8 === 4) tone(note * 2, 0.3, 'sine', 0.02, 0.22);
    musicStep += 1;
  };
  musicTimer = setInterval(tick, 460);
  musicStarting = false;
  tick();
}
function stopMusic() {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
}

function toggleMute() {
  muted = !muted;
  if (muted) stopMusic(); else ensureAudio();
  return muted;
}
