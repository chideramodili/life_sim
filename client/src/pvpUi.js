// Adulthood: player-to-player robbery. A "Rob <name>" button appears when another player is within arm's reach in the street.
// The server checks everything again (level, cooldowns, friends, online, area); this only decides when to show the button.
const RANGE = 3;
export function initPvp(socket, { getAvatars, getMyId, getRoom }) {
  const btn = document.createElement('button');
  btn.id = 'pvpRob'; btn.hidden = true;
  const st = document.createElement('style');
  st.textContent = '#pvpRob { position: fixed; left: 50%; bottom: calc(env(safe-area-inset-bottom, 0px) + 150px); transform: translateX(-50%); z-index: 7; border: 0; border-radius: 22px; padding: 10px 18px; font: 700 15px system-ui, sans-serif; background: #b3261e; color: #fff; box-shadow: 0 4px 14px rgba(0,0,0,.4); }';
  document.head.appendChild(st);
  document.body.appendChild(btn);
  let target = null;
  btn.addEventListener('click', () => { if (target) socket.emit('pvpRob', { id: target.id }); btn.hidden = true; });
  setInterval(() => {
    target = null;
    if (getRoom() === 'street') {
      const av = getAvatars(), me = av.get(getMyId());
      if (me) {
        let best = RANGE;
        for (const [id, a] of av) {
          if (id === getMyId() || a.group.userData.npc || a.npc) continue;
          const d = Math.hypot(a.group.position.x - me.group.position.x, a.group.position.z - me.group.position.z);
          if (d < best) { best = d; target = { id, name: a.group.userData.name || a.name || 'player' }; }
        }
      }
    }
    btn.hidden = !target;
    if (target) btn.textContent = `Rob ${target.name}`;
  }, 400);
}
