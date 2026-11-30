// Tiny WebAudio sounds, all synthesized — no audio files. A sound is a short
// oscillator blip (or a burst of filtered noise for chops), kept quiet.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freq, duration, type, volume, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    try {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + duration);
      gain.gain.setValueAtTime(volume || 0.05, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + duration);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  function noise(duration, volume) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    try {
      const len = Math.floor(ac.sampleRate * duration);
      const buffer = ac.createBuffer(1, len, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource();
      src.buffer = buffer;
      const gain = ac.createGain();
      gain.gain.value = volume || 0.08;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      src.start();
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  return {
    chop() {
      noise(0.09, 0.12);
      tone(140, 0.08, 'triangle', 0.06, 70);
    },
    pickup() {
      tone(620, 0.09, 'sine', 0.05, 880);
    },
    eat() {
      tone(300, 0.12, 'sine', 0.05, 180);
    },
    build() {
      tone(220, 0.1, 'square', 0.04, 330);
      tone(440, 0.14, 'sine', 0.04, 660);
    },
    hurt() {
      tone(180, 0.2, 'sawtooth', 0.07, 90);
    },
    swing() {
      noise(0.06, 0.05);
    },
    wolfDie() {
      tone(320, 0.25, 'sawtooth', 0.05, 90);
    },
    howl() {
      tone(420, 0.7, 'sine', 0.035, 640);
    },
    dawn() {
      tone(392, 0.18, 'sine', 0.05);
      setTimeout(() => tone(523, 0.22, 'sine', 0.05), 160);
    },
    win() {
      [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'sine', 0.06), i * 170));
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
  };
}
