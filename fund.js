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
    fundChart: 'Ventas, utilidad neta y flujo de caja libre por año fiscal.',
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

  function stmt(st, it, o) {
    if (!st) return null;
    const Y = st.years, cols = Y.map(per), hasT = !!st.ttmDate, cur = (it && it.cur) || 'USD';
    const head = `<tr><th></th>${cols.map(c => `<th>${c}</th>`).join('')}${hasT ? `<th>12M ${per(st.ttmDate)}</th>` : ''}</tr>`;
    const get = (sec, k) => [...(st[sec][k] || Y.map(() => null)), ...(hasT && st[sec + 'Ttm'] ? [st[sec + 'Ttm'][k]] : [])];
    const n = Y.length + (hasT ? 1 : 0);
    const row = (label, vals, fmt = money, cls) => `<tr><td>${label}</td>${vals.map(v => `<td class="${cls ? cls(v) : ''}">${fmt(v)}</td>`).join('')}${vals.length < n ? '<td></td>'.repeat(n - vals.length) : ''}</tr>`;
    const sub = (label, vals) => `<tr class="subrow"><td style="padding-left:16px;color:var(--muted);font-size:12px">${label}</td>${vals.map(v => `<td style="color:var(--muted);font-size:12px">${v == null ? '' : pct(v, 1, false)}</td>`).join('')}</tr>`;
    const ratio = (a, b) => a.map((v, i) => v != null && b[i] ? v / b[i] : null);
    const growth = a => a.map((v, i) => i && v != null && a[i - 1] ? (v / a[i - 1] - 1) : null).map((g, i) => i === Y.length && hasT ? null : g);
    const gcls = v => v == null ? '' : v > 0 ? 'up' : 'down';
    const R = get('is', 'TotalRevenue'), GP = get('is', 'GrossProfit'), OI = get('is', 'OperatingIncome'), EB = get('is', 'EBITDA'), NI = get('is', 'NetIncome');
    const EPS = get('is', 'DilutedEPS');
    const is = `<table class="${o.cls}"><thead>${head}</thead><tbody>
      ${row('Ventas', R)}${`<tr class="subrow"><td style="padding-left:16px;color:var(--muted);font-size:12px">crec.</td>${growth(R).map(v => `<td class="${gcls(v)}" style="font-size:12px">${v == null ? '' : pct(v, 1)}</td>`).join('')}</tr>`}
      ${row('Utilidad bruta', GP)}${sub('margen', ratio(GP, R))}
      ${row('Utilidad operativa', OI)}${sub('margen', ratio(OI, R))}
      ${row('EBITDA', EB)}${sub('margen', ratio(EB, R))}
      ${row('Utilidad neta', NI, money, v => v != null && v < 0 ? 'down' : '')}${sub('margen', ratio(NI, R))}
      ${row('UPA (diluida)', EPS, v => v == null ? '—' : nf(v, 2))}</tbody></table>`;
    const b = k => st.bs[k] || Y.map(() => null);
    const A = b('TotalAssets'), L = b('TotalLiabilitiesNetMinorityInterest'), E = b('StockholdersEquity'), C = b('CashAndCashEquivalents'), Dt = b('TotalDebt');
    const CA = b('CurrentAssets'), CL = b('CurrentLiabilities'), IC = b('InvestedCapital'), NIy = (st.is.NetIncome || []), OIy = (st.is.OperatingIncome || []);
    const headY = `<tr><th></th>${cols.map(c => `<th>${c}</th>`).join('')}</tr>`;
    const rowY = (label, vals, fmt = money, cls) => `<tr><td>${label}</td>${vals.map(v => `<td class="${cls ? cls(v) : ''}">${fmt(v)}</td>`).join('')}</tr>`;
    const x2 = v => v == null ? '—' : nf(v, 2) + '×', p1 = v => v == null ? '—' : pct(v, 1, false);
    const bs = `<table class="${o.cls}"><thead>${headY}</thead><tbody>
      ${rowY('Activos totales', A)}${rowY('Pasivos totales', L)}${rowY('Patrimonio', E, money, v => v != null && v < 0 ? 'down' : '')}
      ${rowY('Caja', C)}${rowY('Deuda financiera', Dt)}${rowY('Deuda neta', Dt.map((d, i) => d != null && C[i] != null ? d - C[i] : null))}
      ${rowY('Liquidez corriente', ratio(CA, CL), x2)}${rowY('Deuda / patrimonio', ratio(Dt, E), x2)}
      ${rowY('ROE', ratio(NIy, E), p1)}${rowY('ROIC', OIy.map((v, i) => v != null && IC[i] ? v * 0.79 / IC[i] : null), p1)}</tbody></table>`;
    const OCF = get('cf', 'OperatingCashFlow'), CX = get('cf', 'CapitalExpenditure'), FCF = get('cf', 'FreeCashFlow');
    const BB = get('cf', 'RepurchaseOfCapitalStock'), DV = get('cf', 'CashDividendsPaid');
    const pos = a => a.map(v => v == null ? null : -v);
    const cf = `<table class="${o.cls}"><thead>${head}</thead><tbody>
      ${row('Flujo operativo', OCF)}${row('Capex (inversión)', pos(CX))}${row('Flujo de caja libre', FCF, money, v => v != null && v < 0 ? 'down' : '')}
      ${sub('margen FCF', ratio(FCF, R))}${sub('conversión FCF / utilidad', ratio(FCF, NI))}
      ${row('Recompras de acciones', pos(BB))}${row('Dividendos pagados', pos(DV))}</tbody></table>`;
    const note = `<p class="note" style="margin-top:8px">Cifras en ${cur === 'USD' ? 'US$' : esc(cur)} · B = miles de millones · M = millones · años fiscales que terminan en el mes indicado.</p>`;
    return { is: is + note, bs: bs + note, cf: cf + note };
  }

  function chartData(st) {
    if (!st) return null;
    const Y = st.years;
    return { labels: Y.map(per), rev: st.is.TotalRevenue || [], ni: st.is.NetIncome || [], fcf: st.cf.FreeCashFlow || [] };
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

  window.FundUI = { KPI, DEF, kpiTable, stmt, chartData, overview, money };
})();
