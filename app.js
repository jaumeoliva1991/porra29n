/* ============================================================
   CONFIGURACIÓ — tot el que cal canviar és aquí
   ============================================================ */
const API_URL = 'https://script.google.com/macros/s/AKfycbwhZ1WXy5NV079UfS8hdIChg-5VjVDLGegrSRld0cb40Y4PYgsL_M6jRfGaSo_EbCJT/exec'; // buit = mode demo

const CONFIG = {
  titol: 'La Porra del 29-N',
  subtitol: 'Eleccions generals',
  tancamentPerDefecte: '2026-11-29T09:00:00+01:00',
  // Guanya qui suma més punts. Els `id` són els noms de les files de resultats a la pestanya Config.
  preguntes: [
    { id: 'guanya',    tipus: 'opcio', text: 'Qui guanya les eleccions?', opcions: ['PP', 'PSOE', 'Un altre'], punts: 1 },
    { id: 'absoluta',  tipus: 'opcio', text: 'Té majoria absoluta (176) tot sol?', opcions: ['Sí', 'No'], punts: 1 },
    { id: 'bloc',      tipus: 'opcio', text: 'Quin bloc suma majoria absoluta?', opcions: ['Dretes', 'Esquerres', 'Cap'], punts: 1,
      ajuda: 'Dretes: PP + Vox + UPN + SALF. Esquerres: PSOE + Front Ampli + Podemos + ERC + Bildu + BNG. Junts, PNB i CC no compten.' },
    { id: 'catalunya', tipus: 'opcio', text: 'Qui guanya a Catalunya?', opcions: ['PSC', 'ERC', 'Junts', 'PP', 'Un altre'], punts: 1 },
    { id: 'junts',     tipus: 'numero', text: 'Quants escons traurà Junts?', min: 0, max: 15, inicial: 7, exacte: 2, perUn: 1,
      ajuda: '2 punts si l\'encertes exacte, 1 si falles per un.' },
  ],
  desempat: { id: 'participacio', text: 'Participació a Espanya (%)', min: 0, max: 100, pas: 0.1,
    ajuda: 'Només serveix per desfer empats: guanya qui s\'hi acosta més.' },
  colors: {
    PP: '#1D84CE', PSOE: '#E30613', PSC: '#E73B39', ERC: '#FFB232', Junts: '#00C3B2',
    Dretes: '#1D84CE', Esquerres: '#E30613',
  },
};

/* ============================================================ */

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => String(v).replace('.', ',');
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
const totesPreguntes = [...CONFIG.preguntes, { ...CONFIG.desempat, tipus: 'numero', esDesempat: true }];

let estat = null;
let timer = null;

/* ---------- API (mode demo si no hi ha URL) ---------- */

async function apiGet() {
  if (!API_URL) return demo.get();
  const r = await fetch(API_URL, { cache: 'no-store' });
  return r.json();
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
      o[q.id] = q.tipus === 'opcio' ? q.opcions[Math.floor(r * q.opcions.length)] : Math.round(q.min + r * 10);
    });
    o[CONFIG.desempat.id] = Math.round((62 + 6 * Math.sin(seed)) * 10) / 10;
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
        pronostics: llegeix().map(p => ({ nom: p.nom, pronostic: tancat ? p.pronostic : null })),
      };
    },
    async post({ nom, pronostic }) {
      if (new Date() > new Date(tanc)) return { ok: false, error: 'La porra ja està tancada.' };
      const l = llegeix();
      const i = l.findIndex(p => p.nom.toLowerCase() === nom.toLowerCase());
      if (i >= 0) l[i].pronostic = pronostic; else l.push({ nom, pronostic });
      desa(l);
      return { ok: true, actualitzat: i >= 0 };
    },
  };
})();

/* ---------- Puntuació (més punts = millor) ---------- */

function puntsPregunta(q, pron, res) {
  if (res == null || res === '' || pron == null) return null; // encara sense resultat
  if (q.tipus === 'opcio') return String(pron) === String(res) ? q.punts : 0;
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
  const dId = CONFIG.desempat.id;
  const desempat = res[dId] != null && res[dId] !== '' && pron?.[dId] != null
    ? Math.abs(Number(pron[dId]) - Number(res[dId])) : Infinity;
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
  $('#preguntes').innerHTML = totesPreguntes.map((q, i) => {
    const cap = `<legend><span class="num">${q.esDesempat ? '★' : i + 1}</span>${esc(q.text)}</legend>
      ${q.ajuda ? `<p class="ajuda">${esc(q.ajuda)}</p>` : ''}`;
    if (q.tipus === 'opcio') return `
      <fieldset class="pregunta">${cap}
        <div class="opcions">${q.opcions.map(o => `
          <label style="--c:${CONFIG.colors[o] || 'var(--ink)'}"><input type="radio" name="q-${q.id}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join('')}
        </div>
      </fieldset>`;
    if (q.esDesempat) return `
      <fieldset class="pregunta">${cap}
        <div class="pct"><input id="q-${q.id}" type="text" inputmode="decimal" placeholder="66,5" autocomplete="off"><span>%</span></div>
      </fieldset>`;
    return `
      <fieldset class="pregunta">${cap}
        <div class="stepper gran">
          <button type="button" data-pas="-1" aria-label="Un menys">−</button>
          <input id="q-${q.id}" type="number" inputmode="numeric" min="${q.min}" max="${q.max}" value="${q.inicial ?? q.min}">
          <button type="button" data-pas="1" aria-label="Un més">+</button>
        </div>
      </fieldset>`;
  }).join('');

  const desat = store.get('porra-jo');
  if (desat) { try { $('#nom').value = JSON.parse(desat).nom || ''; } catch {} }

  $('#preguntes').addEventListener('click', e => {
    const b = e.target.closest('button[data-pas]');
    if (!b) return;
    const inp = b.parentElement.querySelector('input');
    inp.value = Math.max(Number(inp.min), Math.min(Number(inp.max), (Number(inp.value) || 0) + Number(b.dataset.pas)));
  });
  $('#form').addEventListener('submit', envia);
}

function llegeixForm() {
  const o = {};
  totesPreguntes.forEach(q => {
    if (q.tipus === 'opcio') {
      const r = $(`input[name="q-${q.id}"]:checked`);
      if (r) o[q.id] = r.value;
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
    if (q.tipus === 'numero' && (v < q.min || v > q.max)) return avisa(`${q.text} Ha d'estar entre ${q.min} i ${q.max}.`, $(`#q-${q.id}`));
  }

  const btn = $('#enviar');
  btn.disabled = true; btn.textContent = 'Enviant…';
  try {
    const r = await apiPost({ nom, pronostic });
    if (!r.ok) return avisa(r.error || 'No s\'ha pogut desar.');
    store.set('porra-jo', JSON.stringify({ nom }));
    msg.className = 'msg ok';
    msg.textContent = `${r.actualitzat ? 'Pronòstic actualitzat' : 'Fet! Ja ets a la porra'}. Si vols canviar alguna resposta abans del tancament, torna a enviar amb el mateix nom.`;
    await carrega();
  } catch (err) {
    avisa('Hi ha hagut un problema de connexió. Torna-ho a provar.');
  } finally {
    btn.disabled = false; btn.textContent = 'Envia';
  }
}

/* ---------- Participants i classificació ---------- */

function respostes(pron, detall) {
  return `<ul class="respostes">${totesPreguntes.filter(q => pron?.[q.id] != null).map(q => {
    const p = detall?.[q.id];
    const marca = p == null ? '' : p > 0 ? `<span class="encert">+${p}</span>` : '<span class="fallada">0</span>';
    return `<li><span>${esc(q.text)}</span><b>${esc(num(pron[q.id]))}${q.esDesempat ? '%' : ''}</b>${marca}</li>`;
  }).join('')}</ul>`;
}

function renderParticipants() {
  const l = estat.pronostics;
  $('#n-participants').textContent = l.length;
  const cont = $('#llista-participants');
  if (!l.length) { cont.innerHTML = '<p class="buit">Encara no ha jugat ningú. Sigues el primer!</p>'; return; }
  if (!estat.tancat) {
    cont.innerHTML = `<ul class="xips">${l.map(p => `<li>${esc(p.nom)}</li>`).join('')}</ul>
      <p class="nota">Les respostes es veuran quan tanqui la porra.</p>`;
    return;
  }
  cont.innerHTML = l.map(p => `<details class="pron"><summary>${esc(p.nom)}</summary>${respostes(p.pronostic)}</details>`).join('');
}

function renderClassificacio() {
  $('#classificacio').hidden = !estat.resultats;
  if (!estat.resultats) return;
  const max = CONFIG.preguntes.reduce((a, q) => a + (q.punts || q.exacte || 0), 0);
  $('#regles').textContent = `Guanya qui suma més punts (màxim ${max}). Si hi ha empat, qui s'acosta més a la participació.`;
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
    renderPortada();
    renderParticipants();
    renderClassificacio();
    $('#error-carrega').hidden = true;
  } catch (err) {
    console.error(err);
    $('#error-carrega').hidden = false;
  }
}

document.title = CONFIG.titol;
renderFormulari();
carrega();
