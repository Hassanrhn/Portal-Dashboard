/*
 * Document reader: sticky table of contents with scrollspy, mirrored into a select on small screens.
 * Markup: [data-toc] a[href="#id"] links, a [data-toc-select] select, optional [data-toc-jump] links.
 * Each link's target is a section, or a heading inside one (the scrollspy watches its <section>).
 * Used by docs.html and the generated doc-*.html pages. Load after dom.js.
 */
(function () {
  'use strict';

  const { el } = window.Portal;
  const tocLinks = Array.from(document.querySelectorAll('[data-toc] a'));
  const tocSelect = document.querySelector('[data-toc-select]');
  const entries = tocLinks
    .map((link) => {
      const id = decodeURIComponent(link.hash.slice(1));
      const target = document.getElementById(id);
      return target && { id, link, target, region: target.closest('section') || target };
    })
    .filter(Boolean);
  if (!entries.length) return;

  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  entries.forEach(({ id, link }) => tocSelect?.appendChild(el('option', { text: link.textContent, attrs: { value: id } })));

  function setActive(id) {
    entries.forEach(({ id: entryId, link }) => {
      const on = entryId === id;
      link.classList.toggle('is-active', on);
      if (on) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current');
    });
    if (tocSelect) tocSelect.value = id;
  }

  function scrollToSection(id) {
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    window.history.replaceState(null, '', `#${id}`);
    const entry = entries.find((e) => e.id === id || e.region.contains(target));
    if (entry) setActive(entry.id);
  }

  document.querySelectorAll('[data-toc] a, [data-toc-jump]').forEach((link) => link.addEventListener('click', (event) => {
    event.preventDefault();
    scrollToSection(decodeURIComponent(link.hash.slice(1)));
  }));
  tocSelect?.addEventListener('change', () => scrollToSection(tocSelect.value));

  // Scrollspy: the first section inside the band near the top of the viewport is active.
  const visible = new Set();
  const atBottom = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  function syncSpy() {
    const entry = atBottom() ? entries[entries.length - 1] : entries.find((e) => visible.has(e.region));
    if (entry) setActive(entry.id);
  }
  const spy = new IntersectionObserver((changes) => {
    changes.forEach((change) => { if (change.isIntersecting) visible.add(change.target); else visible.delete(change.target); });
    syncSpy();
  }, { rootMargin: '-15% 0px -70% 0px' });
  entries.forEach((e) => spy.observe(e.region));
  // The last sections are short and never reach the spy band, so the page bottom selects the last one.
  window.addEventListener('scroll', () => { if (atBottom()) syncSpy(); }, { passive: true });

  const hash = decodeURIComponent(window.location.hash.slice(1));
  const initial = hash && entries.find((e) => e.id === hash || e.region.contains(document.getElementById(hash)));
  setActive(initial ? initial.id : entries[0].id);
})();
