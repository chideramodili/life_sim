// Adulthood: the clean screen. It does not replace any panel or button. It re-arranges them:
//  - time, mood and cash become small pills in the top corners
//  - Chat, Phone, Map and Menu become round icons on the left
//  - the old info panel opens as the Menu
//  - Work, Jobs, Bank, Wardrobe and the other "here" buttons become small pills at the bottom right
//  - notices show at the top for 6 seconds
//  - the Phone opens a full home screen with apps, search and a Night mode switch
// Every original button keeps its id and its listeners, so the rest of the game does not know anything changed.
import './hud.css';
import { applyWall, createWallPicker } from './wallpaper.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export const TOAST_MS = 6000;
const HINT = 'Tap the ground to walk.';
const MOODS = { Happy: '😊', Okay: '😐', Down: '😞' };
const NIGHT_KEY = 'adulthood-day-preset';

// The phone apps. "click" names an existing button that opens the panel. "soon" apps are placeholders.
export const APPS = [
  { id: 'chat', label: 'Messages', icon: '💬', bg: 'linear-gradient(145deg,#4c8dff,#2f5fe0)', click: 'chatBtn' },
  { id: 'friends', label: 'Friends', icon: '👥', bg: 'linear-gradient(145deg,#ff8fb1,#e0507f)', click: 'friendsBtn', badge: 'friendsBadge' },
  { id: 'people', label: 'People', icon: '🧑‍🤝‍🧑', bg: 'linear-gradient(145deg,#ffb35c,#e07a1f)', click: 'peopleBtn', badge: 'peopleBadge' },
  { id: 'bills', label: 'Bills', icon: '🧾', bg: 'linear-gradient(145deg,#8be0a8,#2f9e63)', click: 'billsBtn', badge: 'billsBadge' },
  { id: 'staff', label: 'Staff', icon: '🧑‍💼', bg: 'linear-gradient(145deg,#8fb4ff,#4a6fd0)', click: 'staffBtn', isNew: true, force: true },
  { id: 'props', label: 'Properties', icon: '🏘️', bg: 'linear-gradient(145deg,#ffcf6b,#e08a1f)', click: 'propsBtn', isNew: true, force: true },
  { id: 'goals', label: 'Activities', icon: '🏆', bg: 'linear-gradient(145deg,#8ee08e,#2f9e5b)', click: 'goalsBtn', badge: 'goalsBadge', isNew: true, force: true },
  { id: 'race', label: 'Racing', icon: '🏁', bg: 'linear-gradient(145deg,#ff7a7a,#c9252d)', click: 'raceBtn', isNew: true, force: true },
  { id: 'garage', label: 'Garage', icon: '🅿️', bg: 'linear-gradient(145deg,#7fb5ff,#2a64c7)', click: 'garageBtn', isNew: true, force: true },
  { id: 'voice', label: 'Voice', icon: '🎙️', bg: 'linear-gradient(145deg,#6be0c3,#1f9e83)', click: 'voiceAppBtn', isNew: true, force: true },
  { id: 'boards', label: 'Ranks', icon: '🏅', bg: 'linear-gradient(145deg,#ffd76b,#d6931c)', click: 'boardsBtn', isNew: true, force: true },
  { id: 'house', label: 'Builder', icon: '🏗️', bg: 'linear-gradient(145deg,#ffd27a,#c9771f)', click: 'houseBtn', isNew: true, force: true },
  { id: 'rec', label: 'Fun', icon: '🎡', bg: 'linear-gradient(145deg,#5ad1ff,#2b6fe0)', click: 'recBtn', isNew: true, force: true },
  { id: 'party', label: 'Party', icon: '🎉', bg: 'linear-gradient(145deg,#ffb36b,#e0501f)', click: 'partyBtn', isNew: true, force: true },
  { id: 'love', label: 'Love', icon: '💞', bg: 'linear-gradient(145deg,#ff9ac1,#e0356f)', click: 'loveBtn', isNew: true, force: true },
  { id: 'taxi', label: 'Taxi', icon: '🚕', bg: 'linear-gradient(145deg,#ffe066,#e0a800)', click: 'taxiBtn', isNew: true, force: true },
  { id: 'skills', label: 'Skills', icon: '📈', bg: 'linear-gradient(145deg,#5fd6d0,#1f9aa0)', click: 'skillsBtn' },
  { id: 'look', label: 'Look', icon: '🎨', bg: 'linear-gradient(145deg,#c7a2ff,#7d4fe0)', click: 'lookBtn' },
  { id: 'story', label: 'Story', icon: '📖', bg: 'linear-gradient(145deg,#ffd36b,#d99a1c)', click: 'chip', force: true },
  { id: 'map', label: 'Map', icon: '🗺️', bg: 'linear-gradient(145deg,#7ed6a0,#2b9a5b)', click: 'mapBtn' },
  { id: 'jobs', label: 'Jobs', icon: '💼', bg: 'linear-gradient(145deg,#34c98a,#12865a)', click: 'jobsBtn', need: 'Visit the Jobs Center to see the jobs board.' },
  { id: 'photos', label: 'Camera', icon: '📷', bg: 'linear-gradient(145deg,#6f7787,#3b4150)', click: 'photoBtn', need: 'This phone has no camera. Buy one with a camera at the Shop.' },
  { id: 'games', label: 'Games', icon: '🎮', bg: 'linear-gradient(145deg,#2fcf9a,#0d7f64)', isNew: true, say: 'Stand next to another player, then tap 🎮 Play.' },
  { id: 'wall', label: 'Wallpaper', icon: '🖼️', bg: 'linear-gradient(145deg,#6fa8ff,#7a5cff)', wall: true },
  { id: 'radio', label: 'Radio', icon: '📻', bg: 'linear-gradient(145deg,#ff7a6b,#d6343d)', isNew: true, click: 'radioBtn', force: true },
  { id: 'audiomack', label: 'Audiomack', icon: '🎵', bg: 'linear-gradient(145deg,#ffb52e,#d9801a)', isNew: true, click: 'amBtn', force: true },
  { id: 'spotify', label: 'Spotify', icon: '🎧', bg: 'linear-gradient(145deg,#4fd37c,#1a8f4a)', isNew: true, click: 'spBtn', force: true },
  { id: 'apple', label: 'Apple Music', icon: '🎶', bg: 'linear-gradient(145deg,#ff6b8a,#c9264f)', soon: true, say: 'Music apps are coming soon.' },
];

export function initHud(socket, look) {
  document.body.classList.add('clean');
  try { if (localStorage.getItem('adulthood.glass') === 'reduced') document.body.classList.add('noglass'); } catch { /* glass stays on */ }
  const hudEl = $('hud');
  hudEl.classList.remove('compact');

  // ----- top bar -----
  const bar = el('div');
  bar.id = 'topBar';
  const left = el('div', 'tbPill');
  left.id = 'tbLeft';
  const tbClock = el('span');
  tbClock.id = 'tbClock';
  const tbMood = el('span');
  tbMood.id = 'tbMood';
  left.append(tbMood, tbClock);
  left.setAttribute('role', 'button'); left.setAttribute('aria-expanded', 'false');
  const tbCash = el('div', 'tbPill');
  tbCash.id = 'tbCash';
  bar.append(left, tbCash);
  document.body.append(bar);
  // A small circle with your mood face. Tap it to open the day, date and time; it closes again by itself after a few seconds.
  let closeT = 0;
  const setOpen = (open) => {
    left.classList.toggle('open', open);
    left.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('dateOpen', open); // lets the music island slide down out of the way
    clearTimeout(closeT);
    if (open) closeT = setTimeout(() => setOpen(false), 3000);
  };
  // The pill is always open while no music plays; with music it is a circle that opens for 3 seconds.
  left.addEventListener('click', () => { if (!document.body.classList.contains('musicOn')) return; setOpen(!left.classList.contains('open')); });
  new MutationObserver(() => { if (!document.body.classList.contains('musicOn') && left.classList.contains('open')) setOpen(false); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  const mirror = () => {
    tbClock.textContent = $('clock').textContent.replace(/^Mon|^Tue|^Wed|^Thu|^Fri|^Sat|^Sun/, (d) => d).trim();
    const mood = ($('mood').textContent || '').trim();
    tbMood.textContent = MOODS[mood] || '🙂';
    tbMood.title = mood;
    tbCash.textContent = $('cash').textContent;
  };
  for (const id of ['clock', 'mood', 'cash']) new MutationObserver(mirror).observe($(id), { childList: true, characterData: true, subtree: true });
  mirror();

  // ----- left dock -----
  const dock = el('div');
  dock.id = 'dock';
  const mkDock = (id, icon, label, onClick) => {
    const b = el('button');
    b.id = id;
    b.dataset.icon = icon;
    b.setAttribute('aria-label', label);
    b.title = label;
    b.textContent = label;
    if (onClick) b.addEventListener('click', onClick);
    return b;
  };
  const menuBtn = mkDock('dockMenu', '☰', 'Menu', () => toggleMenu());
  const menuDot = el('span', 'dotBadge');
  menuDot.hidden = true;
  menuBtn.append(menuDot);
  const chatBtn = $('chatBtn');
  chatBtn.dataset.icon = '💬';
  chatBtn.setAttribute('aria-label', 'Chat');
  const phoneBtnDock = mkDock('dockPhone', '📱', 'Phone', () => openPhone());
  const mapDock = mkDock('dockMap', '🗺️', 'Map', () => $('mapBtn').click());
  mapDock.hidden = true;
  const lightDock = mkDock('dockLight', '💡', 'Lights', () => socket.emit('homeLights', !lightsOn));
  const rotateDock = mkDock('dockRotate', '🔄', 'Turn the room', () => window.dispatchEvent(new CustomEvent('adulthood-rotate')));
  lightDock.hidden = true;
  rotateDock.hidden = true;
  let lightsOn = true;
  socket.on('home', (h) => {
    lightsOn = h.lights !== false;
    lightDock.classList.toggle('off', !lightsOn);
    lightDock.title = lightsOn ? 'Lights: on (tap to switch off)' : 'Lights: off (tap to switch on)';
  });
  const dockToggle = mkDock('dockToggle', '⊞', 'Buttons', () => dock.classList.toggle('open'));
  dock.append(dockToggle, menuBtn, chatBtn, phoneBtnDock, mapDock, lightDock, rotateDock);
  document.body.append(dock);
  dock.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b !== dockToggle && b.id !== 'chatBtn') setTimeout(() => dock.classList.remove('open'), 120); else if (b && b.id === 'chatBtn') setTimeout(() => dock.classList.remove('open'), 120); });
  document.addEventListener('pointerdown', (e) => { if (dock.classList.contains('open') && !dock.contains(e.target)) dock.classList.remove('open'); });
  // ----- right side: one small button for First person, Sit, Back to game, Rest, Driver view and the camera buttons -----
  const sideToggle = el('button');
  sideToggle.id = 'sideToggle'; sideToggle.textContent = '⋯'; sideToggle.setAttribute('aria-label', 'More buttons'); sideToggle.hidden = true;
  sideToggle.addEventListener('click', () => document.body.classList.toggle('sideOpen'));
  document.body.append(sideToggle);
  const sideIds = ['fpvBtn', 'seatBtn', 'sitBtn', 'bedBtn', 'gameBtn', 'camBar'];
  document.addEventListener('pointerdown', (e) => { if (document.body.classList.contains('sideOpen') && e.target !== sideToggle && !sideIds.some((id) => { const n = document.getElementById(id); return n && n.contains(e.target); })) document.body.classList.remove('sideOpen'); });
  for (const id of sideIds) { const n = document.getElementById(id); if (n) n.addEventListener('click', () => setTimeout(() => document.body.classList.remove('sideOpen'), 150)); }
  // The toggle (and the dot on the dock button) follow what is on screen.
  setInterval(() => {
    const any = sideIds.some((id) => { const n = document.getElementById(id); return n && !n.hidden && id !== 'camBar'; }) || !!document.querySelector('#camBar');
    sideToggle.hidden = !any;
    if (!any) document.body.classList.remove('sideOpen');
    const cb = document.getElementById('chatBadge');
    dockToggle.classList.toggle('hasDot', (cb && !cb.hidden) || !menuDot.hidden);
  }, 400);

  // ----- menu (the old info panel) -----
  const head = el('div', 'menuHead');
  head.append(el('span', '', 'Menu'));
  const x = el('button', 'closeX', '×');
  x.setAttribute('aria-label', 'Close menu');
  x.addEventListener('click', () => toggleMenu(false));
  head.append(x);
  hudEl.prepend(head);
  const back = el('div');
  back.id = 'menuBack';
  back.hidden = true;
  back.addEventListener('click', () => toggleMenu(false));
  document.body.append(back);
  function toggleMenu(on) {
    const open = on === undefined ? !hudEl.classList.contains('menuOpen') : on;
    hudEl.classList.toggle('menuOpen', open);
    back.hidden = !open;
  }
  hudEl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b && b.id !== 'logout' && !b.closest('#mailBox') && !b.classList.contains('closeX')) setTimeout(() => toggleMenu(false), 0);
  });
  setInterval(() => {
    menuDot.hidden = !['billsBadge', 'peopleBadge', 'friendsBadge', 'goalsBadge'].some((id) => $(id) && !$(id).hidden);
  }, 800);

  // ----- action pills -----
  const actions = el('div');
  actions.id = 'actions';
  for (const id of ['workBtn', 'workBtn2', 'workBtn3', 'jobsBtn', 'carsBtn', 'phoneBtn', 'laptopBtn', 'bankBtn', 'deliveryBtn', 'storeBtn', 'decoBtn', 'boutiqueBtn', 'wardrobeBtn', 'medBtn']) {
    const b = $(id);
    if (b) actions.append(b);
  }
  document.body.append(actions);

  // Too many pills in the corner crowd the screen: with three or more, they fold into one "Actions" pill that opens a short list.
  const more = el('button'); more.id = 'actMore'; more.hidden = true;
  const sheet = el('div'); sheet.id = 'actSheet'; sheet.hidden = true;
  actions.append(more); document.body.append(sheet);
  const shown = () => [...actions.children].filter((b) => b !== more && !b.hidden);
  function fillSheet() {
    sheet.textContent = '';
    for (const b of shown()) {
      const it = el('button'); it.textContent = b.textContent; it.disabled = b.disabled;
      it.addEventListener('click', () => { sheet.hidden = true; b.click(); });
      sheet.append(it);
    }
    if (!sheet.children.length) sheet.hidden = true;
  }
  let busy = false;
  function fold() {
    if (busy) return; busy = true;
    const n = shown().length, collapse = n >= 3;
    document.body.classList.toggle('actFold', collapse);
    if (more.hidden === collapse) more.hidden = !collapse;
    const t = `Actions (${n}) ▴`; if (more.textContent !== t) more.textContent = t;
    if (!collapse) sheet.hidden = true; else if (!sheet.hidden) fillSheet();   // (the sheet is outside #actions, so this does not retrigger the observer)
    busy = false;
  }
  more.addEventListener('click', () => { if (sheet.hidden) { fillSheet(); sheet.hidden = !sheet.children.length; } else sheet.hidden = true; });
  document.addEventListener('pointerdown', (e) => { if (!sheet.hidden && !e.target.closest('#actSheet, #actMore')) sheet.hidden = true; });
  new MutationObserver(fold).observe(actions, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'disabled'], characterData: true });
  fold();

  // ----- toast -----
  const toastEl = el('div');
  toastEl.id = 'toast';
  document.body.append(toastEl);
  let toastTimer = null;
  function toast(text) {
    if (!text || text === HINT) return;
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), TOAST_MS);
  }
  new MutationObserver(() => toast($('notice').textContent)).observe($('notice'), { childList: true, characterData: true, subtree: true });

  // ----- story chip: small, tap to expand -----
  const chip = $('chip');
  // When the chapter is finished there is nothing left to show, so the pill goes away (the Story app in the phone still opens it).
  if (chip) {
    const sync = () => chip.classList.toggle('done', /complete/i.test(($('chipNext') && $('chipNext').textContent) || ''));
    new MutationObserver(sync).observe(chip, { childList: true, characterData: true, subtree: true });
    sync();
  }

  // ----- map icon only when you are outside -----
  let room = null;
  socket.on('me', (m) => {
    if (m.room !== room) {
      room = m.room;
      mapDock.hidden = room !== 'street';
      lightDock.hidden = room !== 'home';
      rotateDock.hidden = room !== 'home' && room !== 'friendhome';
    }
  });

  // ----- phone home screen -----
  const wrap = el('div');
  wrap.id = 'phoneHome';
  wrap.hidden = true;
  const frame = el('div');
  frame.id = 'phoneFrame';
  const screen = el('div');
  screen.id = 'phoneScreen';
  const notch = el('div');
  notch.id = 'phoneNotch';
  const status = el('div');
  status.id = 'phoneStatus';
  const sTime = el('span');
  status.append(sTime);
  const clock = el('div');
  clock.id = 'phoneClock';
  const date = el('div');
  date.id = 'phoneDate';
  const night = el('button', '', '🌙 Night mode');
  night.id = 'nightBtn';
  const search = el('input');
  search.id = 'phoneSearch';
  search.type = 'search';
  search.placeholder = 'Search apps';
  search.setAttribute('aria-label', 'Search apps');
  const grid = el('div');
  grid.id = 'appGrid';
  const closeBtn = el('button', '', 'Close');
  closeBtn.id = 'phoneClose2';
  const homeBar = el('div');
  homeBar.id = 'phoneBar';
  screen.append(notch, status, clock, date, night, search, grid, homeBar);
  const wallPicker = createWallPicker(screen, { onChange: () => applyWall(screen), toast });
  applyWall(screen);
  frame.append(screen, closeBtn);
  wrap.append(frame);
  document.body.append(wrap);

  const tiles = new Map();
  for (const app of APPS) {
    const b = el('button', 'app' + (app.soon ? ' disabled' : ''));
    b.dataset.app = app.id;
    b.setAttribute('aria-label', app.label);
    const ico = el('span', 'ico', app.icon);
    ico.style.background = app.bg;
    if (app.isNew && !app.soon) ico.append(el('span', 'tag', 'NEW'));
    if (app.soon) ico.append(el('span', 'tag soon', 'SOON'));
    if (app.badge) {
      const dot = el('span', 'dotBadge');
      dot.hidden = true;
      dot.dataset.for = app.badge;
      b.append(dot);
    }
    b.append(ico, el('span', 'lbl', app.label));
    b.addEventListener('click', () => runApp(app));
    grid.append(b);
    tiles.set(app.id, b);
  }

  function runApp(app) {
    if (app.wall) return wallPicker.open();
    const target = app.click ? $(app.click) : null;
    if (app.click && !app.force && (!target || target.hidden)) {
      if (app.need) return toast(app.need);
    }
    if (app.say && !app.click) return toast(app.say);
    closePhone();
    if (target) setTimeout(() => target.click(), 0);
  }

  function paintPhone() {
    const txt = ($('clock').textContent || '').trim();
    const m = txt.match(/(\d{1,2}:\d{2})/);
    clock.textContent = m ? m[1] : txt;
    sTime.textContent = m ? m[1] : '';
    date.textContent = txt.replace(/\d{1,2}:\d{2}\s*/, '').replace(/^[^A-Za-z0-9]+/, '').replace(/^[·\s]+/, '') || txt;
    night.textContent = look.current().preset === 'night' ? '☀️ Day mode' : '🌙 Night mode';
    night.classList.toggle('on', look.current().preset === 'night');
    document.body.classList.toggle('nightphone', look.current().preset === 'night');
    for (const dot of grid.querySelectorAll('.dotBadge')) dot.hidden = !$(dot.dataset.for) || $(dot.dataset.for).hidden;
    for (const app of APPS) if (app.click === 'photoBtn' || app.click === 'jobsBtn') tiles.get(app.id).classList.toggle('disabled', !$(app.click) || $(app.click).hidden);
  }
  function filterApps() {
    const q = search.value.trim().toLowerCase();
    for (const app of APPS) tiles.get(app.id).hidden = Boolean(q) && !app.label.toLowerCase().includes(q);
  }
  search.addEventListener('input', filterApps);

  function openPhone() {
    for (const id of ['sheet', 'journal', 'map', 'chatPanel', 'lookPanel']) if ($(id)) $(id).hidden = true;
    toggleMenu(false);
    search.value = '';
    filterApps();
    paintPhone();
    wrap.hidden = false;
    document.body.classList.add('phoneOpen');
  }
  function closePhone() {
    wallPicker.close();
    wrap.hidden = true;
    document.body.classList.remove('phoneOpen');
  }
  closeBtn.addEventListener('click', closePhone);
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) closePhone();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !wrap.hidden) closePhone();
  });
  setInterval(() => {
    if (!wrap.hidden) paintPhone();
  }, 1000);

  // Night mode: switch to the dark Night city style, and back to the style you had.
  night.addEventListener('click', () => {
    const cur = look.current().preset;
    if (cur === 'night') {
      let prev = 'sunset';
      try { prev = localStorage.getItem(NIGHT_KEY) || 'sunset'; } catch { /* no storage: use the default */ }
      look.setPreset(prev === 'night' ? 'sunset' : prev);
    } else {
      try { localStorage.setItem(NIGHT_KEY, cur); } catch { /* no storage: it will go back to Sunset */ }
      look.setPreset('night');
    }
    setTimeout(paintPhone, 0);
  });

  return { toast, openPhone, closePhone, toggleMenu };
}
