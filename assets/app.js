// LBP3 Reimagined website: live data from a Refresh server's public API (read-only, no sign-in).
// Every piece of text from the server is put on the page as text (never as HTML).
(() => {
  'use strict';

  const config = window.LBP3R_CONFIG || { servers: [], refreshSeconds: 60 };
  const main = document.getElementById('main');
  const PAGE = 24;
  const GAMES = ['LBP1', 'LBP2', 'LBP3', 'LBP Vita', 'LBP PSP', 'Website', 'Beta'];
  const GAME_FILTERS = [['', 'All levels'], ['lbp1', 'LBP1'], ['lbp2', 'LBP2'], ['lbp3', 'LBP3']];
  const ARCHIVED = new Date('2023-02-16T00:00:00Z');

  // ---- which server ----
  const params = new URLSearchParams(location.search);
  const chosen = params.get('server');
  if (chosen && /^https?:\/\/[^\s/]+(:\d+)?\/?$/.test(chosen)) localStorage.setItem('lbp3r-server', chosen.replace(/\/$/, ''));
  let api = null;  // e.g. http://127.0.0.1:10061/api/v3, once a server answers

  const candidates = () => [...new Set([localStorage.getItem('lbp3r-server'), ...(config.servers || [])].filter(Boolean))];

  async function fetchWithin(url, ms) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try { return await fetch(url, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); }
    finally { clearTimeout(timer); }
  }

  async function connect() {
    for (const base of candidates()) {
      try {
        const response = await fetchWithin(`${base}/api/v3/instance`, 5000);
        if (response.status === 429) { api = `${base}/api/v3`; return { instanceName: 'LBP3 Reimagined', busy: true }; }
        const reply = await response.json();
        if (reply && reply.success) { api = `${base}/api/v3`; return reply.data; }
      } catch (e) { /* next */ }
    }
    api = null;
    return null;
  }

  // connect (a fast /instance check) without waiting on the slow totals count that the live header needs
  async function ensureOnline() { if (!api) await connect(); return !!api; }

  class Busy extends Error {}
  async function get(path) {
    if (!api) throw new Error('offline');
    const response = await fetchWithin(api + path, 20000);
    // Refresh limits how often one address may ask (HTTP 429): the server is there, just busy
    if (response.status === 429) throw new Busy('The server is busy; try again in a minute.');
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
    for (const child of children.flat(Infinity)) {
      if (child === null || child === undefined || child === false || child === '') continue;
      el.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return el;
  }
  // LBP's own fonts, when they are installed on this PC (never sent from this site: they aren't ours to publish).
  // Found by measuring: a font that is installed draws the sample at a different width than the fallback.
  // The browser is asked to load each font straight from this PC by its exact names (full name, PostScript name):
  // it either finds it or says no. Registered as LBPHeading, LBPLabel and LBPIcons, which the stylesheet uses.
  const LBP = { heading: false, label: false, icons: false };
  const LOCAL = {
    heading: ['LBPHeading', ['EigerdalsHeavy', 'Eigerdals Heavy', 'Eigerdals-Heavy', 'Eigerdals']],
    label: ['LBPLabel', ['AracneCondensedRegular', 'Aracne Condensed Regular Condensed Regular', 'Aracne Condensed Regular', 'Aracne Condensed']],
    icons: ['LBPIcons', ['Popit-Regular', 'Popit Regular Regular', 'Popit Regular', 'Popit']],
  };
  const fontsReady = Promise.all(Object.entries(LOCAL).map(async ([key, [family, names]]) => {
    for (const name of names) {
      try {
        const face = new FontFace(family, `local("${name}")`);
        await face.load();
        document.fonts.add(face);
        LBP[key] = true;
        document.documentElement.classList.add(`lbp-${key}`);
        return;
      } catch (e) { /* not this name */ }
    }
  }));
  // Popit's glyph for each icon (the game's own icon font)
  const POPIT = { heart: '1', yay: '2', boo: '3', person: 'A', players: 'C', comment: '7', photo: 'S', review: '4',
                  star: '9', earth: '8', clock: 's', search: '\u00a2', play: '(', level: '8', calendar: 's', trophy: '9' };

  const SVG = 'http://www.w3.org/2000/svg';
  function icon(name, label) {
    // our own SVG icon set, consistent at every size (the Popit font's glyphs are uneven, so we don't use it here)
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', `ico ${name}`);
    if (label) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label); }
    else svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(SVG, 'use');
    use.setAttribute('href', `assets/icons.svg#${name}`);
    svg.append(use);
    return svg;
  }
  const show = (...nodes) => { main.replaceChildren(...nodes); main.focus({ preventScroll: true }); window.scrollTo(0, 0); };
  const number = n => n === null || n === undefined ? '—' : Number(n).toLocaleString();
  const short = n => n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : number(n);
  const valid = s => { const d = new Date(s); return !isNaN(d) && d.getFullYear() > 2000 ? d : null; };
  const date = s => { const d = valid(s); return d ? d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '—'; };
  const year = s => { const d = valid(s); return d ? d.getFullYear() : ''; };
  function between(a, b) {
    const d1 = valid(a), d2 = valid(b) || new Date();
    if (!d1) return '';
    const years = (d2 - d1) / 3.156e10;
    if (years >= 1) return `${Math.floor(years)} year${years >= 2 ? 's' : ''}`;
    const months = Math.floor(years * 12);
    return months >= 1 ? `${months} month${months > 1 ? 's' : ''}` : 'days';
  }
  const ago = s => { const t = between(s); return t ? `${t} ago` : ''; };

  // A picture from the server; a calm person tile when there is none or it can't be fetched
  const blank = cls => h('span', { class: `blank ${cls || ''}`, 'aria-hidden': 'true' }, icon('person'));
  function picture(hash, cls, alt) {
    if (!api || typeof hash !== 'string') return blank(cls);
    let src = null;
    if (/^[0-9a-f]{40}$/.test(hash)) src = `${api}/assets/${hash}/image`;               // an uploaded photo
    else if (/^g\d+$/.test(hash)) src = `${origin()}/reimagined/avatar/${hash.slice(1)}`;  // a built-in avatar
    if (!src) return blank(cls);
    const img = h('img', { class: cls, alt: alt || '', loading: 'lazy', decoding: 'async', src });
    img.addEventListener('error', () => img.replaceWith(blank(cls)), { once: true });
    return img;
  }
  const origin = () => (api || '').replace(/\/api\/v3$/, '');

  // --- your account: sign in with the same LBPPC name + password you made in the launcher ---
  const AUTH_KEY = 'lbp3r-auth';
  const authGet = () => { try { return JSON.parse(localStorage.getItem(AUTH_KEY)) || null; } catch (e) { return null; } };
  const authSet = a => { if (a) localStorage.setItem(AUTH_KEY, JSON.stringify(a)); else localStorage.removeItem(AUTH_KEY); updateAccountLink(); };
  function updateAccountLink() { const el = document.getElementById('account-link'); if (el) { const a = authGet(); el.textContent = a ? a.username : 'Sign in'; } }
  async function sha512(text) {
    const buf = await crypto.subtle.digest('SHA-512', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  async function apiSend(path, body, method, token) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = token;
    const r = await fetch(api + path, { method, headers, body: JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (r.status === 401) { authSet(null); throw new Error('Your session expired. Please sign in again.'); }
    try { return await r.json(); } catch (e) { return { success: false, error: { message: `Server error (${r.status})` } }; }
  }
  async function signIn(name, password) {
    const email = name.trim().toLowerCase() + '@lbppc.invalid';
    const reply = await apiSend('/login', { emailAddress: email, passwordSha512: await sha512(password) }, 'POST');
    if (!reply.success) throw new Error((reply.error && reply.error.message) || 'That name and password didn\u2019t match an account.');
    authSet({ username: name.trim(), token: reply.data.tokenData });
    return true;
  }
  async function me() {
    const a = authGet(); if (!a) return null;
    try {
      const r = await fetch(api + '/users/me', { headers: { Authorization: a.token }, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (r.status === 401) { authSet(null); return null; }
      const j = await r.json(); return j.success ? j.data : null;
    } catch (e) { return null; }
  }

  // --- custom profile picture: checked for safe-for-everyone content IN THIS BROWSER before it ever uploads ---
  // The image is classified by NSFWJS (TensorFlow.js), both bundled and served from this site — nothing is sent
  // to any third party, and nothing uploads unless it passes. The server runs its own check behind this one.
  let _nsfwModel = null, _nsfwLoading = null;
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('could not load ' + src));
      document.head.appendChild(s);
    });
  }
  async function nsfwModel() {
    if (_nsfwModel) return _nsfwModel;
    if (!_nsfwLoading) _nsfwLoading = (async () => {
      // Order matters (per NSFWJS docs): TensorFlow.js, then the model and its weight shard (each registers a
      // global the library reads), then NSFWJS itself, then load(). Everything is served from this site.
      if (!window.tf) await loadScript('assets/vendor/tf.min.js?v=13');
      if (!window.model) await loadScript('assets/vendor/mobilenet_v2/model.min.js?v=13');
      if (!window.group1_shard1of1) await loadScript('assets/vendor/mobilenet_v2/group1-shard1of1.min.js?v=13');
      if (!window.nsfwjs) await loadScript('assets/vendor/nsfwjs.min.js?v=13');
      _nsfwModel = await window.nsfwjs.load();   // MobileNetV2, from the globals the two model scripts set above
      return _nsfwModel;
    })().catch(err => { _nsfwLoading = null; throw err; });  // let a later attempt retry from scratch
    return _nsfwLoading;
  }
  // The call: block anything that reads as pornographic/hentai at all, or clearly suggestive.
  function passesSafeCheck(predictions) {
    const p = {};
    (predictions || []).forEach(x => { p[x.className] = x.probability; });
    const porn = p.Porn || 0, hentai = p.Hentai || 0, sexy = p.Sexy || 0;
    if (porn >= 0.30 || hentai >= 0.30) return false;
    if (porn + hentai >= 0.45) return false;
    if (sexy >= 0.60) return false;
    return true;
  }
  // Decode -> scale to <=512px on a canvas (also strips EXIF/metadata) -> moderate -> upload a clean PNG.
  async function moderateAndUploadAvatar(file, status) {
    if (!/^image\/(png|jpe?g)$/i.test(file.type)) { status('Please choose a PNG or JPEG image.', 'bad'); return null; }
    if (file.size > 2 * 1024 * 1024) { status('That image is over 2\u202fMB. Please choose a smaller one.', 'bad'); return null; }

    status('Reading the image\u2026');
    const url = URL.createObjectURL(file);
    let img;
    try {
      img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error('unreadable'));
        i.src = url;
      });
    } catch (e) { URL.revokeObjectURL(url); status('That file isn\u2019t a readable image.', 'bad'); return null; }

    const maxDim = 512;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const cw = Math.max(1, Math.round(img.naturalWidth * scale));
    const ch = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = h('canvas'); canvas.width = cw; canvas.height = ch;
    canvas.getContext('2d').drawImage(img, 0, 0, cw, ch);
    URL.revokeObjectURL(url);

    let model;
    try { status('Loading the safety check\u2026 (first time only)'); model = await nsfwModel(); }
    catch (e) { status('Couldn\u2019t load the safety checker, so nothing was uploaded. Please try again.', 'bad'); return null; }

    status('Checking the image is safe for everyone\u2026');
    let predictions;
    try { predictions = await model.classify(canvas); }
    catch (e) { status('The safety check failed, so nothing was uploaded. Please try again.', 'bad'); return null; }
    if (!passesSafeCheck(predictions)) {
      status('That image didn\u2019t pass the safe\u2011for\u2011everyone check, so it wasn\u2019t uploaded. Please pick another.', 'bad');
      return null;
    }

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) { status('Couldn\u2019t prepare the image. Please try another.', 'bad'); return null; }

    status('Uploading\u2026');
    const auth = authGet();
    if (!auth) { status('Please sign in again.', 'bad'); return null; }
    let r;
    try {
      r = await fetch(api + '/users/me/avatar', { method: 'POST', headers: { Authorization: auth.token },
        body: blob, credentials: 'omit', referrerPolicy: 'no-referrer' });
    } catch (e) { status('Couldn\u2019t reach the server. Please try again.', 'bad'); return null; }
    if (r.status === 401) { authSet(null); status('Your session expired \u2014 please sign in again.', 'bad'); return null; }
    let j = null; try { j = await r.json(); } catch (e) { /* no body */ }
    if (r.ok && j && j.success) { status('Saved \u2713', 'good'); return j.data; }
    if (r.status === 422) { status('The server flagged that image as unsafe, so it wasn\u2019t saved.', 'bad'); return null; }
    status('Couldn\u2019t save: ' + ((j && j.error && j.error.message) || ('server error ' + r.status)), 'bad');
    return null;
  }

  const creatorName = level => (level.publisher && level.publisher.username) || level.originalPublisher || 'unknown';

  // --- personal queue (saved in this browser, no account needed) — lbp.me's Queue, reimagined ---
  const QKEY = 'lbp3r-queue';
  const queueGet = () => { try { return JSON.parse(localStorage.getItem(QKEY)) || []; } catch (e) { return []; } };
  const queueHas = id => queueGet().some(l => l.levelId === id);
  const queueSave = q => { localStorage.setItem(QKEY, JSON.stringify(q.slice(0, 500))); updateQueueCount(); };
  const queueToggle = lvl => { const q = queueGet(); const i = q.findIndex(l => l.levelId === lvl.levelId); if (i >= 0) q.splice(i, 1); else q.unshift(lvl); queueSave(q); return i < 0; };
  const queueRemove = id => queueSave(queueGet().filter(l => l.levelId !== id));
  function updateQueueCount() { const el = document.getElementById('queue-count'); if (el) { const n = queueGet().length; el.textContent = n ? ` ${n}` : ''; el.className = n ? 'qcount' : ''; } }
  const levelSnapshot = l => ({ levelId: l.levelId, title: l.title, iconHash: l.iconHash,
    publisher: l.publisher ? { username: l.publisher.username, iconHash: l.publisher.iconHash } : null,
    originalPublisher: l.originalPublisher, publishDate: l.publishDate, gameVersion: l.gameVersion,
    hearts: l.hearts, uniquePlays: l.uniquePlays, yayRatings: l.yayRatings, teamPicked: l.teamPicked });
  function queueButton(level) {
    const snap = levelSnapshot(level);
    const b = h('button', { class: 'button qtoggle' });
    const paint = () => { const on = queueHas(level.levelId); b.classList.toggle('on', on); b.replaceChildren(icon(on ? 'star' : 'play'), on ? 'In your queue' : 'Add to queue'); };
    b.addEventListener('click', () => { queueToggle(snap); paint(); });
    paint(); return b;
  }

  function levelCard(level) {
    return h('a', { class: 'level', href: `#/level/${level.levelId}` },
      h('div', { class: 'pic' }, picture(level.iconHash, '', ''),
        level.teamPicked ? h('span', { class: 'badge tag' }, icon('star'), 'Reimagined Pick') : null),
      h('div', { class: 'body' },
        h('span', { class: 'title' }, level.title || `Level ${level.levelId}`),
        h('span', { class: 'by' }, icon('person'), creatorName(level), ' · ', year(level.publishDate), ' · ', GAMES[level.gameVersion] || ''),
        h('span', { class: 'nums' },
          h('span', { title: 'Hearts' }, icon('heart', 'Hearts'), short(level.hearts)),
          h('span', { title: 'Players' }, icon('players', 'Players'), short(level.uniquePlays)),
          h('span', { title: 'Yays' }, icon('yay', 'Yays'), short(level.yayRatings)))));
  }

  function personCard(user) {
    const s = user.statistics || {};
    return h('a', { class: 'person', href: `#/user/${encodeURIComponent(user.username)}` },
      picture(user.iconHash, 'avatar', ''),
      h('div', {}, h('b', {}, user.username),
        h('span', {}, icon('level', 'Levels'), number(s.publishedLevels), ' ', icon('heart', 'Hearts'), short(s.favourites)), h('br'),
        h('span', {}, icon('calendar'), 'since ', year(user.joinDate))));
  }

  const loading = () => h('div', { class: 'loading' }, 'Loading…');
  const problem = e => h('p', { class: 'notice bad' }, e instanceof Busy ? e.message : `Could not load this: ${e.message}`);

  function offline() {
    return h('section', { class: 'card' },
      h('h1', {}, 'The server is not reachable from here'),
      h('p', { class: 'notice bad' },
        'This site shows live data from the LBP3 Reimagined server. Right now it runs on its owner\'s PC and only ',
        'answers there, so it shows up when this page is opened on that PC (with the server started). ',
        'When the server is online for everyone, this page will show it to you too.'),
      h('p', {}, h('a', { class: 'button quiet', href: '#/about' }, 'About the project and the server')));
  }

  // ---- live header (the statistics route allows 12 requests per 5 minutes: asked at most every 40 s) ----
  let lastStats = null, lastStatsAt = 0;
  async function refreshLive(force) {
    const live = document.getElementById('live'), text = document.getElementById('live-text');
    if (!force && api && lastStats && Date.now() - lastStatsAt < 40000) return lastStats;
    try {
      if (!api) await connect();
      const stats = (await get('/statistics')).data;
      lastStats = stats; lastStatsAt = Date.now();
      live.className = 'live on';
      text.textContent = `Live · ${number(stats.currentIngamePlayersCount)} playing · ${short(stats.totalLevels)} levels`;
      return stats;
    } catch (e) {
      if (e instanceof Busy) {
        live.className = 'live on'; lastStatsAt = Date.now();
        if (!lastStats) text.textContent = 'Live';
        return lastStats || { totalLevels: null, totalUsers: null, currentIngamePlayersCount: null, currentRoomCount: null };
      }
      api = null;
      live.className = 'live off'; text.textContent = 'Server offline';
      return null;
    }
  }

  // ---- home ----
  async function home() {
    if (!(await ensureOnline())) return show(offline());
    const statBox = (key, label, ico) => h('div', { class: 'stat' }, h('b', {}, icon(ico), h('span', { 'data-stat': key }, '…')), h('span', {}, label));
    const since = new Date().getFullYear() - 2008;
    show(
      featuredBanner(),
      h('section', { class: 'card hero' },
        h('div', {},
          h('h1', {}, 'Every level ever shared, ', h('span', { class: 'hand' }, 'back online')),
          h('p', {}, 'LittleBigPlanet 3 on PC, with the community\'s levels archived from the original servers before they closed: ',
            'every level, every creator, their profile pictures and planets, with the dates they were made, from 2008 to February 2023. ',
            `${since} years of creations, and the timeline goes on from here.`),
          h('p', {}, h('a', { class: 'button', href: '#/levels/teamPicks' }, icon('star'), 'Reimagined Picks'), ' ',
            h('a', { class: 'button quiet', href: '#/levels/mostHearted' }, icon('heart'), 'All-time favourites'), ' ',
            h('a', { class: 'button quiet', href: '#/about' }, 'How to play'))),
        h('div', { class: 'stats' },
          statBox('totalLevels', 'levels', 'level'),
          statBox('totalUsers', 'creators & players', 'players'),
          statBox('currentIngamePlayersCount', 'playing now', 'play'),
          statBox('currentRoomCount', 'rooms open', 'earth'))),
      section('Playing now', 'currentlyPlaying', 'Nobody is playing right now.', 'play'),
      section('Reimagined Picks', 'teamPicks', null, 'star'),
      section('All-time most hearted', 'mostHearted', null, 'heart'),
      section('Highest rated', 'highestRated', null, 'yay'),
      people('Top creators', 'mostHearted', 'trophy'),
      section('Lucky dip', 'random', null, 'level'));
    // fill the live numbers when they arrive (the totals can take a moment to count)
    refreshLive().then(stats => {
      if (!stats) return;
      document.querySelectorAll('[data-stat]').forEach(el => { el.textContent = number(stats[el.getAttribute('data-stat')]); });
    });
  }

  function featuredBanner() {
    const card = h('section', { class: 'card feature-card', hidden: true });
    (async () => {
      // feature a level with a real preview image: a Reimagined Pick if one has an image, else an all-time favourite
      const pickImage = async (route) => {
        const levels = ((await get(`/levels/${route}?count=4`)).data || []);
        const thumbs = await Promise.all(levels.map(l => levelThumb(l.levelId)));
        for (let i = 0; i < levels.length; i++) if (thumbs[i]) return { level: levels[i], hash: thumbs[i] };
        return null;
      };
      try {
        let found = await pickImage('teamPicks'), tag = 'Reimagined Pick', ico = 'star';
        if (!found) { found = await pickImage('mostHearted'); tag = 'Community favourite'; ico = 'heart'; }
        if (!found) return;
        const lvl = found.level;
        card.replaceChildren(h('a', { class: 'feature', href: `#/level/${lvl.levelId}` },
          picture(found.hash, 'feature-img', ''),
          h('div', { class: 'feature-shade' }),
          h('div', { class: 'feature-tag badge' }, icon(ico), tag),
          h('div', { class: 'feature-text' },
            h('b', {}, lvl.title || `Level ${lvl.levelId}`),
            h('span', {}, icon('person'), 'by ', creatorName(lvl), ' · ',
              icon('heart'), ' ', short(lvl.hearts), '  ', icon('players'), ' ', short(lvl.uniquePlays)))));
        card.hidden = false;
      } catch (e) { /* no feature if it can't load */ }
    })();
    return card;
  }

  function section(title, route, empty, ico) {
    const grid = h('div', { class: 'grid' }, loading());
    get(`/levels/${route}?count=8`).then(r => {
      grid.replaceChildren(...(r.data.length ? r.data.map(levelCard) : [h('p', { class: 'muted' }, empty || 'Nothing here yet.')]));
    }).catch(e => grid.replaceChildren(problem(e)));
    return h('section', { class: 'card' }, h('h2', {}, icon(ico), title, h('a', { class: 'more', href: `#/levels/${route}` }, 'See all →')), grid);
  }

  function people(title, route, ico) {
    const list = h('div', { class: 'people' }, loading());
    get(`/users/${route}?count=8`).then(r => list.replaceChildren(...r.data.map(personCard))).catch(e => list.replaceChildren(problem(e)));
    return h('section', { class: 'card' }, h('h2', {}, icon(ico), title, h('a', { class: 'more', href: `#/creators/${route}` }, 'See all →')), list);
  }

  // ---- level lists ----
  const LEVEL_LISTS = [
    ['newest', 'Newest', 'calendar'], ['teamPicks', 'Reimagined Picks', 'star'], ['mostHearted', 'Most hearted', 'heart'],
    ['mostUniquelyPlayed', 'Most played', 'players'], ['highestRated', 'Highest rated', 'yay'],
    ['currentlyPlaying', 'Playing now', 'play'], ['random', 'Lucky dip', 'level'],
  ];

  function pagerLinks(pager, page, info, link, noun) {
    const total = info && info.totalItems;
    const more = total > (page + 1) * PAGE;
    pager.replaceChildren(
      page > 0 ? h('a', { class: 'button quiet', href: link(page - 1) }, '← Previous') : null,
      h('span', { class: 'muted' }, `Page ${number(page + 1)}`, total ? ` · ${number(total)}${total >= 10000 ? '+' : ''} ${noun}` : ''),
      more ? h('a', { class: 'button quiet', href: link(page + 1) }, 'Next →') : null);
  }

  async function levelList(route, page, query, game) {
    if (!(await ensureOnline())) return show(offline());
    refreshLive();
    const known = LEVEL_LISTS.find(l => l[0] === route);
    const base = query ? `#/search/${encodeURIComponent(query)}` : `#/levels/${route}`;
    const link = (p, g = game) => `${base}/${p}${g ? `/${g}` : ''}`;
    const tabs = h('div', { class: 'tabs' }, LEVEL_LISTS.map(([r, name, ico]) =>
      h('a', { href: `#/levels/${r}${game ? `/0/${game}` : ''}`, class: r === route ? 'on' : '' }, icon(ico), name)));
    const chips = h('div', { class: 'chips' }, h('span', { class: 'chips-label' }, 'Levels from:'),
      GAME_FILTERS.map(([g, name]) => h('a', { href: link(0, g), class: g === (game || '') ? 'on' : '' }, name)));
    const grid = h('div', { class: 'grid' }, loading());
    const pager = h('div', { class: 'pager' });
    show(h('section', { class: 'card' },
      h('div', { class: 'crumbs' }, h('a', { href: '#/' }, 'Home'), ' › ', query ? 'Search' : 'Levels'),
      h('h1', {}, query ? ['Levels matching “', query, '”'] : known ? known[1] : 'Levels'),
      query ? null : tabs, chips, grid, pager));
    try {
      const filter = game ? `&game=${encodeURIComponent(game)}` : '';
      const path = query ? `/levels/search?query=${encodeURIComponent(query)}&` : `/levels/${encodeURIComponent(route)}?`;
      const r = await get(`${path}skip=${page * PAGE}&count=${PAGE}${filter}`);
      grid.replaceChildren(...(r.data.length ? r.data.map(levelCard) : [h('p', { class: 'muted' }, 'No levels here.')]));
      pagerLinks(pager, page, r.listInfo, p => link(p), 'levels');
    } catch (e) { grid.replaceChildren(problem(e)); }
  }

  async function creatorList(route, page) {
    if (!(await ensureOnline())) return show(offline());
    refreshLive();
    const tabs = h('div', { class: 'tabs' },
      h('a', { href: '#/creators/mostHearted', class: route === 'mostHearted' ? 'on' : '' }, icon('trophy'), 'Most hearted'),
      h('a', { href: '#/creators/newest', class: route === 'newest' ? 'on' : '' }, icon('calendar'), 'Newest'));
    const list = h('div', { class: 'people' }, loading());
    const pager = h('div', { class: 'pager' });
    show(h('section', { class: 'card' }, h('div', { class: 'crumbs' }, h('a', { href: '#/' }, 'Home'), ' › Creators'),
      h('h1', {}, 'Creators'), tabs, list, pager));
    try {
      const r = await get(`/users/${encodeURIComponent(route)}?skip=${page * PAGE}&count=${PAGE}`);
      list.replaceChildren(...r.data.map(personCard));
      pagerLinks(pager, page, r.listInfo, p => `#/creators/${route}/${p}`, 'creators');
    } catch (e) { list.replaceChildren(problem(e)); }
  }

  // ---- a level ----
  async function levelPage(id) {
    if (!(await ensureOnline())) return show(offline());
    refreshLive();
    show(loading());
    let level;
    try { level = (await get(`/levels/id/${encodeURIComponent(id)}`)).data; }
    catch (e) { return show(h('section', { class: 'card' }, h('h1', {}, 'Level not found'), problem(e))); }
    const fact = (value, label, ico) => h('div', { class: 'stat' }, h('b', {}, icon(ico), number(value)), h('span', {}, label));
    const who = level.publisher;
    const yays = level.yayRatings || 0, boos = level.booRatings || 0, votes = yays + boos;
    const share = votes ? Math.round(yays / votes * 20) * 5 : 0;
    const kind = ['Level', 'Versus', 'Cutscene'][level.levelType] || 'Level';
    const flags = [level.isAdventure && 'Adventure', level.isSubLevel && 'Sub-level', level.isLocked && 'Locked',
                   level.isCopyable && 'Copyable', level.isModded && 'Modded'].filter(Boolean);
    const players = level.minPlayers === level.maxPlayers ? `${level.maxPlayers}` : `${level.minPlayers}–${level.maxPlayers}`;
    const more = h('div', { class: 'grid' }, loading());
    show(
      h('section', { class: 'card detail' },
        h('div', {},
          h('div', { class: 'pic' }, picture(level.iconHash, '', `${level.title} icon`)),
          h('div', { class: 'facts' }, fact(level.hearts, 'hearts', 'heart'), fact(level.uniquePlays, 'players', 'players'))),
        h('div', {},
          h('div', { class: 'crumbs' }, h('a', { href: '#/' }, 'Home'), ' › ', h('a', { href: '#/levels/newest' }, 'Levels'), ' › ', `#${level.levelId}`),
          h('h1', {}, level.title || `Level ${level.levelId}`),
          h('div', { class: 'title-row' },
            h('span', { class: 'badge game', title: 'The game this level was made in' }, 'Level \u00b7 ', GAMES[level.gameVersion] || 'LBP'),
            h('span', { class: 'badge soft' }, kind),
            level.teamPicked ? h('span', { class: 'badge' }, icon('star'), 'Reimagined Pick') : null,
            flags.map(f => h('span', { class: 'badge soft' }, f))),
          h('div', { class: 'actions' }, queueButton(level),
            h('a', { class: 'button quiet', href: `#/user/${who ? encodeURIComponent(who.username) : ''}` }, icon('person'), 'Creator')),
          h('a', { class: 'creator', href: who ? `#/user/${encodeURIComponent(who.username)}` : null },
            who ? picture(who.iconHash, 'avatar', `${who.username}'s profile picture`) : blank('avatar'),
            h('div', {}, h('b', {}, who ? who.username : level.originalPublisher || 'unknown'),
              h('span', {}, who && who.statistics ? `${number(who.statistics.publishedLevels)} levels · since ${year(who.joinDate)}` : 'creator'))),
          h('p', { class: 'desc' }, level.description || h('span', { class: 'muted' }, 'No description.')),
          h('div', { class: 'rating' },
            h('div', { class: 'bar', role: 'img', 'aria-label': `${votes ? Math.round(yays / votes * 100) : 0}% yays` }, h('i', { class: `p${share}` })),
            h('div', { class: 'legend' }, h('span', {}, icon('yay'), `${number(yays)} yays`), h('span', {}, icon('boo'), `${number(boos)} boos`))),
          h('div', { class: 'facts' },
            fact(level.reviews, 'reviews', 'review'), fact(level.levelComments, 'comments', 'comment'),
            fact(level.photosTaken, 'photos', 'photo')))),
      h('section', { class: 'card two' },
        h('div', {}, h('h2', {}, icon('clock'), 'Timeline'),
          h('ul', { class: 'timeline' },
            h('li', {}, h('b', {}, 'Published'), h('span', {}, date(level.publishDate), ' · ', ago(level.publishDate))),
            valid(level.updateDate) && level.updateDate !== level.publishDate
              ? h('li', {}, h('b', {}, 'Last updated'), h('span', {}, date(level.updateDate), ' · ', between(level.publishDate, level.updateDate), ' later')) : null,
            level.dateTeamPicked ? h('li', {}, h('b', {}, 'Team picked'), h('span', {}, date(level.dateTeamPicked))) : null,
            valid(level.publishDate) && valid(level.publishDate) < ARCHIVED
              ? h('li', {}, h('b', {}, 'Archived'), h('span', {}, 'February 2023, when the original servers were saved')) : null)),
        h('div', {}, h('h2', {}, icon('level'), 'Details'),
          h('dl', { class: 'meta' },
            h('dt', {}, 'Players'), h('dd', {}, players, level.sameScreenGame ? ' (same screen)' : ''),
            h('dt', {}, 'Made in'), h('dd', {}, (GAMES[level.gameVersion] || 'LBP') + ' \u2014 a community level'),
            h('dt', {}, 'Level ID'), h('dd', {}, String(level.levelId)),
            h('dt', {}, 'Level file'), h('dd', {}, h('code', {}, level.rootLevelHash || '—'))),
          h('p', { class: 'muted' }, 'The archive kept how many reviews, comments and photos a level had, not the reviews, comments and photos themselves.'))),
      who ? h('section', { class: 'card' },
        h('h2', {}, icon('person'), `More by ${who.username}`, h('a', { class: 'more', href: `#/user/${encodeURIComponent(who.username)}` }, 'All their levels →')), more) : null);
    // the level's bigger preview image (the archive's wide "thumbnail"), shown as a banner above when there is one
    const banner = h('section', { class: 'card banner-card', hidden: true });
    main.prepend(banner);
    levelThumb(level.levelId).then(hash => {
      if (!hash || hash === level.iconHash) return;  // nothing, or the same as the icon: no banner
      banner.replaceChildren(picture(hash, 'banner-img', `${level.title} preview`));
      banner.hidden = false;
    });
    if (who) {
      get(`/levels/byUser?u=${encodeURIComponent(who.username)}&count=9`).then(r => {
        const others = r.data.filter(l => l.levelId !== level.levelId).slice(0, 8);
        more.replaceChildren(...(others.length ? others.map(levelCard) : [h('p', { class: 'muted' }, 'This is their only level.')]));
      }).catch(e => more.replaceChildren(problem(e)));
    }
  }

  async function levelThumb(id) {
    try {
      const origin = api.replace(/\/api\/v3$/, '');
      const r = await fetchWithin(`${origin}/reimagined/thumb/${encodeURIComponent(id)}`, 8000);
      const j = await r.json();
      return (j && j.thumbnail) || null;
    } catch (e) { return null; }
  }

  // ---- a creator ----
  async function userPage(name, page) {
    if (!(await ensureOnline())) return show(offline());
    refreshLive();
    show(loading());
    let user;
    try { user = (await get(`/users/name/${encodeURIComponent(name)}`)).data; }
    catch (e) { return show(h('section', { class: 'card' }, h('h1', {}, 'No one by that name'), problem(e))); }
    const s = user.statistics || {};
    const grid = h('div', { class: 'grid' }, loading());
    const pager = h('div', { class: 'pager' });
    const archived = valid(user.lastLoginDate) && valid(user.lastLoginDate) < ARCHIVED;
    show(
      h('section', { class: 'card detail' },
        h('div', {}, picture(user.iconHash, 'avatar big', `${user.username}'s profile picture`)),
        h('div', {},
          h('div', { class: 'crumbs' }, h('a', { href: '#/' }, 'Home'), ' › ', h('a', { href: '#/creators/mostHearted' }, 'Creators')),
          h('h1', {}, user.username),
          user.description ? h('p', { class: 'desc' }, user.description) : null,
          h('div', { class: 'facts' },
            h('div', { class: 'stat' }, h('b', {}, icon('level'), number(s.publishedLevels)), h('span', {}, 'levels')),
            h('div', { class: 'stat' }, h('b', {}, icon('heart'), number(s.favourites)), h('span', {}, 'hearts')),
            h('div', { class: 'stat' }, h('b', {}, icon('photo'), number(s.photosTaken)), h('span', {}, 'photos'))),
          h('ul', { class: 'timeline' },
            h('li', {}, h('b', {}, 'Joined'), h('span', {}, date(user.joinDate), ' · ', ago(user.joinDate))),
            h('li', {}, h('b', {}, archived ? 'Last seen on the original servers' : 'Last seen'),
              h('span', {}, date(user.lastLoginDate), archived ? ` · creating for ${between(user.joinDate, user.lastLoginDate)}` : ''))))),
      h('section', { class: 'card' }, h('h2', {}, icon('level'), `${user.username}'s levels`), grid, pager));
    try {
      const r = await get(`/levels/byUser?u=${encodeURIComponent(user.username)}&skip=${page * PAGE}&count=${PAGE}`);
      grid.replaceChildren(...(r.data.length ? r.data.map(levelCard) : [h('p', { class: 'muted' }, 'No levels.')]));
      pagerLinks(pager, page, r.listInfo, p => `#/user/${encodeURIComponent(user.username)}/${p}`, 'levels');
    } catch (e) { grid.replaceChildren(problem(e)); }
  }

  // ---- queue ----
  function queueCard(l) {
    const wrap = h('div', { class: 'qitem' }, levelCard(l),
      h('button', { class: 'qremove', title: 'Remove from queue', 'aria-label': 'Remove from queue',
        onclick: e => { e.preventDefault(); queueRemove(l.levelId); queuePage(); } }, '\u00d7'));
    return wrap;
  }
  function queuePage() {
    updateQueueCount();
    const q = queueGet();
    show(h('section', { class: 'card' },
      h('div', { class: 'crumbs' }, h('a', { href: '#/' }, 'Home'), ' \u203a Queue'),
      h('h1', {}, icon('play'), ' Your queue'),
      h('p', { class: 'muted' }, q.length ? `${q.length} level${q.length > 1 ? 's' : ''}, saved in this browser.` : ''),
      q.length ? h('div', { class: 'grid' }, q.map(queueCard))
               : h('p', { class: 'notice' }, 'Your queue is empty. Open any level and choose \u201cAdd to queue\u201d to save it here for later.')));
  }

  // ---- about ----
  // ---- your account ----
  function signInCard(message) {
    const nameI = h('input', { class: 'wide', type: 'text', placeholder: 'Your LBPPC name', autocomplete: 'username' });
    const passI = h('input', { class: 'wide', type: 'password', placeholder: 'Password', autocomplete: 'current-password' });
    const note = h('p', { class: message ? 'notice bad' : 'muted' }, message || '');
    const button = h('button', { class: 'button', type: 'submit' }, icon('person'), 'Sign in');
    return h('section', { class: 'card' },
      h('div', { class: 'crumbs' }, h('a', { href: '#/' }, 'Home'), ' \u203a Account'),
      h('h1', {}, 'Sign in'),
      h('p', {}, 'Use the same name and password you created in the LBPPC launcher (Online \u203a Create account). ',
        'The same account works in the game and here.'),
      note,
      h('form', { class: 'signin', onsubmit: async e => {
          e.preventDefault();
          if (!nameI.value.trim() || !passI.value) return;
          button.disabled = true; button.replaceChildren('Signing in\u2026');
          try { await signIn(nameI.value, passI.value); location.hash = '#/account'; accountPage(); }
          catch (err) { show(signInCard(err.message)); }
        } }, nameI, passI, button),
      h('p', { class: 'muted' }, 'No account yet? Create one in the LBPPC launcher under Online. ',
        'Signing in only works on a PC that can reach your server.'));
  }
  async function accountPage() {
    if (!(await ensureOnline())) return show(offline());
    updateAccountLink();
    if (!authGet()) return show(signInCard());
    show(loading());
    const user = await me();
    if (!user) return show(signInCard('Your session expired \u2014 please sign in again.'));
    const s = user.statistics || {};
    const bio = h('textarea', { class: 'wide', rows: 3, placeholder: 'A short bio\u2026' }, user.description || '');
    const saveMsg = h('span', { class: 'muted' });
    const grid = h('div', { class: 'grid' }, loading());

    // custom profile-picture upload, moderated in-browser before it leaves this PC
    const avatarWrap = h('div', { class: 'avatarwrap' }, picture(user.iconHash, 'avatar big', `${user.username}'s profile picture`));
    const fileInput = h('input', { type: 'file', accept: 'image/png,image/jpeg', class: 'visually-hidden' });
    const upMsg = h('p', { class: 'muted upmsg' });
    const upBtn = h('button', { class: 'button quiet', type: 'button' }, icon('photo'), 'Upload a picture');
    const setUpMsg = (text, kind) => { upMsg.textContent = text; upMsg.className = 'upmsg ' + (kind === 'bad' ? 'notice bad' : kind === 'good' ? 'muted good' : 'muted'); };
    upBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      upBtn.disabled = true;
      try {
        const data = await moderateAndUploadAvatar(f, setUpMsg);
        if (data) avatarWrap.replaceChildren(picture(data.iconHash, 'avatar big', `${user.username}'s profile picture`));
      } finally { upBtn.disabled = false; fileInput.value = ''; }
    });

    show(
      h('section', { class: 'card detail' },
        h('div', {}, avatarWrap,
          h('div', { class: 'avatarupload' }, upBtn, fileInput), upMsg),
        h('div', {},
          h('div', { class: 'crumbs' }, h('a', { href: '#/' }, 'Home'), ' \u203a Your account'),
          h('h1', {}, user.username),
          h('div', { class: 'facts' },
            h('div', { class: 'stat' }, h('b', {}, icon('level'), number(s.publishedLevels)), h('span', {}, 'levels')),
            h('div', { class: 'stat' }, h('b', {}, icon('heart'), number(s.favourites)), h('span', {}, 'hearts'))),
          h('p', {}, h('a', { class: 'button quiet', href: `#/user/${encodeURIComponent(user.username)}` }, icon('person'), 'View public profile'), ' ',
            h('button', { class: 'button quiet', onclick: () => { authSet(null); accountPage(); } }, 'Sign out')),
          h('h3', { style: 'margin-top:18px' }, 'Your bio'),
          h('form', { class: 'signin', onsubmit: async e => {
              e.preventDefault(); saveMsg.textContent = 'Saving\u2026';
              try { const r = await apiSend('/users/me', { description: bio.value }, 'PATCH', authGet().token);
                saveMsg.textContent = r.success ? 'Saved \u2713' : ('Couldn\u2019t save: ' + ((r.error && r.error.message) || 'error')); }
              catch (err) { saveMsg.textContent = err.message; }
            } }, bio, h('div', {}, h('button', { class: 'button', type: 'submit' }, 'Save bio'), ' ', saveMsg)),
          h('p', { class: 'notice' }, 'Upload a picture above, or set it in the LBPPC game (take a photo of your Sackperson in\u2011game) \u2014 ',
            'either way it syncs between the game and this site, since they share one account. ',
            'Uploads are checked for safe\u2011for\u2011everyone content in your browser before they\u2019re sent.'))),
      h('section', { class: 'card' }, h('h2', {}, icon('level'), 'Your levels'), grid));
    get(`/levels/byUser?u=${encodeURIComponent(user.username)}&count=12`).then(r => {
      grid.replaceChildren(...(r.data.length ? r.data.map(levelCard) : [h('p', { class: 'muted' }, 'You haven\u2019t published any levels yet.')]));
    }).catch(e => grid.replaceChildren(problem(e)));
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
        h('p', {}, 'Creators keep their names, profile pictures, planets and dates.'),
        h('h2', {}, icon('play'), 'Play'),
        h('p', {}, 'Get LBPPC and the server scripts from GitHub: ',
          h('a', { href: 'https://github.com/JeffProGamer/LBPPC' }, 'LBPPC'), ', ',
          h('a', { href: 'https://github.com/JeffProGamer/LBPPC-private-server' }, 'LBPPC-private-server'), ', ',
          h('a', { href: 'https://github.com/JeffProGamer/Refresh/tree/lbp3-reimagined' }, 'Refresh (our build)'), '.')),
      h('section', { class: 'card' },
        h('h2', {}, icon('earth'), 'Server'),
        instance
          ? h('p', { class: 'notice' }, 'Connected to ', h('b', {}, instance.instanceName),
              instance.softwareName ? [' (', instance.softwareName, ' ', String(instance.softwareVersion).split('+')[0], ')'] : '',
              ' at ', h('code', {}, api.replace(/\/api\/v3$/, '')), '.')
          : h('p', { class: 'notice bad' }, 'No server answers from this browser.'),
        h('p', {}, 'Read data from another server (its address, e.g. http://127.0.0.1:10061):'),
        h('form', { onsubmit: e => {
            e.preventDefault();
            const value = input.value.trim().replace(/\/$/, '');
            if (value && !/^https?:\/\/[^\s/]+(:\d+)?$/.test(value)) { input.setCustomValidity('An address like http://127.0.0.1:10061'); input.reportValidity(); return; }
            if (value) localStorage.setItem('lbp3r-server', value); else localStorage.removeItem('lbp3r-server');
            api = null; about(); refreshLive(true);
          } }, input, ' ', h('button', { class: 'button', type: 'submit' }, 'Use'))),
      h('section', { class: 'card' },
        h('h2', {}, 'Credits'),
        h('p', { class: 'muted' }, 'Fonts: Fredoka and Amatic SC (SIL Open Font License). Icons and design: LBP3 Reimagined. ',
          'Level and creator data: the community archive of LittleBigPlanet\'s online servers (archive.org, dry23db).')));
  }

  // ---- routing ----
  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').map(p => { try { return decodeURIComponent(p); } catch (e) { return p; } });
    const page = n => Math.max(0, parseInt(n, 10) || 0);
    const game = g => GAME_FILTERS.some(([k]) => k && k === g) ? g : '';
    document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href').split('/')[1] === (parts[0] || '')));
    switch (parts[0]) {
      case 'levels': return levelList(parts[1] || 'newest', page(parts[2]), '', game(parts[3]));
      case 'search': return levelList('search', page(parts[2]), parts[1] || '', game(parts[3]));
      case 'level': return levelPage(parts[1]);
      case 'creators': return creatorList(parts[1] === 'newest' ? 'newest' : 'mostHearted', page(parts[2]));
      case 'user': return userPage(parts[1] || '', page(parts[2]));
      case 'queue': return queuePage();
      case 'account': return accountPage();
      case 'about': return about();
      default: return home();
    }
  }

  document.getElementById('search').addEventListener('submit', e => {
    e.preventDefault();
    const q = document.getElementById('search-box').value.trim();
    if (q) location.hash = `#/search/${encodeURIComponent(q)}`;
  });
  window.addEventListener('hashchange', () => { route(); updateQueueCount(); updateAccountLink(); });
  fontsReady.finally(() => { route(); updateQueueCount(); updateAccountLink(); });
  setInterval(() => refreshLive(true), Math.max(40, config.refreshSeconds || 60) * 1000);
})();
