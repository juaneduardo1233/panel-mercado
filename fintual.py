"""
Lector de certificados de Fintual Acciones.

- Certificado de transacciones y eventos de capital: compras, ventas, dividendos y splits
  → reconstruye las posiciones actuales y el precio promedio de compra (costo promedio).
- Certificado de inversión (balance, en dólares o pesos): número de acciones por activo y efectivo sin invertir.
- Certificado de transacciones en moneda extranjera: dólares comprados y vendidos, con los pesos reales.

Trabaja sobre el TEXTO del PDF con espacios normalizados, así tolera que una celda venga
partida en varias líneas (como las fechas "2025-\\n07-07" o "US $\\n220,00").
La misma lógica está en gmail_fintual.gs (Apps Script) para la actualización automática.

Uso en el Mac (prueba / importación manual):
    .venv/bin/python fintual.py certificados/fintual_transacciones.pdf [certificados/fintual_balance.pdf]
    ... fintual.py <certificado> [inversión] [dólares] --guardar   tu cartera, efectivo y dólares en el panel del Mac
    ... fintual.py <certificado> --guardar --cartera "Nombre"  la de otra persona (en carteras.json)
"""
import re
import sys

NUM = r"\d[\d.]*,\d+"                       # número chileno: 1.234,56
USD = r"US\s?\$\s*(" + NUM + r")"
DATE = r"(\d{4})-\s*(\d{2})-\s*(\d{2})"
SYM = r"([A-Z][A-Z0-9.\-]{0,9})"
CAT = r"(Acciones|ETF|ETFs|Fondos?)"
SECTIONS = ["Compra de activos", "Venta de activos", "Dividendos recibidos", "Splits"]


def num(s):
    return float(s.replace(".", "").replace(",", "."))


def normalize(text):
    return re.sub(r"\s+", " ", text)


def split_sections(text):
    """{nombre de sección: texto}; las cabeceras de columna repetidas en cada página no molestan."""
    pos = sorted((text.find(s), s) for s in SECTIONS if text.find(s) >= 0)
    out = {}
    for i, (start, name) in enumerate(pos):
        end = pos[i + 1][0] if i + 1 < len(pos) else len(text)
        out[name] = text[start + len(name):end]
    return out


def parse_transactions(text):
    t = normalize(text)
    sec = split_sections(t)
    ev = []
    # nombre (no codicioso) seguido de SÍMBOLO y CATEGORÍA: el ancla de categoría evita confundir
    # palabras en mayúsculas del nombre (p. ej. "SAP SE ADR SAP Acciones") con el símbolo
    trade = re.compile(DATE + r" (.+?) " + SYM + " " + CAT + r" (\S+) " + USD + " (" + NUM + ")")
    for kind, name in (("buy", "Compra de activos"), ("sell", "Venta de activos")):
        for m in trade.finditer(sec.get(name, "")):
            y, mo, d, nm, sym, cat, otype, usd, qty = m.groups()
            ev.append({"t": kind, "date": f"{y}-{mo}-{d}", "name": nm.strip(), "sym": sym,
                       "usd": num(usd), "qty": num(qty)})
    div = re.compile(DATE + r" (.+?) " + SYM + " " + CAT + " " + USD + " " + USD + " " + USD)
    for m in div.finditer(sec.get("Dividendos recibidos", "")):
        y, mo, d, nm, sym, cat, gross, tax, net = m.groups()
        ev.append({"t": "div", "date": f"{y}-{mo}-{d}", "name": nm.strip(), "sym": sym,
                   "gross": num(gross), "net": num(net), "tax": num(tax)})
    spl = re.compile(DATE + r" (.+?) " + SYM + " " + CAT + " (" + NUM + ") (" + NUM + ") (" + NUM + ")")
    for m in spl.finditer(sec.get("Splits", "")):
        y, mo, d, nm, sym, cat, a, b, ratio = m.groups()
        ev.append({"t": "split", "date": f"{y}-{mo}-{d}", "name": nm.strip(), "sym": sym,
                   "before": num(a), "after": num(b), "ratio": num(ratio)})
    return ev


def positions(events):
    """Aplica los eventos en orden de fecha con método de costo promedio."""
    order = {"split": 0, "buy": 1, "sell": 2, "div": 3}
    st = {}
    for e in sorted(events, key=lambda e: (e["date"], order[e["t"]])):
        p = st.setdefault(e["sym"], {"sym": e["sym"], "name": e["name"], "units": 0.0, "cost": 0.0,
                                      "realized": 0.0, "divs": 0.0})
        if e["t"] == "buy":
            p["units"] += e["qty"]
            p["cost"] += e["usd"]
        elif e["t"] == "sell":
            avg = p["cost"] / p["units"] if p["units"] else 0
            q = min(e["qty"], p["units"])
            p["realized"] += e["usd"] - avg * q
            p["cost"] -= avg * q
            p["units"] -= q
        elif e["t"] == "split":
            p["units"] *= e["ratio"]
        elif e["t"] == "div":
            p["divs"] += e["net"]
    return st


def current(events, min_units=1e-6):
    """Posiciones abiertas: símbolo, unidades y precio promedio de compra."""
    out = []
    for p in positions(events).values():
        if p["units"] > min_units:
            out.append({"sym": p["sym"].replace(".", "-"), "name": p["name"], "units": round(p["units"], 9),
                        "avg": round(p["cost"] / p["units"], 4), "cost": round(p["cost"], 2)})
    return sorted(out, key=lambda x: -x["cost"])


def sales(events, limit=60):
    """Ventas con su costo (precio promedio de compra al momento de vender). Totales de todo el historial y
    detalle de las últimas `limit`: [fecha, símbolo, nombre, unidades, US$ recibidos, US$ de costo]."""
    order = {"split": 0, "buy": 1, "sell": 2, "div": 3}
    st, out = {}, []
    for e in sorted(events, key=lambda e: (e["date"], order[e["t"]])):
        p = st.setdefault(e["sym"], [0.0, 0.0])  # unidades, costo
        if e["t"] == "buy":
            p[0] += e["qty"]
            p[1] += e["usd"]
        elif e["t"] == "split":
            p[0] *= e["ratio"]
        elif e["t"] == "sell":
            q = min(e["qty"], p[0])
            cost = p[1] / p[0] * q if p[0] else 0.0
            p[0] -= q
            p[1] -= cost
            out.append([e["date"], e["sym"].replace(".", "-"), e["name"], round(e["qty"], 9), round(e["usd"], 2),
                        round(cost, 2)])
    return {"n": len(out), "usd": round(sum(x[4] for x in out), 2), "cost": round(sum(x[5] for x in out), 2),
            "list": out[::-1][:limit]}


CODES = {"buy": "b", "sell": "s", "div": "d", "split": "x"}


def pack(events):
    """Movimientos en formato compacto (el mismo que guarda gmail_fintual.gs):
    ev = [fecha, tipo, símbolo, US$, unidades]; en los splits el último valor es la razón y en los
    dividendos, el impuesto retenido (US$ es el neto)."""
    ev = sorted(events, key=lambda e: e["date"])
    return {"asof": ev[-1]["date"] if ev else "", "names": {e["sym"]: e["name"] for e in ev},
            "ev": [[e["date"], CODES[e["t"]], e["sym"], e.get("usd", e.get("net", 0)), e.get("qty", e.get("ratio", e.get("tax", 0)))]
                   for e in ev]}


def unpack(raw):
    """Inverso de pack(); ValueError, KeyError o TypeError si el formato no es válido."""
    kinds, out = {v: k for k, v in CODES.items()}, []
    for d, c, sym, usd, qty in raw["ev"]:
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", d) or not re.match(r"^[A-Z][A-Z0-9.\-]{0,9}$", sym):
            raise ValueError("movimiento no válido")
        e = {"t": kinds[c], "date": d, "sym": sym, "name": str(raw["names"].get(sym, sym))}
        e.update({"split": {"ratio": float(qty)}, "div": {"net": float(usd), "tax": float(qty)}}.get(e["t"], {"usd": float(usd), "qty": float(qty)}))
        out.append(e)
    return out


def parse_balance(text):
    """Certificado de inversión: [(nombre, unidades, balance USD)] + caja pendiente de invertir en USD.
    Si viene expresado en pesos, se convierte con el dólar observado que indica el mismo certificado."""
    t = normalize(text)
    if "Balance (CLP)" in t:
        rate = re.search(r"equivalente a CLP \$\s*(" + NUM + ")", t)
        if not rate:
            return [], None
        body, money, k = t.split("Balance (CLP)", 1)[1], r"\$\s*(\d[\d.]*)", num(rate.group(1))
    else:
        body, money, k = t.split("Balance (USD)", 1)[-1], USD, 1
    rows = [(m.group(1).strip(), float(m.group(2)), num(m.group(3)) / k)
            for m in re.finditer(r"(.+?) (\d+\.\d+) " + money, body.split("Total", 1)[0])]
    cash = re.search(r"mantenía " + money + r" en su cuenta", t)
    return rows, (round(num(cash.group(1)) / k, 2) if cash else None)


def is_dollars(text):
    return "TRANSACCIONES EN MONEDA EXTRANJERA" in normalize(text).upper()


def parse_dollars(text):
    """Certificado de transacciones en moneda extranjera: {"asof", "ev": [[fecha, tipo, US$, pesos]]}.
    Tipo b = compra de dólares, s = venta, r = retiro en dólares (sin pesos)."""
    t = normalize(text)
    rx = re.compile(DATE + r" (Compra|Venta|Retiro)\b[^$]{0,20}?(?:(?<!US )(?<!US)\$\s*(\d[\d.]*) )?" + USD)
    ev = [[f"{m[1]}-{m[2]}-{m[3]}", {"Compra": "b", "Venta": "s", "Retiro": "r"}[m[4]], num(m[6]), int(num(m[5])) if m[5] else 0]
          for m in rx.finditer(t)]
    return {"asof": max((e[0] for e in ev), default=""), "ev": ev}


def pdf_text(path):
    import pypdf
    return "\n".join(p.extract_text() or "" for p in pypdf.PdfReader(path).pages)


def main():
    if "--guardar" in sys.argv:  # Mac: deja las posiciones para el panel local (reemplaza al Excel)
        sys.argv.remove("--guardar")
        import json
        import os
        from datetime import date
        who = None
        if "--cartera" in sys.argv:
            i = sys.argv.index("--cartera")
            if i + 1 >= len(sys.argv):
                sys.exit('Falta el nombre: --cartera "Nombre"')
            who = sys.argv[i + 1]
            del sys.argv[i:i + 2]
        ev = parse_transactions(pdf_text(sys.argv[1]))
        cur, mov = current(ev), pack(ev)
        if not cur:
            sys.exit("No encontré compras en ese PDF: usa el certificado de transacciones. No se guardó nada.")
        if who:
            path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "carteras.json")
            data = {"carteras": []}
            if os.path.exists(path):
                with open(path, encoding="utf-8") as f:
                    data = json.load(f)
            lst = data.setdefault("carteras", [])
            new = {"nombre": who, "fuente": f"Fintual, importado el {date.today().isoformat()}", "nota": "",
                   "posiciones": [{"sym": p["sym"], "units": p["units"], "avg": p["avg"]} for p in cur], "mov": mov}
            at = next((k for k, c in enumerate(lst) if c.get("nombre") == who), None)
            if at is None:
                lst.append(new)
            else:
                lst[at] = new
            with open(path, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=1)
            print(f"Guardada la cartera '{who}' ({len(cur)} posiciones) en carteras.json.")
            return
        out = {"asof": date.today().isoformat(),
               "positions": [{"sym": p["sym"], "units": p["units"], "avg": p["avg"]} for p in cur], "mov": mov}
        for extra in sys.argv[2:]:  # certificados del mismo día: el de dólares o el de inversión (efectivo sin invertir)
            tx = pdf_text(extra)
            if is_dollars(tx):
                out["dolares"] = parse_dollars(tx)
                continue
            rows, cash = parse_balance(tx)
            units = {n.lower(): u for n, u, _ in rows}
            names = {p["name"].lower(): p["sym"] for p in cur}
            if not rows or set(units) - set(names):
                sys.exit("El certificado de inversión no se entiende o trae activos nuevos: pide uno de transacciones más reciente.")
            avg = {p["sym"]: p["avg"] for p in cur}
            out.update(source="balance", cash=cash,
                       positions=[{"sym": names[n], "units": u, "avg": avg[names[n]]} for n, u in units.items()])
        dest = os.path.join(os.path.dirname(os.path.abspath(__file__)), "posiciones_fintual.json")
        with open(dest, "w", encoding="utf-8") as f:
            json.dump(out, f, ensure_ascii=False)
        print(f"Guardado {dest} ({len(cur)} posiciones). El panel del Mac lo usará en vez del Excel.")
        return
    tx = pdf_text(sys.argv[1])
    ev = parse_transactions(tx)
    cnt = {k: sum(1 for e in ev if e["t"] == k) for k in ("buy", "sell", "div", "split")}
    print(f"Eventos leídos: {cnt['buy']} compras, {cnt['sell']} ventas, {cnt['div']} dividendos, {cnt['split']} splits")
    cur = current(ev)
    print(f"{'Símbolo':8} {'Unidades':>13} {'P. prom':>10} {'Costo':>10}")
    for p in cur:
        print(f"{p['sym']:8} {p['units']:13.9f} {p['avg']:10.2f} {p['cost']:10.2f}")
    print(f"Costo total: US$ {sum(p['cost'] for p in cur):,.2f}")
    if len(sys.argv) > 2:
        rows, cash = parse_balance(pdf_text(sys.argv[2]))
        names = {p["name"].lower(): p for p in cur}
        print(f"\nVerificación contra el certificado de balance ({len(rows)} activos, caja pendiente US$ {cash}):")
        ok = 0
        for nm, units, bal in rows:
            p = names.get(nm.lower())
            diff = (p["units"] - units) if p else None
            flag = "OK" if p and abs(diff) < 1e-6 else "DIFERENCIA"
            ok += flag == "OK"
            print(f"  {flag:10} {nm[:40]:40} certificado {units:.9f}  calculado {p['units'] if p else '—'}")
        extra = [p["sym"] for p in cur if p["name"].lower() not in {n.lower() for n, _, _ in rows}]
        print(f"  {ok}/{len(rows)} coinciden" + (f" · solo en el historial: {extra}" if extra else ""))


if __name__ == "__main__":
    main()
