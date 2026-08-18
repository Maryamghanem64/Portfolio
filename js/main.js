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
      setTimeout(() => focusElement(navigationLinks[0]), 0);
    } else if (restoreFocus) {
      focusElement(menuWasOpenedBy);
    }
  };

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

    const focusableItems = [...navigationLinks, menuButton].filter(Boolean);
    const firstItem = focusableItems[0];
    const lastItem = focusableItems.at(-1);

    if (event.shiftKey && document.activeElement === firstItem) {
      event.preventDefault();
      focusElement(lastItem);
    } else if (!event.shiftKey && document.activeElement === lastItem) {
      event.preventDefault();
      focusElement(firstItem);
    }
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

  const revealItems = document.querySelectorAll('.reveal');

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

  if (!reducedMotion.matches && finePointer.matches) {
    document.querySelectorAll('[data-media-tilt]').forEach((media) => {
      let mediaFrame = 0;
      let latestMediaEvent = null;

      media.addEventListener('pointermove', (event) => {
        latestMediaEvent = event;
        if (mediaFrame) return;

        mediaFrame = requestAnimationFrame(() => {
          const bounds = media.getBoundingClientRect();
          const x = (latestMediaEvent.clientX - bounds.left) / bounds.width - 0.5;
          const y = (latestMediaEvent.clientY - bounds.top) / bounds.height - 0.5;

          media.style.transform = `perspective(1200px) rotateX(${(-y * 1.2).toFixed(2)}deg) rotateY(${(x * 1.2).toFixed(2)}deg)`;
          mediaFrame = 0;
        });
      });

      media.addEventListener('pointerleave', () => {
        if (mediaFrame) cancelAnimationFrame(mediaFrame);
        mediaFrame = 0;
        media.style.transform = '';
      });
    });
  }

  const year = document.querySelector('[data-year]');
  if (year) year.textContent = new Date().getFullYear();
})();
