// Тихий расслабляющий фон: тёплый мажорный аккорд, без гула и шороха.
// Браузер не даёт звук сам по себе, пока человек не нажмёт на страницу.
// Кнопка в углу выключает фон до конца вкладки.

const STORAGE_KEY = 'rg-ambient';
const LEVEL = 0.07;

// До — ми — соль, середина диапазона. Низкий гул звучал жутко, его нет.
const NOTES = [
  { freq: 261.63, gain: 0.22 },
  { freq: 329.63, gain: 0.16 },
  { freq: 392.0, gain: 0.13 },
];

function ensureStyle() {
  if (document.getElementById('rg-ambient-style')) return;

  const style = document.createElement('style');
  style.id = 'rg-ambient-style';
  style.textContent = `
    .rg-ambient {
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 80;
      height: 36px;
      padding: 0 14px;
      border: 1px solid rgba(255, 255, 255, 0.28);
      border-radius: 999px;
      background: rgba(22, 34, 28, 0.62);
      color: #fff;
      font: 500 13px/1 Montserrat, sans-serif;
      letter-spacing: 0.01em;
      backdrop-filter: blur(8px);
      cursor: pointer;
    }
    .rg-ambient[aria-pressed="true"] { opacity: 0.72; }
  `;
  document.head.appendChild(style);
}

export function startAmbient() {
  if (typeof window === 'undefined') return () => {};
  if (window.__rgAmbient) return window.__rgAmbient.stop;

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return () => {};

  let ctx = null;
  let master = null;
  let voices = [];
  let muted = false;

  try {
    muted = sessionStorage.getItem(STORAGE_KEY) === 'off';
  } catch {
    muted = false;
  }

  ensureStyle();

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'rg-ambient';
  document.body.appendChild(button);

  function label() {
    const off = muted;
    button.setAttribute('aria-pressed', off ? 'true' : 'false');
    button.setAttribute('aria-label', off ? 'Включить тихий фон' : 'Выключить тихий фон');
    button.textContent = off ? 'Без звука' : 'Тихий фон';
  }

  label();

  function mediaPlaying() {
    return [...document.querySelectorAll('audio, video')].some(
      (el) => !el.paused && !el.ended
    );
  }

  function fadeTo(value) {
    if (!master || !ctx) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(value, now + 1.1);
  }

  function ensure() {
    if (ctx) return;
    ctx = new AudioCtx();

    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 1600;
    low.Q.value = 0.3;

    const breath = ctx.createGain();
    breath.gain.value = 0.86;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.06;
    lfoGain.gain.value = 0.1;
    lfo.connect(lfoGain);
    lfoGain.connect(breath.gain);
    lfo.start();
    voices.push(lfo);

    master = ctx.createGain();
    master.gain.value = 0;
    low.connect(breath);
    breath.connect(master);
    master.connect(ctx.destination);

    NOTES.forEach((note) => {
      [-4, 4].forEach((cents) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = note.freq;
        osc.detune.value = cents;
        gain.gain.value = note.gain / 2;
        osc.connect(gain);
        gain.connect(low);
        osc.start();
        voices.push(osc);
      });
    });
  }

  async function play() {
    if (muted || document.hidden) return;
    ensure();
    try {
      if (ctx.state === 'suspended') await ctx.resume();
    } catch {
      return;
    }
    if (ctx.state !== 'running') return;
    fadeTo(mediaPlaying() ? 0.012 : LEVEL);
  }

  function setMuted(next) {
    muted = next;
    try {
      sessionStorage.setItem(STORAGE_KEY, next ? 'off' : 'on');
    } catch {
      /* приватный режим — помним только до перезагрузки страницы */
    }
    label();
    if (next) fadeTo(0);
    else play();
  }

  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    setMuted(!muted);
  });

  const unlock = () => { play(); };
  window.addEventListener('pointerdown', unlock);

  const onMedia = () => { if (!muted) play(); };
  document.addEventListener('play', onMedia, true);
  document.addEventListener('pause', onMedia, true);
  document.addEventListener('ended', onMedia, true);

  const onVis = () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else if (!muted) play();
  };
  document.addEventListener('visibilitychange', onVis);

  play();

  function stop() {
    window.removeEventListener('pointerdown', unlock);
    document.removeEventListener('play', onMedia, true);
    document.removeEventListener('pause', onMedia, true);
    document.removeEventListener('ended', onMedia, true);
    document.removeEventListener('visibilitychange', onVis);
    button.remove();
    voices.forEach((osc) => {
      try { osc.stop(); } catch { /* уже остановлен */ }
    });
    voices = [];
    ctx?.close();
    window.__rgAmbient = null;
  }

  window.__rgAmbient = { stop };
  return stop;
}
