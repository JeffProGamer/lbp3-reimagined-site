// LBP3 Reimagined website: live data from a Refresh server's public API (read-only, no sign-in).
// Every piece of text from the server is put on the page as text (never as HTML).
(() => {
  'use strict';

  const config = window.LBP3R_CONFIG || { servers: [], refreshSeconds: 15 };
  const main = document.getElementById('main');
  const PAGE = 24;
  const GAMES = ['LBP1', 'LBP2', 'LBP3', 'LBP Vita', 'LBP PSP', 'Website', 'Beta'];

  // ---- which server ----
  const params = new URLSearchParams(location.search);
  const chosen = params.get('server');
  if (chosen && /^https?:\/\/[^\s/]+(:\d+)?\/?$/.test(chosen)) localStorage.setItem('lbp3r-server', chosen.replace(/\/$/, ''));
  let api = null;  // e.g. http://127.0.0.1:10061/api/v3, once a server answers

  function candidates() {
    const saved = localStorage.getItem('lbp3r-server');
    return [...new Set([saved, ...(config.servers || [])].filter(Boolean))];
  }

  async function connect() {
    for (const base of candidates()) {
      try {
        const reply = await fetchJson(`${base}/api/v3/instance`, 5000);
        if (reply && reply.success) { api = `${base}/api/v3`; return reply.data; }
      } catch (e) { /* next */ }
    }
    api = null;
    return null;
  }

  async function fetchJson(url, timeout = 15000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const reply = await fetch(url, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      return await reply.json();
    } finally { clearTimeout(timer); }
  }

  class Busy extends Error {}

  async function get(path) {
    if (!api) throw new Error('offline');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let response;
    try {
      response = await fetch(api + path, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    } finally { clearTimeout(timer); }
    // Refresh limits how often one address may ask (HTTP 429): the server is there, just busy
    if (response.status === 429) throw new Busy('The server is busy; try again in a minute');
    const reply = await response.json();
    if (!reply.success) throw new Error(reply.error && reply.error.message || 'The server said no');
    return reply;
  }

  // ---- building the page safely ----
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') el.className = value;
      else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
      else el.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      el.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return el;
  }
  const show = (...nodes) => { main.replaceChildren(...nodes); main.focus({ preventScroll: true }); };
  const number = n => (n || 0).toLocaleString();
  const date = s => {
    const d = new Date(s);
    return isNaN(d) || d.getFullYear() < 2000 ? '—' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  };
  const ago = s => {
    const d = new Date(s); if (isNaN(d)) return '';
    const years = (Date.now() - d) / 3.156e10;
    return years >= 1 ? `${Math.floor(years)} year${years >= 2 ? 's' : ''} ago` : 'this year';
  };

  // LBP's own icon font (Popit): glyph, and a plain symbol for when the font isn't there
  const ICONS = {
    heart: ['1', '♥'], yay: ['2', '☺'], boo: ['3', '☹'], person: ['A', '☺'], players: ['C', '👥'],
    comment: ['7', '💬'], photo: ['S', '📷'], review: ['4', '✎'], star: ['9', '★'], earth: ['8', '🌍'],
    clock: ['s', '🕒'], search: ['\u00a2', '🔍'], play: ['(', '▶'],
  };
  const icon = (name, label) => h('span', { class: 'ico', 'data-f': ICONS[name][1], 'aria-hidden': label ? null : 'true',
                                            role: label ? 'img' : null, 'aria-label': label || null }, ICONS[name][0]);

  // A picture from the server; a calm sackperson tile when there is none or it can't be fetched
  const blank = cls => h('span', { class: `blank ${cls || ''}`, 'aria-hidden': 'true' }, icon('person'));
  function picture(hash, cls, alt) {
    const ok = typeof hash === 'string' && /^[0-9a-f]{40}$/.test(hash) && api;
    if (!ok) return blank(cls);
    const img = h('img', { class: cls, alt: alt || '', loading: 'lazy', decoding: 'async', src: `${api}/assets/${hash}/image` });
    img.addEventListener('error', () => img.replaceWith(blank(cls)), { once: true });
    return img;
  }

  const creatorName = level => (level.publisher && level.publisher.username) || level.originalPublisher || 'unknown';

  function levelCard(level) {
    return h('a', { class: 'level', href: `#/level/${level.levelId}` },
      h('div', { class: 'pic' }, picture(level.iconHash, '', '')),
      h('div', { class: 'body' },
        h('span', { class: 'title' }, level.title || `Level ${level.levelId}`),
        h('span', { class: 'by' }, 'by ', creatorName(level), ' · ', String(new Date(level.publishDate).getFullYear() || '')),
        h('span', { class: 'nums' },
          h('span', { title: 'Hearts' }, icon('heart', 'Hearts'), ' ', number(level.hearts)),
          h('span', { title: 'Players' }, icon('players', 'Players'), ' ', number(level.uniquePlays)),
          level.teamPicked ? h('span', { class: 'badge' }, icon('star'), ' Team Pick') : null)));
  }

  function personCard(user) {
    const s = user.statistics || {};
    return h('a', { class: 'person', href: `#/user/${encodeURIComponent(user.username)}` },
      picture(user.iconHash, 'avatar', ''),
      h('div', {}, h('b', {}, user.username),
        h('span', {}, icon('earth', 'Levels'), ` ${number(s.publishedLevels)} · `, icon('heart', 'Hearts'), ` ${number(s.favourites)}`), h('br'),
        h('span', {}, 'joined ', date(user.joinDate))));
  }

  function offline() {
    return h('section', { class: 'card' },
      h('h1', {}, 'The server is not reachable from here'),
      h('p', { class: 'notice bad' },
        'This site shows live data from the LBP3 Reimagined server. Right now it runs on its owner\'s PC and only ',
        'answers there, so it shows up when this page is opened on that PC (with the server started). ',
        'When the server is online for everyone, this page will show it to you too.'),
      h('p', {}, h('a', { class: 'button quiet', href: '#/about' }, 'About the project and the server')));
  }

  // ---- live header ----
  // The statistics route allows 12 requests per 5 minutes per address: asked at most every 40 s, reused between pages
  let lastStats = null;
  let lastStatsAt = 0;
  async function refreshLive(force) {
    const live = document.getElementById('live');
    const text = document.getElementById('live-text');
    if (!force && api && lastStats && Date.now() - lastStatsAt < 40000) return lastStats;
    try {
      if (!api) await connect();
      const stats = (await get('/statistics')).data;
      lastStats = stats;
      lastStatsAt = Date.now();
      live.className = 'live on';
      text.textContent = `Live · ${number(stats.currentIngamePlayersCount)} playing · ${number(stats.totalLevels)} levels`;
      return stats;
    } catch (e) {
      if (e instanceof Busy && lastStats) {
        lastStatsAt = Date.now();
        return lastStats;
      }
      if (e instanceof Busy) {
        live.className = 'live on';
        text.textContent = 'Live · busy';
        return { totalLevels: 0, totalUsers: 0, currentIngamePlayersCount: 0, currentRoomCount: 0 };
      }
      api = null;
      live.className = 'live off';
      text.textContent = 'Server offline';
      return null;
    }
  }

  // ---- pages ----
  async function home() {
    const stats = await refreshLive();
    if (!stats) return show(offline());
    const statBox = (value, label) => h('div', { class: 'stat' }, h('b', {}, number(value)), h('span', {}, label));
    show(
      h('section', { class: 'card hero' },
        h('div', {},
          h('h1', {}, 'Every level ever shared, back online'),
          h('p', {}, 'LittleBigPlanet 3 on PC, with the community\'s levels archived from the original servers before ',
            'they closed: every level, every creator, their profile pictures and planets, with the dates they were made. ',
            'The timeline goes on from February 2023.'),
          h('p', {}, h('a', { class: 'button', href: '#/levels/teamPicks' }, 'Browse Team Picks'), ' ',
            h('a', { class: 'button quiet', href: '#/about' }, 'How to play'))),
        h('div', { class: 'stats', id: 'home-stats' },
          statBox(stats.totalLevels, 'levels'),
          statBox(stats.totalUsers, 'creators and players'),
          statBox(stats.currentIngamePlayersCount, 'playing now'),
          statBox(stats.currentRoomCount, 'rooms open'))),
      section('Popular now', 'currentlyPlaying', 'Nobody is playing right now.'),
      section('Team Picks', 'teamPicks'),
      section('Most hearted of all time', 'mostHearted'),
      people('Top creators', 'mostHearted'));
  }

  function section(title, route, empty) {
    const grid = h('div', { class: 'grid' }, h('div', { class: 'loading' }, 'Loading…'));
    get(`/levels/${route}?count=8`).then(r => {
      grid.replaceChildren(...(r.data.length ? r.data.map(levelCard) : [h('p', { class: 'muted' }, empty || 'Nothing here yet.')]));
    }).catch(() => grid.replaceChildren(h('p', { class: 'muted' }, 'Could not load this list.')));
    return h('section', { class: 'card' }, h('h2', {}, title, h('a', { class: 'more', href: `#/levels/${route}` }, 'See all →')), grid);
  }

  function people(title, route) {
    const list = h('div', { class: 'people' }, h('div', { class: 'loading' }, 'Loading…'));
    get(`/users/${route}?count=8`).then(r => list.replaceChildren(...r.data.map(personCard)))
      .catch(() => list.replaceChildren(h('p', { class: 'muted' }, 'Could not load this list.')));
    return h('section', { class: 'card' }, h('h2', {}, title, h('a', { class: 'more', href: `#/creators/${route}` }, 'See all →')), list);
  }

  const LEVEL_LISTS = [
    ['newest', 'Newest'], ['teamPicks', 'Team Picks'], ['mostHearted', 'Most hearted'],
    ['mostUniquelyPlayed', 'Most played'], ['highestRated', 'Highest rated'], ['currentlyPlaying', 'Playing now'],
    ['random', 'Lucky dip'],
  ];

  async function levelList(route, page, query) {
    await refreshLive();
    if (!api) return show(offline());
    const tabs = h('div', { class: 'tabs' }, LEVEL_LISTS.map(([r, name]) =>
      h('a', { href: `#/levels/${r}`, class: r === route ? 'on' : '' }, name)));
    const grid = h('div', { class: 'grid' }, h('div', { class: 'loading' }, 'Loading…'));
    const title = query ? `Levels matching “${query}”` : (LEVEL_LISTS.find(l => l[0] === route) || [0, 'Levels'])[1];
    const pager = h('div', { class: 'pager' });
    show(h('section', { class: 'card' }, h('h1', {}, title), query ? null : tabs, grid, pager));
    try {
      const path = query ? `/levels/search?query=${encodeURIComponent(query)}` : `/levels/${encodeURIComponent(route)}?`;
      const r = await get(`${path}${query ? '&' : ''}skip=${page * PAGE}&count=${PAGE}`);
      grid.replaceChildren(...(r.data.length ? r.data.map(levelCard) : [h('p', { class: 'muted' }, 'No levels here.')]));
      pagerLinks(pager, page, r.listInfo, p => query ? `#/search/${encodeURIComponent(query)}/${p}` : `#/levels/${route}/${p}`);
    } catch (e) { grid.replaceChildren(h('p', { class: 'notice bad' }, 'Could not load the levels: ', e.message)); }
  }

  function pagerLinks(pager, page, info, link) {
    const more = info && info.totalItems > (page + 1) * PAGE;
    pager.replaceChildren(
      page > 0 ? h('a', { class: 'button quiet', href: link(page - 1) }, '← Previous') : '',
      h('span', { class: 'muted' }, `Page ${page + 1}`, info && info.totalItems ? ` · ${number(info.totalItems)}${info.totalItems >= 10000 ? '+' : ''} levels` : ''),
      more ? h('a', { class: 'button quiet', href: link(page + 1) }, 'Next →') : '');
  }

  async function creatorList(route, page) {
    await refreshLive();
    if (!api) return show(offline());
    const tabs = h('div', { class: 'tabs' },
      h('a', { href: '#/creators/mostHearted', class: route === 'mostHearted' ? 'on' : '' }, 'Most hearted'),
      h('a', { href: '#/creators/newest', class: route === 'newest' ? 'on' : '' }, 'Newest'));
    const list = h('div', { class: 'people' }, h('div', { class: 'loading' }, 'Loading…'));
    const pager = h('div', { class: 'pager' });
    show(h('section', { class: 'card' }, h('h1', {}, 'Creators'), tabs, list, pager));
    try {
      const r = await get(`/users/${encodeURIComponent(route)}?skip=${page * PAGE}&count=${PAGE}`);
      list.replaceChildren(...r.data.map(personCard));
      pagerLinks(pager, page, r.listInfo, p => `#/creators/${route}/${p}`);
    } catch (e) { list.replaceChildren(h('p', { class: 'notice bad' }, 'Could not load creators: ', e.message)); }
  }

  async function levelPage(id) {
    await refreshLive();
    if (!api) return show(offline());
    show(h('div', { class: 'loading' }, 'Loading…'));
    let level;
    try { level = (await get(`/levels/id/${encodeURIComponent(id)}`)).data; }
    catch (e) { return show(h('section', { class: 'card' }, h('h1', {}, 'Level not found'), h('p', {}, e.message))); }
    const fact = (value, label, ico) => h('div', { class: 'stat' }, h('b', {}, icon(ico), ' ', value), h('span', {}, label));
    const who = level.publisher;
    show(h('section', { class: 'card detail' },
      h('div', { class: 'pic' }, picture(level.iconHash, '', `${level.title} icon`)),
      h('div', {},
        h('h1', {}, level.title || `Level ${level.levelId}`, ' ',
          h('span', { class: 'badge game' }, GAMES[level.gameVersion] || 'LBP'), ' ',
          level.teamPicked ? h('span', { class: 'badge' }, icon('star'), ' Team Pick') : null),
        h('div', { class: 'creator-line' },
          who ? picture(who.iconHash, 'mini', '') : null,
          h('span', {}, 'by ', who ? h('a', { href: `#/user/${encodeURIComponent(who.username)}` }, who.username)
                                   : h('b', {}, level.originalPublisher || 'unknown'))),
        h('p', { class: 'desc' }, level.description || h('span', { class: 'muted' }, 'No description.')),
        h('div', { class: 'facts' },
          fact(number(level.hearts), 'hearts', 'heart'), fact(number(level.uniquePlays), 'players', 'players'),
          fact(number(level.yayRatings), 'yays', 'yay'), fact(number(level.booRatings), 'boos', 'boo'),
          fact(number(level.reviews), 'reviews', 'review'), fact(number(level.levelComments), 'comments', 'comment'),
          fact(number(level.photosTaken), 'photos', 'photo')),
        h('dl', { class: 'meta' },
          h('dt', {}, 'Published'), h('dd', {}, date(level.publishDate), ' (', ago(level.publishDate), ')'),
          h('dt', {}, 'Last updated'), h('dd', {}, date(level.updateDate)),
          level.dateTeamPicked ? [h('dt', {}, 'Team picked'), h('dd', {}, date(level.dateTeamPicked))] : null,
          h('dt', {}, 'Players'), h('dd', {}, level.minPlayers === level.maxPlayers ? level.maxPlayers : `${level.minPlayers}–${level.maxPlayers}`),
          h('dt', {}, 'Level ID'), h('dd', {}, String(level.levelId))),
        h('p', { class: 'muted' }, 'Reviews, comments and photos were not saved by the archive; their counts are what it kept.'))));
  }

  async function userPage(name, page) {
    await refreshLive();
    if (!api) return show(offline());
    show(h('div', { class: 'loading' }, 'Loading…'));
    let user;
    try { user = (await get(`/users/name/${encodeURIComponent(name)}`)).data; }
    catch (e) { return show(h('section', { class: 'card' }, h('h1', {}, 'No one by that name'), h('p', {}, e.message))); }
    const s = user.statistics || {};
    const grid = h('div', { class: 'grid' }, h('div', { class: 'loading' }, 'Loading…'));
    const pager = h('div', { class: 'pager' });
    show(
      h('section', { class: 'card detail' },
        h('div', {}, picture(user.iconHash, 'avatar big', `${user.username}'s profile picture`)),
        h('div', {},
          h('h1', {}, user.username),
          h('p', { class: 'desc' }, user.description || ''),
          h('div', { class: 'facts' },
            h('div', { class: 'stat' }, h('b', {}, icon('earth'), ' ', number(s.publishedLevels)), h('span', {}, 'levels')),
            h('div', { class: 'stat' }, h('b', {}, icon('heart'), ' ', number(s.favourites)), h('span', {}, 'hearts')),
            h('div', { class: 'stat' }, h('b', {}, icon('photo'), ' ', number(s.photosTaken)), h('span', {}, 'photos'))),
          h('dl', { class: 'meta' },
            h('dt', {}, 'Joined'), h('dd', {}, date(user.joinDate), ' (', ago(user.joinDate), ')'),
            h('dt', {}, 'Last seen'), h('dd', {}, date(user.lastLoginDate))))),
      h('section', { class: 'card' }, h('h2', {}, `${user.username}'s levels`), grid, pager));
    try {
      const r = await get(`/levels/byUser?u=${encodeURIComponent(user.username)}&skip=${page * PAGE}&count=${PAGE}`);
      grid.replaceChildren(...(r.data.length ? r.data.map(levelCard) : [h('p', { class: 'muted' }, 'No levels.')]));
      pagerLinks(pager, page, r.listInfo, p => `#/user/${encodeURIComponent(user.username)}/${p}`);
    } catch (e) { grid.replaceChildren(h('p', { class: 'notice bad' }, 'Could not load the levels: ', e.message)); }
  }

  async function about() {
    const instance = await connect();
    const input = h('input', { class: 'wide', type: 'url', placeholder: 'http://127.0.0.1:10061', value: localStorage.getItem('lbp3r-server') || '' });
    show(
      h('section', { class: 'card' },
        h('h1', {}, 'About LBP3 Reimagined'),
        h('p', {}, 'LBP3 Reimagined is an overhaul of LittleBigPlanet 3 (PS4, v1.28) running natively on PC through LBPPC, ',
          'with its own server: Refresh, filled with the community archive of LittleBigPlanet\'s online levels (about 10.45 million ',
          'levels by 2.1 million creators, as saved in February 2023). Level files come from the archive the first time someone plays them.'),
        h('p', {}, 'Creators keep their names, profile pictures, planets and dates. Signing in with a creator\'s name uses that account.'),
        h('h2', {}, 'Play'),
        h('p', {}, 'Get LBPPC and the server scripts from GitHub: ',
          h('a', { href: 'https://github.com/JeffProGamer/LBPPC' }, 'LBPPC'), ', ',
          h('a', { href: 'https://github.com/JeffProGamer/LBPPC-private-server' }, 'LBPPC-private-server'), ', ',
          h('a', { href: 'https://github.com/JeffProGamer/Refresh/tree/lbp3-reimagined' }, 'Refresh (our build)'), '.')),
      h('section', { class: 'card' },
        h('h2', {}, 'Server'),
        instance
          ? h('p', { class: 'notice' }, 'Connected to ', h('b', {}, instance.instanceName), ' (', instance.softwareName, ' ',
              String(instance.softwareVersion).split('+')[0], ') at ', h('code', {}, api.replace(/\/api\/v3$/, '')), '.')
          : h('p', { class: 'notice bad' }, 'No server answers from this browser.'),
        h('p', {}, 'Read data from another server (its address, e.g. http://127.0.0.1:10061):'),
        h('form', { onsubmit: e => {
            e.preventDefault();
            const value = input.value.trim().replace(/\/$/, '');
            if (value && !/^https?:\/\/[^\s/]+(:\d+)?$/.test(value)) { input.setCustomValidity('An address like http://127.0.0.1:10061'); input.reportValidity(); return; }
            if (value) localStorage.setItem('lbp3r-server', value); else localStorage.removeItem('lbp3r-server');
            api = null; about(); refreshLive(true);
          } }, input, ' ', h('button', { class: 'button', type: 'submit' }, 'Use'))));
  }

  // ---- routing ----
  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    const page = n => Math.max(0, parseInt(n, 10) || 0);
    document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href').split('/')[1] === (parts[0] || '')));
    switch (parts[0]) {
      case 'levels': return levelList(parts[1] || 'newest', page(parts[2]));
      case 'search': return levelList('search', page(parts[2]), parts[1] || '');
      case 'level': return levelPage(parts[1]);
      case 'creators': return creatorList(parts[1] === 'newest' ? 'newest' : 'mostHearted', page(parts[2]));
      case 'user': return userPage(parts[1] || '', page(parts[2]));
      case 'about': return about();
      default: return home();
    }
  }

  document.getElementById('search').addEventListener('submit', e => {
    e.preventDefault();
    const q = document.getElementById('search-box').value.trim();
    if (q) location.hash = `#/search/${encodeURIComponent(q)}`;
  });
  document.fonts.load('1em "LBP Icons"', '1').then(found => {
    if (!found.length || !document.fonts.check('1em "LBP Icons"', '1')) document.body.classList.add('no-popit');
  }).catch(() => document.body.classList.add('no-popit'));
  window.addEventListener('hashchange', route);
  route();
  setInterval(() => refreshLive(true), Math.max(40, config.refreshSeconds || 60) * 1000);
})();
