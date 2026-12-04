(() => {
  'use strict';

  const root = document.documentElement;
  const body = document.body;
  const header = document.querySelector('[data-header]');
  const menuButton = document.querySelector('.menu-toggle');
  const navigation = document.querySelector('.site-nav');
  const themeButton = document.querySelector('.theme-toggle');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(pointer: fine)');

  const navigationLinks = [...(navigation?.querySelectorAll('a') || [])];
  let menuWasOpenedBy = null;
  const focusElement = (element) => {
    if (typeof element?.focus === 'function') element.focus();
  };

  const setMenuState = (isOpen, restoreFocus = true) => {
    navigation?.classList.toggle('open', isOpen);
    body.classList.toggle('nav-open', isOpen);
    menuButton?.setAttribute('aria-expanded', String(isOpen));
    menuButton?.setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation');

    if (isOpen) {
      menuWasOpenedBy = document.activeElement;
      focusElement(navigationLinks[0]);
    } else if (restoreFocus) {
      focusElement(menuWasOpenedBy);
    }
  };

  const mobileNavigation = matchMedia('(max-width: 860px)');
  mobileNavigation.addEventListener('change', ({ matches }) => {
    if (!matches) setMenuState(false, false);
  });

  menuButton?.addEventListener('click', () => {
    const willOpen = menuButton.getAttribute('aria-expanded') !== 'true';
    setMenuState(willOpen);
  });

  navigationLinks.forEach((link) => {
    link.addEventListener('click', () => setMenuState(false, false));
  });

  document.addEventListener('keydown', (event) => {
    const menuIsOpen = menuButton?.getAttribute('aria-expanded') === 'true';

    if (event.key === 'Escape' && menuIsOpen) {
      setMenuState(false);
      return;
    }

    if (event.key !== 'Tab' || !menuIsOpen) return;

    const focusableItems = [...navigationLinks, menuButton];
    const currentIndex = focusableItems.indexOf(document.activeElement);
    const step = event.shiftKey ? -1 : 1;
    const nextIndex = (currentIndex + step + focusableItems.length) % focusableItems.length;
    event.preventDefault();
    focusElement(focusableItems[nextIndex]);
  });

  const updateHeader = () => {
    header?.classList.toggle('scrolled', scrollY > 18);
  };

  updateHeader();
  addEventListener('scroll', updateHeader, { passive: true });

  const updateThemeLabel = () => {
    const nextTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    themeButton?.setAttribute('aria-label', `Switch to ${nextTheme} theme`);
  };

  updateThemeLabel();

  themeButton?.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';

    try {
      localStorage.setItem('mg-theme', root.dataset.theme);
    } catch {
      // Theme persistence is optional when browser storage is unavailable.
    }

    const themeColor = root.dataset.theme === 'dark' ? '#1d1720' : '#f7f3f0';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor);
    updateThemeLabel();
  });

  const revealItems = document.querySelectorAll('.reveal:not(.skill-group, .timeline-item)');

  if (reducedMotion.matches || !('IntersectionObserver' in window)) {
    revealItems.forEach((item) => item.classList.add('visible'));
  } else {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      });
    }, {
      threshold: 0.06,
      rootMargin: '0px 0px -4% 0px'
    });

    revealItems.forEach((item) => revealObserver.observe(item));
  }

  if ('IntersectionObserver' in window) {
    const sectionObserver = new IntersectionObserver((entries) => {
      const activeEntry = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

      if (!activeEntry) return;

      navigationLinks.forEach((link) => {
        const isCurrent = link.getAttribute('href') === `#${activeEntry.target.id}`;
        link.classList.toggle('active', isCurrent);

        if (isCurrent) {
          link.setAttribute('aria-current', 'location');
        } else {
          link.removeAttribute('aria-current');
        }
      });
    }, {
      rootMargin: '-30% 0px -60% 0px',
      threshold: [0, 0.2]
    });

    document.querySelectorAll('main section[id]').forEach((section) => {
      sectionObserver.observe(section);
    });
  }

  const scene = document.querySelector('[data-scene]');
  const sceneContainer = scene?.closest('.hero-stage');

  if (scene && sceneContainer && !reducedMotion.matches && finePointer.matches) {
    let sceneFrame = 0;
    let latestSceneEvent = null;

    sceneContainer.addEventListener('pointermove', (event) => {
      latestSceneEvent = event;
      if (sceneFrame) return;

      sceneFrame = requestAnimationFrame(() => {
        const bounds = sceneContainer.getBoundingClientRect();
        const x = (latestSceneEvent.clientX - bounds.left) / bounds.width - 0.5;
        const y = (latestSceneEvent.clientY - bounds.top) / bounds.height - 0.5;

        scene.style.setProperty('--rx', `${(-y * 8 - 4).toFixed(2)}deg`);
        scene.style.setProperty('--ry', `${(x * 10 + 4).toFixed(2)}deg`);
        sceneFrame = 0;
      });
    });

    sceneContainer.addEventListener('pointerleave', () => {
      if (sceneFrame) cancelAnimationFrame(sceneFrame);
      sceneFrame = 0;
      scene.style.setProperty('--rx', '-4deg');
      scene.style.setProperty('--ry', '4deg');
    });
  }

  const year = document.querySelector('[data-year]');
  if (year) year.textContent = new Date().getFullYear();
})();

/* MG v4 — self-contained cinematic motion controller */
(() => {
  'use strict';
  if (document.documentElement.dataset.mgMotionInitialized === 'true') return;
  const root = document.documentElement;
  const role = document.querySelector('.mg-type-role');
  const text = document.getElementById('mg-type-text');
  const toggle = document.getElementById('mg-motion-toggle');
  const scenes = [...document.querySelectorAll('[data-mg-motion-scene]')];
  if (!role || !text || !toggle) return;
  root.dataset.mgMotionInitialized = 'true';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const storeKey = 'mg-motion-paused-v4';
  const staticRole = 'Junior Full-Stack Developer';
  const phrases = ['Full-Stack Developer', 'Backend Developer', 'Laravel Developer', 'Building Intelligent Solutions'];
  let userPaused = false;
  try { userPaused = localStorage.getItem(storeKey) === '1'; } catch (_) {}
  let roleVisible = true;
  let timer = 0;
  let phase = 'delete';
  let phraseIndex = -1;
  let current = staticRole;
  let cursor = current.length;
  const resets = [];
  const heroScene = scenes.find(scene => scene.matches('[data-mg-hero-art]'));
  let heroArtVisible = false;
  const isPaused = () => reduced.matches || userPaused || document.hidden;
  const typingAllowed = () => !isPaused() && roleVisible;

  function clearTimer() {
    if (timer) clearTimeout(timer);
    timer = 0;
  }
  function resetTyping() {
    clearTimer();
    current = staticRole;
    cursor = current.length;
    phase = 'delete';
    phraseIndex = -1;
    text.textContent = staticRole;
  }
  function schedule(ms) {
    clearTimer();
    if (typingAllowed()) timer = setTimeout(tick, ms);
  }
  function tick() {
    timer = 0;
    if (!typingAllowed()) return;
    if (phase === 'delete') {
      cursor = Math.max(0, cursor - 1);
      text.textContent = current.slice(0, cursor);
      if (cursor === 0) {
        phraseIndex = (phraseIndex + 1) % phrases.length;
        current = phrases[phraseIndex];
        phase = 'type';
        schedule(400);
      } else schedule(35);
      return;
    }
    cursor = Math.min(current.length, cursor + 1);
    text.textContent = current.slice(0, cursor);
    if (cursor === current.length) {
      phase = 'delete';
      schedule(2200);
    } else schedule(65);
  }
  function syncAmbient() {
    heroScene?.classList.toggle('mg-ambient-active', !isPaused() && heroArtVisible);
  }
  function syncMotion() {
    root.classList.toggle('mg-motion-paused', isPaused());
    toggle.disabled = reduced.matches;
    toggle.textContent = reduced.matches ? 'Reduced motion enabled' :
      userPaused ? 'Resume animations' : 'Pause animations';
    resets.forEach(reset => reset());
    resetTyping();
    syncAmbient();
    if (typingAllowed()) schedule(2200);
  }
  toggle.addEventListener('click', () => {
    if (reduced.matches) return;
    userPaused = !userPaused;
    try { localStorage.setItem(storeKey, userPaused ? '1' : '0'); } catch (_) {}
    syncMotion();
  });
  reduced.addEventListener?.('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);

  // Independent pointer layer. One RAF at most per scene for a pending event.
  // No idle RAF loop; no pointer processing on touch screens.
  for (const scene of scenes) {
    let frame = 0;
    let point = null;
    const layer = scene.querySelector('.mg-scene-layer');
    if (!layer) continue;
    const isHero = scene.matches('[data-mg-hero-art]');
    const maxTranslate = isHero ? 12 : 5;
    const maxRotate = isHero ? 4 : 2.8;
    const reset = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      point = null;
      for (const prop of ['--mg-x','--mg-y','--mg-rx','--mg-ry']) scene.style.removeProperty(prop);
    };
    resets.push(reset);
    scene.addEventListener('pointermove', event => {
      if (isPaused() || !fine.matches || event.pointerType === 'touch') return;
      point = { x: event.clientX, y: event.clientY };
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!point || isPaused() || !fine.matches) return;
        const r = scene.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const clamp = n => Math.max(-1, Math.min(1,n));
        const x = clamp((point.x-r.left)/r.width*2-1);
        const y = clamp((point.y-r.top)/r.height*2-1);
        scene.style.setProperty('--mg-x', `${(x*maxTranslate).toFixed(2)}px`);
        scene.style.setProperty('--mg-y', `${(y*maxTranslate).toFixed(2)}px`);
        scene.style.setProperty('--mg-rx', `${(-y*maxRotate).toFixed(2)}deg`);
        scene.style.setProperty('--mg-ry', `${(x*maxRotate).toFixed(2)}deg`);
      });
    }, { passive: true });
    scene.addEventListener('pointerleave', reset);
    scene.addEventListener('pointercancel', reset);
  }
  fine.addEventListener?.('change', () => resets.forEach(reset => reset()));

  if ('IntersectionObserver' in window) {
    const roleObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        roleVisible = entry.isIntersecting;
        resetTyping();
        if (typingAllowed()) schedule(2200);
      }
    }, { threshold: 0 });
    roleObserver.observe(role);
    // Only the hero has continuous ambient motion. Offscreen art stops.
    const ambientObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        heroArtVisible = entry.isIntersecting;
      }
      syncAmbient();
    }, { threshold: .15 });
    if (heroScene) ambientObserver.observe(heroScene);

    const enterTargets = [...document.querySelectorAll('.mg-work .mg-cover, .skill-group, .timeline-item')];
    const enterObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        if (!isPaused()) entry.target.classList.add('mg-motion-enter');
        enterObserver.unobserve(entry.target);
      }
    }, { threshold: .12 });
    // Small stagger only for skill groups; no delay on essential controls.
    const groups = [...document.querySelectorAll('.skill-group')];
    groups.forEach((el,i) => el.style.setProperty('--mg-enter-delay', `${Math.min(i % 3,2)*65}ms`));
    enterTargets.forEach(el => enterObserver.observe(el));
  }
  // IO unavailable: no continuous ambient movement; typing and hover still work.
  toggle.hidden = false;
  root.classList.add('mg-motion-ready');
  syncMotion();
})();

(() => {
  const dialog = document.getElementById('project-image-dialog');
  const image = document.getElementById('project-dialog-image');
  const caption = document.getElementById('project-dialog-caption');
  const close = document.getElementById('project-dialog-close');
  if (!dialog || !image || !caption || !close || typeof dialog.showModal !== 'function') return;
  let trigger = null;
  let previousOverflow = '';
  let pressedBackdrop = false;
  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-preview]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const source = link.dataset.image || link.getAttribute('href');
    if (!source) return;
    const url = new URL(source, document.baseURI);
    if (url.origin !== location.origin || dialog.open) return;
    event.preventDefault();
    trigger = link;
    previousOverflow = document.body.style.overflow;
    caption.textContent = link.dataset.caption || 'Real product screenshot';
    image.alt = link.dataset.alt || caption.textContent;
    image.src = url.href;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    close.focus();
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('pointerdown', event => {
    pressedBackdrop = event.target === dialog;
  });
  dialog.addEventListener('click', event => {
    if (pressedBackdrop && event.target === dialog) dialog.close();
    pressedBackdrop = false;
  });
  dialog.addEventListener('close', () => {
    document.body.style.overflow = previousOverflow;
    image.removeAttribute('src');
    image.alt = '';
    pressedBackdrop = false;
    trigger?.focus({ preventScroll: true });
    trigger = null;
  });
  image.addEventListener('error', () => {
    caption.textContent = 'Screenshot could not be loaded. Close and try the direct image link.';
  });
})();
