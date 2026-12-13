// two looks, Port Mafia (default) and Detective Agency, set before the page paints
(function () {
  document.documentElement.classList.add('js');   // the plain html directory hides once scripts run
  const KEY = 'ep-theme';
  const THEMES = [
    { id: 'mafia', name: 'Port Mafia', color: '#0B0909' },
    { id: 'agency', name: 'Detective Agency', color: '#FBF7EF' },
  ];
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) { /* storage blocked */ }
  const apply = id => {
    if (id && id !== 'mafia') document.documentElement.dataset.theme = id;
    else delete document.documentElement.dataset.theme;
  };
  apply(THEMES.some(t => t.id === saved) ? saved : 'mafia');
  const current = () => document.documentElement.dataset.theme || 'mafia';

  document.addEventListener('DOMContentLoaded', () => {
    const nav = document.querySelector('header nav');
    if (!nav) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-btn';
    const sync = () => {
      const i = THEMES.findIndex(t => t.id === current());
      const next = THEMES[(i + 1) % THEMES.length];
      btn.dataset.look = THEMES[i].id;
      btn.setAttribute('aria-label', 'Theme: ' + THEMES[i].name + '. Switch to ' + next.name);
      btn.title = btn.getAttribute('aria-label');
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.content = THEMES[i].color;
    };
    btn.addEventListener('click', () => {
      const i = THEMES.findIndex(t => t.id === current());
      const next = THEMES[(i + 1) % THEMES.length].id;
      apply(next);
      try { localStorage.setItem(KEY, next); } catch (e) { /* storage blocked */ }
      sync();
      window.dispatchEvent(new Event('themechange'));
    });
    sync();
    const search = document.querySelector('.search-open');
    if (search) search.before(btn); else nav.after(btn);
    btn.before(spoilerButton());
  });

  // spoiler-free: results stay blurred until clicked, finished games open at move one
  const SKEY = 'ep-spoilers';
  let hide = false;
  try { hide = localStorage.getItem(SKEY) === 'hide'; } catch (e) { /* storage blocked */ }
  const setSpoilers = on => {
    if (on) document.documentElement.dataset.spoilers = 'hide';
    else delete document.documentElement.dataset.spoilers;
  };
  setSpoilers(hide);

  function spoilerButton() {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'spoil-btn';
    b.textContent = 'No spoilers';
    const sync = () => {
      const on = document.documentElement.dataset.spoilers === 'hide';
      b.setAttribute('aria-pressed', on);
      b.title = on ? 'Results are hidden. Click to show them' : 'Hide results until you click them';
    };
    b.addEventListener('click', () => {
      const on = document.documentElement.dataset.spoilers !== 'hide';
      setSpoilers(on);
      try { localStorage.setItem(SKEY, on ? 'hide' : 'show'); } catch (e) { /* storage blocked */ }
      document.querySelectorAll('.spoil.shown').forEach(x => x.classList.remove('shown'));
      sync();
      window.dispatchEvent(new Event('spoilerchange'));
    });
    sync();
    return b;
  }

  // a click on anything hidden shows just that one thing
  document.addEventListener('click', e => {
    if (document.documentElement.dataset.spoilers !== 'hide') return;
    const s = e.target.closest('.spoil:not(.shown)');
    if (!s) return;
    e.preventDefault();
    e.stopPropagation();
    s.classList.add('shown');
  }, true);
})();
