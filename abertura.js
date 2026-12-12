/* The satin is rendered continuously as an MP4. This controller never cuts
   a bow image into two halves and never cross-fades between photographs. */
(() => {
  'use strict';
  const intro = document.getElementById('intro');
  const openButton = document.getElementById('open');
  const main = document.getElementById('main');
  const video = document.getElementById('bow-video');
  const skip = document.getElementById('skip-opening');
  const status = document.getElementById('opening-status');
  const replay = document.getElementById('replay-opening');
  const mainLeaf = document.querySelector('.paper-main');
  if (!intro || !openButton || !main || !video) return;

  let state = 'closed';
  let timeout = 0;
  let watchdog = 0;
  let lastTime = 0;
  let lastAdvance = 0;
  let sourceFailed = false;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function setState(next) { state = next; intro.dataset.state = next; }
  function clearTimers() { clearTimeout(timeout); clearInterval(watchdog); }
  function finish() {
    if (state === 'open') return;
    clearTimers();
    setState('open');
    video.pause();
    intro.hidden = true;
    main.inert = false;
    main.removeAttribute('aria-hidden');
    document.body.classList.remove('lock');
    skip.hidden = true;
    status.textContent = '';
    replay.hidden = false;
    window.scrollTo(0, 0);
    main.focus({preventScroll:true});
  }
  function openPaper() {
    if (state !== 'loading' && state !== 'playing') return;
    clearTimers();
    video.pause();
    status.textContent = '';
    skip.hidden = true;
    if (motion.matches) { finish(); return; }
    setState('paper-opening');
    timeout = window.setTimeout(finish, 2300);
  }
  function watchPlayback() {
    clearInterval(watchdog);
    lastTime = video.currentTime;
    lastAdvance = performance.now();
    watchdog = window.setInterval(() => {
      if (state !== 'playing' || document.hidden) return;
      if (video.currentTime > lastTime + .02) {
        lastAdvance = performance.now();
        lastTime = video.currentTime;
      } else if (performance.now() - lastAdvance > 12000) {
        openPaper();
      }
    }, 800);
  }
  function initialize() {
    clearTimers();
    video.pause();
    try { video.currentTime = 0; } catch (_) {}
    setState('closed');
    video.muted = true;
    video.defaultMuted = true;
    intro.hidden = false;
    status.textContent = '';
    skip.hidden = true;
    openButton.disabled = false;
    main.inert = true;
    main.setAttribute('aria-hidden', 'true');
    document.body.classList.add('lock');
    window.scrollTo(0, 0);
  }
  function play() {
    if (state !== 'closed') return;
    if (motion.matches) { finish(); return; }
    openButton.disabled = true;
    setState('loading');
    skip.hidden = false;
    if (sourceFailed || video.error || video.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
      openPaper();
      return;
    }
    status.textContent = 'Preparando a abertura…';
    timeout = window.setTimeout(openPaper, 15000);
    // Call play in this user gesture; do not await loading first (iPhone).
    try {
      const started = video.play();
      if (started && typeof started.catch === 'function') started.catch(openPaper);
    } catch (_) { openPaper(); }
  }
  video.addEventListener('playing', () => {
    if (state !== 'loading' && state !== 'playing') { video.pause(); return; }
    clearTimeout(timeout);
    setState('playing');
    status.textContent = '';
    watchPlayback();
  });
  video.addEventListener('waiting', () => {
    if (state === 'playing') status.textContent = 'Preparando a abertura…';
  });
  video.addEventListener('ended', openPaper);
  video.addEventListener('error', () => {
    sourceFailed = true;
    if (state === 'playing' || state === 'loading') openPaper();
  });
  const source = video.querySelector('source');
  if (source) source.addEventListener('error', () => {
    sourceFailed = true;
    if (state === 'playing' || state === 'loading') openPaper();
  });
  mainLeaf.addEventListener('transitionend', event => {
    if (event.target === mainLeaf && event.propertyName === 'transform' && state === 'paper-opening') finish();
  });
  openButton.addEventListener('click', play);
  skip.addEventListener('click', finish);
  replay.addEventListener('click', () => { initialize(); openButton.focus({preventScroll:true}); });
  intro.addEventListener('keydown', event => {
    if (event.key === 'Escape') finish();
    // Keep keyboard focus within the invitation cover until it opens.
    if (event.key === 'Tab') {
      const candidates = [openButton, skip].filter(el => !el.hidden && !el.disabled);
      if (candidates.length === 1) { event.preventDefault(); candidates[0].focus(); }
      else if (candidates.length === 2) {
        const first = candidates[0], last = candidates[1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state === 'playing') {
      lastAdvance = performance.now();
      const result = video.play();
      if (result && result.catch) result.catch(openPaper);
    }
  });
  initialize();
})();
