(() => {
  'use strict';
  const root = document.documentElement;
  const header = document.querySelector('[data-header]');
  const menuButton = document.querySelector('.menu-toggle');
  const navigation = document.querySelector('.site-nav');
  const themeButton = document.querySelector('.theme-toggle');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const setMenuState = (isOpen) => {
    navigation?.classList.toggle('open', isOpen);
    document.body.classList.toggle('nav-open', isOpen);
    menuButton?.setAttribute('aria-expanded', String(isOpen));
    menuButton?.setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation');
  };
  menuButton?.addEventListener('click', () => setMenuState(menuButton.getAttribute('aria-expanded') !== 'true'));
  navigation?.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => setMenuState(false)));
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') setMenuState(false); });

  const updateHeader = () => header?.classList.toggle('scrolled', scrollY > 18);
  updateHeader();
  addEventListener('scroll', updateHeader, { passive: true });

  const updateThemeLabel = () => {
    const nextTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    themeButton?.setAttribute('aria-label', `Switch to ${nextTheme} theme`);
  };
  updateThemeLabel();
  themeButton?.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('mg-theme', root.dataset.theme); } catch { /* Storage is optional. */ }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', root.dataset.theme === 'dark' ? '#1d1720' : '#f7f3f0');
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
    }, { threshold: .08, rootMargin: '0px 0px -5% 0px' });
    revealItems.forEach((item) => revealObserver.observe(item));
  }

  const navLinks = [...(navigation?.querySelectorAll('a[href^="#"]') || [])];
  if ('IntersectionObserver' in window) {
    const sectionObserver = new IntersectionObserver((entries) => {
      const active = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!active) return;
      navLinks.forEach((link) => {
        const current = link.getAttribute('href') === `#${active.target.id}`;
        link.classList.toggle('active', current);
        if (current) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current');
      });
    }, { rootMargin: '-30% 0px -60% 0px', threshold: [0, .2] });
    document.querySelectorAll('main section[id]').forEach((section) => sectionObserver.observe(section));
  }

  const scene = document.querySelector('[data-scene]');
  const sceneContainer = scene?.closest('.hero-stage');
  if (scene && sceneContainer && !reducedMotion.matches && matchMedia('(pointer: fine)').matches) {
    sceneContainer.addEventListener('pointermove', (event) => {
      const bounds = sceneContainer.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width - .5;
      const y = (event.clientY - bounds.top) / bounds.height - .5;
      scene.style.setProperty('--rx', `${(-y * 10 - 5).toFixed(2)}deg`);
      scene.style.setProperty('--ry', `${(x * 14 + 5).toFixed(2)}deg`);
    });
    sceneContainer.addEventListener('pointerleave', () => {
      scene.style.setProperty('--rx', '-5deg'); scene.style.setProperty('--ry', '5deg');
    });
  }

  if (!reducedMotion.matches && matchMedia('(pointer: fine)').matches) {
    document.querySelectorAll('[data-tilt]').forEach((card) => {
      card.addEventListener('pointermove', (event) => {
        const bounds = card.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width - .5;
        const y = (event.clientY - bounds.top) / bounds.height - .5;
        card.style.transform = `perspective(1200px) rotateX(${(-y * 1.8).toFixed(2)}deg) rotateY(${(x * 1.8).toFixed(2)}deg) translateY(-2px)`;
      });
      card.addEventListener('pointerleave', () => { card.style.transform = ''; });
    });
    document.querySelectorAll('.magnetic').forEach((button) => {
      button.addEventListener('pointermove', (event) => {
        const bounds = button.getBoundingClientRect();
        const x = event.clientX - bounds.left - bounds.width / 2;
        const y = event.clientY - bounds.top - bounds.height / 2;
        button.style.transform = `translate(${(x * .08).toFixed(1)}px, ${(y * .08).toFixed(1)}px)`;
      });
      button.addEventListener('pointerleave', () => { button.style.transform = ''; });
    });
  }

  document.querySelector('[data-year]').textContent = new Date().getFullYear();
})();
