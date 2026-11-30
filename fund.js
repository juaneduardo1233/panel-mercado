/* Fundamentales por acción: KPIs frente a la mediana de sus pares y estados financieros (resultados,
   balance y flujo de caja). Compartido por panel.html y movil.html; usa nf, pct y esc de cada página. */
(function () {
  // [clave, nombre, 1 = más alto es mejor / -1 = más bajo es mejor / 0 = neutro, formato]
  const KPI = [
    ['gm', 'Margen bruto', 1, 'pct'], ['om', 'Margen operativo', 1, 'pct'], ['pm', 'Margen neto', 1, 'pct'],
    ['ebm', 'Margen EBITDA', 1, 'pct'], ['roe', 'ROE', 1, 'pct'], ['roa', 'ROA', 1, 'pct'],
    ['revG', 'Crec. ventas (trim.)', 1, 'pct'], ['epsG', 'Crec. utilidades (trim.)', 1, 'pct'],
    ['de', 'Deuda / patrimonio', -1, 'x'], ['cr', 'Liquidez corriente', 1, 'x'], ['fcfY', 'FCF yield', 1, 'pct'],
    ['fpe', 'P/U esperado', -1, 'x'], ['evEbitda', 'EV / EBITDA', -1, 'x'], ['pb', 'Precio / valor libro', -1, 'x'],
    ['dy', 'Dividendo', 1, 'pct'], ['payout', 'Payout', 0, 'pct']];
  const DEF = {
    k_gm: 'Margen bruto = (ventas − costo de ventas) ÷ ventas, últimos 12 meses. Mide el poder de precios y la ventaja competitiva del producto.',
    k_om: 'Margen operativo = utilidad operativa ÷ ventas. Lo que queda después de todos los gastos del negocio, antes de intereses e impuestos.',
    k_pm: 'Margen neto = utilidad neta ÷ ventas. Lo que llega al accionista por cada dólar vendido.',
    k_ebm: 'Margen EBITDA = utilidad antes de intereses, impuestos, depreciación y amortización ÷ ventas. Aproxima la caja que genera la operación.',
    k_roe: 'ROE (retorno sobre el patrimonio) = utilidad neta ÷ patrimonio. Cuánto gana la empresa con el dinero de los accionistas. Sobre 15% suele considerarse bueno; con mucha deuda o patrimonio negativo se distorsiona.',
    k_roa: 'ROA (retorno sobre activos) = utilidad neta ÷ activos totales. Eficiencia con que usa todo lo que tiene, sin importar cómo se financia.',
    k_revG: 'Crecimiento de las ventas del último trimestre frente al mismo trimestre del año anterior.',
    k_epsG: 'Crecimiento de la utilidad del último trimestre frente al mismo trimestre del año anterior.',
    k_de: 'Deuda / patrimonio = deuda financiera ÷ patrimonio. Mide el apalancamiento: más alto = más riesgo si suben las tasas o caen las ventas. En bancos, REITs y utilities es normalmente alto.',
    k_cr: 'Liquidez corriente = activo corriente ÷ pasivo corriente. Sobre 1 = cubre sus deudas de corto plazo con activos de corto plazo.',
    k_fcfY: 'FCF yield = flujo de caja libre de 12 meses ÷ capitalización bursátil. La "rentabilidad en caja" de la acción: más alto = más barata respecto de la caja que genera.',
    k_fpe: 'P/U esperado = precio ÷ utilidad por acción esperada a 12 meses. Cuántos años de utilidades pagas: más alto = más cara (se justifica si crece más).',
    k_evEbitda: 'EV / EBITDA = valor de la empresa (capitalización + deuda − caja) ÷ EBITDA. Múltiplo que compara empresas con distinta deuda.',
    k_pb: 'Precio / valor libro = capitalización ÷ patrimonio contable. Útil en bancos y empresas con muchos activos; en tecnología suele ser alto.',
    k_dy: 'Rendimiento por dividendo = dividendo anual ÷ precio.',
    k_payout: 'Payout = dividendos ÷ utilidad neta. Sobre 80–100% el dividendo puede ser difícil de sostener (salvo REITs, que pagan sobre FFO).',
    fundPeers: 'Cada indicador se compara con la mediana de empresas similares (pares sugeridos por Yahoo, del mismo sector cuando es posible). Verde = mejor que sus pares, rojo = peor. Con pocos pares la comparación es solo referencial.',
    fundIS: 'Estado de resultados: ventas, utilidades y márgenes de los últimos 4 años fiscales y de los últimos 12 meses (12M). Crec. = variación frente al año anterior.',
    fundBS: 'Balance: lo que la empresa tiene (activos), lo que debe (pasivos) y lo que pertenece a los accionistas (patrimonio) al cierre de cada año fiscal. Deuda neta = deuda financiera − caja (negativa = tiene más caja que deuda). ROIC = utilidad operativa después de impuestos (21%) ÷ capital invertido: si supera el costo de capital (~8–10%) la empresa crea valor.',
    fundCF: 'Flujo de caja: la caja real que genera la operación, lo que invierte (capex) y lo que devuelve a los accionistas (recompras y dividendos). FCF = flujo operativo − capex. Conversión = FCF ÷ utilidad neta: cerca o sobre 100% indica utilidades de buena calidad.',
    fundChart: 'Ventas, utilidad neta y flujo de caja libre del período elegido.',
    fundPer: 'Anual = últimos 4 años fiscales y últimos 12 meses. Trimestral = últimos 5 trimestres (con crecimiento frente al trimestre anterior y, el último, frente al mismo trimestre del año anterior). Año a la fecha = lo que va del año fiscal frente al mismo período del año anterior. Las empresas publican resultados por trimestre, no por mes.',
    levels: 'Niveles de precio donde históricamente la acción tendió a frenar (techos o resistencias, sobre el precio) o a rebotar (soportes, bajo el precio). Tipos: zonas de giro = máximos y mínimos del último año donde el precio cambió de dirección (más toques = más fuerte); máximo/mínimo de 52 semanas; Fibonacci = retrocesos del rango anual (38,2%, 50%, 61,8%) y extensiones sobre el máximo (127,2%, 161,8%); medias de 50 y 200 días; bandas de Bollinger; pivotes diarios (P, R1–R3, S1–S3, calculados con el máximo, mínimo y cierre de la última sesión, muy usados en trading intradía); ±ATR = movimientos de 1 a 3 días normales; y precios objetivo de analistas. "Zona fuerte" = coinciden varios tipos de nivel a menos de 1%. Son referencias técnicas, no predicciones.',
    fundOverview: 'Resumen de calidad de cada acción frente a la mediana de sus pares. Verde = mejor que sus pares; rojo = peor. Toca una fila para ver su detalle.',
  };
  const fmtK = (v, f) => v == null ? '—' : f === 'pct' ? pct(v, 1, false).replace(/^/, v < 0 ? '' : '') : nf(v, f === 'x' ? 2 : 2) + (f === 'x' ? '×' : '');
  const money = v => v == null ? '—' : (v < 0 ? '−' : '') + (Math.abs(v) >= 1e9 ? nf(Math.abs(v) / 1e9, 1) + ' B' : Math.abs(v) >= 1e6 ? nf(Math.abs(v) / 1e6, 0) + ' M' : nf(Math.abs(v), 0));
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const per = d => MES[+d.slice(5, 7) - 1] + ' ' + d.slice(2, 4);
  // clase de color frente a pares
  function vs(v, m, better) {
    if (v == null || m == null || !better) return '';
    const diff = better > 0 ? v - m : m - v, rel = Math.abs(m) > 1e-9 ? diff / Math.abs(m) : diff;
    return Math.abs(rel) < 0.05 ? '' : diff > 0 ? 'up' : 'down';
  }

  function kpiTable(it, o) {
    const K = it.kpi || {}, M = it.kpiMed || {}, N = it.kpiN || {};
    const rows = KPI.filter(([k]) => K[k] != null || M[k] != null).map(([k, l, b, f]) => {
      const c = vs(K[k], M[k], b);
      return `<tr><td>${o.label('k_' + k, l)}</td><td class="${c}"><b>${fmtK(K[k], f)}</b></td><td>${fmtK(M[k], f)}${N[k] ? ` <small style="color:var(--muted)">(${N[k]})</small>` : ''}</td>
        <td class="${c}" style="font-size:12px">${c === 'up' ? 'Mejor' : c === 'down' ? 'Peor' : b && K[k] != null && M[k] != null ? 'Similar' : ''}</td></tr>`; }).join('');
    const peers = (it.peers || []).map(p => esc(p.sym)).join(', ');
    return `<table class="${o.cls}"><thead><tr><th>Indicador</th><th>${esc(o.sym)}</th><th>Pares</th><th>vs pares</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="note" style="margin-top:8px">Pares: ${peers || '—'}${it.industry ? ' · Industria: ' + esc(it.industry) : ''}. Entre paréntesis, cuántos pares tienen el dato.</p>`;
  }

  // Vista de los estados según el período: 'a' anual (4 años + 12M), 'q' últimos 5 trimestres,
  // 'ytd' año fiscal a la fecha frente al mismo período del año anterior.
  function view(st, mode) {
    const Y = st.years, Q = st.qd || [], secs = ['is', 'bs', 'cf'];
    const pick = (sec, k, src) => (st[src + sec] || st[sec] || {})[k];
    if (mode === 'q' && Q.length) {
      const cols = Q.map(d => per(d));
      const v = {}; secs.forEach(sec => { v[sec] = k => (st['q' + sec] || {})[k] || Q.map(() => null); });
      return { mode, cols, bsCols: cols, v, growLab: 'crec. vs trim. anterior', yoy: true,
        note: 'Trimestres que terminan en el mes indicado. Crec. anual = frente al mismo trimestre del año anterior (solo el último, por los datos disponibles).' };
    }
    if (mode === 'ytd' && Q.length) {
      const fyEnd = Y[Y.length - 1], last = Q[Q.length - 1];
      const after = Q.filter(d => d > fyEnd);                       // trimestres del año fiscal en curso
      const yearBack = d => (+d.slice(0, 4) - 1) + d.slice(4);
      const sum = (sec, k, ds) => { const a = st['q' + sec] && st['q' + sec][k]; if (!a) return null;
        const vals = ds.map(d => a[Q.indexOf(d)]); return vals.some(x => x == null) ? null : vals.reduce((x, y) => x + y, 0); };
      const ann = (sec, k, i) => st[sec][k] ? st[sec][k][i] : null;
      let cur, prev, lab;
      if (!after.length) {                                          // el último trimestre cierra el año fiscal
        cur = (sec, k) => ann(sec, k, Y.length - 1); prev = (sec, k) => ann(sec, k, Y.length - 2);
        lab = [per(Y[Y.length - 2]), per(fyEnd)];
      } else {
        // año anterior a la misma fecha = año fiscal cerrado − sus trimestres posteriores a la misma fecha del año pasado
        const cut = yearBack(last), tail = Q.filter(d => d > cut && d <= fyEnd);
        cur = (sec, k) => sum(sec, k, after);
        prev = (sec, k) => { const fy = ann(sec, k, Y.length - 1), t = sum(sec, k, tail); return fy != null && t != null ? fy - t : null; };
        const m0 = MES[(+fyEnd.slice(5, 7)) % 12], m1 = MES[+last.slice(5, 7) - 1];
        lab = [`${m0}–${m1} ${String(+last.slice(2, 4) - 1).padStart(2, '0')}`, `${m0}–${m1} ${last.slice(2, 4)}`];
      }
      const v = { is: k => [prev('is', k), cur('is', k)], cf: k => [prev('cf', k), cur('cf', k)],
        bs: k => [st.bs[k] ? st.bs[k][Y.length - 1] : null, after.length && st.qbs && st.qbs[k] ? st.qbs[k][Q.length - 1] : (st.bs[k] ? st.bs[k][Y.length - 1] : null)] };
      return { mode, cols: lab, bsCols: [`cierre ${per(fyEnd)}`, `${per(last)}`], v, varCol: true, growLab: '',
        note: 'Año fiscal a la fecha: suma de los trimestres del año fiscal en curso frente al mismo período del año anterior. Balance: cierre del último año fiscal frente al último trimestre.' };
    }
    const hasT = !!st.ttmDate, cols = [...Y.map(per), ...(hasT ? ['12M ' + per(st.ttmDate)] : [])];
    const v = { bs: k => st.bs[k] || Y.map(() => null) };
    ['is', 'cf'].forEach(sec => { v[sec] = k => [...(st[sec][k] || Y.map(() => null)), ...(hasT ? [st[sec + 'Ttm'] ? st[sec + 'Ttm'][k] : null] : [])]; });
    return { mode: 'a', cols, bsCols: Y.map(per), v, growLab: 'crec. vs año anterior', ttm: hasT, note: 'Años fiscales que terminan en el mes indicado; 12M = últimos 12 meses.' };
  }

  function stmt(st, it, o, mode = 'a') {
    if (!st) return null;
    const V = view(st, mode), cur = (it && it.cur) || 'USD';
    const head = cols => `<tr><th></th>${cols.map(c => `<th>${c}</th>`).join('')}${V.varCol ? '<th>Var.</th>' : ''}</tr>`;
    const chg = (a, b) => a != null && b != null && a !== 0 ? (b - a) / Math.abs(a) : null;
    const varCell = (vals, kind) => { if (!V.varCol) return '';
      const [a, b] = vals; if (kind === 'pp') { const d = a != null && b != null ? (b - a) * 100 : null; return `<td style="color:var(--muted);font-size:12px">${d == null ? '' : (d > 0 ? '+' : '') + nf(d, 1) + ' pp'}</td>`; }
      if (kind === 'x') { const d = a != null && b != null ? b - a : null; return `<td style="color:var(--muted);font-size:12px">${d == null ? '' : (d > 0 ? '+' : '') + nf(d, 2)}</td>`; }
      const g = chg(a, b); return `<td class="${g == null ? '' : g > 0 ? 'up' : 'down'}">${g == null ? '—' : pct(g, 1)}</td>`; };
    const row = (label, vals, fmt = money, cls) => `<tr><td>${label}</td>${vals.map(x => `<td class="${cls ? cls(x) : ''}">${fmt(x)}</td>`).join('')}${varCell(vals)}</tr>`;
    const subRow = (label, vals, fmt, kind) => `<tr><td style="padding-left:16px;color:var(--muted);font-size:12px">${label}</td>${vals.map(x => `<td style="color:var(--muted);font-size:12px">${x == null ? '' : fmt(x)}</td>`).join('')}${varCell(vals, kind)}</tr>`;
    const sub = (label, vals) => subRow(label, vals, x => pct(x, 1, false), 'pp');
    const ratio = (a, b) => a.map((x, i) => x != null && b[i] ? x / b[i] : null);
    const gcls = x => x == null ? '' : x > 0 ? 'up' : 'down';
    const grow = a => a.map((x, i) => i && x != null && a[i - 1] ? x / a[i - 1] - 1 : null).map((g, i) => V.ttm && i === a.length - 1 ? null : g);
    const growRows = R => {
      if (V.varCol) return '';
      const g = grow(R);
      let h = `<tr><td style="padding-left:16px;color:var(--muted);font-size:12px">${V.growLab}</td>${g.map(x => `<td class="${gcls(x)}" style="font-size:12px">${x == null ? '' : pct(x, 1)}</td>`).join('')}</tr>`;
      if (V.yoy && R.length >= 5) { const y = R[4] != null && R[0] ? R[4] / R[0] - 1 : null;
        h += `<tr><td style="padding-left:16px;color:var(--muted);font-size:12px">crec. anual (último trim.)</td>${R.map((_, i) => `<td class="${i === 4 ? gcls(y) : ''}" style="font-size:12px">${i === 4 && y != null ? pct(y, 1) : ''}</td>`).join('')}</tr>`; }
      return h; };
    const I = k => V.v.is(k), C = k => V.v.cf(k), B = k => V.v.bs(k);
    const Rv = I('TotalRevenue'), GP = I('GrossProfit'), OI = I('OperatingIncome'), EB = I('EBITDA'), NI = I('NetIncome'), EPS = I('DilutedEPS');
    const is = `<table class="${o.cls}"><thead>${head(V.cols)}</thead><tbody>
      ${row('Ventas', Rv)}${growRows(Rv)}
      ${row('Utilidad bruta', GP)}${sub('margen', ratio(GP, Rv))}
      ${row('Utilidad operativa', OI)}${sub('margen', ratio(OI, Rv))}
      ${row('EBITDA', EB)}${sub('margen', ratio(EB, Rv))}
      ${row('Utilidad neta', NI, money, x => x != null && x < 0 ? 'down' : '')}${sub('margen', ratio(NI, Rv))}${growRows(NI).replace(V.growLab, V.growLab.replace('crec.', 'crec. utilidad')).replace('crec. anual (último trim.)', 'crec. anual utilidad')}
      ${row('UPA (diluida)', EPS, x => x == null ? '—' : nf(x, 2))}</tbody></table>`;
    const A = B('TotalAssets'), L = B('TotalLiabilitiesNetMinorityInterest'), E = B('StockholdersEquity'), Ca = B('CashAndCashEquivalents'), Dt = B('TotalDebt');
    const CA = B('CurrentAssets'), CL = B('CurrentLiabilities'), IC = B('InvestedCapital');
    const x2 = x => x == null ? '—' : nf(x, 2) + '×', p1 = x => x == null ? '—' : pct(x, 1, false);
    // ROE y ROIC solo en anual (en un trimestre la utilidad no es de un año completo)
    const NIa = V.mode === 'a' ? (st.is.NetIncome || []) : null, OIa = V.mode === 'a' ? (st.is.OperatingIncome || []) : null;
    const bs = `<table class="${o.cls}"><thead>${head(V.bsCols)}</thead><tbody>
      ${row('Activos totales', A)}${row('Pasivos totales', L)}${row('Patrimonio', E, money, x => x != null && x < 0 ? 'down' : '')}
      ${row('Caja', Ca)}${row('Deuda financiera', Dt)}${row('Deuda neta', Dt.map((d, i) => d != null && Ca[i] != null ? d - Ca[i] : null))}
      ${subRow('Liquidez corriente', ratio(CA, CL), x2, 'x').replace('padding-left:16px;color:var(--muted);font-size:12px', '')}
      ${subRow('Deuda / patrimonio', ratio(Dt, E), x2, 'x').replace('padding-left:16px;color:var(--muted);font-size:12px', '')}
      ${NIa ? row('ROE', ratio(NIa, E), p1) + row('ROIC', OIa.map((x, i) => x != null && IC[i] ? x * 0.79 / IC[i] : null), p1) : ''}</tbody></table>`;
    const OCF = C('OperatingCashFlow'), CX = C('CapitalExpenditure'), FCF = C('FreeCashFlow'), BB = C('RepurchaseOfCapitalStock'), DV = C('CashDividendsPaid');
    const pos = a => a.map(x => x == null ? null : -x);
    const cf = `<table class="${o.cls}"><thead>${head(V.cols)}</thead><tbody>
      ${row('Flujo operativo', OCF)}${row('Capex (inversión)', pos(CX))}${row('Flujo de caja libre', FCF, money, x => x != null && x < 0 ? 'down' : '')}
      ${sub('margen FCF', ratio(FCF, Rv))}${sub('conversión FCF / utilidad', ratio(FCF, NI))}
      ${row('Recompras de acciones', pos(BB))}${row('Dividendos pagados', pos(DV))}</tbody></table>`;
    const note = `<p class="note" style="margin-top:8px">Cifras en ${cur === 'USD' ? 'US$' : esc(cur)} · B = miles de millones · M = millones · ${V.note}</p>`;
    return { is: is + note, bs: bs + note, cf: cf + note, cols: V.cols };
  }

  function chartData(st, mode = 'a') {
    if (!st) return null;
    const V = view(st, mode);
    return { labels: V.cols, rev: V.v.is('TotalRevenue'), ni: V.v.is('NetIncome'), fcf: V.v.cf('FreeCashFlow') };
  }
  const PERIODS = [['a', 'Anual'], ['q', 'Trimestral'], ['ytd', 'Año a la fecha']];


  // ---- techos y soportes (trading): niveles del motor + objetivos de analistas, con confluencias
  const LV_KIND = { swing: 'Giro', ext: '52 sem.', fib: 'Fibonacci', ma: 'Media móvil', bb: 'Bollinger', atr: 'ATR', piv: 'Pivote', an: 'Analistas' };
  function levels(D, s, all) {
    const t = D.tech && D.tech[s], q = D.quotes && D.quotes[s], px = q && q.price;
    if (!t || !t.levels || !px) return null;
    const L = t.levels.map(x => ({ ...x }));
    const it = D.research && D.research.items && D.research.items[s];
    if (it) { if (it.target) L.push({ p: it.target, k: 'an', n: 'Precio objetivo promedio de analistas', s: 2 });
      if (it.targetHi) L.push({ p: it.targetHi, k: 'an', n: 'Precio objetivo más alto de analistas', s: 1 });
      if (it.targetLo) L.push({ p: it.targetLo, k: 'an', n: 'Precio objetivo más bajo de analistas', s: 1 }); }
    // confluencia: cuántos niveles de OTRO tipo caen a menos de 1% (zona más relevante)
    // confluencia: cuántos tipos de nivel ESTRUCTURAL distintos (giros, 52 sem., Fibonacci, medias, analistas) caen a menos de 1%;
    // pivotes, ATR y Bollinger se calculan desde el precio de hoy, así que no cuentan como confirmación
    const STRUCT = new Set(['swing', 'ext', 'fib', 'ma', 'an']);
    L.forEach(a => { a.conf = new Set(L.filter(b => b !== a && b.k !== a.k && STRUCT.has(b.k) && Math.abs(b.p / a.p - 1) < 0.01).map(b => b.k)).size; a.d = a.p / px - 1; });
    const keep = a => all || a.k === 'an' || (STRUCT.has(a.k) && (a.s >= 2 || a.conf >= 1)) || (a.k === 'piv' && /R1|S1/.test(a.n)) || (a.k === 'atr' && /^[+−]1 ATR/.test(a.n));
    const up = L.filter(a => a.p > px * 1.001 && keep(a)).sort((a, b) => a.p - b.p);
    const dn = L.filter(a => a.p < px * 0.999 && keep(a)).sort((a, b) => b.p - a.p);
    return { px, up: up.slice(0, all ? 99 : 7), dn: dn.slice(0, all ? 99 : 6), total: L.length };
  }
  function levelsHTML(V, o) {
    const row = a => `<tr><td><b>${nf(a.p, 2)}</b></td><td class="${a.d > 0 ? 'up' : 'down'}">${pct(a.d, 1)}</td>
      <td style="white-space:normal;text-align:left;font-size:12.5px">${esc(a.n)}${a.conf >= 2 ? ' <span class="pill up" title="Coinciden varios tipos de nivel">zona fuerte</span>' : a.conf === 1 ? ' <span class="pill">confluencia</span>' : ''}</td></tr>`;
    const tbl = (title, arr) => `<tr><td colspan="3" style="text-align:left;font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);padding-top:12px">${title}</td></tr>${arr.length ? arr.map(row).join('') : '<tr><td colspan="3" style="text-align:left;color:var(--muted)">—</td></tr>'}`;
    return `<table class="${o.cls}"><thead><tr><th>Precio</th><th>Distancia</th><th style="text-align:left">Nivel</th></tr></thead><tbody>
      ${tbl('Techos / resistencias (más cercano primero)', V.up)}
      <tr><td style="text-align:left"><b>${nf(V.px, 2)}</b></td><td>—</td><td style="text-align:left"><span class="pill">Precio actual</span></td></tr>
      ${tbl('Soportes (más cercano primero)', V.dn)}</tbody></table>`;
  }

  // resumen de calidad de todas las posiciones frente a sus pares
  const OV = [['roe', 'ROE', 1, 'pct'], ['pm', 'Margen neto', 1, 'pct'], ['revG', 'Crec. ventas', 1, 'pct'], ['de', 'Deuda/patr.', -1, 'x'],
              ['fcfY', 'FCF yield', 1, 'pct'], ['fpe', 'P/U esp.', -1, 'x']];
  function overview(P, R, o) {
    const rows = P.rows.filter(r => R.items[r.sym] && R.items[r.sym].kpi).map(r => {
      const it = R.items[r.sym], score = OV.reduce((a, [k, , b]) => a + (vs(it.kpi[k], it.kpiMed[k], b) === 'up' ? 1 : vs(it.kpi[k], it.kpiMed[k], b) === 'down' ? -1 : 0), 0);
      return { sym: r.sym, name: r.name, weight: r.weight, score, ...Object.fromEntries(OV.map(([k]) => [k, it.kpi[k]])), it };
    });
    const { k, d } = o.sort, key = k === 'sym' || k === 'score' || OV.some(c => c[0] === k) ? k : 'score';
    rows.sort((a, b) => { const x = a[key], y = b[key];
      if (typeof x === 'string') return d > 0 ? x.localeCompare(y) : y.localeCompare(x);
      if (x == null) return 1; if (y == null) return -1; return d < 0 ? y - x : x - y; });
    const th = (c, l, tip) => `<th data-fsort="${c}"${o.tip ? o.tip(tip) : ''} class="${key === c ? 'on sorted' : ''}">${l}${key === c ? (d < 0 ? ' ▼' : ' ▲') : ''}</th>`;
    return `<table class="${o.cls}"><thead><tr>${th('sym', 'Acción', 'fundOverview')}${th('score', 'Vs pares', 'fundPeers')}${OV.map(([c, l]) => th(c, l, 'k_' + c)).join('')}</tr></thead><tbody>
      ${rows.map(r => `<tr data-fsym="${esc(r.sym)}" style="cursor:pointer"><td><b>${esc(r.sym)}</b><small>${esc(r.name)}</small></td>
        <td><span class="pill ${r.score >= 2 ? 'up' : r.score <= -2 ? 'down' : ''}">${r.score > 0 ? '+' : ''}${r.score}</span></td>
        ${OV.map(([c, , b, f]) => `<td class="${vs(r[c], r.it.kpiMed[c], b)}">${fmtK(r[c], f)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }

  window.FundUI = { KPI, DEF, kpiTable, stmt, chartData, overview, money, PERIODS, levels, levelsHTML };
})();
