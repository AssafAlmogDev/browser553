// The sounds for reminders and timers, made on the spot so there are no files to load.
function playRing(name, volume = 60) {
  const S = { chime: [[660, 0], [830, 0.22], [990, 0.44], [660, 1.2], [830, 1.42], [990, 1.64]], bell: [[880, 0, 1.6], [1760, 0, 0.9], [880, 1.4, 1.6], [1760, 1.4, 0.9]], digital: [0, 0.15, 0.3, 0.9, 1.05, 1.2].map((t) => [1500, t, 0.09, 'square']), soft: [[392, 0, 1.2], [523, 0.5, 1.4]], urgent: [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75].map((t, i) => [i % 2 ? 740 : 988, t, 0.22, 'sawtooth']) }[name]; if (!S || !volume) return;
  const a = new AudioContext(), t0 = a.currentTime; for (const [f, t, d = 0.5, type = 'sine'] of S) { const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t0 + t); g.gain.linearRampToValueAtTime((volume / 100) * (type === 'sine' ? 0.4 : 0.14), t0 + t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t0 + t + d); o.connect(g).connect(a.destination); o.start(t0 + t); o.stop(t0 + t + d + 0.05); }
  setTimeout(() => a.close(), 4000);
}
