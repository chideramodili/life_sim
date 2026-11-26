// Adulthood: the old classic-body clothes and perfume were retired (the 3D characters never showed them). Anything a player still
// owned from them is paid back once, at the old half-price buy-back, then the saved wardrobe is cleared. Prices below are the old ones.
const CLOTHES = {"t_tee":2500,"t_ankara":6000,"t_polo":18000,"t_shirt":30000,"t_kaftan":65000,"t_knit":95000,"t_blazer":220000,"t_leather":350000,"t_agbada":800000,"t_evening":1400000,"b_shorts":2000,"b_jeans":5000,"b_chinos":16000,"b_trousers":32000,"b_linen":70000,"b_selvedge":180000,"b_wool":260000,"b_embroid":650000,"s_slides":1500,"s_canvas":7000,"s_loafer":28000,"s_boots":45000,"s_runner":90000,"s_oxford":240000,"s_dsneak":300000,"s_croc":900000,"a_cap":2000,"a_shades":5000,"a_straw":12000,"a_watch":30000,"a_aviator":35000,"a_bag":40000,"a_pirate":60000,"a_chain":80000,"a_dshades":200000,"a_tophat":350000,"a_gwatch":450000,"a_diamond":1500000,"d_blazer":55000,"d_red":140000,"d_velvet":320000,"d_kimono":900000};
const PERFUMES = {"p_breeze":{"cost":1500,"sprays":15},"p_sport":{"cost":1800,"sprays":15},"p_morning":{"cost":12000,"sprays":25},"p_hibiscus":{"cost":14000,"sprays":25},"p_cedar":{"cost":45000,"sprays":30},"p_coconut":{"cost":55000,"sprays":30},"p_rose":{"cost":150000,"sprays":40},"p_atlantic":{"cost":190000,"sprays":40},"p_oud":{"cost":450000,"sprays":50},"p_musk":{"cost":700000,"sprays":50}};
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);

// Cash owed for what is in a saved wardrobe (JSON text), or 0.
export function legacyRefund(json) {
  let w = null;
  try { w = json ? JSON.parse(json) : null; } catch { w = null; }
  if (!w || typeof w !== 'object') return 0;
  let sum = 0;
  const seen = new Set();
  for (const id of Array.isArray(w.owned) ? w.owned : []) if (has(CLOTHES, id) && !seen.has(id)) { seen.add(id); sum += Math.floor(CLOTHES[id] * 0.5); }
  for (const b of Array.isArray(w.bottles) ? w.bottles : []) {
    if (!b || !has(PERFUMES, b.id)) continue;
    const p = PERFUMES[b.id], left = Number.isInteger(b.sprays) ? Math.max(1, Math.min(p.sprays, b.sprays)) : p.sprays;
    sum += Math.floor((p.cost * 0.5 * left) / p.sprays);
  }
  return sum;
}
