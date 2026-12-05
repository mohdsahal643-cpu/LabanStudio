const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const shopDate = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'});
const today = () => shopDate.format(new Date());
const isExpired = (element, date) => Boolean(element.dataset.until && element.dataset.until < date);

function updateToggle(button, playing, subject) {
  button.setAttribute('aria-label', `${playing ? 'Pause' : 'Play'} ${subject}`);
  button.querySelector('[data-icon="pause"]').hidden = !playing;
  button.querySelector('[data-icon="play"]').hidden = playing;
}

function initializeDrawer() {
  const opener = document.querySelector('.drawer-open');
  const drawer = document.querySelector('.drawer');
  const tablet = matchMedia('(min-width: 640px)');
  if (typeof drawer.showModal !== 'function') return;

  document.body.classList.add('has-drawer');
  opener.hidden = false;
  opener.setAttribute('aria-expanded', 'false');
  opener.addEventListener('click', () => {
    drawer.showModal();
    opener.setAttribute('aria-expanded', 'true');
  });
  drawer.addEventListener('click', (event) => {
    if (event.target === drawer || event.target.closest('.drawer-close, a')) drawer.close();
  });
  drawer.addEventListener('close', () => opener.setAttribute('aria-expanded', 'false'));
  tablet.addEventListener('change', () => {
    if (tablet.matches && drawer.open) drawer.close();
  });
}

function initializeMenu() {
  const tabs = [...document.querySelectorAll('[data-filter]')];
  const cards = [...document.querySelectorAll('[data-card]')];
  const panel = document.querySelector('#menu-cards');
  const status = document.querySelector('[data-menu-status]');
  if (!panel) return;

  const tablist = document.querySelector('.menu-filters');
  let active = tabs[0];
  if (tablist) {
    tablist.setAttribute('role', 'tablist');
    panel.removeAttribute('id');
    const wrapper = document.createElement('div');
    wrapper.id = 'menu-cards';
    wrapper.setAttribute('role', 'tabpanel');
    panel.before(wrapper);
    wrapper.append(panel);
    for (const tab of tabs) {
      tab.id = `menu-tab-${tab.dataset.filter}`;
      tab.setAttribute('role', 'tab');
      tab.removeAttribute('aria-pressed');
    }
  }

  function applyFilter(announce = false) {
    const date = today();
    const threshold = new Date(`${date}T00:00:00Z`);
    threshold.setUTCDate(threshold.getUTCDate() - 29);
    const earliest = threshold.toISOString().slice(0, 10);
    const available = cards.filter((card) => !isExpired(card, date));
    const newCards = new Set(available.filter(({dataset: {added}}) => added >= earliest && added <= date));
    const matches = (card, filter) => filter === 'all' || (filter === 'new' && newCards.has(card)) ||
      (filter === 'bestsellers' && card.dataset.bestseller === 'true') || filter === card.dataset.category;

    for (const tab of tabs) tab.hidden = !available.some((card) => matches(card, tab.dataset.filter));
    if (active?.hidden) active = tabs[0];
    if (tablist) {
      tablist.hidden = tabs.filter((tab) => !tab.hidden).length < 2 || available.length < 3;
      if (tablist.hidden) active = tabs[0];
      panel.parentElement.setAttribute('aria-labelledby', active.id);
    }
    for (const tab of tabs) {
      tab.setAttribute('aria-selected', String(tab === active));
      tab.tabIndex = tab === active ? 0 : -1;
    }
    let visible = 0;
    for (const card of cards) {
      card.hidden = isExpired(card, date) || !matches(card, active?.dataset.filter ?? 'all');
      card.querySelector('.new-label').hidden = !newCards.has(card);
      if (!card.hidden) visible++;
    }
    panel.classList.toggle('is-wide', visible > 8);
    if (announce) status.textContent = `${visible} ${visible === 1 ? 'item' : 'items'}`;
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      active = tab;
      panel.scrollLeft = 0;
      applyFilter(true);
    });
    tab.addEventListener('keydown', (event) => {
      const visible = tabs.filter((candidate) => !candidate.hidden);
      const current = visible.indexOf(tab);
      const keys = {
        ArrowLeft: visible[(current - 1 + visible.length) % visible.length],
        ArrowRight: visible[(current + 1) % visible.length],
        Home: visible[0],
        End: visible.at(-1),
      };
      if (keys[event.key]) {
        event.preventDefault();
        keys[event.key].focus();
      }
    });
  }
  applyFilter();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) applyFilter(); });
  setInterval(applyFilter, 60_000);
}

function initializeHero() {
  const hero = document.querySelector('[data-hero]');
  const stage = hero.querySelector('.hero-stage');
  const slides = [...hero.querySelectorAll('[data-slide]')];
  if (!slides.length) return;

  const rejected = new Set();
  const pending = new Map();
  let active = 0;
  let timer;
  let keyboardFocus = false;
  let inView = true;
  let pointerStart;
  let revision = 0;
  const eligible = () => {
    const date = today();
    return slides.map((slide, index) => isExpired(slide, date) || rejected.has(index) ? -1 : index).filter((index) => index >= 0);
  };

  function prepare(index) {
    if (pending.has(index)) return pending.get(index);
    const img = slides[index].querySelector('img');
    if (img.dataset.src) {
      for (const source of slides[index].querySelectorAll('source[data-srcset]')) source.srcset = source.dataset.srcset;
      img.srcset = img.dataset.srcset;
      img.src = img.dataset.src;
    }
    const decoded = img.decode().then(() => true, () => {
      rejected.add(index);
      return false;
    });
    pending.set(index, decoded);
    return decoded;
  }

  function schedule() {
    clearTimeout(timer);
    const available = eligible();
    if (!available.includes(active)) {
      slides[active].hidden = true;
      if (available.length) void show(available[0]);
      return;
    }
    if (available.length < 2 || reducedMotion.matches || keyboardFocus || document.hidden || !inView) return;
    const next = available[(available.indexOf(active) + 1) % available.length];
    void prepare(next);
    timer = setTimeout(() => move(1), Number(hero.dataset.interval));
  }

  async function show(index, announce = false) {
    if (!eligible().includes(index)) return;
    clearTimeout(timer);
    const request = ++revision;
    const ready = await prepare(index);
    if (request !== revision) return;
    if (ready && index !== active) {
      slides[active].hidden = true;
      slides[active].classList.remove('is-entering');
      stage.classList.toggle('is-changing', !reducedMotion.matches);
      stage.setAttribute('aria-live', announce ? 'polite' : 'off');
      active = index;
      slides[active].classList.add('is-entering');
      slides[active].hidden = false;
    }
    schedule();
  }

  function move(offset, announce = false) {
    const available = eligible();
    if (available.length < 2) return;
    const next = available[(available.indexOf(active) + offset + available.length) % available.length];
    void show(next, announce);
  }

  hero.addEventListener('focusin', (event) => {
    keyboardFocus = event.target.matches(':focus-visible');
    schedule();
  });
  hero.addEventListener('focusout', (event) => {
    if (hero.contains(event.relatedTarget)) return;
    keyboardFocus = false;
    schedule();
  });
  stage.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch') pointerStart = {x: event.clientX, y: event.clientY, id: event.pointerId};
  });
  stage.addEventListener('pointerup', (event) => {
    if (!pointerStart || pointerStart.id !== event.pointerId) return;
    const dx = event.clientX - pointerStart.x;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(event.clientY - pointerStart.y)) move(dx < 0 ? 1 : -1, true);
    pointerStart = undefined;
  });
  stage.addEventListener('pointercancel', () => { pointerStart = undefined; });
  stage.addEventListener('animationend', () => stage.classList.remove('is-changing'));
  reducedMotion.addEventListener('change', schedule);
  document.addEventListener('visibilitychange', schedule);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; schedule(); }).observe(stage);
  }
  void prepare(0).then(schedule);
}

function initializeIntro() {
  const intro = document.querySelector('[data-intro]');
  const replay = intro.hasAttribute('data-replay');
  if (reducedMotion.matches || typeof intro.showModal !== 'function' || (!replay && location.hash)) return;
  if (document.hidden) {
    document.addEventListener('visibilitychange', initializeIntro, {once: true});
    return;
  }
  const video = intro.querySelector('video');
  if (!replay) {
    const introVersion = video.querySelector('source').dataset.src;
    try {
      if (sessionStorage.getItem('ls_splash_seen') === introVersion) return;
      sessionStorage.setItem('ls_splash_seen', introVersion);
    } catch {
      return;
    }
  }

  let exitTimer;
  function close() { if (intro.open) intro.close(); }
  intro.addEventListener('close', () => {
    clearTimeout(exitTimer);
    video.pause();
  });
  intro.addEventListener('click', close);
  intro.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') close();
  });
  video.addEventListener('ended', close);
  reducedMotion.addEventListener('change', close);
  intro.showModal();
  exitTimer = setTimeout(close, 5000);
  for (const source of video.querySelectorAll('source')) source.src = source.dataset.src;
  video.load();
  video.play().catch(() => {
    clearTimeout(exitTimer);
    exitTimer = setTimeout(close, 600);
  });
}

function initializeStudioVideo() {
  const video = document.querySelector('[data-studio-video]');
  if (!video) return;
  const button = document.querySelector('.studio-video-toggle');
  const label = button.querySelector('[data-video-label]');
  let playingWanted = !reducedMotion.matches;
  let visible = false;
  let loaded = false;
  const reflect = () => {
    updateToggle(button, !video.paused, 'video');
    label.textContent = video.paused ? 'Play video' : 'Pause video';
  };
  function synchronize() {
    if (!playingWanted || !visible || document.hidden) {
      video.pause();
      reflect();
      return;
    }
    if (!loaded) {
      for (const source of video.querySelectorAll('source')) source.src = source.dataset.src;
      video.load();
      loaded = true;
    }
    video.play().catch(reflect);
  }
  button.hidden = false;
  button.addEventListener('click', () => {
    playingWanted = video.paused;
    visible = true;
    synchronize();
  });
  video.addEventListener('play', reflect);
  video.addEventListener('pause', reflect);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= .5;
      synchronize();
    }, {threshold: .5}).observe(video);
  }
  reducedMotion.addEventListener('change', () => { playingWanted = !reducedMotion.matches; synchronize(); });
  document.addEventListener('visibilitychange', synchronize);
}

function initializeFloatingOrder() {
  const button = document.querySelector('[data-floating-order]');
  if (!button) return;
  const action = document.querySelector('.hero-actions');
  const footer = document.querySelector('.site-footer');
  const header = document.querySelector('.site-header');
  function update() {
    button.hidden = action.getBoundingClientRect().bottom > header.getBoundingClientRect().bottom ||
      footer.getBoundingClientRect().top < innerHeight;
  }
  window.addEventListener('scroll', update, {passive: true});
  window.addEventListener('resize', update);
  update();
}

initializeDrawer();
initializeMenu();
initializeHero();
initializeFloatingOrder();
initializeStudioVideo();
initializeIntro();
