'use strict';

/* ============================================================
   Congelados Guichi Menéndez Pelayo
   - Contar: cuánto queda en cada congelador
   - Stock: total de cada producto frente a su mínimo
   - Pedido: texto para WhatsApp con lo que falta
   Datos: hoja de Google (compartida) o, si no hay conexión configurada, solo este móvil.
   ============================================================ */

const TITLE = 'Congelados Guichi Menéndez Pelayo';
const FREEZERS = window.FREEZERS;
const FKEYS = FREEZERS.map(f => f.key);
const K = {
  api: 'cg.api', name: 'cg.name', local: 'cg.local', cache: 'cg.cache',
  queue: 'cg.queue', over: 'cg.overrides', tab: 'cg.tab', lastLog: 'cg.lastLog',
};

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const load = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

/* ---------- Conexión ---------- */
const API_RE = /^https:\/\/script\.google(usercontent)?\.com\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//;
(function readApiFromLink() {
  const params = new URLSearchParams(location.search);
  const p = params.get('api');
  if (p && API_RE.test(p)) save(K.api, p);
  if (params.has('api')) history.replaceState(null, '', location.pathname);
})();
const apiUrl = () => load(K.api, '') || (window.CONFIG && window.CONFIG.apiUrl) || '';

/* ---------- Números ---------- */
function num(v) {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
function fmt(v) {
  if (v == null) return '—';
  const w = Math.floor(v + 1e-9);
  const f = Math.round((v - w) * 100) / 100;
  const map = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
  if (f === 0) return String(w);
  if (map[f]) return (w ? w + ' ' : '') + map[f];
  return String(Math.round(v * 100) / 100).replace('.', ',');
}
const isUnits = p => p.unidad === 'unidades';
const total = p => FKEYS.reduce((a, k) => a + (num(p[k]) || 0), 0);
const hasMin = p => num(p.minimo) != null;
const needed = p => hasMin(p) ? Math.max(0, Math.ceil(num(p.minimo) - total(p) - 1e-9)) : 0;
const unitTxt = (p, n) => isUnits(p) ? (n === 1 ? ' unidad' : ' unidades') : '';
const where = p => FREEZERS.filter(f => p[f.key] != null);

function slug(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
function normalize(list) {
  return (list || []).map(p => {
    const o = { id: String(p.id), orden: num(p.orden) ?? 999, nombre: String(p.nombre || ''), minimo: num(p.minimo), unidad: p.unidad || 'bolsas', actualizado: p.actualizado || null, por: p.por || '' };
    FKEYS.forEach(k => { o[k] = num(p[k]); });
    return o;
  }).sort((a, b) => a.orden - b.orden);
}
function seedProducts() {
  return window.SEED.map(([nombre, minimo, unidad, ...cs], i) => {
    const p = { id: slug(nombre), orden: i + 1, nombre, minimo, unidad, actualizado: null, por: '' };
    FKEYS.forEach((k, j) => { p[k] = cs[j] ?? null; });
    return p;
  });
}

/* ---------- Estado ---------- */
let mode = apiUrl() ? 'remote' : 'local';
let products = [];
let queue = load(K.queue, []);
let opSeq = 0;
let flushing = false;
let retryTimer = null;
let loadedRemote = false;
let sync = { status: mode === 'local' ? 'local' : 'loading', at: null };
const ui = { tab: load(K.tab, 'contar'), freezer: 'c1', onlyMissing: false };

const today = () => new Date().toISOString().slice(0, 10);
function overrides() {
  const o = load(K.over, null);
  return o && o.date === today() ? o.q : {};
}
function setOverride(id, qty, sug) {
  const q = overrides();
  if (qty === sug) delete q[id]; else q[id] = qty;
  save(K.over, { date: today(), q });
}

/* ---------- Operaciones (mismas en local y en la hoja) ---------- */
function applyOp(list, op) {
  const i = list.findIndex(p => p.id === op.id);
  switch (op.action) {
    case 'stock':
      if (i >= 0) list[i] = { ...list[i], [op.freezer]: op.value, actualizado: op.at, por: op.by };
      break;
    case 'product':
      if (i >= 0) list[i] = { ...list[i], ...op.product };
      else list.push({ actualizado: null, por: '', c1: null, c2: null, c3: null, ...op.product });
      list.sort((a, b) => a.orden - b.orden);
      break;
    case 'delete':
      if (i >= 0) list.splice(i, 1);
      break;
    case 'seed':
      if (!list.length) list.push(...normalize(op.products));
      break;
  }
}

function commit(op) {
  op.at = new Date().toISOString();
  op.by = load(K.name, '');
  applyOp(products, op);
  if (mode === 'local') {
    save(K.local, products);
  } else {
    opSeq++;
    queue.push(op);
    save(K.queue, queue);
    save(K.cache, products);
    flush();
  }
  render();
}

/* ---------- Sincronización con la hoja de Google ---------- */
async function api(body) {
  const url = apiUrl();
  const res = await fetch(url, body ? { method: 'POST', body: JSON.stringify(body) } : { cache: 'no-store' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  let data;
  try { data = await res.json(); } catch { throw new Error('La URL no devuelve datos de la hoja'); }
  return data;
}

async function flush() {
  if (mode !== 'remote' || flushing || !queue.length) return;
  flushing = true;
  setSync('saving');
  let last = null;
  try {
    while (queue.length) {
      const data = await api(queue[0]);
      queue.shift();
      save(K.queue, queue);
      if (data.error) toast('No se guardó: ' + data.error);
      else last = data;
    }
    if (last && last.products) {
      products = normalize(last.products);
      save(K.cache, products);
      loadedRemote = true;
    }
    setSync('ok');
  } catch (e) {
    setSync('offline');
    clearTimeout(retryTimer);
    retryTimer = setTimeout(flush, 10000);
  } finally {
    flushing = false;
    render();
  }
}

async function refresh() {
  if (mode !== 'remote') return;
  if (queue.length) return flush();
  if (flushing) return;
  const seq = opSeq;
  try {
    const data = await api();
    if (data.error) throw new Error(data.error);
    if (seq !== opSeq || queue.length) return;
    products = normalize(data.products);
    save(K.cache, products);
    loadedRemote = true;
    setSync('ok');
  } catch (e) {
    setSync('offline');
  }
  render();
}

function setSync(status) {
  sync = { status, at: status === 'ok' ? Date.now() : sync.at };
  renderPill();
}

function renderPill() {
  const pill = $('#syncPill');
  const pend = queue.length;
  const txt = {
    local: 'Solo este móvil',
    loading: 'Cargando…',
    saving: 'Guardando…',
    ok: 'Sincronizado ✓',
    offline: pend ? `Sin conexión · ${pend} pendiente${pend > 1 ? 's' : ''}` : 'Sin conexión',
  }[sync.status];
  pill.textContent = txt;
  pill.classList.toggle('offline', sync.status === 'offline');
}

/* ---------- Pedido ---------- */
function orderLines() {
  const q = overrides();
  return products.map(p => {
    const sug = needed(p);
    const qty = q[p.id] ?? sug;
    return { p, sug, qty };
  });
}
function orderText(lines) {
  const d = new Date();
  const dia = d.toLocaleDateString('es-ES', { weekday: 'long' });
  const fecha = d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
  const body = lines.map(l => `- ${l.p.nombre}: ${fmt(l.qty)}${unitTxt(l.p, l.qty)}`).join('\n');
  return `*${TITLE}*\nPedido del ${dia} ${fecha}\n\n${body}`;
}
function logOrder(text) {
  const key = today() + '|' + text;
  if (load(K.lastLog, '') === key) return;
  save(K.lastLog, key);
  if (mode === 'remote') {
    queue.push({ action: 'order', text, at: new Date().toISOString(), by: load(K.name, '') });
    save(K.queue, queue);
    flush();
  }
}

/* ---------- Vistas ---------- */
function statusOf(p) {
  if (!hasMin(p)) return { cls: 'warn', tag: '<span class="tag warn">sin mínimo</span>' };
  const n = needed(p);
  return n > 0
    ? { cls: 'bad', tag: `<span class="tag bad">faltan ${fmt(n)}</span>` }
    : { cls: 'ok', tag: '<span class="tag ok">OK</span>' };
}

function viewCount() {
  const none = products.filter(p => where(p).length === 0);
  const chips = FREEZERS.map(f => {
    const n = products.filter(p => p[f.key] != null).length;
    return `<button class="chip ${ui.freezer === f.key ? 'on' : ''}" data-act="freezer" data-f="${f.key}" type="button">${esc(f.name)} <small>${n}</small></button>`;
  }).join('') + `<button class="chip ${ui.freezer === 'none' ? 'on' : ''}" data-act="freezer" data-f="none" type="button">Sin congelador <small>${none.length}</small></button>`;

  const byName = (a, b) => a.nombre.localeCompare(b.nombre, 'es');
  let rows;
  if (ui.freezer === 'none') {
    rows = none.sort(byName).map(p => `
      <div class="row">
        <div class="row-main">
          <div class="name">${esc(p.nombre)}</div>
          <div class="meta">No hay · mín. ${hasMin(p) ? fmt(p.minimo) : '—'}</div>
        </div>
        <div class="assign">${FREEZERS.map(f => `<button data-act="assign" data-id="${esc(p.id)}" data-f="${f.key}" type="button">${f.short}</button>`).join('')}</div>
      </div>`).join('');
    return `
      <div class="chips">${chips}</div>
      <p class="hint">Productos que ahora no están en ningún congelador. Cuando lleguen, toca el congelador donde los guardas.</p>
      <div class="list">${rows || '<div class="empty">Todos los productos tienen congelador.</div>'}</div>`;
  }

  const f = ui.freezer;
  rows = products.filter(p => p[f] != null).sort(byName).map(p => {
    const st = statusOf(p);
    const others = where(p).filter(x => x.key !== f);
    const tot = total(p);
    return `
      <div class="row">
        <div class="row-main">
          <div class="name">${esc(p.nombre)}</div>
          <div class="meta">${others.length ? `Total ${fmt(tot)} ·` : ''} mín. ${hasMin(p) ? fmt(p.minimo) : '—'}${isUnits(p) ? ' uds.' : ''} ${st.tag}</div>
        </div>
        <div class="stepper">
          <button data-act="dec" data-id="${esc(p.id)}" type="button" aria-label="Quitar uno">−</button>
          <button class="val" data-act="pad" data-id="${esc(p.id)}" type="button">${fmt(p[f])}</button>
          <button data-act="inc" data-id="${esc(p.id)}" type="button" aria-label="Añadir uno">+</button>
        </div>
      </div>`;
  }).join('');
  return `
    <div class="chips">${chips}</div>
    <p class="hint">Cuenta lo que queda. Toca el número para escribirlo o poner medias bolsas (½, ¼).</p>
    <div class="list">${rows || '<div class="empty">Este congelador está vacío.</div>'}</div>
    <button class="link" data-act="addHere" type="button">+ Añadir un producto a este congelador</button>`;
}

function viewStock() {
  const missing = products.filter(p => needed(p) > 0);
  const noMin = products.filter(p => !hasMin(p));
  const list = ui.onlyMissing ? missing : products;
  const rows = list.map(p => {
    const st = statusOf(p);
    const w = where(p);
    const loc = w.length ? w.map(f => `${f.short}: ${fmt(p[f.key])}`).join(' · ') : 'Sin congelador';
    return `
      <div class="row stock-row ${st.cls}">
        <div class="row-main">
          <div class="name">${esc(p.nombre)}</div>
          <div class="meta">${esc(loc)} ${st.tag}</div>
        </div>
        <div class="qty"><b>${fmt(total(p))}</b><span>mín. ${hasMin(p) ? fmt(p.minimo) : '—'}${isUnits(p) ? ' uds.' : ''}</span></div>
      </div>`;
  }).join('');
  return `
    <div class="summary">
      <div class="card bad"><b>${missing.length}</b><span>productos por debajo del mínimo</span></div>
      <div class="card ok"><b>${products.length - missing.length - noMin.length}</b><span>productos OK</span></div>
    </div>
    ${noMin.length ? `<div class="notice">Falta definir el mínimo de: ${noMin.map(p => esc(p.nombre)).join(', ')}. <button data-act="goto" data-tab="ajustes" type="button">Ponerlo en Ajustes</button></div>` : ''}
    <label class="toggle"><input type="checkbox" data-act="onlyMissing" ${ui.onlyMissing ? 'checked' : ''}> Ver solo lo que falta</label>
    <div class="list">${rows || '<div class="empty">No falta nada 🎉</div>'}</div>`;
}

function viewOrder() {
  const lines = orderLines();
  const toOrder = lines.filter(l => l.qty > 0);
  const rest = lines.filter(l => l.qty <= 0);
  const changed = lines.some(l => l.qty !== l.sug);
  const noMin = products.filter(p => !hasMin(p));
  const row = l => `
    <div class="row">
      <div class="row-main">
        <div class="name">${esc(l.p.nombre)}</div>
        <div class="meta"><span class="sug ${l.qty !== l.sug ? 'changed' : ''}">Hay ${fmt(total(l.p))} · mín. ${hasMin(l.p) ? fmt(l.p.minimo) : '—'} · sugerido ${l.sug}${unitTxt(l.p, l.sug)}</span></div>
      </div>
      <div class="stepper">
        <button data-act="odec" data-id="${esc(l.p.id)}" type="button" aria-label="Pedir uno menos">−</button>
        <button class="val" type="button" tabindex="-1">${fmt(l.qty)}</button>
        <button data-act="oinc" data-id="${esc(l.p.id)}" type="button" aria-label="Pedir uno más">+</button>
      </div>
    </div>`;
  return `
    ${noMin.length ? `<div class="notice">${noMin.map(p => esc(p.nombre)).join(', ')} no tiene mínimo, así que no se pide solo. <button data-act="goto" data-tab="ajustes" type="button">Ponerlo en Ajustes</button></div>` : ''}
    ${toOrder.length ? `
      <pre class="preview" id="orderPreview">${esc(orderText(toOrder))}</pre>
      <div class="btn-row">
        <button class="btn primary" data-act="copy" type="button">Copiar texto</button>
        <button class="btn wa" data-act="whatsapp" type="button">Abrir WhatsApp</button>
      </div>` : '<div class="card empty">No hace falta pedir nada: todo está en su mínimo.</div>'}
    <h2>A pedir (${toOrder.length})</h2>
    <div class="list">${toOrder.map(row).join('') || '<div class="empty">Nada</div>'}</div>
    ${changed ? '<button class="link" data-act="resetOrder" type="button">↺ Volver a las cantidades sugeridas</button>' : ''}
    <details class="rest"><summary>+ Añadir algo más al pedido (${rest.length})</summary>
      <div class="list">${rest.map(row).join('')}</div>
    </details>`;
}

function viewSettings() {
  const url = apiUrl();
  const conn = mode === 'remote'
    ? `<div class="conn">
         <p><b style="color:var(--ok)">Conectado a la hoja de Google.</b> Todos los que abran el enlace ven y cambian el mismo inventario.</p>
         <p><code>${esc(url)}</code></p>
         <div class="btn-row">
           <button class="btn primary" data-act="shareLink" type="button">Enlace equipo</button>
           <button class="btn" data-act="disconnect" type="button">Desconectar</button>
         </div>
         ${loadedRemote && !products.length ? '<button class="btn block primary" data-act="seedRemote" type="button">La hoja está vacía: cargar el inventario inicial</button>' : ''}
       </div>`
    : `<div class="conn">
         <p>Ahora los datos se guardan <b>solo en este móvil</b>. Para compartirlos con tus compañeros, conecta la hoja de Google (los pasos están en el README).</p>
         <label class="field" style="padding:0 0 10px;border:0"><span>URL de la aplicación web de Google (acaba en /exec)</span>
           <input id="apiInput" type="url" inputmode="url" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"></label>
         <button class="btn block primary" data-act="connect" type="button">Conectar</button>
       </div>`;

  const prods = products.map((p, i) => `
    <div class="row">
      <div class="row-main">
        <div class="name">${esc(p.nombre)}</div>
        <div class="meta">mín. ${hasMin(p) ? fmt(p.minimo) : '<span class="tag warn">sin definir</span>'} · ${esc(p.unidad)}</div>
      </div>
      <div class="prod-actions">
        <button class="mini" data-act="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} type="button" aria-label="Subir">↑</button>
        <button class="mini" data-act="down" data-i="${i}" ${i === products.length - 1 ? 'disabled' : ''} type="button" aria-label="Bajar">↓</button>
        <button class="mini" data-act="edit" data-id="${esc(p.id)}" type="button" aria-label="Editar">✎</button>
      </div>
    </div>`).join('');

  return `
    <h2>Tu nombre</h2>
    <div class="list"><label class="field"><span>Para saber quién hizo cada recuento</span>
      <input id="nameInput" type="text" value="${esc(load(K.name, ''))}" placeholder="Ej.: Juanjo" autocomplete="name"></label></div>
    <h2>Conexión</h2>
    <div class="card">${conn}</div>
    <h2>Productos y mínimos</h2>
    <p class="hint">El orden es el del mensaje de WhatsApp (el del folio).</p>
    <div class="list">${prods}</div>
    <button class="link" data-act="newProduct" type="button">+ Nuevo producto</button>`;
}

/* ---------- Render ---------- */
function render() {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === ui.tab));
  const n = orderLines().filter(l => l.qty > 0).length;
  $('#orderBadge').textContent = n || '';
  renderPill();
  const main = $('#main');
  // No repintar mientras alguien escribe en un campo de Ajustes.
  if (main.contains(document.activeElement) && document.activeElement.matches('input')) return;
  const y = window.scrollY;
  main.innerHTML = { contar: viewCount, stock: viewStock, pedido: viewOrder, ajustes: viewSettings }[ui.tab]();
  window.scrollTo(0, y);
}

/* ---------- Hoja inferior ---------- */
const sheetEl = $('#sheet');
let sheetHandler = null;
function openSheet(html, handler) {
  sheetEl.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  sheetEl.classList.remove('hidden');
  sheetHandler = handler;
}
function closeSheet() {
  sheetEl.classList.add('hidden');
  sheetEl.innerHTML = '';
  sheetHandler = null;
}
sheetEl.addEventListener('click', e => {
  if (e.target === sheetEl) return closeSheet();
  const b = e.target.closest('[data-k]');
  if (b && sheetHandler) sheetHandler(b.dataset.k, b);
});

function openPad(id, fkey) {
  const p = products.find(x => x.id === id);
  if (!p) return;
  const f = FREEZERS.find(x => x.key === fkey);
  const cur = num(p[fkey]) || 0;
  let whole = Math.floor(cur + 1e-9);
  let frac = Math.round((cur - whole) * 4) / 4;
  let fresh = true;
  const units = isUnits(p);
  const draw = () => {
    $('#padVal').innerHTML = esc(fmt(whole + frac)) + (units ? ' <small>uds.</small>' : '');
    sheetEl.querySelectorAll('.fracs button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === frac));
  };
  openSheet(`
    <h3>${esc(p.nombre)}</h3>
    <div class="sub">${esc(f.name)} · ¿cuánto queda?</div>
    <div class="display" id="padVal"></div>
    <div class="pad">
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button data-k="d" data-v="${d}" type="button">${d}</button>`).join('')}
      <button data-k="clear" type="button">C</button>
      <button data-k="d" data-v="0" type="button">0</button>
      <button data-k="back" type="button" aria-label="Borrar">⌫</button>
    </div>
    ${units ? '' : `<div class="fracs">${[[0, '0'], [0.25, '¼'], [0.5, '½'], [0.75, '¾']].map(([v, t]) => `<button data-k="frac" data-v="${v}" type="button">+${t}</button>`).join('')}</div>`}
    <div class="btn-row">
      <button class="btn" data-k="cancel" type="button">Cancelar</button>
      <button class="btn primary" data-k="ok" type="button">Guardar</button>
    </div>
    <button class="link" data-k="remove" type="button" style="color:var(--bad)">Ya no se guarda en este congelador</button>`,
  (k, b) => {
    if (k === 'd') { const d = Number(b.dataset.v); whole = fresh ? d : Math.min(999, whole * 10 + d); fresh = false; }
    else if (k === 'back') { whole = Math.floor(whole / 10); fresh = false; }
    else if (k === 'clear') { whole = 0; frac = 0; fresh = false; }
    else if (k === 'frac') { frac = Number(b.dataset.v); }
    else if (k === 'cancel') return closeSheet();
    else if (k === 'ok') { closeSheet(); return commit({ action: 'stock', id, freezer: fkey, value: whole + frac }); }
    else if (k === 'remove') {
      const t = whole + frac;
      if (t > 0 && !confirm(`Se quitará ${p.nombre} del ${f.name} (ahora hay ${fmt(cur)}). ¿Seguro?`)) return;
      closeSheet();
      return commit({ action: 'stock', id, freezer: fkey, value: null });
    }
    draw();
  });
  draw();
}

function openAddHere() {
  const f = FREEZERS.find(x => x.key === ui.freezer);
  const list = products.filter(p => p[f.key] == null).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  openSheet(`
    <h3>Añadir al ${esc(f.name)}</h3>
    <div class="sub">Elige qué producto vas a guardar aquí.</div>
    <div class="list">${list.map(p => `<button class="pick" data-k="pick" data-id="${esc(p.id)}" type="button">${esc(p.nombre)} <small>${where(p).length ? '· también en ' + where(p).map(x => x.short).join(', ') : '· ahora en ninguno'}</small></button>`).join('') || '<div class="empty">Ya están todos.</div>'}</div>
    <button class="btn block" data-k="cancel" type="button" style="margin-top:12px">Cerrar</button>`,
  (k, b) => {
    if (k === 'cancel') return closeSheet();
    if (k === 'pick') { closeSheet(); commit({ action: 'stock', id: b.dataset.id, freezer: f.key, value: 0 }); openPad(b.dataset.id, f.key); }
  });
}

function openProduct(id) {
  const p = id ? products.find(x => x.id === id) : null;
  openSheet(`
    <h3>${p ? 'Editar producto' : 'Nuevo producto'}</h3>
    <div class="sub">${p ? esc(p.nombre) : 'Se añadirá al final del pedido.'}</div>
    <div class="list">
      <label class="field"><span>Nombre</span><input id="fName" type="text" value="${p ? esc(p.nombre) : ''}" autocomplete="off"></label>
      <label class="field"><span>Mínimo que tiene que haber siempre</span><input id="fMin" type="number" inputmode="decimal" min="0" step="0.25" value="${p && hasMin(p) ? p.minimo : ''}" placeholder="Vacío = sin mínimo"></label>
      <label class="field"><span>Se cuenta en</span>
        <select id="fUnit"><option value="bolsas">Bolsas (admite ½ y ¼)</option><option value="unidades">Unidades sueltas</option></select></label>
    </div>
    <div class="btn-row">
      <button class="btn" data-k="cancel" type="button">Cancelar</button>
      <button class="btn primary" data-k="save" type="button">Guardar</button>
    </div>
    ${p ? '<button class="btn block danger" data-k="delete" type="button">Eliminar producto</button>' : ''}`,
  k => {
    if (k === 'cancel') return closeSheet();
    if (k === 'save') {
      const nombre = $('#fName').value.trim();
      if (!nombre) return toast('Escribe el nombre');
      const minimo = num($('#fMin').value);
      const unidad = $('#fUnit').value;
      if (p) {
        closeSheet();
        return commit({ action: 'product', id: p.id, product: { id: p.id, nombre, minimo, unidad } });
      }
      let nid = slug(nombre) || 'producto';
      while (products.some(x => x.id === nid)) nid += '-2';
      const orden = Math.max(0, ...products.map(x => x.orden)) + 1;
      closeSheet();
      return commit({ action: 'product', id: nid, product: { id: nid, orden, nombre, minimo, unidad, c1: null, c2: null, c3: null } });
    }
    if (k === 'delete') {
      if (!confirm(`¿Eliminar ${p.nombre}? Se borra también su recuento.`)) return;
      closeSheet();
      commit({ action: 'delete', id: p.id });
    }
  });
  $('#fUnit').value = p ? p.unidad : 'bolsas';
}

/* ---------- Acciones ---------- */
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
    return ok;
  }
}

function currentOrderText() {
  const lines = orderLines().filter(l => l.qty > 0);
  return lines.length ? orderText(lines) : '';
}

async function connect() {
  const url = ($('#apiInput').value || '').trim();
  if (!API_RE.test(url)) return toast('Esa URL no parece la de Google Apps Script');
  toast('Conectando…');
  save(K.api, url);
  let data;
  try { data = await api(); if (data.error) throw new Error(data.error); }
  catch (e) {
    localStorage.removeItem(K.api);
    return toast('No se pudo conectar. Revisa que el acceso sea "Cualquier usuario".');
  }
  const local = products.slice();
  mode = 'remote';
  loadedRemote = true;
  products = normalize(data.products);
  if (!products.length && confirm('La hoja está vacía. ¿Subo el inventario que hay en este móvil?')) {
    commit({ action: 'seed', products: local.length ? local : seedProducts() });
  }
  save(K.cache, products);
  setSync('ok');
  toast('Conectado ✓');
  document.activeElement.blur();
  render();
}

document.addEventListener('click', async e => {
  const tabBtn = e.target.closest('.tabs button');
  if (tabBtn) {
    ui.tab = tabBtn.dataset.tab; save(K.tab, ui.tab);
    render(); window.scrollTo(0, 0);
    return;
  }
  const b = e.target.closest('[data-act]');
  if (!b || sheetEl.contains(b)) return;
  const act = b.dataset.act;
  const id = b.dataset.id;
  const p = id && products.find(x => x.id === id);

  switch (act) {
    case 'sync': if (mode === 'remote') { setSync('loading'); refresh(); } else { ui.tab = 'ajustes'; render(); } break;
    case 'freezer': ui.freezer = b.dataset.f; render(); break;
    case 'inc': commit({ action: 'stock', id, freezer: ui.freezer, value: (num(p[ui.freezer]) || 0) + 1 }); break;
    case 'dec': commit({ action: 'stock', id, freezer: ui.freezer, value: Math.max(0, (num(p[ui.freezer]) || 0) - 1) }); break;
    case 'pad': openPad(id, ui.freezer); break;
    case 'assign':
      commit({ action: 'stock', id, freezer: b.dataset.f, value: 0 });
      toast(`${p.nombre} → ${FREEZERS.find(f => f.key === b.dataset.f).name}`);
      break;
    case 'addHere': openAddHere(); break;
    case 'goto': ui.tab = b.dataset.tab; save(K.tab, ui.tab); render(); window.scrollTo(0, 0); break;
    case 'oinc': case 'odec': {
      const l = orderLines().find(x => x.p.id === id);
      const qty = Math.max(0, Math.ceil(l.qty) + (act === 'oinc' ? 1 : -1));
      setOverride(id, qty, l.sug);
      render();
      break;
    }
    case 'resetOrder': localStorage.removeItem(K.over); render(); break;
    case 'copy': {
      const text = currentOrderText();
      if (await copyText(text)) { toast('Copiado. Pégalo en WhatsApp'); logOrder(text); }
      else toast('No se pudo copiar');
      break;
    }
    case 'whatsapp': {
      const text = currentOrderText();
      logOrder(text);
      window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
      break;
    }
    case 'connect': connect(); break;
    case 'disconnect':
      if (!confirm('Este móvil dejará de usar la hoja compartida y volverá a guardar solo aquí. ¿Seguro?')) return;
      localStorage.removeItem(K.api);
      mode = 'local';
      save(K.local, products);
      sync = { status: 'local', at: null };
      render();
      break;
    case 'shareLink': {
      const link = location.origin + location.pathname + '?api=' + encodeURIComponent(apiUrl());
      toast(await copyText(link) ? 'Enlace copiado. Mándaselo a tus compañeros' : 'No se pudo copiar');
      break;
    }
    case 'seedRemote': commit({ action: 'seed', products: seedProducts() }); break;
    case 'edit': openProduct(id); break;
    case 'newProduct': openProduct(null); break;
    case 'up': case 'down': {
      const i = Number(b.dataset.i), j = act === 'up' ? i - 1 : i + 1;
      const a = products[i], c = products[j];
      if (!a || !c) return;
      const oa = a.orden, oc = c.orden === oa ? oa + (act === 'up' ? -1 : 1) : c.orden;
      commit({ action: 'product', id: a.id, product: { id: a.id, orden: oc } });
      commit({ action: 'product', id: c.id, product: { id: c.id, orden: oa } });
      break;
    }
  }
});

document.addEventListener('change', e => {
  if (e.target.matches('[data-act="onlyMissing"]')) { ui.onlyMissing = e.target.checked; render(); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'nameInput') save(K.name, e.target.value.trim());
});

/* ---------- Arranque ---------- */
function boot() {
  if (mode === 'local') {
    products = normalize(load(K.local, null) || seedProducts());
    save(K.local, products);
  } else {
    products = normalize(load(K.cache, []));
    queue.forEach(op => applyOp(products, op));
    refresh();
    flush();
  }
  render();
  setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  window.addEventListener('online', () => { flush(); refresh(); });
}
boot();
