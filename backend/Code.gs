/**
 * Porra del 29-N — backend amb Google Sheets + Apps Script.
 *
 * Les pestanyes es creen soles la primera vegada que algú obre la web:
 *   Pronostics : data | nom | pronostic (JSON)
 *   Config     : clau | valor
 *       tancament     2026-11-29T09:00:00+01:00
 *       guanya        (resultat: PP / PSOE / Un altre)
 *       bloc          (PP-Vox / PSOE i altres / Cap)
 *       absoluta      (Sí / No: PP i Vox sols arriben a 176?)
 *       catalunya     (PSC / ERC / Junts / PP / Un altre)
 *       escons PSC, escons ERC, ... (escons de cada candidatura a Catalunya)
 *       participacio_es (% a Espanya)
 *       participacio  (% a Catalunya, p. ex. 62.5)
 *
 * La nit electoral només cal omplir la columna "valor" d'aquestes files.
 * Un cop enviat, un pronòstic no es pot modificar (només esborrant la fila del full).
 * Les respostes són visibles per a tothom des del primer moment.
 */

const SS = SpreadsheetApp.getActiveSpreadsheet();
const TANCAMENT = '2026-11-29T09:00:00+01:00';
const RESULTATS = ['guanya', 'absoluta', 'bloc', 'catalunya', 'participacio_es', 'participacio'];
// Escons a Catalunya: una fila per candidatura a Config, amb la clau "escons PSC", "escons ERC"...
const PARTITS = ['PSC', 'ERC', 'Junts', 'Comuns', 'PP', 'Vox', 'Alhora', 'Altres'];

function setup() {
  let p = SS.getSheetByName('Pronostics');
  if (!p) p = SS.insertSheet('Pronostics');
  if (p.getLastRow() === 0) p.appendRow(['data', 'nom', 'pronostic']);

  let c = SS.getSheetByName('Config');
  if (!c) {
    c = SS.insertSheet('Config');
    c.getRange('B:B').setNumberFormat('@'); // evita que Sheets converteixi la data
    c.appendRow(['clau', 'valor']);
    c.appendRow(['tancament', TANCAMENT]);
  }
  // Afegeix les files que faltin (també si el full ja existia d'una versió anterior)
  const existents = c.getDataRange().getValues().map(r => String(r[0]).trim());
  const claus = RESULTATS.concat(PARTITS.map(p => 'escons ' + p));
  claus.filter(k => existents.indexOf(k) < 0).forEach(k => c.appendRow([k, '']));
}

function getConfig() {
  setup();
  const rows = SS.getSheetByName('Config').getDataRange().getValues();
  const cfg = {};
  rows.forEach(([k, v]) => { if (k) cfg[String(k).trim()] = v; });
  return cfg;
}

function tancament(cfg) {
  const v = cfg.tancament || TANCAMENT;
  return v instanceof Date ? v : new Date(String(v));
}

function parseJSON(s) {
  try { return JSON.parse(s); } catch (err) { return null; }
}

function doGet() {
  const cfg = getConfig();
  const tanca = tancament(cfg);
  const tancat = new Date() > tanca;

  let resultats = null;
  RESULTATS.forEach(k => {
    const v = cfg[k];
    if (v === '' || v == null) return;
    resultats = resultats || {};
    resultats[k] = typeof v === 'number' ? v : String(v).trim().replace(',', '.').match(/^\d+(\.\d+)?$/) ? Number(String(v).replace(',', '.')) : String(v).trim();
  });

  PARTITS.forEach(p => {
    const v = cfg['escons ' + p];
    if (v === '' || v == null) return;
    resultats = resultats || {};
    resultats.escons = resultats.escons || {};
    resultats.escons[p] = Number(v);
  });

  const rows = SS.getSheetByName('Pronostics').getDataRange().getValues().slice(1);
  const pronostics = rows
    .filter(r => r[1])
    .map(([data, nom, p]) => ({
      nom: String(nom),
      pronostic: parseJSON(p) // visibles des del primer moment
    }));

  return json({ ok: true, tancament: tanca.toISOString(), tancat, resultats: tancat ? resultats : null, pronostics });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const cfg = getConfig();
    if (new Date() > tancament(cfg)) return json({ ok: false, error: 'La porra ja està tancada.' });

    const body = parseJSON(e.postData.contents);
    if (!body) return json({ ok: false, error: 'Dades mal formades.' });
    const nom = String(body.nom || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    const pronostic = body.pronostic;
    if (!nom || !pronostic || typeof pronostic !== 'object') return json({ ok: false, error: 'Falten dades.' });

    const sheet = SS.getSheetByName('Pronostics');
    const rows = sheet.getDataRange().getValues();
    const idx = rows.findIndex((r, i) => i > 0 && String(r[1]).trim().toLowerCase() === nom.toLowerCase());
    const fila = [new Date(), nom, JSON.stringify(pronostic)];

    if (idx > 0) {
      // No es pot modificar: només l'administrador pot esborrar la fila del full.
      return json({ ok: false, error: 'Ja hi ha un pronòstic amb aquest nom i no es pot modificar. Si és un error, demana a l\'organitzador que l\'esborri.' });
    }
    sheet.appendRow(fila);
    return json({ ok: true, actualitzat: false });
  } finally {
    lock.releaseLock();
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
