// Тихий фоновый шум: мягкий воздух, не мелодия.
// Браузер не даёт звук сам по себе, пока человек не нажмёт на страницу.
// Кнопка в углу выключает фон до конца вкладки.

const STORAGE_KEY = 'rg-ambient';
const LEVEL = 0.05;

function makeBuffer(ctx) {
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;

  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last;
  }

  let peak = 0;
  for (let i = 0; i < length; i += 1) peak = Math.max(peak, Math.abs(data[i]));
  if (peak > 0) {
    for (let i = 0; i < length; i += 1) data[i] = (data[i] / peak) * 0.55;
  }

  return buffer;
}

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
  let source = null;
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
    const buffer = makeBuffer(ctx);
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 480;

    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 70;

    master = ctx.createGain();
    master.gain.value = 0;
    source.connect(low);
    low.connect(high);
    high.connect(master);
    master.connect(ctx.destination);
    source.start();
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
    try { source?.stop(); } catch { /* уже остановлен */ }
    ctx?.close();
    window.__rgAmbient = null;
  }

  window.__rgAmbient = { stop };
  return stop;
}
