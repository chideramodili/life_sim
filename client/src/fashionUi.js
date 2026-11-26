// Adulthood: the Boutique. It sells the premium looks of the 3D character creator (3D Styles). The server owns the truth (what you own, prices).
// This file only shows it: a fitting window with your own character on top, a catalogue with a picture of every item under it. Tapping an item
// puts it on your character in the fitting window (nothing is bought or saved), and the Buy bar at the bottom buys it.
import { hideOtherPanels } from './panels.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const naira = (n) => `₦${Math.round(n).toLocaleString('en-NG')}`;
const GLYPH = { Hair: '💇', 'Facial hair': '🧔', Outfits: '🥻', Tops: '👕', Jackets: '🧥', Bottoms: '👖', Shoes: '👟', Hats: '🎩', Earrings: '💍', Accessories: '⌚', Tattoos: '🖋️' };
export const picUrl = (key) => `/img/styles/${key.replace(':', '__')}.jpg`;

export function initFashion(socket, hooks = {}) {
  let shop = null;           // { here, items, owned, vip } from the server
  let sig = '';
  const view = { group: 'all', picked: null };   // picked: the item key being tried on
  let frame = null, frameReady = false;

  // ----- the fitting window: the avatar page in "fit" mode, showing your own character
  function openFrame() {
    if (frame) return;
    frameReady = false;
    frame = document.createElement('iframe');
    const local = new URLSearchParams(location.search).get('ara');   // tests only: self-hosted character data
    frame.src = '/avatar-test.html?fit=1' + (local ? '&local=' + encodeURIComponent(local) : '');
    frame.title = 'Fitting window';
    frame.id = 'boutiqueFit';
    frame.className = 'fitFrame';
    $('boutiqueFitBox').append(frame);
  }
  function closeFrame() { if (frame) { frame.remove(); frame = null; frameReady = false; } }
  const tell = (m) => { if (frame && frameReady && frame.contentWindow) frame.contentWindow.postMessage(m, location.origin); };
  const tryOn = () => {
    const it = view.picked && shop && shop.items.find((x) => x.key === view.picked);
    tell(it ? { type: 'ara-try', k: it.k, id: it.id } : { type: 'ara-try' });
  };
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || !frame || e.source !== frame.contentWindow) return;
    if (e.data.type === 'ara-ready') { frameReady = true; tell({ type: 'ara-init', params: hooks.getAra ? hooks.getAra() : null }); tryOn(); }
  });

  function paint() {
    if (!shop) return;
    const s = JSON.stringify([shop.here, shop.owned, shop.vip, view.group, view.picked, shop.items.map((x) => x.lock && x.lock.text)]);
    if (s === sig) return;
    sig = s;
    $('boutiqueHere').hidden = shop.here;
    const owned = new Set(shop.owned);
    const body = $('boutiqueBody');
    body.replaceChildren();
    const redraw = () => { sig = ''; paint(); };
    const groups = [...new Set(shop.items.map((x) => x.group))];
    const chips = el('div', 'catChips');
    for (const g of ['all', ...groups]) {
      const b = el('button', `catChip${view.group === g ? ' on' : ''}`, g === 'all' ? 'All' : g);
      b.dataset.group = g;
      b.addEventListener('click', () => { view.group = g; redraw(); });
      chips.append(b);
    }
    body.append(chips);
    body.append(el('div', 'fine', shop.vip ? 'As a VIP you can wear every look. Buy one to keep it if your subscription ends.' : 'Tap a look to see it on your character. Buy it and it is yours for good; wear it from Edit my character.'));
    const grid = el('div', 'catGrid');
    grid.id = 'boutiqueGrid';
    for (const it of shop.items.filter((x) => view.group === 'all' || x.group === view.group)) {
      const have = owned.has(it.key);
      const lk = !have && it.lock ? it.lock : null;
      const card = el('button', `catCard${view.picked === it.key ? ' on' : ''}${lk ? ' off' : ''}`);
      card.dataset.id = it.key;
      const pic = el('div', 'catPic');
      pic.append(el('span', 'catFallback', GLYPH[it.group] || '👕'));
      const img = new Image();
      img.alt = it.label; img.decoding = 'async'; img.src = picUrl(it.key);
      img.addEventListener('load', () => pic.querySelector('.catFallback')?.remove());
      img.addEventListener('error', () => img.remove());
      pic.prepend(img);
      if (have) pic.append(el('span', 'catOwned', 'Owned'));
      else if (lk) pic.append(el('span', 'catLockBadge', lk.kind === 'soon' ? '⏳' : '🔒'));
      card.append(pic, el('div', 'catName', it.label), el('div', lk ? 'catNeed' : 'catPrice', have ? 'Yours' : lk ? lk.text : naira(it.price)));
      card.addEventListener('click', () => { view.picked = view.picked === it.key ? null : it.key; redraw(); tryOn(); });
      grid.append(card);
    }
    body.append(grid);
    const it = view.picked && shop.items.find((x) => x.key === view.picked);
    if (it && !owned.has(it.key)) {
      const bar = el('div', 'catBuy');
      bar.id = 'boutiqueBuy';
      const left = el('div', 'catBuyInfo');
      left.append(el('div', 'skillName', it.label), el('div', 'billWho', it.lock ? `${it.group} · ${it.lock.text}` : it.group));
      const buy = el('button', 'mini hot', `Buy ${naira(it.price)}`);
      buy.id = 'boutiqueBuyBtn';
      const lk = it.lock;
      buy.disabled = !shop.here || Boolean(lk);
      if (lk) buy.textContent = lk.kind === 'soon' ? 'Coming soon' : `Locked: ${lk.text}`;
      buy.addEventListener('click', () => socket.emit('araBuy', { key: it.key }));
      bar.append(left, buy);
      body.append(bar);
    }
  }

  socket.on('araShop', (s) => {
    shop = s;
    $('boutiqueBtn').hidden = !s.here;
    if (!s.here && !$('boutiquePanel').hidden) { $('boutiquePanel').hidden = true; closeFrame(); }
    sig = '';
    paint();
  });

  $('boutiqueBtn').addEventListener('click', () => {
    const wasHidden = $('boutiquePanel').hidden;
    hideOtherPanels();
    $('boutiquePanel').hidden = !wasHidden;
    if (wasHidden) { openFrame(); sig = ''; socket.emit('araShopGet'); paint(); } else closeFrame();
  });
  $('boutiqueClose').addEventListener('click', () => { $('boutiquePanel').hidden = true; closeFrame(); });

  return {
    reset() {
      shop = null; sig = ''; view.picked = null;
      $('boutiquePanel').hidden = true; closeFrame();
      $('boutiqueBtn').hidden = true;
    },
  };
}
