/* =========================================
   VOICE REVIEWS — homepage carousel of clients' voice messages
   One shared <audio>: ▶ on another card stops the one playing. Nothing is
   downloaded before the first ▶ (each card knows its length and wave from
   data-dur / data-wave). Tap the wave to jump there, ← → keys on it step 5 s.
   Cards swipe sideways; arrows on desktop, dots on phones.
   ========================================= */
(() => {
  const root = document.querySelector('.reviews');
  if (!root) return;

  const track  = root.querySelector('.reviews-track');
  const cards  = [...track.querySelectorAll('.review')];
  const voices = [...root.querySelectorAll('.voice')];
  const audio  = new Audio();
  audio.preload = 'none';

  const SPEEDS = [1, 1.5, 2];
  let speed = 1;
  let cur = null;            // the .voice loaded into audio
  let pendingSeek = null;    // seek asked for before the audio knew its length
  let raf = 0;

  const ph = (ev, props) => {
    const p = Object.assign({ placement: 'reviews' }, window.__attr && window.__attr.props(), props);
    if (window.posthog) posthog.capture(ev, p);
    if (window.gtag) gtag('event', ev, p);
    (window.dataLayer = window.dataLayer || []).push(Object.assign({ event: ev }, p));
  };
  const started = new Set(), heard = new Set();   // review_play / review_complete once per review per visit

  const fmt = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const dur = (v) => (v === cur && isFinite(audio.duration) && audio.duration) || +v.dataset.dur;

  // ---------- Waves ----------
  voices.forEach((v) => {
    const wave = v.querySelector('.voice-wave');
    wave.innerHTML = v.dataset.wave.trim().split(/\s+/).map((h) => `<i style="--h:${h}"></i>`).join('');
    v._bars = [...wave.children];
    v.querySelector('.voice-time').textContent = fmt(+v.dataset.dur);
  });

  function paint(v, t) {
    const frac = Math.min(1, t / dur(v));
    const on = Math.round(frac * v._bars.length);
    v._bars.forEach((b, j) => b.classList.toggle('on', j < on));
    v.querySelector('.voice-wave').setAttribute('aria-valuenow', Math.round(frac * 100));
    v.querySelector('.voice-time').textContent = fmt(t > 0 ? t : dur(v));
  }

  function loop() {
    raf = 0;
    if (!cur || audio.paused) return;
    paint(cur, audio.currentTime);
    raf = requestAnimationFrame(loop);
  }

  // ---------- Playing ----------
  function load(v) {
    if (cur === v) return;
    if (cur) { audio.pause(); reset(cur); }
    cur = v;
    pendingSeek = null;
    audio.src = v.dataset.src;
    audio.defaultPlaybackRate = audio.playbackRate = speed;
    if ('mediaSession' in navigator && window.MediaMetadata) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: 'Отзыв · ' + v.closest('.review').querySelector('.review-photo span').textContent, artist: 'Assem Danakhmet' });
    }
  }

  function reset(v) {
    v.classList.remove('is-playing', 'is-loading');
    paint(v, 0);
  }

  function seek(v, t) {
    load(v);
    t = Math.max(0, Math.min(dur(v) - 0.05, t));
    if (audio.readyState >= 1) audio.currentTime = t; else pendingSeek = t;
    paint(v, t);
  }

  function play(v) {
    load(v);
    if (audio.readyState < 3) v.classList.add('is-loading');
    audio.play().catch(() => v.classList.remove('is-loading'));
  }

  audio.addEventListener('loadedmetadata', () => {
    if (pendingSeek != null) { audio.currentTime = pendingSeek; pendingSeek = null; }
  });
  audio.addEventListener('play', () => {
    if (!cur) return;
    cur.classList.add('is-playing');
    if (!started.has(cur)) { started.add(cur); ph('review_play', { project: cur.dataset.project }); }
    if (!raf) raf = requestAnimationFrame(loop);
  });
  audio.addEventListener('playing', () => cur && cur.classList.remove('is-loading'));
  audio.addEventListener('waiting', () => cur && cur.classList.add('is-loading'));
  // a switch to another card pauses first; by the time that event arrives the new one is playing
  audio.addEventListener('pause', () => cur && audio.paused && cur.classList.remove('is-playing', 'is-loading'));
  audio.addEventListener('ended', () => {
    if (!cur) return;
    if (!heard.has(cur)) { heard.add(cur); ph('review_complete', { project: cur.dataset.project }); }
    reset(cur);
    audio.currentTime = 0;
  });
  audio.addEventListener('error', () => cur && cur.classList.remove('is-playing', 'is-loading'));

  voices.forEach((v) => {
    v.querySelector('.voice-play').addEventListener('click', () => {
      if (cur === v && !audio.paused) audio.pause(); else play(v);
    });

    const wave = v.querySelector('.voice-wave');
    wave.addEventListener('click', (e) => {
      const r = wave.getBoundingClientRect();
      seek(v, (e.clientX - r.left) / r.width * dur(v));
      play(v);
    });
    wave.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const now = cur === v ? audio.currentTime : 0;
      seek(v, now + (e.key === 'ArrowRight' ? 5 : -5));
    });

    v.querySelector('.voice-speed').addEventListener('click', () => {
      speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
      audio.defaultPlaybackRate = audio.playbackRate = speed;
      const label = String(speed).replace('.', ',') + '×';
      root.querySelectorAll('.voice-speed').forEach((b) => { b.textContent = label; });
    });
  });

  // ---------- A single review ----------
  // Nothing to swipe: on wide screens its transcript fills the row beside the card
  // (aria-hidden — screen readers already get it from the card), and the lone dot goes.
  if (cards.length === 1) {
    root.classList.add('reviews-single');
    const src = cards[0].querySelector('.sr-only');
    if (src) {
      const box = document.createElement('div');
      box.className = 'reviews-transcript';
      box.setAttribute('aria-hidden', 'true');
      box.innerHTML = '<span>Расшифровка голосового</span><p></p>';
      box.querySelector('p').textContent = src.textContent.replace(/^Расшифровка:\s*/, '');
      track.append(box);
    }
  }

  // ---------- Carousel ----------
  const arrows = [...root.querySelectorAll('.reviews-arrow')];
  const dotsBox = root.querySelector('.reviews-dots');
  dotsBox.innerHTML = cards.map(() => '<i></i>').join('');
  const dots = [...dotsBox.children];
  const step = () => cards[0].offsetWidth + parseFloat(getComputedStyle(track).columnGap || 0);

  arrows.forEach((a) => a.addEventListener('click', () => {
    track.scrollBy({ left: +a.dataset.dir * step(), behavior: 'smooth' });
  }));

  function sync() {
    const max = track.scrollWidth - track.clientWidth;
    arrows[0].disabled = track.scrollLeft <= 2;
    arrows[1].disabled = track.scrollLeft >= max - 2;
    root.classList.toggle('reviews-fit', max <= 2);
    // the last card can't snap to the left edge, so the end of the track counts as it
    const i = track.scrollLeft >= max - 2 ? cards.length - 1 : Math.round(track.scrollLeft / step());
    dots.forEach((d, j) => d.classList.toggle('on', j === i));
  }
  track.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
  addEventListener('resize', sync);
  sync();
})();
