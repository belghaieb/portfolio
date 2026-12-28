const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

$('.year').textContent = new Date().getFullYear();

// The name fills the screen width, then shrinks into the header while the portrait scrolls away.
const header = $('.site-header'), brand = $('.brand'), hero = $('.hero'), photo = $('.hero-photo');
function fit(el, width, name) {
  const size = parseFloat(getComputedStyle(el).fontSize);
  const next = size * width / $('span', el).offsetWidth;
  if (!(next > 0 && Number.isFinite(next))) return size;
  root.style.setProperty(name, `${next}px`);
  return next;
}
function measure() {
  const gutter = brand.offsetLeft, width = root.clientWidth - gutter * 2;
  const size = fit(brand, width, '--fit');
  root.style.setProperty('--small', Math.min(1, (innerWidth < 600 ? 150 : 200) / width));
  root.style.setProperty('--drop', `${size * 0.8 + 8}px`);
  fit($('.footer-name'), $('.footer-links').clientWidth, '--fit-footer');
  onScroll();
}
function onScroll() {
  const k = Math.min(1, Math.max(0, scrollY / (innerHeight * 0.55)));
  header.style.setProperty('--k', k);
  const photoEnd = hero.getBoundingClientRect().bottom;
  header.style.setProperty('--photo-end', `${Math.max(0, photoEnd)}px`);
  header.classList.toggle('is-solid', photoEnd < 60);
  if (!still && scrollY < innerHeight * 1.5) photo.style.setProperty('--shift', `${scrollY * 0.12}px`);
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', measure);
measure();
document.fonts.ready.then(measure);

// Menu. The native dialog handles Escape and returns focus.
const menu = $('.menu');
$('.menu-open').addEventListener('click', () => menu.showModal());
$('.menu-close').addEventListener('click', () => menu.close());
$$('a', menu).forEach((a) => a.addEventListener('click', () => menu.close()));

// Headlines rise word by word
if (!still) {
  const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); seen.unobserve(e.target); }
  }), { threshold: 0.3 });
  $$('.chapter h2, .statement h2, .next h2, .contact h2').forEach((h) => {
    const words = h.textContent.trim().split(/\s+/);
    h.replaceChildren(...words.flatMap((w, i) => {
      const outer = document.createElement('span'), inner = document.createElement('span');
      outer.className = 'word'; inner.textContent = w; inner.style.setProperty('--i', i); outer.append(inner);
      return i ? [' ', outer] : [outer];
    }));
    if (!h.closest('.chapter')) seen.observe(h);
  });

  // Small labels decode when they appear. Screen readers always get the plain text.
  const letters = 'ABEGHILZ01';
  const decode = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    decode.unobserve(target);
    const text = target.dataset.text, start = performance.now();
    const tick = (now) => {
      const done = (now - start) / 600 * text.length;
      target.textContent = [...text].map((c, i) => (i < done || c === ' ' ? c : letters[Math.random() * letters.length | 0])).join('');
      if (done < text.length) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), { threshold: 1 });
  $$('.label').forEach((label) => {
    const text = label.textContent, plain = document.createElement('span'), shown = document.createElement('span');
    plain.className = 'sr-only'; plain.textContent = text;
    shown.ariaHidden = 'true'; shown.dataset.text = shown.textContent = text;
    label.replaceChildren(plain, shown);
    decode.observe(shown);
  });
}

// Story chapters
const chapters = $$('.chapter'), nav = $('.chapter-nav');
let chapter = 0;
$$('button', nav).forEach((b) => b.addEventListener('click', () => {
  chapter = (chapter + Number(b.dataset.go) + chapters.length) % chapters.length;
  chapters.forEach((c, i) => c.classList.toggle('is-on', i === chapter));
  $('b', nav).textContent = chapters[chapter].dataset.title;
  $('span', nav).textContent = chapters[chapter].dataset.sub;
  $('.bar', nav).style.setProperty('--done', (chapter + 1) / chapters.length);
}));

// Projects: pointing at a name, or pressing it, shows its picture
const names = $$('.work-list button');
const choose = (button) => names.forEach((n) => {
  n.setAttribute('aria-pressed', n === button);
  document.getElementById(n.getAttribute('aria-controls')).classList.toggle('is-on', n === button);
});
names.forEach((n) => {
  n.addEventListener('click', () => choose(n));
  n.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') choose(n); });
});

// Their pictures load together, before the section is reached
new IntersectionObserver(([e], io) => {
  if (!e.isIntersecting) return;
  io.disconnect();
  $$('.work-panels img').forEach((img) => { img.loading = 'eager'; });
}, { rootMargin: '1200px' }).observe($('.work'));

// Bracelet parts
const parts = $$('.tags button');
parts.forEach((b) => b.addEventListener('click', () => {
  const open = b.getAttribute('aria-expanded') !== 'true';
  parts.forEach((o) => o.setAttribute('aria-expanded', o === b && open));
}));
addEventListener('keydown', (e) => { if (e.key === 'Escape') parts.forEach((b) => b.setAttribute('aria-expanded', false)); });

// Copy email
$('.copy-email').addEventListener('click', async () => {
  const status = $('.copy-status');
  try {
    await navigator.clipboard.writeText('azizbelghaieb@proton.me');
    status.textContent = 'Email address copied';
  } catch {
    getSelection().selectAllChildren($('.email a'));
    status.textContent = 'Copying is blocked here. The address is selected, so you can copy it yourself.';
  }
});

// 3D: only when motion is welcome, data is not being saved and WebGL works
const canDraw = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };
if (!still && !navigator.connection?.saveData && canDraw()) {
  root.classList.add('is-3d');
  const script = document.createElement('script');
  script.src = 'js/scenes.js';
  script.addEventListener('error', () => root.classList.remove('is-3d'));
  document.body.append(script);
}
