/* ============================================================
   CONFIGURACIÓ — tot el que cal canviar és aquí
   ============================================================ */
const API_URL = 'https://script.google.com/macros/s/AKfycbwhZ1WXy5NV079UfS8hdIChg-5VjVDLGegrSRld0cb40Y4PYgsL_M6jRfGaSo_EbCJT/exec'; // buit = mode demo

const CONFIG = {
  titol: 'La Porra del 29-N',
  subtitol: 'Eleccions generals',
  tancamentPerDefecte: '2026-11-29T20:00:00+01:00',
  // Guanya qui suma més punts. Els `id` són els noms de les files de resultats a la pestanya Config.
  preguntes: [
    { id: 'guanya',    tipus: 'opcio', text: 'Qui guanya les eleccions?', opcions: ['PP', 'PSOE', 'Un altre'], punts: 1 },
    { id: 'bloc',      tipus: 'opcio', text: 'Quin bloc suma majoria absoluta (176)?', opcions: ['PP-Vox', 'PSOE i altres', 'Cap'], etiquetes: { Cap: 'Caldrà Junts / PNB per formar majoria' }, punts: 1,
      ajuda: 'PSOE i altres: PSOE + Front Ampli + Podemos + ERC + Bildu + BNG. Junts / PNB: cap dels dos blocs hi arriba i necessitaran Junts i el PNB.' },
    { id: 'absoluta',  tipus: 'opcio', text: 'PP i Vox tindran majoria absoluta (176) per si sols?', opcions: ['Sí', 'No'], punts: 1 },
    { id: 'catalunya', tipus: 'opcio', text: 'Qui guanya a Catalunya?', opcions: ['PSC', 'ERC', 'Junts', 'PP', 'Un altre'], punts: 1 },
    { id: 'escons', tipus: 'escons', text: 'Escons a Catalunya', total: 48, punts: 1,
      ajuda: 'Reparteix els 48 escons. 1 punt per cada candidatura que encertis exacta.',
      partits: [
        { id: 'PSC',    nom: 'PSC',                color: '#E73B39' },
        { id: 'ERC',    nom: 'ERC',                color: '#FFB232' },
        { id: 'Junts',  nom: 'Junts',              color: '#00C3B2' },
        { id: 'Comuns', nom: 'Comuns-Front Ampli', color: '#C8235E' },
        { id: 'PP',     nom: 'PP',                 color: '#1D84CE' },
        { id: 'Vox',    nom: 'Vox',                color: '#63BE21' },
        { id: 'Alhora', nom: 'Alhora',             color: '#E4572E' },
        { id: 'Altres', nom: 'Altres',             color: '#9AA0A6' },
      ] },
  ],
  // Participacions: només serveixen per desfer empats (suma de les dues diferències).
  desempats: [
    { id: 'participacio_es', text: 'Participació a Espanya (%)', min: 0, max: 100, pas: 0.1, inicial: 66,
      ajuda: 'També serveix per desfer empats.' },
    { id: 'participacio', text: 'Participació a Catalunya (%)', min: 0, max: 100, pas: 0.1, inicial: 62,
      ajuda: 'Només serveix per desfer empats: guanya qui s\'hi acosta més.' },
  ],
  colors: {
    PP: '#1D84CE', PSOE: '#E30613', PSC: '#E73B39', ERC: '#FFB232', Junts: '#00C3B2',
    'PP-Vox': '#1D84CE', 'PSOE i altres': '#E30613',
    'Sí': '#10B981', No: '#64748B', Cap: '#A78BFA', 'Un altre': '#94A3B8',
  },
};

/* ============================================================ */

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => String(v).replace('.', ',');
const norm = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
// Ordre en què surten les preguntes al formulari i a les respostes (primer Catalunya, després Espanya)
const ORDRE = ['catalunya', 'escons', 'participacio', 'guanya', 'bloc', 'absoluta', 'participacio_es'];
const totesPreguntes = [...CONFIG.preguntes, ...CONFIG.desempats.map(d => ({ ...d, tipus: 'numero', esDesempat: true }))]
  .sort((a, b) => (ORDRE.indexOf(a.id) + 1 || 99) - (ORDRE.indexOf(b.id) + 1 || 99));

let estat = null;
let timer = null;

/* ---------- API (mode demo si no hi ha URL) ---------- */

// Lectura directa del full (cal que el full estigui compartit com a "Qualsevol persona amb l'enllaç: lector").
// Serveix per mostrar les respostes encara que l'Apps Script les amagui.
const SHEET_IDS = ['1rNa55BszqHNb81dRRPH16UibWu4-GsNfVv7TB0M1SDg', '1TyOPy5OtphLaCdUSwtkZAjbmlAQua8qV76u99RlaOC0'];
const sheetCSV = id => `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&sheet=Pronostics`;

function parseCSV(text) {
  const files = []; let fila = [], camp = '', cometes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (cometes) {
      if (c === '"' && text[i + 1] === '"') { camp += '"'; i++; }
      else if (c === '"') cometes = false;
      else camp += c;
    } else if (c === '"') cometes = true;
    else if (c === ',') { fila.push(camp); camp = ''; }
    else if (c === '\n') { fila.push(camp); files.push(fila); fila = []; camp = ''; }
    else if (c !== '\r') camp += c;
  }
  if (camp || fila.length) { fila.push(camp); files.push(fila); }
  return files;
}

async function completaDesDelFull(d) {
  if (!d.pronostics?.some(p => p.pronostic == null)) return d;
  const map = new Map();
  for (const id of SHEET_IDS) {
    try {
      const r = await fetch(sheetCSV(id), { cache: 'no-store' });
      if (!r.ok) continue;
      parseCSV(await r.text()).slice(1).forEach(f => {
        const json = f.find(c => c.trim().startsWith('{'));
        const nom = f[1];
        if (nom && json && !map.has(nom.trim().toLowerCase())) { try { map.set(nom.trim().toLowerCase(), JSON.parse(json)); } catch {} }
      });
      if (d.pronostics.every(p => p.pronostic || map.has(p.nom.trim().toLowerCase()))) break;
    } catch (err) { console.warn('No es pot llegir el full', id, err); }
  }
  d.pronostics = d.pronostics.map(p => p.pronostic ? p : { ...p, pronostic: map.get(p.nom.trim().toLowerCase()) || null });
  return d;
}

// Afegeix resultats que l'Apps Script desplegat no coneix (p. ex. participacio_es), llegint la pestanya Config.
async function completaResultats(d) {
  if (!d.tancat) return d;
  // Claus que esperem a Config: preguntes d'opció, participacions i "escons X"
  const escQ = CONFIG.preguntes.find(q => q.tipus === 'escons');
  const opcions = CONFIG.preguntes.filter(q => q.tipus === 'opcio').map(q => q.id);
  const nums = CONFIG.desempats.map(x => x.id);
  const falten = [...opcions, ...nums].some(k => d.resultats?.[k] == null) ||
    (escQ && escQ.partits.some(p => d.resultats?.[escQ.id]?.[p.id] == null));
  if (!falten) return d;
  for (const id of SHEET_IDS) {
    try {
      const r = await fetch(sheetCSV(id).replace('sheet=Pronostics', 'sheet=Config'), { cache: 'no-store' });
      if (!r.ok) continue;
      const cfg = new Map(parseCSV(await r.text()).map(f => [String(f[0]).trim().toLowerCase(), String(f[1] ?? '').trim()]));
      if (!cfg.has('tancament')) continue;
      const set = (k, v) => { d.resultats = d.resultats || {}; if (d.resultats[k] == null) d.resultats[k] = v; };
      opcions.forEach(k => { const v = cfg.get(k); if (v) set(k, v); });
      nums.forEach(k => { const v = cfg.get(k); if (v && !Number.isNaN(Number(v.replace(',', '.')))) set(k, Number(v.replace(',', '.'))); });
      if (escQ) escQ.partits.forEach(p => {
        const v = cfg.get(('escons ' + p.id).toLowerCase());
        if (v !== undefined && v !== '' && !Number.isNaN(Number(v))) {
          d.resultats = d.resultats || {};
          d.resultats[escQ.id] = d.resultats[escQ.id] || {};
          if (d.resultats[escQ.id][p.id] == null) d.resultats[escQ.id][p.id] = Number(v);
        }
      });
      break;
    } catch (err) { console.warn('No es pot llegir Config', id, err); }
  }
  return d;
}

// Resultats del 29-N (Ministeri de l'Interior, 99,99% escrutat). El que hi hagi a Config del full té prioritat.
const RESULTATS_FIXATS = {
  catalunya: 'PSC', participacio: 77.24,
  escons: { PSC: 15, ERC: 11, Junts: 5, Comuns: 3, PP: 9, Vox: 5, Alhora: 0, Altres: 0 },
  guanya: 'PP', bloc: 'PP-Vox', absoluta: 'Sí', participacio_es: 79.52,
};
function completaFixats(d) {
  if (!d.tancat) return d;
  const buit = v => v == null || String(v).trim() === '';
  const r = d.resultats = d.resultats || {};
  Object.entries(RESULTATS_FIXATS).forEach(([k, v]) => {
    if (typeof v === 'object') {
      r[k] = r[k] || {};
      Object.entries(v).forEach(([p, n]) => { if (buit(r[k][p])) r[k][p] = n; });
    } else if (buit(r[k])) r[k] = v;
  });
  return d;
}

async function apiGet() {
  if (!API_URL) return demo.get();
  const r = await fetch(API_URL, { cache: 'no-store' });
  return completaFixats(await completaResultats(await completaDesDelFull(await r.json())));
}

async function apiPost(payload) {
  if (!API_URL) return demo.post(payload);
  const r = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // evita el preflight CORS
    body: JSON.stringify(payload),
  });
  return r.json();
}

const demo = (() => {
  // ?demo=tancat → porra tancada · ?demo=resultats → nit electoral
  const mode = new URLSearchParams(location.search).get('demo');
  const inventa = seed => {
    const o = {};
    CONFIG.preguntes.forEach((q, i) => {
      const r = Math.abs(Math.sin(seed * 7.3 + i * 2.1));
      if (q.tipus === 'escons') {
        const base = [19, 7, 7, 6, 6, 3, 0, 0];
        const e = {}; q.partits.forEach((p, j) => { e[p.id] = base[j] || 0; });
        const a = q.partits[Math.floor(r * 4)].id, b = q.partits[Math.floor(r * 7 + 1) % 6].id;
        if (a !== b && e[b] > 1) { e[a] += 2; e[b] -= 2; }
        o[q.id] = e;
      } else o[q.id] = q.tipus === 'opcio' ? q.opcions[Math.floor(r * q.opcions.length)] : Math.round(q.min + r * 10);
    });
    CONFIG.desempats.forEach((d, k) => { o[d.id] = Math.round(((k ? 62 : 66) + 6 * Math.sin(seed + k)) * 10) / 10; });
    return o;
  };
  const base = ['Marta', 'Pau', 'Laia', 'Jordi', 'Núria'].map((nom, i) => ({ nom, pronostic: inventa(i + 1) }));
  const llegeix = () => { try { return JSON.parse(store.get('porra-demo-v3')) || base; } catch { return base; } };
  const desa = l => store.set('porra-demo-v3', JSON.stringify(l));
  const tanc = mode ? new Date(Date.now() - 36e5).toISOString() : CONFIG.tancamentPerDefecte;
  return {
    async get() {
      const tancat = new Date() > new Date(tanc);
      return {
        ok: true, demo: true, tancament: tanc, tancat,
        resultats: mode === 'resultats' ? inventa(2.4) : null,
        pronostics: llegeix().map(p => ({ nom: p.nom, pronostic: p.pronostic })),
      };
    },
    async post({ nom, pronostic }) {
      if (new Date() > new Date(tanc)) return { ok: false, error: 'La porra ja està tancada.' };
      const l = llegeix();
      if (l.some(p => p.nom.toLowerCase() === nom.toLowerCase())) return { ok: false, error: 'Ja hi ha un pronòstic amb aquest nom i no es pot modificar. Si és un error, demana a l\'organitzador que l\'esborri.' };
      l.push({ nom, pronostic });
      desa(l);
      return { ok: true };
    },
  };
})();

/* ---------- Puntuació (més punts = millor) ---------- */

function puntsPregunta(q, pron, res) {
  if (res == null || res === '' || pron == null) return null; // encara sense resultat
  if (q.tipus === 'opcio') return norm(pron) === norm(res) ? q.punts : 0;
  if (q.tipus === 'escons') return q.partits.filter(p => res[p.id] != null && Number(pron[p.id]) === Number(res[p.id])).length * q.punts;
  const d = Math.abs(Number(pron) - Number(res));
  return d === 0 ? q.exacte : d === 1 ? q.perUn : 0;
}

function puntua(pron, res) {
  let punts = 0;
  const detall = {};
  CONFIG.preguntes.forEach(q => {
    const p = puntsPregunta(q, pron?.[q.id], res[q.id]);
    detall[q.id] = p;
    punts += p || 0;
  });
  let desempat = 0, algun = false;
  CONFIG.desempats.forEach(d => {
    if (res[d.id] == null || res[d.id] === '') return;
    algun = true;
    desempat += pron?.[d.id] != null ? Math.abs(Number(pron[d.id]) - Number(res[d.id])) : 100;
  });
  if (!algun) desempat = Infinity;
  return { punts, detall, desempat };
}

function classificacio() {
  return estat.pronostics
    .filter(p => p.pronostic)
    .map(p => ({ ...p, ...puntua(p.pronostic, estat.resultats) }))
    .sort((a, b) => b.punts - a.punts || a.desempat - b.desempat || a.nom.localeCompare(b.nom))
    .map((p, i, arr) => {
      const prev = arr[i - 1];
      p.pos = prev && prev.punts === p.punts && prev.desempat === p.desempat ? prev.pos : i + 1;
      return p;
    });
}

/* ---------- Portada ---------- */

function renderPortada() {
  if (!$('#compte')) return;
  $('#titol').textContent = CONFIG.titol;
  $('#subtitol').textContent = CONFIG.subtitol;
  const t = new Date(estat.tancament);
  $('#data-tancament').textContent = t.toLocaleString('ca-ES', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
  document.body.dataset.fase = estat.resultats ? 'resultats' : estat.tancat ? 'tancat' : 'obert';
  $('#demo-avis').hidden = !estat.demo;
  compteEnrere();
}

function compteEnrere() {
  clearInterval(timer);
  const t = new Date(estat.tancament).getTime();
  const pinta = () => {
    let ms = t - Date.now();
    if (ms <= 0) {
      clearInterval(timer);
      $('#compte').innerHTML = estat.resultats
        ? '<p class="compte-fi">Ja tenim resultats. Mira la classificació.</p>'
        : '<p class="compte-fi">La porra està tancada. Ara toca esperar el recompte.</p>';
      if (!estat.tancat) carrega();
      return;
    }
    const d = Math.floor(ms / 864e5); ms -= d * 864e5;
    const h = Math.floor(ms / 36e5); ms -= h * 36e5;
    const m = Math.floor(ms / 6e4); ms -= m * 6e4;
    const s = Math.floor(ms / 1e3);
    const u = (n, l) => `<div><b>${String(n).padStart(2, '0')}</b><span>${l}</span></div>`;
    $('#compte').innerHTML = `<div class="compte-xifres">${d ? u(d, d === 1 ? 'dia' : 'dies') : ''}${u(h, 'hores')}${u(m, 'min')}${u(s, 'seg')}</div>`;
  };
  pinta();
  timer = setInterval(pinta, 1000);
}

/* ---------- Formulari ---------- */

function renderFormulari() {
  if (!$('#form')) return;
  let n = 0;
  const SEPARADORS = { catalunya: 'Catalunya', guanya: 'Espanya' };
  $('#preguntes').innerHTML = totesPreguntes.map(q => {
    const sep = SEPARADORS[q.id] ? `<h3 class="separador">${SEPARADORS[q.id]}</h3>` : '';
    return sep + htmlPregunta(q, q.esDesempat ? '★' : ++n);
  }).join('');
  function htmlPregunta(q, etiqueta) {
    const cap = `<legend><span class="num">${etiqueta}</span>${esc(q.text)}</legend>
      ${q.ajuda ? `<p class="ajuda">${esc(q.ajuda)}</p>` : ''}`;
    if (q.tipus === 'opcio') return `
      <fieldset class="pregunta">${cap}
        <div class="opcions">${q.opcions.map(o => `
          <label style="--c:${CONFIG.colors[o] || 'var(--ink)'}"><input type="radio" name="q-${q.id}" value="${esc(o)}"><span>${esc(etq(q, o))}</span></label>`).join('')}
        </div>
      </fieldset>`;
    if (q.tipus === 'escons') return `
      <fieldset class="pregunta escons" data-q="${q.id}">${cap}
        <div class="hemi-viu"></div>
        <p class="suma" aria-live="polite"></p>
        <div class="partits">${q.partits.map(p => `
          <div class="partit" style="--c:${p.color}">
            <label for="q-${q.id}-${p.id}"><i></i>${esc(p.nom)}</label>
            <div class="stepper">
              <button type="button" data-pas="-1" aria-label="Treu un escó a ${esc(p.nom)}">−</button>
              <input id="q-${q.id}-${p.id}" data-escons="${q.id}" type="number" inputmode="numeric" min="0" max="${q.total}" value="" placeholder="0">
              <button type="button" data-pas="1" aria-label="Afegeix un escó a ${esc(p.nom)}">+</button>
            </div>
          </div>`).join('')}
        </div>
      </fieldset>`;
    if (q.esDesempat) return `
      <fieldset class="pregunta">${cap}
        <div class="slider">
          <output id="o-${q.id}" class="slider-val">${num((q.inicial ?? 50).toFixed(1))}%</output>
          <input id="q-${q.id}" type="range" min="${q.min}" max="${q.max}" step="${q.pas}" value="${q.inicial ?? 50}" aria-label="${esc(q.text)}">
          <div class="slider-escala"><span>0%</span><span>50%</span><span>100%</span></div>
        </div>
      </fieldset>`;
    return `
      <fieldset class="pregunta">${cap}
        <div class="stepper gran">
          <button type="button" data-pas="-1" aria-label="Un menys">−</button>
          <input id="q-${q.id}" type="number" inputmode="numeric" min="${q.min}" max="${q.max}" value="${q.inicial ?? q.min}">
          <button type="button" data-pas="1" aria-label="Un més">+</button>
        </div>
      </fieldset>`;
  }


  $('#preguntes').addEventListener('click', e => {
    const b = e.target.closest('button[data-pas]');
    if (!b) return;
    const inp = b.parentElement.querySelector('input');
    inp.value = Math.max(Number(inp.min), Math.min(Number(inp.max), (Number(inp.value) || 0) + Number(b.dataset.pas)));
    actualitzaEscons();
  });
  $('#preguntes').addEventListener('input', e => {
    if (e.target.type === 'range') {
      const v = Number(e.target.value);
      $(`#o-${e.target.id.slice(2)}`).textContent = `${num(v.toFixed(1))}%`;
      e.target.style.setProperty('--p', `${v}%`);
    }
    actualitzaEscons();
  });
  $$range();
  actualitzaEscons();
  $('#form').addEventListener('submit', envia);
  // En tocar un camp d'escons, si val 0 es buida perquè no quedi "05"
  $('#preguntes').addEventListener('focusin', e => {
    if (e.target.matches('input[data-escons]')) { if (e.target.value === '0') e.target.value = ''; else e.target.select(); }
  });
}

function actualitzaEscons() {
  const v = llegeixForm();
  CONFIG.preguntes.filter(q => q.tipus === 'escons').forEach(q => {
    const fs = $(`fieldset[data-q="${q.id}"]`);
    const suma = sumaEscons(q, v[q.id]);
    const falta = q.total - suma;
    fs.querySelector('.hemi-viu').innerHTML = semicercle(q, v[q.id], `${suma}`, `de ${q.total}`);
    const el = fs.querySelector('.suma');
    el.textContent = falta === 0 ? 'Repartits tots els escons ✓' : falta > 0 ? `En falten ${falta}` : `En sobren ${-falta}`;
    el.dataset.ok = falta === 0;
  });
}

const sumaEscons = (q, e) => q.partits.reduce((a, p) => a + (Number(e?.[p.id]) || 0), 0);

function semicercle(q, valors, centre, sub) {
  const L = Math.PI * 50;
  let acum = 0;
  const arcs = q.partits.map(p => {
    const n = Number(valors?.[p.id]) || 0;
    if (!n) return '';
    const llarg = n / q.total * L;
    const el = `<path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="${p.color}" stroke-width="22"
      stroke-dasharray="${llarg} ${L + 1}" stroke-dashoffset="${-acum}"><title>${esc(p.nom)}: ${n}</title></path>`;
    acum += llarg;
    return el;
  }).join('');
  return `<svg viewBox="-2 0 124 66" class="semi" role="img" aria-label="Repartiment d'escons">
    <path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="#EEE9F7" stroke-width="22"/>${arcs}
    <text x="60" y="52" text-anchor="middle" class="semi-n">${esc(centre)}</text>
    <text x="60" y="63" text-anchor="middle" class="semi-s">${esc(sub)}</text></svg>`;
}

function blocEscons(q, valors, real, decimals) {
  const fmt = n => decimals ? num((Math.round(n * 10) / 10).toString()) : n;
  return `<div class="escons-res">${semicercle(q, valors, q.total, 'escons')}
    <ul class="fg-llegenda">${q.partits.map(p => {
      const v = Number(valors?.[p.id]) || 0;
      const ok = real && real[p.id] != null && Number(real[p.id]) === v;
      return `<li class="${ok ? 'real' : ''}"><i style="background:${p.color}"></i><span>${esc(p.nom)}${ok ? ' ✓' : ''}</span><b>${fmt(v)}</b></li>`;
    }).join('')}</ul></div>`;
}

function $$range() {
  document.querySelectorAll('#preguntes input[type=range]').forEach(r => r.style.setProperty('--p', `${(r.value - r.min) / (r.max - r.min) * 100}%`));
}

function llegeixForm() {
  const o = {};
  totesPreguntes.forEach(q => {
    if (q.tipus === 'opcio') {
      const r = $(`input[name="q-${q.id}"]:checked`);
      if (r) o[q.id] = r.value;
    } else if (q.tipus === 'escons') {
      o[q.id] = {};
      q.partits.forEach(p => { o[q.id][p.id] = Math.max(0, Math.round(Number($(`#q-${q.id}-${p.id}`).value) || 0)); });
    } else {
      const v = $(`#q-${q.id}`).value.trim().replace(',', '.');
      if (v !== '') o[q.id] = Number(v);
    }
  });
  return o;
}

async function envia(e) {
  e.preventDefault();
  const msg = $('#form-msg');
  const avisa = (t, focus) => { msg.className = 'msg error'; msg.textContent = t; focus?.focus(); };
  const nom = $('#nom').value.trim().replace(/\s+/g, ' ');
  const pronostic = llegeixForm();

  if (!nom) return avisa('Posa el teu nom.', $('#nom'));
  for (const q of totesPreguntes) {
    const v = pronostic[q.id];
    if (v == null || Number.isNaN(v)) return avisa(`Falta respondre: ${q.text}`, $(`[name="q-${q.id}"], #q-${q.id}`));
    if (q.tipus === 'escons' && sumaEscons(q, v) !== q.total) return avisa(`${q.text}: han de sumar ${q.total} (ara en tens ${sumaEscons(q, v)}).`, $(`#q-${q.id}-${q.partits[0].id}`));
    if (q.tipus === 'numero' && (v < q.min || v > q.max)) return avisa(`${q.text} Ha d'estar entre ${q.min} i ${q.max}.`, $(`#q-${q.id}`));
  }

  if (estat?.pronostics?.some(p => p.nom.trim().toLowerCase() === nom.toLowerCase()))
    return avisa('Ja hi ha un pronòstic amb aquest nom i no es pot modificar. Si és un error, demana a l\'organitzador que l\'esborri.', $('#nom'));

  const btn = $('#enviar');
  btn.disabled = true; btn.textContent = 'Enviant…';
  try {
    const r = await apiPost({ nom, pronostic });
    if (!r.ok) return avisa(r.error || 'No s\'ha pogut desar.');
    store.set('porra-jo', JSON.stringify({ nom }));
    msg.className = 'msg ok';
    msg.innerHTML = 'Fet! Ja ets a la porra. <a href="gent.html">Mira què ha votat la gent →</a>';
    await carrega();
  } catch (err) {
    avisa('Hi ha hagut un problema de connexió. Torna-ho a provar.');
  } finally {
    btn.disabled = false; btn.textContent = 'Envia';
  }
}

/* ---------- Targeta visual per persona ---------- */

const etq = (q, v) => q?.etiquetes?.[v] || String(v);
const CURT = { catalunya: 'Guanya a Cat.', guanya: 'Guanya a Esp.', bloc: 'Bloc amb 176', absoluta: 'PP+Vox sols', participacio: 'Part. Cat.', participacio_es: 'Part. Esp.' };

function targetaPersona(p) {
  const v = p.pronostic || {};
  const escons = CONFIG.preguntes.find(q => q.tipus === 'escons');
  const xips = totesPreguntes.filter(q => q.tipus !== 'escons' && v[q.id] != null && v[q.id] !== '').map(q => {
    const val = q.esDesempat ? `${num(Number(v[q.id]).toFixed(1))}%` : etq(q, v[q.id]);
    const color = CONFIG.colors[v[q.id]] || (q.esDesempat ? '#7C3AED' : '#5E5876');
    return `<li><span class="xl">${esc(CURT[q.id] || q.text)}</span><span class="xv" style="--c:${color}">${esc(val)}</span></li>`;
  }).join('');
  const mini = escons && v[escons.id] ? `<div class="pt-escons">${semicercle(escons, v[escons.id], '', '')}
      <ul class="pt-llegenda">${escons.partits.filter(x => Number(v[escons.id][x.id])).map(x =>
        `<li><i style="background:${x.color}"></i>${esc(x.nom.split('-')[0])} <b>${v[escons.id][x.id]}</b></li>`).join('')}</ul></div>` : '';
  const inicial = esc(p.nom.trim().charAt(0).toUpperCase());
  return `<article class="pt">
    <header><span class="pt-av">${inicial}</span><h3>${esc(p.nom)}</h3></header>
    ${mini}
    <ul class="pt-xips">${xips}</ul>
  </article>`;
}

/* ---------- Formatgets: què ha votat la gent ---------- */

const PALETA = ['#00C3B2', '#7C3AED', '#F59E0B', '#EC4899', '#3B82F6', '#10B981', '#EF4444', '#64748B'];

function formatget(trossos, centre, sub) {
  const total = trossos.reduce((a, t) => a + t.n, 0) || 1;
  const C = 2 * Math.PI * 40;
  let acum = 0;
  const arcs = trossos.map(t => {
    const llarg = t.n / total * C;
    const el = `<circle r="40" cx="60" cy="60" fill="none" stroke="${t.color}" stroke-width="20"
      stroke-dasharray="${llarg} ${C - llarg}" stroke-dashoffset="${-acum}" transform="rotate(-90 60 60)"><title>${esc(t.label)}: ${t.n}</title></circle>`;
    acum += llarg;
    return el;
  }).join('');
  return `<svg viewBox="0 0 120 120" class="donut" role="img">
    <circle r="40" cx="60" cy="60" fill="none" stroke="#EEE9F7" stroke-width="20"/>${arcs}
    <text x="60" y="60" text-anchor="middle" class="donut-n">${esc(centre)}</text>
    <text x="60" y="76" text-anchor="middle" class="donut-s">${esc(sub)}</text></svg>`;
}

function renderFormatgets() {
  if (!$('#formatgets')) return;
  const l = estat.pronostics.filter(p => p.pronostic);
  const nota = $('#formatgets-nota');
  if (!l.length) { $('#llista-formatgets').innerHTML = ''; if ($('#llista-persones')) $('#llista-persones').innerHTML = ''; nota.textContent = 'Encara no ha jugat ningú.'; return; }
  if ($('#llista-persones')) $('#llista-persones').innerHTML = l.map(targetaPersona).join('');
  nota.textContent = `Com han respost les ${l.length} persones que han jugat.`;
  const res = estat.resultats || {};
  $('#llista-formatgets').innerHTML = totesPreguntes.filter(q => !q.esDesempat).map(q => {
    if (q.tipus === 'escons') {
      const mitjana = {};
      q.partits.forEach(p => { mitjana[p.id] = l.reduce((a, x) => a + (Number(x.pronostic[q.id]?.[p.id]) || 0), 0) / l.length; });
      const real = res[q.id];
      return `<article class="fg fg-ample">
        <h3>${esc(q.text)}${real ? ': resultat' : ': mitjana de la gent'}</h3>
        ${real ? blocEscons(q, real) : blocEscons(q, mitjana, null, true)}
        ${real ? `<p class="nota">Mitjana de la gent: ${q.partits.map(p => `${esc(p.nom)} ${num((Math.round(mitjana[p.id] * 10) / 10).toString())}`).join(' · ')}</p>` : ''}
      </article>`;
    }
    const compte = new Map();
    l.forEach(p => { const v = p.pronostic[q.id]; if (v != null) compte.set(String(v), (compte.get(String(v)) || 0) + 1); });
    let claus = q.tipus === 'opcio' ? q.opcions.filter(o => compte.has(o)) : [...compte.keys()].sort((a, b) => a - b);
    const trossos = claus.map((k, i) => ({ label: k, n: compte.get(k), color: CONFIG.colors[k] || PALETA[i % PALETA.length] }));
    const top = [...trossos].sort((a, b) => b.n - a.n)[0];
    const real = res[q.id] != null && res[q.id] !== '' ? ((q.opcions || claus).find(k => norm(k) === norm(res[q.id])) ?? String(res[q.id])) : null;
    const encerts = real ? (compte.get(real) || 0) : null;
    const centre = real ? `${Math.round(encerts / l.length * 100)}%` : `${Math.round(top.n / l.length * 100)}%`;
    const sub = real ? (q.tipus === 'opcio' ? 'encerten' : 'exactes') : top.label;
    return `<article class="fg">
      <h3>${esc(q.text)}</h3>
      <div class="fg-cos">
        ${formatget(trossos, centre, sub)}
        <ul class="fg-llegenda">${trossos.map(t => `<li class="${real === t.label ? 'real' : ''}"><i style="background:${t.color}"></i><span>${esc(etq(q, t.label))}${real === t.label ? ' ✓' : ''}</span><b>${t.n}</b></li>`).join('')}</ul>
      </div>
    </article>`;
  }).join('') + CONFIG.desempats.map(d => {
    const pcs = l.map(p => p.pronostic[d.id]).filter(v => v != null && v !== '').map(Number).filter(n => !Number.isNaN(n));
    if (!pcs.length) return '';
    const mitjana = pcs.reduce((a, b) => a + b, 0) / pcs.length;
    const real = res[d.id];
    return `<article class="fg fg-pct"><h3>${esc(d.text)}</h3>
      <p><b>${num(mitjana.toFixed(1))}%</b> de mitjana${real != null && real !== '' ? ` · real <b>${num(real)}%</b>` : ''}</p>
      <p class="nota">Entre ${num(Math.min(...pcs))}% i ${num(Math.max(...pcs))}%</p></article>`;
  }).join('');
}

/* ---------- Participants i classificació ---------- */

function respostes(pron, detall) {
  return `<ul class="respostes">${totesPreguntes.filter(q => pron?.[q.id] != null).map(q => {
    const p = detall?.[q.id];
    const marca = p == null ? '' : p > 0 ? `<span class="encert">+${p}</span>` : '<span class="fallada">0</span>';
    if (q.tipus === 'escons') return `<li class="li-escons"><span>${esc(q.text)}</span><b></b>${marca}${blocEscons(q, pron[q.id], detall ? estat.resultats?.[q.id] : null)}</li>`;
    return `<li><span>${esc(q.text)}</span><b>${esc(q.tipus === 'opcio' ? etq(q, pron[q.id]) : num(pron[q.id]))}${q.esDesempat ? '%' : ''}</b>${marca}</li>`;
  }).join('')}</ul>`;
}

function renderParticipants() {
  if (!$('#llista-participants')) return;
  const l = estat.pronostics;
  $('#n-participants').textContent = l.length;
  const cont = $('#llista-participants');
  if (!l.length) { cont.innerHTML = '<p class="buit">Encara no ha jugat ningú. Sigues el primer!</p>'; return; }
  if (!estat.tancat) {
    cont.innerHTML = `<ul class="xips">${l.map(p => `<li>${esc(p.nom)}</li>`).join('')}</ul>
      <p class="nota"><a href="gent.html">Mira què ha respost cadascú →</a></p>`;
    return;
  }
  cont.innerHTML = l.map(p => `<details class="pron"><summary>${esc(p.nom)}</summary>${respostes(p.pronostic)}</details>`).join('');
}

function renderClassificacio() {
  if (!$('#classificacio')) return;
  $('#classificacio').hidden = !estat.resultats;
  if (!estat.resultats) return;
  const max = CONFIG.preguntes.reduce((a, q) => a + (q.tipus === 'escons' ? q.partits.length * q.punts : (q.punts || q.exacte || 0)), 0);
  $('#regles').textContent = `Guanya qui suma més punts (màxim ${max}). Si hi ha empat, qui s'acosta més a les participacions.`;
  $('#resultat-real').innerHTML = respostes(estat.resultats);
  $('#ranquing').innerHTML = classificacio().map(p => `
    <li class="fila${p.pos === 1 ? ' guanya' : ''}">
      <details>
        <summary>
          <span class="pos">${p.pos}</span>
          <span class="qui">${esc(p.nom)}</span>
          <span class="punts"><b>${p.punts}</b> ${p.punts === 1 ? 'punt' : 'punts'}</span>
        </summary>
        ${respostes(p.pronostic, p.detall)}
      </details>
    </li>`).join('');
}

async function carrega() {
  try {
    const d = await apiGet();
    if (d.ok === false) throw new Error(d.error);
    estat = { ...d, tancament: d.tancament || CONFIG.tancamentPerDefecte };
    document.body.dataset.fase = estat.resultats ? 'resultats' : estat.tancat ? 'tancat' : 'obert';
    $('#demo-avis').hidden = !estat.demo;
    renderPortada();
    renderParticipants();
    renderClassificacio();
    renderFormatgets();
    if (window.renderRanking) window.renderRanking();
    $('#error-carrega').hidden = true;
  } catch (err) {
    console.error(err);
    $('#error-carrega').hidden = false;
    if ($('#formatgets-nota')) $('#formatgets-nota').textContent = '';
  }
}

if (!document.body.classList.contains('pagina-gent')) document.title = CONFIG.titol;
renderFormulari();
carrega();
