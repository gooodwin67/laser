export function createStreetAudio() {
  let audio;
  let noise;

  return {
    unlock() {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if (!audio) {
        audio = new Audio();
        noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      audio.resume().catch(() => {});
    },
    play(kind, pan, distance) {
      if (audio?.state !== 'running') return;
      const now = audio.currentTime;
      const profiles = {
        step: [95, .13, .17], scrape: [340, .33, .12], knock: [220, .19, .22],
        stone: [840, .11, .18], metal: [1560, .27, .16], glass: [3100, .22, .14],
        thunder: [390, 2.4, .65],
        wings: [490, .45, .48], paper: [1850, .43, .32], shutter: [305, .4, .78],
        scurry: [1250, .23, .34], can: [1420, .52, .43], steam: [2850, .78, .41],
        sign: [530, .45, .48], spark: [2370, .21, .44],
        'boss-roar': [340, 1.11, 3.9],
      };
      if (!Object.hasOwn(profiles, kind)) return;
      const [frequency, duration, volume] = profiles[kind];
      const source = kind === 'metal' ? audio.createOscillator() : audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = kind === 'glass' ? .8 : 1.4;
      if (kind === 'can' || kind === 'sign') {
        filter.Q.value = 5;
        filter.frequency.exponentialRampToValueAtTime(frequency * .48, now + duration);
      }
      if (kind === 'shutter') {
        filter.frequency.setValueAtTime(820, now);
        filter.frequency.exponentialRampToValueAtTime(150, now + duration);
      }
      if (kind === 'thunder') {
        filter.type = 'lowpass';
        filter.Q.value = .65;
        filter.frequency.exponentialRampToValueAtTime(76, now + duration);
      }
      if (kind === 'metal') {
        source.type = 'triangle';
        source.frequency.value = frequency;
      } else {
        source.buffer = noise;
        source.loop = kind === 'thunder' || kind === 'boss-roar';
      }
      const gain = audio.createGain();
      gain.gain.setValueAtTime(Math.max(.001, volume / (1 + distance * .24)), now);
      if (kind === 'boss-roar') {
        const peak = volume / (1 + distance * .065);
        filter.Q.value = 2.8;
        filter.frequency.setValueAtTime(210, now);
        filter.frequency.exponentialRampToValueAtTime(560, now + .18);
        filter.frequency.exponentialRampToValueAtTime(165, now + duration);
        gain.gain.setValueAtTime(.001, now);
        gain.gain.exponentialRampToValueAtTime(peak, now + .16);
        gain.gain.exponentialRampToValueAtTime(peak * .38, now + .77);
      }
      if (kind === 'wings') {
        const peak = volume / (1 + distance * .24);
        for (let i = 0; i < 3; i++) {
          gain.gain.setValueAtTime(.001, now + i * .12);
          gain.gain.linearRampToValueAtTime(peak * (1 - i * .2), now + i * .12 + .035);
          gain.gain.exponentialRampToValueAtTime(.002, now + i * .12 + .105);
        }
      }
      if (kind === 'thunder') {
        gain.gain.setValueAtTime(.001, now);
        gain.gain.exponentialRampToValueAtTime(volume, now + .22);
        gain.gain.exponentialRampToValueAtTime(volume * .43, now + .65);
        gain.gain.exponentialRampToValueAtTime(volume * .60, now + .86);
        filter.frequency.setValueAtTime(frequency, now);
      }
      gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
      const panner = audio.createStereoPanner?.();
      source.connect(filter).connect(gain);
      if (panner) {
        panner.pan.value = pan;
        gain.connect(panner).connect(audio.destination);
      } else {
        gain.connect(audio.destination);
      }
      if (kind === 'metal') source.start(now);
      else source.start(now, Math.random() * .5);
      source.stop(now + duration);
      source.onended = () => {
        source.disconnect();
        filter.disconnect();
        gain.disconnect();
        panner?.disconnect();
      };
    },
  };
}
