/**
 * Panel de Mercado · actualización automática desde los certificados de Fintual.
 *
 * Corre en TU cuenta de Google (Apps Script). Cada 5 minutos revisa tu Gmail buscando los
 * certificados de Fintual Acciones (PDF), los lee y guarda tus posiciones dentro de tu cuenta.
 * El panel en GitHub las pide a este script con una clave secreta en cada actualización.
 *
 * Lo que sale de tu cuenta de Google: solo símbolo, nombre de la empresa, número de acciones, precio
 * promedio, tus compras, ventas y dividendos (fecha, cantidad y monto) y los dólares que compraste o vendiste. Tu nombre, RUT y el resto del PDF nunca salen de Google.
 *
 * Además hace de "despertador" del panel: le pide a GitHub que se actualice cada 15 minutos en
 * horario de mercado y cada 2 horas fuera de él (las tareas programadas de GitHub no son confiables),
 * y de inmediato cuando llega un certificado nuevo. Requiere un token de GitHub con permiso
 * "Actions: write" guardado en Propiedades del script como GITHUB_TOKEN (opcional).
 *
 * Carteras de otras personas (opcional): en Propiedades del script agrega CARTERA_2 (CARTERA_3, …) con
 * el valor  Nombre | correo@donde-recibe-fintual  . Los certificados que lleguen reenviados desde ese
 * correo actualizan esa cartera y nunca la tuya.
 *
 * Instalación: ver GUIA_FINTUAL.md (pegar este archivo, activar "Drive API", ejecutar configurar()
 * e implementar como aplicación web).
 */

const ETIQUETA = 'panel-fintual';   // se pone a los correos ya procesados
const FILTRO = 'has:attachment filename:pdf newer_than:30d -label:' + ETIQUETA;
const AVISAR_POR_CORREO = true;     // te manda un resumen a ti mismo cada vez que actualiza
const REPO = 'juaneduardo1233/panel-mercado';
const WORKFLOW = 'panel.yml';
const CADA_MERCADO = 15;            // minutos entre actualizaciones con el mercado de EE.UU. abierto
const CADA_FUERA = 120;             // minutos entre actualizaciones el resto del tiempo

/* ===================================================================== instalación */

/** Ejecútalo UNA vez (y de nuevo si cambias el script): crea la clave y programa la revisión cada 5 minutos. */
function configurar() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('CLAVE')) props.setProperty('CLAVE', Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''));
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'revisarCorreo') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('revisarCorreo').timeBased().everyMinutes(5).create();
  GmailApp.getUserLabelByName(ETIQUETA) || GmailApp.createLabel(ETIQUETA);
  Logger.log('Listo. Revisión programada cada 5 minutos.');
  Logger.log('Copia esta clave en el secreto FINTUAL_KEY de GitHub:\n' + props.getProperty('CLAVE'));
  Logger.log(props.getProperty('GITHUB_TOKEN') ? 'Despertador del panel: activo.' :
    'Despertador del panel: inactivo (agrega GITHUB_TOKEN en Configuración del proyecto › Propiedades del script).');
  revisarCorreo();
}

/** Muestra la clave de nuevo si la necesitas. */
function verClave() {
  Logger.log(PropertiesService.getScriptProperties().getProperty('CLAVE') || 'Aún no existe: ejecuta configurar()');
}

/* ===================================================================== carteras de otras personas */

/** Correos en minúsculas; en Gmail los puntos y lo que sigue a "+" no distinguen cuentas. */
function correos(s) {
  return (String(s || '').toLowerCase().match(/[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/g) || []).map(c => {
    const [u, d] = c.split('@');
    return d === 'gmail.com' ? u.split('+')[0].replace(/\./g, '') + '@' + d : c;
  });
}

/** Lee CARTERA_2, CARTERA_3… de Propiedades del script: "Nombre | correo". */
function otrasCarteras() {
  const todas = PropertiesService.getScriptProperties().getProperties();
  return Object.keys(todas).filter(k => /^CARTERA_\d+$/.test(k)).sort().map(k => {
    const partes = todas[k].split('|').map(x => x.trim());
    if (partes.length !== 2 || !partes[0] || correos(partes[1]).length !== 1)
      throw new Error('la propiedad ' + k + ' debe tener la forma: Nombre | correo@ejemplo.com');
    return { nombre: partes[0], correo: partes[1].toLowerCase(), prop: 'POSICIONES_' + k };
  });
}

/** ¿De quién es este correo? Mira remitente y destinatarios; null = cartera propia. */
function carteraDe(mensaje, otras) {
  const c = correos([mensaje.getFrom(), mensaje.getTo(), mensaje.getCc()].join(' '));
  return otras.find(o => c.indexOf(correos(o.correo)[0]) >= 0) || null;
}

/** Prueba manual: muestra las carteras configuradas y si ya tienen posiciones. */
function verCarteras() {
  const props = PropertiesService.getScriptProperties(), otras = otrasCarteras();
  const n = p => { const d = JSON.parse(props.getProperty(p) || 'null'); return d ? d.positions.length + ' posiciones al ' + d.asof : 'sin certificado todavía'; };
  Logger.log('Tu cartera: ' + n('POSICIONES'));
  otras.forEach(o => Logger.log(o.nombre + ' (' + o.correo + '): ' + n(o.prop)));
  if (!otras.length) Logger.log('No hay otras carteras: agrega CARTERA_2 en Propiedades del script.');
}

/** Lo que recibe GitHub: tus posiciones y movimientos y, en `carteras`, las de las otras personas (sin su correo). */
function respuesta() {
  const props = PropertiesService.getScriptProperties();
  const data = JSON.parse(props.getProperty('POSICIONES') || '{"error":"sin posiciones todavía"}');
  const dolares = p => JSON.parse(props.getProperty(p + '_DOLARES') || 'null');
  data.mov = leerMovimientos('POSICIONES');
  data.dolares = dolares('POSICIONES');
  let otras = [];
  try { otras = otrasCarteras(); } catch (err) { Logger.log(err.message); }
  data.carteras = otras.map(o => {
    const d = JSON.parse(props.getProperty(o.prop) || 'null');
    return d && { nombre: o.nombre, asof: d.asof, source: d.source, cash: d.cash, positions: d.positions,
      mov: leerMovimientos(o.prop), dolares: dolares(o.prop) };
  }).filter(Boolean);
  return JSON.stringify(data);
}

/* ===================================================================== servicio para GitHub */

/** GitHub pide las posiciones con POST key=<clave>. Sin la clave correcta no entrega nada. */
function doPost(e) {
  const props = PropertiesService.getScriptProperties();
  const clave = props.getProperty('CLAVE');
  const ok = clave && e && e.parameter && e.parameter.key === clave;
  const body = ok ? respuesta() : '{"error":"no autorizado"}';
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}
function doGet() {
  return ContentService.createTextOutput('{"error":"no autorizado"}').setMimeType(ContentService.MimeType.JSON);
}

/* ===================================================================== revisión del correo */

function revisarCorreo() {
  const etiqueta = GmailApp.getUserLabelByName(ETIQUETA) || GmailApp.createLabel(ETIQUETA);
  let otras;
  try { otras = otrasCarteras(); }
  catch (err) {   // mal escrita: no se lee ningún correo, para no mezclar carteras
    Logger.log('Carteras: ' + err.message);
    despertarPanel(false);
    throw err;
  }
  const deQuien = ['from:fintual'].concat(otras.map(o => '(from:' + o.correo + ' fintual)')).join(' ');
  const hilos = GmailApp.search('{' + deQuien + '} ' + FILTRO, 0, 10);
  // del más antiguo al más nuevo, para que el último certificado sea el que queda
  const mensajes = [];
  let nuevas = false;
  hilos.forEach(h => h.getMessages().forEach(m => mensajes.push(m)));
  mensajes.sort((a, b) => a.getDate() - b.getDate());
  mensajes.forEach(m => {
    const otra = carteraDe(m, otras), quien = otra ? ' de ' + otra.nombre : '';
    m.getAttachments().filter(a => /pdf/i.test(a.getContentType()) || /\.pdf$/i.test(a.getName())).forEach(pdf => {
      try { nuevas = procesar(pdfATexto(pdf), m.getDate(), otra) || nuevas; }
      catch (err) { avisar('No pude leer un certificado de Fintual' + quien, 'Error: ' + err.message + '\nEl panel sigue con las posiciones anteriores.'); }
    });
  });
  hilos.forEach(h => h.addLabel(etiqueta));
  despertarPanel(nuevas);
}

/** Convierte el PDF a texto con Google Drive (requiere el servicio avanzado "Drive API"). */
function pdfATexto(blob) {
  const doc = Drive.Files.create({ name: 'tmp-certificado-fintual', mimeType: 'application/vnd.google-apps.document' }, blob);
  try { return DocumentApp.openById(doc.id).getBody().getText(); }
  finally { Drive.Files.remove(doc.id); }
}

/** otra = cartera de otra persona (de otrasCarteras()); sin ella, la propia. */
function procesar(texto, fecha, otra) {
  const prop = otra ? otra.prop : 'POSICIONES', quien = otra ? ' · ' + otra.nombre : '';
  const asof = Utilities.formatDate(fecha, 'America/Santiago', 'yyyy-MM-dd');
  const props = PropertiesService.getScriptProperties();
  const previo = JSON.parse(props.getProperty(prop) || '{"positions":[]}');

  if (esDolares(texto)) {
    const d = leerDolares(texto), n = c => d.ev.filter(e => e[1] === c).length;
    if (!n('b')) throw new Error('el certificado de moneda extranjera no tiene compras legibles');
    guardar(d, prop + '_DOLARES');
    avisar('Dólares actualizados desde Fintual' + quien, `Leí ${n('b')} compras, ${n('s')} ventas y ${n('r')} retiros de dólares.`);
    return true;
  } else if (/CERTIFICADO DE TRANSACCIONES/i.test(texto)) {
    const ev = leerTransacciones(texto);
    const n = c => ev.filter(e => e.t === c).length;
    if (!n('buy')) throw new Error('el certificado de transacciones no tiene compras legibles');
    const pos = posicionesActuales(ev);
    // el efectivo sigue al día solo si el certificado de inversión llegó el mismo día
    const alDia = previo.source === 'balance' && previo.asof === asof;
    guardar({ asof, source: alDia ? 'balance' : 'transacciones', positions: pos, cash: previo.cash }, prop);
    guardarMovimientos(movimientos(ev), prop);
    avisar('Panel actualizado desde Fintual' + quien,
      `Leí ${n('buy')} compras, ${n('sell')} ventas, ${n('div')} dividendos y ${n('split')} splits.\n` +
      `Posiciones actuales: ${pos.length} · costo total US$ ${pos.reduce((a, p) => a + p.cost, 0).toFixed(2)}.\n` +
      (PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN') ? 'El panel se está actualizando ahora (tarda 2–3 minutos).' : 'El panel las usará en su próxima actualización.'));
    return true;
  } else if (/CERTIFICADO DE INVERSI[ÓO]N/i.test(texto)) {
    const { filas, caja } = leerBalance(texto);
    if (!filas.length) throw new Error('el certificado de inversión no tiene filas legibles');
    const porNombre = {};
    previo.positions.forEach(p => { porNombre[clave(p.name)] = p; });
    const nuevas = [], pos = [];
    filas.forEach(f => {
      const p = porNombre[clave(f.name)];
      if (p) pos.push({ sym: p.sym, name: p.name, units: f.units, avg: p.avg, cost: +(p.avg * f.units).toFixed(2) });
      else nuevas.push(f.name);
    });
    if (nuevas.length) {
      avisar('Fintual: falta el historial para actualizar el panel' + quien,
        'El certificado de inversión trae activos que el panel aún no conoce: ' + nuevas.join(', ') + '.\n' +
        'Para saber su símbolo y precio de compra, pide en Fintual el "Certificado de transacciones y eventos de capital en Acciones" (Enviar a mi mail). Llegará solo al panel.');
      return false;
    }
    guardar({ asof, source: 'balance', positions: pos, cash: caja }, prop);
    avisar('Panel actualizado desde Fintual' + quien,
      `Actualicé las cantidades de ${pos.length} posiciones (precios promedio sin cambio).` +
      (caja != null ? `\nEfectivo pendiente de invertir: US$ ${caja.toFixed(2)}.` : '') +
      '\nPara recalcular los precios promedio con tus últimas compras, pide el certificado de transacciones.');
    return true;
  }
  return false;
}

/* ===================================================================== despertador del panel */

/** ¿Toca actualizar? dia: 1=lunes…7=domingo y minutos desde medianoche, ambos en hora de Nueva York. */
function tocaDespertar(ahoraMs, ultimoMs, dia, minutos) {
  const mercado = dia <= 5 && minutos >= 9 * 60 + 15 && minutos <= 16 * 60 + 30;
  const cada = mercado ? CADA_MERCADO : CADA_FUERA;
  return ahoraMs - ultimoMs >= (cada - 2) * 60000;   // 2 min de margen: el reloj de Google no es exacto
}

/** Pide a GitHub que actualice el panel (si hay token). forzar = sin esperar el intervalo. */
function despertarPanel(forzar) {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('GITHUB_TOKEN');
  if (!token) return null;
  const ahora = new Date(), ny = f => Number(Utilities.formatDate(ahora, 'America/New_York', f));
  if (!forzar && !tocaDespertar(ahora.getTime(), Number(props.getProperty('ULTIMO_DESPERTAR') || 0), ny('u'), ny('H') * 60 + ny('m'))) return null;
  const r = UrlFetchApp.fetch('https://api.github.com/repos/' + REPO + '/actions/workflows/' + WORKFLOW + '/dispatches', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, payload: JSON.stringify({ ref: 'main' }),
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
  });
  const code = r.getResponseCode();
  if (code === 204) { props.setProperty('ULTIMO_DESPERTAR', String(ahora.getTime())); props.deleteProperty('ERROR_DESPERTAR'); }
  else if (props.getProperty('ERROR_DESPERTAR') !== String(code)) {   // avisa una sola vez por tipo de error
    props.setProperty('ERROR_DESPERTAR', String(code));
    avisar('GitHub no aceptó la actualización del panel',
      'Código ' + code + (code === 401 || code === 403 || code === 404 ? ': el token GITHUB_TOKEN no es válido, venció o no tiene el permiso "Actions: Read and write" sobre panel-mercado.' : '.') +
      '\nEl panel seguirá con las actualizaciones automáticas de GitHub (cada 2 horas).');
  }
  return code;
}

/** Prueba manual: pide una actualización ahora y muestra la respuesta de GitHub (204 = aceptada). */
function probarDespertador() {
  const code = despertarPanel(true);
  Logger.log(code === null ? 'Falta GITHUB_TOKEN en Propiedades del script.' : code === 204 ? 'OK: GitHub está actualizando el panel.' : 'GitHub respondió ' + code);
}

function guardar(data, prop) {
  const json = JSON.stringify(data);
  if (json.length > 8500) throw new Error('demasiadas posiciones para guardar');
  PropertiesService.getScriptProperties().setProperty(prop, json);
}

function avisar(asunto, texto) {
  if (AVISAR_POR_CORREO) MailApp.sendEmail(Session.getActiveUser().getEmail(), '[Panel de Mercado] ' + asunto, texto);
}

const clave = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/* ===================================================================== lector de certificados
   Misma lógica que fintual.py (probada contra los certificados reales). */

const NUM = '\\d[\\d.]*,\\d+';
const USD = 'US\\s?\\$\\s*(' + NUM + ')';
const DATE = '(\\d{4})-\\s*(\\d{2})-\\s*(\\d{2})';
const SYM = '([A-Z][A-Z0-9.\\-]{0,9})';
const CAT = '(Acciones|ETF|ETFs|Fondos?)';
const SECCIONES = ['Compra de activos', 'Venta de activos', 'Dividendos recibidos', 'Splits'];

const num = s => parseFloat(s.replace(/\./g, '').replace(',', '.'));
const normalizar = t => t.replace(/\s+/g, ' ');

function secciones(t) {
  const pos = SECCIONES.map(s => [t.indexOf(s), s]).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0]);
  const out = {};
  pos.forEach(([ini, nom], i) => { out[nom] = t.slice(ini + nom.length, i + 1 < pos.length ? pos[i + 1][0] : t.length); });
  return out;
}

function todos(re, texto, fn) { let m; const r = new RegExp(re, 'g'); while ((m = r.exec(texto))) fn(m); }

function leerTransacciones(texto) {
  const sec = secciones(normalizar(texto)), ev = [];
  const trade = DATE + ' (.+?) ' + SYM + ' ' + CAT + ' (\\S+) ' + USD + ' (' + NUM + ')';
  [['buy', 'Compra de activos'], ['sell', 'Venta de activos']].forEach(([t, s]) =>
    todos(trade, sec[s] || '', m => ev.push({ t, date: `${m[1]}-${m[2]}-${m[3]}`, name: m[4].trim(), sym: m[5], usd: num(m[8]), qty: num(m[9]) })));
  todos(DATE + ' (.+?) ' + SYM + ' ' + CAT + ' ' + USD + ' ' + USD + ' ' + USD, sec['Dividendos recibidos'] || '',
    m => ev.push({ t: 'div', date: `${m[1]}-${m[2]}-${m[3]}`, name: m[4].trim(), sym: m[5], net: num(m[9]), tax: num(m[8]) }));
  todos(DATE + ' (.+?) ' + SYM + ' ' + CAT + ' (' + NUM + ') (' + NUM + ') (' + NUM + ')', sec['Splits'] || '',
    m => ev.push({ t: 'split', date: `${m[1]}-${m[2]}-${m[3]}`, name: m[4].trim(), sym: m[5], ratio: num(m[9]) }));
  return ev;
}

/** Costo promedio: compras suman, ventas restan al costo promedio, splits multiplican unidades. */
function posicionesActuales(ev) {
  const orden = { split: 0, buy: 1, sell: 2, div: 3 }, st = {};
  ev.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : orden[a.t] - orden[b.t]).forEach(e => {
    const p = st[e.sym] || (st[e.sym] = { sym: e.sym, name: e.name, units: 0, cost: 0 });
    if (e.t === 'buy') { p.units += e.qty; p.cost += e.usd; }
    else if (e.t === 'sell') { const avg = p.units ? p.cost / p.units : 0, q = Math.min(e.qty, p.units); p.cost -= avg * q; p.units -= q; }
    else if (e.t === 'split') p.units *= e.ratio;
  });
  return Object.values(st).filter(p => p.units > 1e-6).map(p => ({
    sym: p.sym.replace('.', '-'), name: p.name, units: +p.units.toFixed(9), avg: +(p.cost / p.units).toFixed(4), cost: +p.cost.toFixed(2),
  })).sort((a, b) => b.cost - a.cost);
}

/** Movimientos en formato compacto (igual que pack() de fintual.py): [fecha, tipo, símbolo, US$, unidades o razón del split]. */
function movimientos(ev) {
  const tipo = { buy: 'b', sell: 's', div: 'd', split: 'x' }, names = {};
  ev = ev.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  ev.forEach(e => { names[e.sym] = e.name; });
  const v = (...x) => { const y = x.find(z => z !== undefined); return y === undefined ? 0 : y; };
  return { asof: ev.length ? ev[ev.length - 1].date : '', names, ev: ev.map(e => [e.date, tipo[e.t], e.sym, v(e.usd, e.net), v(e.qty, e.ratio, e.tax)]) };
}

/** Guarda los movimientos en trozos: Google admite hasta 9 KB por propiedad. */
function guardarMovimientos(mov, prop) {
  const props = PropertiesService.getScriptProperties(), json = JSON.stringify(mov), nuevas = {};
  const n = Math.ceil(json.length / 4000), antes = Number(props.getProperty(prop + '_MOV') || 0);
  for (let i = 0; i < n; i++) nuevas[prop + '_MOV_' + i] = json.slice(i * 4000, (i + 1) * 4000);
  nuevas[prop + '_MOV'] = String(n);
  props.setProperties(nuevas);
  for (let i = n; i < antes; i++) props.deleteProperty(prop + '_MOV_' + i);
}

function leerMovimientos(prop) {
  const todas = PropertiesService.getScriptProperties().getProperties(), n = Number(todas[prop + '_MOV'] || 0);
  let json = '';
  for (let i = 0; i < n; i++) json += todas[prop + '_MOV_' + i] || '';
  try { return n ? JSON.parse(json) : null; } catch (err) { return null; }
}

/** Certificado de inversión, en dólares o en pesos (se convierte con el dólar observado que trae el certificado). */
function leerBalance(texto) {
  const t = normalizar(texto), filas = [];
  let monto = USD, k = 1, cuerpo;
  if (t.indexOf('Balance (CLP)') >= 0) {
    const tc = t.match(new RegExp('equivalente a CLP \\$\\s*(' + NUM + ')'));
    if (!tc) return { filas, caja: null };
    monto = '\\$\\s*(\\d[\\d.]*)'; k = num(tc[1]); cuerpo = t.split('Balance (CLP)')[1];
  } else cuerpo = t.split('Balance (USD)').slice(-1)[0];
  todos('(.+?) (\\d+\\.\\d+) ' + monto, cuerpo.split('Total')[0], m => filas.push({ name: m[1].trim(), units: parseFloat(m[2]), usd: num(m[3]) / k }));
  const c = t.match(new RegExp('mantenía ' + monto + ' en su cuenta'));
  return { filas, caja: c ? +(num(c[1]) / k).toFixed(2) : null };
}

const esDolares = texto => /TRANSACCIONES EN MONEDA EXTRANJERA/i.test(normalizar(texto));

/** Certificado de transacciones en moneda extranjera: [fecha, tipo, US$, pesos]; b = compra, s = venta, r = retiro en dólares. */
function leerDolares(texto) {
  const ev = [], tipo = { Compra: 'b', Venta: 's', Retiro: 'r' };
  todos(DATE + ' (Compra|Venta|Retiro)\\b[^$]{0,20}?(?:(?<!US )(?<!US)\\$\\s*(\\d[\\d.]*) )?' + USD, normalizar(texto),
    m => ev.push([`${m[1]}-${m[2]}-${m[3]}`, tipo[m[4]], num(m[6]), m[5] ? num(m[5]) : 0]));
  return { asof: ev.reduce((a, e) => e[0] > a ? e[0] : a, ''), ev };
}

/** Prueba manual: procesa el último certificado de Fintual aunque ya esté etiquetado. */
function probarUltimoCertificado() {
  const h = GmailApp.search('from:fintual has:attachment filename:pdf', 0, 1)[0];
  if (!h) return Logger.log('No encontré correos de Fintual con PDF.');
  const m = h.getMessages().slice(-1)[0];
  const pdf = m.getAttachments().find(a => /pdf/i.test(a.getContentType()) || /\.pdf$/i.test(a.getName()));
  const texto = pdfATexto(pdf);
  if (esDolares(texto)) Logger.log('Dólares: ' + JSON.stringify(leerDolares(texto).ev));
  else if (/CERTIFICADO DE TRANSACCIONES/i.test(texto)) {
    const ev = leerTransacciones(texto);
    Logger.log('Transacciones: ' + JSON.stringify({ compras: ev.filter(e => e.t === 'buy').length, ventas: ev.filter(e => e.t === 'sell').length, dividendos: ev.filter(e => e.t === 'div').length, splits: ev.filter(e => e.t === 'split').length }));
    posicionesActuales(ev).forEach(p => Logger.log(`${p.sym}  ${p.units}  prom ${p.avg}`));
  } else {
    const b = leerBalance(texto);
    Logger.log('Balance: ' + b.filas.length + ' filas, caja ' + b.caja);
    b.filas.forEach(f => Logger.log(`${f.name}  ${f.units}`));
  }
}
