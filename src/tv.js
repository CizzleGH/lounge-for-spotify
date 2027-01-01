// Extract only what the web player already exposes to this listener.
function itemType(href) {
  try {
    const url = new URL(href, 'https://open.spotify.com');
    if (url.origin !== 'https://open.spotify.com') return '';
    return (
      url.pathname.match(
        /^\/(?:intl-[\w-]+\/)?(track|album|episode|playlist|artist|show|audiobook|genre|collection|section|concert)\/[^/]+/,
      )?.[1] || ''
    );
  } catch {
    return '';
  }
}

function neighbor(source, options, key) {
  if (!source || !options.length) return options[0];
  const side = key === 'right' || key === 'left';
  const sign = key === 'right' || key === 'down' ? 1 : -1;
  const point = (n) => {
    const r = n.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  };
  const [x, y] = point(source);
  let result,
    best = Infinity;
  for (const element of options) {
    const [u, v] = point(element);
    const distance = sign * (side ? u - x : v - y);
    const offset = Math.abs(side ? v - y : u - x);
    if (distance < 3 || offset > distance * 2) continue;
    const score = distance + offset * 2.5;
    if (score < best) {
      result = element;
      best = score;
    }
  }
  return result;
}

function startLounge() {
  if (location.origin !== 'https://open.spotify.com' || document.querySelector('lounge-spotify'))
    return;
  const q = (s, root = document) => root?.querySelector(s);
  const all = (s, root = document) => Array.from(root?.querySelectorAll(s) || []);
  const test = (s, root) => q('[data-testid="' + s + '"]', root);
  const txt = (e) => (e?.textContent || '').trim().replace(/\s+/g, ' ');
  const send = (action) => window.ipc?.postMessage(action);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const host = document.createElement('lounge-spotify');
  const ui = host.attachShadow({ mode: 'open' });
  function make(tag, cls = '', text = '') {
    const el = document.createElement(tag);
    el.className = cls;
    if (text) el.textContent = text;
    return el;
  }
  const icons = {
    home: 'M3 10 12 3l9 7v11h-6v-7H9v7H3z',
    search: 'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0m-2 6 6 6',
    library: 'M3 3v18M9 3v18m6-17 6 16',
    settings: 'M3 6h7m4 0h7M3 18h11m4 0h3M10 3v6m4 6v6M3 12h2m4 0h12M6 9v6',
    play: 'M6 4v16l14-8z',
    pause: 'M6 4h4v16H6zm8 0h4v16h-4z',
    back: 'M10 5l-7 7 7 7M4 12h17',
    next: 'M4 5v14l12-7zM18 5h2v14h-2z',
    prev: 'M20 5v14L8 12zM4 5h2v14H4z',
    queue: 'M2 4h20M2 10h20M2 16h9m5-2v8l6-4z',
    note: 'M9 17V6l12-3v12M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0m12-2a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0',
    moon: 'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z',
    person: 'M17 8a5 5 0 1 1-10 0 5 5 0 1 1 10 0M3 21c1-9 17-9 18 0',
    mark: 'M4 9c5-2 11-2 16 1M5 13c5-2 10-1 14 1m-13 3c4-1 8-1 11 1',
    shuffle:
      'M3 5h2c6 0 7 14 13 14h3l-3-3m3 3-3 3M3 19h2c2 0 3-1 4-3m5-8c1-2 2-3 4-3h3l-3-3m3 3-3 3',
    repeat: 'M3 12V9q0-4 4-4h13l-3-3m3 3-3 3m4 4v3q0 4-4 4H4l3 3m-3-3 3-3',
  };
  function icon(kind) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(svg.namespaceURI, 'path');
    p.setAttribute('d', icons[kind]);
    if (['play', 'pause', 'next', 'prev'].includes(kind)) {
      p.setAttribute('fill', 'currentColor');
      p.setAttribute('stroke', 'none');
    }
    svg.append(p);
    return svg;
  }
  function button(label, act, cls = '', symbol, show = true) {
    const b = make('button', cls);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    if (symbol) b.append(icon(symbol));
    if (show) b.append(make('span', '', label));
    b.addEventListener('click', act);
    return b;
  }
  function cover(src) {
    const img = make('img', 'art');
    img.alt = '';
    img.decoding = 'async';
    img.loading = 'lazy';
    if (src) img.src = src;
    return img;
  }
  const style = make('style', '', css);
  const shell = make('div', 'shell'),
    rail = make('nav', 'rail'),
    deck = make('main', 'deck');
  const bar = make('footer', 'bar'),
    login = button('Log in', account, 'account', 'person');
  const dock = button('Lounge  ·  F10', settings, 'dock', 'settings');
  ui.append(style, shell, dock);
  shell.append(rail, deck, login, bar);
  document.body.append(host);
  let focus,
    dialog,
    restore,
    native = false,
    now = false,
    signature = '',
    lastURL = '',
    pending = false,
    energy = gpu,
    playerKey = '',
    keyboard,
    historyCount = 0;
  let active = performance.now(),
    idle = false;
  const getLogin = () => test('login-button') || q('a[href*="accounts.spotify.com/login"]');
  const playback = () => test('control-button-playpause');
  function select(el, scroll = true) {
    if (!el || !el.isConnected || el.disabled) return;
    focus?.classList.remove('focus');
    focus = el;
    focus.classList.add('focus');
    if (el.closest('.row') && scroll) {
      const row = el.parentElement,
        a = row.getBoundingClientRect(),
        b = el.getBoundingClientRect();
      if (b.left < a.left || b.right > a.right)
        row.scrollTo({
          left: row.scrollLeft + b.left - a.left - 32,
          behavior: reduced.matches ? 'instant' : 'smooth',
        });
    }
    if (el.closest('.deck') && scroll) {
      const r = el.getBoundingClientRect(),
        s = deck.getBoundingClientRect();
      if (r.top < s.top + 30 || r.bottom > s.bottom - 28)
        deck.scrollTo({
          top: deck.scrollTop + r.top - s.top - s.height * 0.22,
          behavior: reduced.matches ? 'instant' : 'smooth',
        });
    } else if (el.closest('.menu')) el.scrollIntoView({ block: 'nearest' });
  }
  function web() {
    closeDialog();
    native = true;
    now = false;
    shell.hidden = true;
    dock.hidden = false;
    focus?.classList.remove('focus');
    focus = null;
    document.activeElement?.blur?.();
  }
  function resume() {
    closeDialog();
    native = false;
    dock.hidden = true;
    shell.hidden = false;
    signature = '';
    playerKey = '';
    sync();
  }
  function account() {
    const auth = getLogin() || test('user-widget-link') || test('user-widget-avatar');
    web();
    auth?.click();
  }
  function openDialog(cls) {
    closeDialog();
    restore = focus;
    dialog = make('div', 'overlay');
    dialog.setAttribute('role', 'dialog');
    const box = make('section', cls);
    dialog.append(box);
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) closeDialog();
    });
    ui.append(dialog);
    shell.inert = true;
    return box;
  }
  function closeDialog() {
    if (!dialog) return;
    dialog.remove();
    dialog = null;
    keyboard = null;
    shell.inert = false;
    select(restore, false);
    restore = null;
  }
  function settings() {
    if (dialog) closeDialog();
    const box = openDialog('menu');
    box.append(make('h2', '', 'Lounge for Spotify'));
    const item = (s, fn) =>
      box.append(
        button(s, () => {
          closeDialog();
          fn();
        }),
      );
    item('Return', () => {});
    item('Home', () => send('home'));
    item(native ? 'Return to Lounge' : 'Spotify web player', native ? resume : web);
    item('Toggle fullscreen', () => send('fullscreen'));
    const gpuBtn = button('Hardware acceleration · ' + (energy ? 'On' : 'Off'), () =>
      send('graphics'),
    );
    box.append(gpuBtn);
    gpuBtn.dataset.graphics = '';
    item('Open in browser', () => send('open'));
    item('Reload', () => location.reload());
    item('Exit Lounge', () => send('close'));
    select(q('button', box));
  }
  window.addEventListener('lounge-gpu', (e) => {
    const b = q('[data-graphics]', ui);
    if (e.detail?.ok) energy = e.detail.on;
    if (b)
      b.textContent = e.detail?.ok
        ? 'Acceleration ' + (energy ? 'on' : 'off') + ' · Restart to apply'
        : 'Could not save setting';
  });

  function navigate(path, link) {
    if (!path.startsWith('/') || path.startsWith('//')) return;
    now = false;
    signature = '';
    if (location.pathname === path) {
      sync();
      return;
    }
    historyCount++;
    if (link?.isConnected) link.click();
    else {
      const destination = all('a[href]').find(
        (a) => a.origin === location.origin && a.pathname === path,
      );
      if (destination) destination.click();
      else location.assign(path);
    }
  }
  function search() {
    const box = openDialog('searchBox');
    const value = make('div', 'query', 'Search Spotify');
    const keys = make('div', 'keys');
    let query = '';
    keyboard = (letter) => {
      if (letter === 'Search') {
        if (!query.trim()) return;
        closeDialog();
        const field = test('search-input') || q('input[role=combobox],input[type=search]');
        if (field instanceof HTMLInputElement) {
          field.focus({ preventScroll: true });
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(
            field,
            query,
          );
          field.dispatchEvent(new Event('input', { bubbles: true }));
          field.blur();
          setTimeout(() => {
            if (!location.pathname.includes('/search/'))
              navigate('/search/' + encodeURIComponent(query.trim()));
          }, 900);
        } else navigate('/search/' + encodeURIComponent(query.trim()));
        return;
      }
      if (letter === 'Delete') query = query.slice(0, -1);
      else if (letter === 'Clear') query = '';
      else if (query.length < 70) query += letter === 'Space' ? ' ' : letter.toLowerCase();
      value.textContent = query || 'Search Spotify';
    };
    for (const letter of [
      ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
      'Space',
      'Delete',
      'Clear',
      'Search',
    ])
      keys.append(button(letter, () => keyboard(letter), letter.length > 1 ? 'wide' : ''));
    box.append(value, keys);
    select(keys.firstElementChild);
  }
  function toWeb(target) {
    web();
    target?.click();
  }
  function mainAction() {
    const b = test('play-button', q('main')) || q('main button[aria-label^="Play "]');
    return b;
  }
  function navigation() {
    const mark = make('div', 'logo');
    mark.append(icon('mark'));
    rail.append(mark);
    const item = (title, ico, fn) => rail.append(button(title, fn, 'navButton', ico, false));
    item('Home', 'home', () => navigate('/'));
    item('Search', 'search', search);
    item('Your Library', 'library', () => {
      if (getLogin()) account();
      else navigate('/collection/tracks');
    });
    item('Now Playing', 'note', showPlayer);
    item('Settings', 'settings', settings);
  }
  function back() {
    if (dialog) return closeDialog();
    if (native) return resume();
    if (now) {
      now = false;
      signature = '';
      sync();
      return;
    }
    if (location.pathname === '/' || location.pathname.match(/^\/intl-[\w-]+\/?$/))
      return settings();
    if (historyCount && history.length > 1) {
      historyCount--;
      history.back();
    } else navigate('/');
  }
  function collect() {
    const main = q('main');
    if (!main) return [];
    const buckets = new Map(),
      seen = new Set();
    for (const a of all('a[href]', main)) {
      if (!itemType(a.href) || seen.has(a.pathname)) continue;
      const row = a.closest('[data-testid=tracklist-row],[role=row]');
      let box =
        row ||
        a.closest(
          '[data-testid=card-container],[data-encore-id=card],article,li,[role=listitem],[class*="-card-interactive"]',
        ) ||
        a.parentElement;
      for (
        let level = 0;
        !row && level < 3 && !q('img', box) && box.parentElement?.tagName === 'DIV';
        level++
      ) {
        if (all('[data-testid=card-image]', box.parentElement).length > 1) break;
        box = box.parentElement;
      }
      const image = q('img', box);
      if (!image && !row) continue;
      const key = row || box;
      if (seen.has(key)) continue;
      const title =
        txt(a) ||
        a.getAttribute('aria-label') ||
        image?.alt ||
        txt(q('[data-encore-id=cardTitle]', box));
      if (!title) continue;
      seen.add(key);
      seen.add(a.pathname);
      const section = box.closest('section,[role=region]');
      const heading =
        txt(q('h2,h3', section)) || (row ? 'Tracks' : txt(q('h1', main)) || 'Explore');
      if (!buckets.has(heading)) buckets.set(heading, []);
      const artist =
        all('a[href^="/artist/"]', box)
          .map(txt)
          .filter((n) => n !== title)
          .join(', ') || txt(q('[data-encore-id=cardSubtitle]', box));
      buckets
        .get(heading)
        .push({
          a,
          row,
          title,
          subtitle: artist && artist !== title ? artist : itemType(a.href),
          src: image?.currentSrc || image?.src || '',
        });
      if (seen.size > 240) break;
    }
    return [...buckets];
  }
  function selectCard(card) {
    if (!card.a.isConnected) {
      signature = '';
      sync();
      return;
    }
    const play =
      card.row && q('button[data-testid=play-button],button[aria-label^="Play "]', card.row);
    if (play && card.row.matches('[data-testid=tracklist-row]')) return play.click();
    navigate(card.a.pathname, card.a);
  }
  function render(buckets) {
    const previous = focus?.dataset.href;
    const content = document.createDocumentFragment();
    const title =
      txt(q('main h1')) || (location.pathname.includes('/search/') ? 'Search results' : 'Home');
    const top = make('div', 'title');
    top.append(make('h1', '', title));
    if (location.pathname !== '/') top.prepend(button('Back', back, 'circle', 'back', false));
    const b = mainAction();
    if (b && location.pathname !== '/')
      top.append(button('Play', () => mainAction()?.click(), 'play', 'play'));
    content.append(top);
    for (const [name, cards] of buckets) {
      const block = make('section', 'shelf');
      block.append(make('h2', '', name));
      const row = make('div', 'row');
      for (const card of cards) {
        const buttonEl = button(
          card.title,
          () => selectCard(card),
          'card ' + itemType(card.a.href),
        );
        buttonEl.dataset.href = card.a.pathname;
        buttonEl._link = card.a;
        const art = make('div', 'tile');
        art.append(card.src ? cover(card.src) : icon('note'));
        buttonEl.replaceChildren(
          art,
          make('strong', '', card.title),
          make('small', '', card.subtitle),
        );
        row.append(buttonEl);
      }
      block.append(row);
      content.append(block);
    }
    deck.className = 'deck';
    deck.replaceChildren(content);
    if (!focus?.isConnected && !dialog)
      select(all('.card', deck).find((b) => b.dataset.href === previous) || q('.card', deck));
  }
  function metadata() {
    const box = test('now-playing-widget') || q('footer');
    const song = q('a[href*="/track/"],a[href*="/episode/"]', box);
    const title = txt(song) || txt(test('context-item-info-title', box));
    const performer =
      txt(test('context-item-info-subtitles', box)) ||
      txt(q('a[href*="/artist/"],a[href*="/show/"]', box));
    return { title, performer, src: q('img', box)?.src || '' };
  }
  function showPlayer() {
    if (!playback() || !metadata().title) return getLogin() ? account() : web();
    now = true;
    signature = '';
    playerKey = '';
    sync();
    select(q('.primary', deck));
  }
  function transport(large) {
    const list = make('div', 'controls');
    const action = (id, label, sym, cls = '') => {
      const item = test(id);
      if (!item) return;
      const b = button(label, () => test(id)?.click(), cls, sym, false);
      b.disabled = item.disabled;
      if (
        item.getAttribute('aria-checked') === 'true' ||
        item.getAttribute('aria-pressed') === 'true'
      )
        b.classList.add('active');
      list.append(b);
    };
    if (large) action('control-button-shuffle', 'Shuffle', 'shuffle');
    action('control-button-skip-back', 'Previous', 'prev');
    action('control-button-playpause', 'Play or pause', 'play', 'primary');
    action('control-button-skip-forward', 'Next', 'next');
    if (large) action('control-button-repeat', 'Repeat', 'repeat');
    return list;
  }
  function renderPlayback() {
    const item = metadata();
    const key = JSON.stringify([item, now, !!playback()]);
    if (key !== playerKey) {
      const saved = focus?.getAttribute('aria-label');
      playerKey = key;
      bar.hidden = now || !item.title || !playback();
      bar.replaceChildren();
      if (!bar.hidden || now) {
        const about = button('Now Playing', showPlayer, 'trackInfo');
        const info = make('div', 'copy');
        info.append(make('strong', '', item.title), make('small', '', item.performer));
        about.replaceChildren(cover(item.src), info);
        const controls = transport(now);
        if (now) {
          deck.className = 'deck player';
          const card = make('div', 'largePlayer');
          const actions = make('div', 'actions');
          actions.append(
            button('Back', back, '', 'back'),
            button(
              'Up next',
              () => toWeb(test('control-button-queue') || test('queue-button')),
              '',
              'queue',
            ),
            button('Dim screen', () => deck.classList.toggle('dim'), '', 'moon'),
          );
          const lyrics = test('lyrics-button') || test('control-button-lyrics');
          if (lyrics) actions.append(button('Lyrics', () => toWeb(lyrics), '', 'note'));
          const meter = make('div', 'meter');
          meter.append(
            make('span', 'elapsed'),
            make('progress', 'progress'),
            make('span', 'duration'),
          );
          card.append(make('p', 'eyebrow', 'NOW PLAYING'), info, meter, controls, actions);
          deck.replaceChildren(cover(item.src), card);
        } else bar.append(about, controls);
      }
      if ((!focus?.isConnected || !focus?.offsetWidth) && !dialog)
        select(
          all('button', shell).find(
            (b) => b.getAttribute('aria-label') === saved && b.offsetWidth,
          ) || q('.primary,.card', deck),
        );
    }
    const control = playback();
    const active =
      control?.getAttribute('aria-label')?.toLowerCase().startsWith('pause') ||
      control?.dataset.playing === 'true';
    const b = q('.primary', shell);
    if (b && b.dataset.playing !== String(active)) {
      b.dataset.playing = String(active);
      b.replaceChildren(icon(active ? 'pause' : 'play'));
    }
    if (now && q('.meter', deck)) {
      const seek = test('playback-progressbar') || q('[data-testid=playback-progressbar] input');
      const range = q('input[type=range]', seek) || seek;
      const position = txt(test('playback-position'));
      const duration = txt(test('playback-duration'));
      q('.elapsed', deck).textContent = position;
      q('.duration', deck).textContent = duration;
      const meter = q('progress', deck);
      meter.max = Number(range?.max) || 1;
      meter.value = Number(range?.value) || 0;
      q('.meter', deck).hidden = !position || !duration;
    }
  }

  function sync() {
    if (native || document.hidden) return;
    const modal = all(
      '[role=dialog][aria-modal=true],#onetrust-banner-sdk,[data-testid=login-modal]',
    ).some((e) => e.offsetWidth && e.offsetHeight);
    if (modal) return web();
    if (lastURL !== location.href) {
      lastURL = location.href;
      signature = '';
      now = false;
      deck.scrollTop = 0;
    }
    if (dialog) return;
    const label = getLogin() ? 'Log in' : 'Account';
    if (login.textContent !== label) {
      login.lastChild.textContent = label;
      login.setAttribute('aria-label', label);
    }
    if (!now) {
      const rows = collect();
      if (!rows.length) {
        if (!pending) {
          pending = setTimeout(() => {
            pending = false;
            if (!native && !now && !dialog && !collect().length) web();
          }, 7000);
          deck.replaceChildren(make('div', 'loading', 'Opening Spotify…'));
          signature = '';
        }
      } else {
        clearTimeout(pending);
        pending = false;
        const data = JSON.stringify(
          rows.map(([s, items]) => [s, ...items.map((i) => [i.title, i.src, i.a.href])]),
        );
        if (signature !== data || !q('.card', deck)?._link?.isConnected) {
          signature = data;
          render(rows);
        }
      }
    }
    renderPlayback();
  }
  function activity() {
    active = performance.now();
    if (idle) {
      idle = false;
      send('memory:active');
    }
  }
  function input(key) {
    activity();
    if (key === 'menu') {
      if (dialog) closeDialog();
      else settings();
      return;
    }
    if (native && !dialog) {
      if (key === 'back') resume();
      return;
    }
    if (key === 'back') {
      back();
      return;
    }
    if (!dialog) {
      if (key === 'search') return search();
      if (key === 'play') return playback()?.click();
      if (key === 'now') return now ? back() : showPlayer();
      if (key === 'prev' || key === 'next')
        return test(
          key === 'prev' ? 'control-button-skip-back' : 'control-button-skip-forward',
        )?.click();
    }
    if (key === 'ok') {
      focus?.click();
      return;
    }
    if (!['up', 'down', 'left', 'right'].includes(key)) return;
    const list = all('button:not(:disabled)', dialog || shell).filter((el) => el.offsetWidth);
    let dest;
    if (focus?.classList.contains('card')) {
      const row = focus.parentElement;
      if (key === 'right') dest = focus.nextElementSibling;
      if (key === 'left') dest = focus.previousElementSibling || rail.querySelector('button');
      if (key === 'up' || key === 'down') {
        const sibling =
          key === 'up'
            ? row.parentElement.previousElementSibling
            : row.parentElement.nextElementSibling;
        if (sibling?.classList.contains('shelf'))
          dest = neighbor(focus, all('.card', sibling), key) || q('.card', sibling);
        else if (key === 'down' && !bar.hidden) dest = q('.primary', bar);
        else if (key === 'up') dest = q('.title button', deck) || login;
      }
    }
    select(dest || neighbor(focus, list, key));
  }
  function keydown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    if (e.key === 'F11') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) send('fullscreen');
      return;
    }
    if (native && !dialog && e.key !== 'F10') return;
    if (
      !dialog &&
      e.key !== 'F10' &&
      native &&
      (e.target?.isContentEditable || e.target.matches?.('input,textarea,select'))
    )
      return;
    if (
      keyboard &&
      (e.key === 'Backspace' ||
        e.key.length === 1 ||
        (e.key === 'Enter' && focus?.textContent === 'Search'))
    ) {
      e.preventDefault();
      e.stopImmediatePropagation();
      keyboard(e.key === 'Enter' ? 'Search' : e.key === 'Backspace' ? 'Delete' : e.key);
      if (keyboard) select(q('.keys button:last-child', dialog));
      return;
    }
    const k = {
      ArrowUp: 'up',
      ArrowDown: 'down',
      ArrowLeft: 'left',
      ArrowRight: 'right',
      F10: 'menu',
      Enter: 'ok',
      Escape: 'back',
      Backspace: 'back',
      ' ': 'play',
      '/': 'search',
      n: 'now',
      MediaPlayPause: 'play',
      MediaTrackPrevious: 'prev',
      MediaTrackNext: 'next',
    }[e.key];
    if (!k) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat || ['up', 'down', 'left', 'right'].includes(k)) input(k);
  }
  const held = new Map();
  function poll() {
    const pad =
      !document.hidden &&
      document.hasFocus() &&
      Array.from(navigator.getGamepads?.() || []).find((p) => p?.mapping === 'standard');
    if (!pad) {
      held.clear();
      setTimeout(poll, 260);
      return;
    }
    const [x, y] = pad.axes;
    const axis =
      Math.max(Math.abs(x), Math.abs(y)) < 0.57
        ? ''
        : Math.abs(x) > Math.abs(y)
          ? x < 0
            ? 'left'
            : 'right'
          : y < 0
            ? 'up'
            : 'down';
    const t = performance.now();
    for (const [index, key] of Object.entries({
      0: 'ok',
      1: 'back',
      2: 'now',
      3: 'search',
      4: 'prev',
      5: 'next',
      8: 'play',
      9: 'menu',
      12: 'up',
      13: 'down',
      14: 'left',
      15: 'right',
    })) {
      if (!pad.buttons[index]?.pressed && key !== axis) {
        held.delete(key);
        continue;
      }
      if ((held.get(key) || 0) > t) continue;
      held.set(key, Number(index) >= 12 ? t + (held.has(key) ? 140 : 360) : Infinity);
      input(key);
    }
    requestAnimationFrame(poll);
  }
  navigation();
  window.addEventListener('keydown', keydown, true);
  for (const event of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'visibilitychange'])
    document.addEventListener(event, activity, { passive: true, capture: true });
  ui.addEventListener('pointermove', (e) => {
    const b = e.target.closest('button');
    if (b && (e.movementX || e.movementY) && (!dialog || dialog.contains(b))) select(b, false);
  });
  ui.addEventListener('focusin', (e) => {
    if (e.target.closest('button')) select(e.target.closest('button'), false);
  });
  send('memory:active');
  resume();
  poll();
  setInterval(() => {
    if (!document.hidden) sync();
    if (
      !idle &&
      !now &&
      !native &&
      performance.now() - active > 14000 &&
      !all('audio,video').some((v) => !v.paused)
    ) {
      send('memory:idle');
      idle = true;
    }
  }, 1100);
}
if (document.readyState === 'loading')
  document.addEventListener('DOMContentLoaded', startLounge, { once: true });
else startLounge();
