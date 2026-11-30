/* Pàgina de classificació (ranking.html). Fa servir les dades i ajudes d'app.js. */
(() => {
  const PUNTS_ESCONS = 48, PUNTS_PREGUNTA = 2, PUNTS_PART = 5;
  const OPCIONS = ['catalunya', 'guanya', 'bloc', 'absoluta'];
  const PARTS = ['participacio', 'participacio_es'];
  const NOMS = {
    catalunya: 'Qui guanya a Catalunya', guanya: 'Qui guanya a Espanya', bloc: 'Quin bloc suma 176',
    absoluta: 'PP i Vox, majoria absoluta sols', participacio: 'Participació Catalunya', participacio_es: 'Participació Espanya',
  };
  const ple = v => v != null && String(v).trim() !== '';
  const nombre = v => Number(String(v).replace(',', '.'));
  const dec = (n, d = 1) => num(String(Math.round(n * 10 ** d) / 10 ** d));
  const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const escQ = () => CONFIG.preguntes.find(q => q.tipus === 'escons');
  const pregunta = id => totesPreguntes.find(q => q.id === id);

  function hiHaResultats(res) {
    if (!res) return false;
    const e = res[escQ().id];
    return [...OPCIONS, ...PARTS].some(k => ple(res[k])) || (e && Object.values(e).some(ple));
  }

  function puntua88(pron, res) {
    const d = { opc: {}, part: {} };
    let punts = 0, max = 0, dif = 0, nDif = 0;
    const q = escQ(), real = res[q.id];
    if (real && q.partits.some(p => ple(real[p.id]))) {
      const parts = q.partits.map(p => {
        const pr = Number(pron?.[q.id]?.[p.id]) || 0;
        const re = ple(real[p.id]) ? Number(real[p.id]) : null;
        return { p, pr, re, ok: re == null ? 0 : Math.min(pr, re) };
      });
      d.escons = { parts, enc: parts.reduce((a, x) => a + x.ok, 0) };
      punts += d.escons.enc; max += PUNTS_ESCONS;
    }
    OPCIONS.forEach(id => {
      if (!ple(res[id])) return;
      const ok = norm(pron?.[id]) === norm(res[id]);
      d.opc[id] = { ok, pron: pron?.[id], res: res[id] };
      punts += ok ? PUNTS_PREGUNTA : 0; max += PUNTS_PREGUNTA;
    });
    PARTS.forEach(id => {
      if (!ple(res[id])) return;
      const re = nombre(res[id]);
      const pr = ple(pron?.[id]) ? nombre(pron[id]) : null;
      const diff = pr == null ? null : Math.abs(pr - re);
      const pts = diff == null ? 0 : Math.max(0, PUNTS_PART - diff);
      d.part[id] = { pr, re, diff, pts };
      punts += pts; max += PUNTS_PART; dif += diff == null ? 100 : diff; nDif++;
    });
    punts = Math.round(punts * 10) / 10;
    return { punts, max, pct: max ? punts / max * 100 : 0, dif: nDif ? dif : Infinity, d };
  }

  function ordena(res) {
    return estat.pronostics.filter(p => p.pronostic)
      .map(p => ({ nom: p.nom, ...puntua88(p.pronostic, res) }))
      .sort((a, b) => b.punts - a.punts || a.dif - b.dif || a.nom.localeCompare(b.nom))
      .map((p, i, arr) => {
        const prev = arr[i - 1];
        p.pos = prev && prev.punts === p.punts && prev.dif === p.dif ? prev.pos : i + 1;
        return p;
      });
  }

  /* ---------- HTML ---------- */

  function htmlReal(res) {
    const q = escQ(), e = res[q.id] || {};
    const teEscons = q.partits.some(p => ple(e[p.id]));
    const xip = (id, txt) => ple(res[id]) ? `<li><span>${esc(NOMS[id])}</span><b>${esc(txt)}</b></li>` : '';
    return `
      ${teEscons ? `<div class="rk-semi">${semicercle(q, e, q.total, 'escons')}
        <ul class="rk-escons">${q.partits.filter(p => Number(e[p.id]) > 0).map(p =>
          `<li><i style="background:${p.color}"></i>${esc(p.nom)} <b>${Number(e[p.id])}</b></li>`).join('')}</ul></div>` : ''}
      <ul class="rk-xips">
        ${xip('catalunya', etq(pregunta('catalunya'), res.catalunya))}
        ${xip('participacio', ple(res.participacio) ? dec(nombre(res.participacio)) + '%' : '')}
        ${xip('guanya', etq(pregunta('guanya'), res.guanya))}
        ${xip('bloc', etq(pregunta('bloc'), res.bloc))}
        ${xip('absoluta', res.absoluta)}
        ${xip('participacio_es', ple(res.participacio_es) ? dec(nombre(res.participacio_es)) + '%' : '')}
      </ul>`;
  }

  function htmlDetall(p) {
    const { d } = p;
    const linia = (ok, nom, txt, pts) => `<li class="${ok ? 'ok' : 'ko'}"><span class="ic">${ok ? '✓' : '✗'}</span><span class="t">${nom}<small>${txt}</small></span><b>${pts}</b></li>`;
    let h = '';
    if (d.escons) {
      h += `<div class="rk-d-escons"><h4>Escons Catalunya <b>${d.escons.enc}/48</b></h4><ul>${d.escons.parts
        .filter(x => x.pr || x.re).map(x => `<li><i style="background:${x.p.color}"></i><span>${esc(x.p.nom)}</span>
          <small>va dir ${x.pr} · real ${x.re ?? '?'}</small><b>${x.ok}</b></li>`).join('')}</ul></div>`;
    }
    h += '<ul class="rk-d-preg">';
    ['catalunya', 'participacio', 'guanya', 'bloc', 'absoluta', 'participacio_es'].forEach(id => {
      if (d.opc[id]) {
        const o = d.opc[id], q = pregunta(id);
        h += linia(o.ok, NOMS[id], `Va dir ${esc(ple(o.pron) ? etq(q, o.pron) : '—')}${o.ok ? '' : ` · era ${esc(etq(q, o.res))}`}`, `${o.ok ? PUNTS_PREGUNTA : 0}/${PUNTS_PREGUNTA}`);
      } else if (d.part[id]) {
        const o = d.part[id];
        h += linia(o.pts > 0, NOMS[id], o.pr == null ? 'Sense resposta' : `Va dir ${dec(o.pr)}% · real ${dec(o.re)}% · ${PUNTS_PART} − ${dec(o.diff)} = ${dec(o.pts)}`, `${dec(o.pts)}/${PUNTS_PART}`);
      }
    });
    // Suma final
    const pPreg = Object.values(d.opc).reduce((a, o) => a + (o.ok ? PUNTS_PREGUNTA : 0), 0);
    const pPart = Object.values(d.part).reduce((a, o) => a + o.pts, 0);
    h += `</ul><div class="rk-suma">
      <span>Escons <b>${d.escons ? d.escons.enc : 0}</b></span><i>+</i>
      <span>Preguntes <b>${pPreg}</b></span><i>+</i>
      <span>Participació <b>${dec(pPart)}</b></span><i>=</i>
      <span class="tot"><b>${dec(p.punts)}</b> de ${p.max}</span>
      <p>${dec(p.punts)} ÷ ${p.max} = <b>${dec(p.pct)}%</b>${Number.isFinite(p.dif) ? ` · desempat: ${dec(p.dif)} punts de diferència en participació` : ''}</p></div>`;
    return h;
  }

  const MEDALLA = { 1: '🥇', 2: '🥈', 3: '🥉' };

  // Porra de Junts: qui s'acosta més als diputats de Junts a Catalunya
  function htmlJunts(res) {
    const real = res[escQ().id]?.Junts;
    if (!ple(real)) return '';
    const re = Number(real);
    const l = estat.pronostics.filter(p => p.pronostic)
      .map(p => { const pr = Number(p.pronostic[escQ().id]?.Junts) || 0; return { nom: p.nom, pr, dif: Math.abs(pr - re) }; })
      .sort((a, b) => a.dif - b.dif || a.nom.localeCompare(b.nom))
      .map((p, i, arr) => { p.pos = i && arr[i - 1].dif === p.dif ? arr[i - 1].pos : i + 1; return p; });
    return `<h2>Porra de Junts</h2>
      <p class="nota">Qui ha clavat els diputats de Junts a Catalunya? En van treure <b>${re}</b>.</p>
      <ol class="rk-junts">${l.map(p => `<li class="rk-j${p.dif === 0 ? ' clavat' : ''}">
        <span class="rk-pos">${MEDALLA[p.pos] || p.pos}</span>
        <span class="rk-nom">${esc(p.nom)}</span>
        <span class="rk-j-pr">${p.pr}</span>
        <span class="rk-j-dif">${p.dif === 0 ? '🎯 Clavat' : `${p.dif} de diferència`}</span></li>`).join('')}</ol>`;
  }

  function htmlPodi(top) {
    // ordre visual: 2n, 1r, 3r
    const llocs = [top[1], top[0], top[2]];
    return llocs.map((p, i) => p ? `
      <div class="rk-pd rk-pd-${['b', 'a', 'c'][i]}" data-pas="${['b', 'a', 'c'][i]}">
        <span class="rk-medalla">${MEDALLA[p.pos] || p.pos}</span>
        <span class="rk-pd-nom">${esc(p.nom)}</span>
        <span class="rk-pd-pct"><b data-compta="${p.pct}">0</b>%</span>
        <div class="rk-pd-col"><span>${p.pos}</span></div>
      </div>` : '<div class="rk-pd buit"></div>').join('');
  }

  function htmlFila(p, i) {
    return `<li class="rk-fila${i < 3 ? ' top' : ''}" data-i="${i}">
      <details><summary>
        <span class="rk-pos">${MEDALLA[p.pos] || p.pos}</span>
        <span class="rk-nom">${esc(p.nom)}</span>
        <span class="rk-pct"><b data-compta="${p.pct}">0</b>%</span>
        <span class="rk-barra"><i style="--w:${p.pct.toFixed(1)}%"></i></span>
        <span class="rk-punts">${dec(p.punts)} de ${p.max} punts</span>
      </summary>${htmlDetall(p)}</details></li>`;
  }

  /* ---------- Animació ---------- */

  function compta(el, ms = 1100) {
    const fi = Number(el.dataset.compta);
    if (quieto()) { el.textContent = Math.round(fi); return; }
    const t0 = performance.now();
    const pas = t => {
      const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(fi * e);
      if (k < 1) requestAnimationFrame(pas);
    };
    requestAnimationFrame(pas);
  }

  function mostra(el) {
    if (!el) return;
    el.classList.add('vist');
    el.querySelectorAll('[data-compta]').forEach(n => compta(n));
  }

  function confeti() {
    if (quieto()) return;
    const c = document.createElement('canvas');
    c.className = 'rk-confeti';
    document.body.appendChild(c);
    const ctx = c.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
    const W = c.width = innerWidth * dpr, H = c.height = innerHeight * dpr;
    const colors = ['#1D84CE', '#E73B39', '#FFB232', '#00C3B2', '#7C3AED', '#FFFFFF', '#EC4899', '#63BE21'];
    const ps = Array.from({ length: 170 }, (_, i) => {
      const esq = i % 2 === 0;
      return {
        x: esq ? 0 : W, y: H * 0.65,
        vx: (esq ? 1 : -1) * (6 + Math.random() * 10) * dpr, vy: -(12 + Math.random() * 12) * dpr,
        w: (6 + Math.random() * 6) * dpr, h: (8 + Math.random() * 8) * dpr,
        r: Math.random() * 6, vr: (Math.random() - .5) * .4, col: colors[i % colors.length],
      };
    });
    const t0 = performance.now();
    const pas = t => {
      ctx.clearRect(0, 0, W, H);
      ps.forEach(p => {
        p.vy += 0.45 * dpr; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.fillStyle = p.col; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)));
        ctx.restore();
      });
      if (t - t0 < 4200) requestAnimationFrame(pas); else c.remove();
    };
    requestAnimationFrame(pas);
  }

  let timers = [];
  function anima() {
    timers.forEach(clearTimeout); timers = [];
    const arrel = $('#rk');
    arrel.querySelectorAll('.vist').forEach(e => e.classList.remove('vist'));
    arrel.querySelectorAll('[data-compta]').forEach(e => { e.textContent = '0'; });
    const files = [...arrel.querySelectorAll('.rk-fila')];
    const at = (ms, f) => timers.push(setTimeout(f, quieto() ? 0 : ms));
    at(100, () => mostra($('#rk-real')));
    // de baix a dalt; fins al 4t
    const resta = files.filter(f => !f.classList.contains('top')).reverse();
    const pas = Math.min(260, 2400 / Math.max(1, resta.length));
    let t = 900;
    resta.forEach(f => { at(t, () => mostra(f)); t += pas; });
    t += 400;
    const tops = files.filter(f => f.classList.contains('top')).reverse();
    ['c', 'b', 'a'].forEach((k, i) => {
      at(t, () => {
        mostra(arrel.querySelector(`.rk-pd[data-pas="${k}"]`));
        if (tops[i]) mostra(tops[i]);
        if (k === 'a') { setTimeout(confeti, quieto() ? 0 : 350); }
      });
      t += k === 'b' ? 1000 : 800;
    });
    t += 600;
    arrel.querySelectorAll('.rk-j').forEach(f => { at(t, () => mostra(f)); t += 120; });
    at(t, () => mostra($('#rk-repeteix')));
  }

  let ultim = null;

  // Missatge de WhatsApp amb els resultats reals
  function missatgeWhatsApp() {
    const { l, res } = ultim;
    const pc = p => `${Math.round(p.pct)}%`;
    const e = res[escQ().id] || {};
    const jre = Number(e.Junts);
    const junts = l.map(p => ({ nom: p.nom, pr: Number(estat.pronostics.find(x => x.nom === p.nom)?.pronostic?.[escQ().id]?.Junts) || 0 }))
      .map(p => ({ ...p, dif: Math.abs(p.pr - jre) }));
    const minJ = Math.min(...junts.map(p => p.dif));
    const reisJunts = junts.filter(p => p.dif === minJ).map(p => p.nom);
    const cuer = l[l.length - 1];
    const linies = [
      '🥁🥁🥁🥁🥁🥁🥁🥁',
      '*RESULTATS DE LA PORRA DEL 29-N* 🗳️🔥',
      '🥁🥁🥁🥁🥁🥁🥁🥁',
      '',
      `Ja tenim veredicte! Ha costat més d'escrutar que l'Interior 😅 Som ${l.length} valents i això ha quedat així:`,
      '',
      '🏆 *PODI* 🏆',
      l[0] ? `🥇 *${l[0].nom}* · ${pc(l[0])} 👑🍾 Corona i dret a fardar tota la setmana!` : '',
      l[1] ? `🥈 *${l[1].nom}* · ${pc(l[1])} 👏 A un pèl de la glòria` : '',
      l[2] ? `🥉 *${l[2].nom}* · ${pc(l[2])} 💪 Podi és podi!` : '',
      '',
      l.length > 3 ? '📋 *La resta de la classificació*' : '',
      ...l.slice(3).map(p => `${p.pos}. ${p.nom} · ${pc(p)}${p === cuer && l.length > 4 ? ' 🐢 (algú havia de tancar la llista 😂)' : ''}`),
      '',
      `🎯 *Porra de Junts* (${jre} diputats): ${minJ === 0 ? `ho ${reisJunts.length > 1 ? 'han clavat' : 'ha clavat'} ${reisJunts.join(', ')}! 🔮` : `${reisJunts.length > 1 ? "els més propers" : "el més proper"}, ${reisJunts.join(', ')}, a ${minJ} 👀`}`,
      '',
      `🗺️ Catalunya: PSC ${e.PSC ?? '?'} · ERC ${e.ERC ?? '?'} · PP ${e.PP ?? '?'} · Junts ${e.Junts ?? '?'} · Vox ${e.Vox ?? '?'} · Comuns ${e.Comuns ?? '?'}`,
      '',
      'Gràcies a tots per jugar! 🙌 Ens veiem a la propera porra 🗳️😎',
      '',
      '👉 Classificació completa, amb el càlcul de cadascú:',
      location.href.split('?')[0].split('#')[0],
    ];
    return linies.filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n');
  }

  window.renderRanking = function () {
    const arrel = $('#rk');
    if (!arrel) return;
    const res = estat.resultats;
    if (!hiHaResultats(res)) {
      $('#rk-nota').textContent = 'Encara no hi ha resultats. Quan s\'entrin al full, la classificació sortirà aquí.';
      arrel.hidden = true;
      return;
    }
    const l = ordena(res);
    ultim = { l, res };
    const complet = l[0]?.max === PUNTS_ESCONS + 4 * PUNTS_PREGUNTA + 2 * PUNTS_PART;
    $('#rk-nota').textContent = complet ? '' : 'Resultats provisionals: falten dades per entrar.';
    $('#rk-real').innerHTML = `<h2>Resultat real</h2>${htmlReal(res)}`;
    $('#rk-podi').innerHTML = htmlPodi(l.slice(0, 3));
    $('#rk-llista').innerHTML = l.map(htmlFila).join('');
    $('#rk-junts').innerHTML = htmlJunts(res);
    arrel.hidden = false;
    anima();
  };

  document.addEventListener('click', e => {
    if (e.target.closest('#rk-whatsapp')) {
      if (!ultim) return;
      const txt = missatgeWhatsApp();
      $('#rk-msg-text').value = txt;
      $('#rk-msg').hidden = false;
      $('#rk-wa').href = 'https://wa.me/?text=' + encodeURIComponent(txt);
    }
    if (e.target.closest('#rk-copia')) {
      const t = $('#rk-msg-text');
      const fet = () => { e.target.textContent = 'Copiat ✓'; setTimeout(() => { e.target.textContent = 'Copia'; }, 1800); };
      if (navigator.clipboard) navigator.clipboard.writeText(t.value).then(fet, () => { t.select(); document.execCommand('copy'); fet(); });
      else { t.select(); document.execCommand('copy'); fet(); }
    }
    if (e.target.closest('#rk-repeteix')) { scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(anima, 400); }
  });
})();
