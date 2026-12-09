// Génère les deux sons originaux (réussite, échec) en WAV PCM 16 bits mono, sans dépendance.
// Usage : node scripts/make-sounds.mjs  → public/assets/audio/{success,failure}.wav
import { mkdirSync, writeFileSync } from "node:fs";

const RATE = 22050;

function render(notes, { wave = "sine", gain = 0.35 } = {}) {
  const total = Math.ceil(Math.max(...notes.map((n) => n.at + n.dur)) * RATE);
  const data = new Float32Array(total);
  for (const { at, dur, freq, to = freq } of notes) {
    const start = Math.floor(at * RATE);
    const len = Math.floor(dur * RATE);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const f = freq + (to - freq) * t;
      phase += (2 * Math.PI * f) / RATE;
      let s = Math.sin(phase);
      if (wave === "square") s = Math.sign(s) * 0.6 + Math.sin(phase * 2) * 0.2;
      // Enveloppe : attaque 8 ms, décroissance exponentielle.
      const env = Math.min(1, i / (0.008 * RATE)) * Math.exp(-3.2 * t);
      data[start + i] += s * env * gain;
    }
  }
  const pcm = Buffer.alloc(44 + total * 2);
  pcm.write("RIFF", 0);
  pcm.writeUInt32LE(36 + total * 2, 4);
  pcm.write("WAVEfmt ", 8);
  pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20);
  pcm.writeUInt16LE(1, 22);
  pcm.writeUInt32LE(RATE, 24);
  pcm.writeUInt32LE(RATE * 2, 28);
  pcm.writeUInt16LE(2, 32);
  pcm.writeUInt16LE(16, 34);
  pcm.write("data", 36);
  pcm.writeUInt32LE(total * 2, 40);
  for (let i = 0; i < total; i++)
    pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, data[i])) * 32767), 44 + i * 2);
  return pcm;
}

const out = new URL("../public/assets/audio/", import.meta.url);
mkdirSync(out, { recursive: true });
// Réussite : arpège montant lumineux (do–mi–sol–do).
writeFileSync(
  new URL("success.wav", out),
  render([
    { at: 0, dur: 0.18, freq: 523.25 },
    { at: 0.09, dur: 0.18, freq: 659.25 },
    { at: 0.18, dur: 0.22, freq: 783.99 },
    { at: 0.27, dur: 0.5, freq: 1046.5 }
  ])
);
// Échec : deux bips graves descendants, timbre carré.
writeFileSync(
  new URL("failure.wav", out),
  render(
    [
      { at: 0, dur: 0.22, freq: 220, to: 196 },
      { at: 0.26, dur: 0.45, freq: 174.61, to: 130.81 }
    ],
    { wave: "square", gain: 0.28 }
  )
);
console.log("Sons générés dans public/assets/audio/");
