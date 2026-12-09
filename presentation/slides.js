(() => {
  const slides = [...document.querySelectorAll('.slide')];
  const dotsHost = document.querySelector('.slide-dots');
  const counter = document.querySelector('.slide-counter b');
  const progress = document.querySelector('.progress-bar');
  const previous = document.querySelector('.prev-button');
  const next = document.querySelector('.next-button');
  const fullscreen = document.querySelector('.fullscreen-button');
  let current = -1;
  let touchStartX = 0;

  const dots = slides.map((slide, index) => {
    const dot = document.createElement('button');
    dot.className = 'slide-dot';
    dot.type = 'button';
    dot.setAttribute('aria-label', `슬라이드 ${index + 1}로 이동`);
    dot.addEventListener('click', () => goTo(index));
    dotsHost.append(dot);
    return dot;
  });

  function goTo(index) {
    const target = Math.max(0, Math.min(slides.length - 1, index));
    if (target === current && slides[target].classList.contains('is-active')) return;
    current = target;
    slides.forEach((slide, i) => {
      slide.classList.toggle('is-active', i === current);
      slide.classList.toggle('is-before', i < current);
      slide.setAttribute('aria-hidden', String(i !== current));
    });
    dots.forEach((dot, i) => {
      if (i === current) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
    counter.textContent = String(current + 1).padStart(2, '0');
    progress.style.width = `${((current + 1) / slides.length) * 100}%`;
    previous.disabled = current === 0;
    next.disabled = current === slides.length - 1;
    document.title = `${String(current + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')} — Iron Clash`;
  }

  previous.addEventListener('click', () => goTo(current - 1));
  next.addEventListener('click', () => goTo(current + 1));
  document.querySelectorAll('[data-goto]').forEach(button => {
    button.addEventListener('click', () => goTo(Number(button.dataset.goto)));
  });
  fullscreen.addEventListener('click', toggleFullscreen);

  function toggleFullscreen() {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  }

  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (['ArrowRight', 'PageDown', ' '].includes(event.key)) {
      event.preventDefault();
      goTo(current + 1);
    } else if (['ArrowLeft', 'PageUp'].includes(event.key)) {
      event.preventDefault();
      goTo(current - 1);
    } else if (event.key === 'Home') {
      goTo(0);
    } else if (event.key === 'End') {
      goTo(slides.length - 1);
    } else if (event.key.toLowerCase() === 'f') {
      toggleFullscreen();
    }
  });

  document.querySelector('.deck').addEventListener('touchstart', event => {
    touchStartX = event.changedTouches[0].clientX;
  }, { passive: true });
  document.querySelector('.deck').addEventListener('touchend', event => {
    const distance = event.changedTouches[0].clientX - touchStartX;
    if (Math.abs(distance) > 55) goTo(current + (distance < 0 ? 1 : -1));
  }, { passive: true });

  goTo(0);
})();
