"""
Limpieza de Panaderia_La_Espiga_Control.xlsx -> CSVs listos para importar en Supabase.

Uso:
    python Excel_limpio.py [ruta_excel] [carpeta_salida]

Genera un CSV por tabla (Supabase importa una tabla a la vez), numerados en el
orden en que hay que importarlos para que las llaves foráneas apunten bien:

    01_usuarios.csv
    02_productos.csv
    03_clientes_mayoristas.csv
    04_insumos.csv
    05_compras.csv
    06_ventas.csv
    07_detalle_ventas_mostrador.csv
    08_encargos.csv
    09_entregas_credito.csv
    10_pagos_credito.csv

IMPORTANTE sobre los ids:
  Las columnas `id` son GENERATED ALWAYS AS IDENTITY, así que los CSV NO traen
  `id` ni `created_at` (Postgres los genera). Las llaves foráneas (venta_id,
  producto_id, ...) se calculan asumiendo que cada tabla está vacía y su
  identidad arranca en 1. Si ya importaste algo antes, reinicia primero:

      TRUNCATE usuarios, productos, clientes_mayoristas, insumos, compras, ventas,
               detalle_ventas_mostrador, encargos, entregas_credito, pagos_credito
      RESTART IDENTITY CASCADE;

Además escribe reporte_limpieza.txt con cada decisión tomada (qué se unificó,
qué se recalculó y qué se descartó).
"""

import csv
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

import openpyxl

ANIO = 2026
MESES = {"ene": 1, "feb": 2, "mar": 3, "abr": 4, "may": 5, "jun": 6,
         "jul": 7, "ago": 8, "sep": 9, "oct": 10, "nov": 11, "dic": 12}

reporte: list[str] = []


def log(seccion: str, msg: str) -> None:
    reporte.append(f"[{seccion}] {msg}")


# --------------------------------------------------------------------------
# Helpers de normalización
# --------------------------------------------------------------------------
def clave(texto) -> str:
    """Texto -> clave de comparación: minúsculas, sin acentos, espacios simples."""
    if texto is None:
        return ""
    t = unicodedata.normalize("NFKD", str(texto))
    t = "".join(c for c in t if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", t).strip().lower()


def limpiar_texto(texto):
    if texto is None:
        return None
    t = re.sub(r"\s+", " ", str(texto)).strip()
    return t or None


def a_dinero(valor):
    """'$16', '520 pesos', 380, '1,100' -> float. None/'' -> None."""
    if valor is None:
        return None
    if isinstance(valor, (int, float)):
        return float(valor)
    t = clave(valor).replace("$", "").replace(",", "").replace("pesos", "").strip()
    if not t:
        return None
    return float(t)


def a_fecha(valor):
    """datetime, '01/sep', '17/09', '23 de sep' -> date. 'oct' u otro -> None."""
    if valor is None:
        return None
    if isinstance(valor, datetime):
        return valor.date()
    if isinstance(valor, date):
        return valor
    t = clave(valor)
    m = re.fullmatch(r"(\d{1,2})\s*(?:/|de)\s*([a-z]{3})[a-z]*", t)
    if m:
        return date(ANIO, MESES[m.group(2)], int(m.group(1)))
    m = re.fullmatch(r"(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?", t)
    if m:
        anio = int(m.group(3)) if m.group(3) else ANIO
        if anio < 100:
            anio += 2000
        return date(anio, int(m.group(2)), int(m.group(1)))
    return None


def a_telefono(valor):
    if valor is None:
        return None
    digitos = re.sub(r"\D", "", str(valor))
    return digitos or None


def fmt(valor) -> str:
    """Formato para el CSV: vacío = NULL, fechas ISO, números sin '.0' sobrante."""
    if valor is None:
        return ""
    if isinstance(valor, bool):
        return "true" if valor else "false"
    if isinstance(valor, float):
        return str(int(valor)) if valor.is_integer() else f"{valor:.2f}".rstrip("0")
    if isinstance(valor, date):
        return valor.isoformat()
    return str(valor)


def escribir_csv(carpeta: Path, nombre: str, columnas: list[str], filas: list[dict]) -> None:
    ruta = carpeta / nombre
    with ruta.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(columnas)
        for fila in filas:
            w.writerow([fmt(fila.get(c)) for c in columnas])
    print(f"  {nombre:<34} {len(filas):>4} filas")


def filas_hoja(ws):
    """Filas de datos: salta el título combinado, filas vacías y el encabezado
    (la primera fila con todas sus columnas llenas)."""
    encabezado_visto = False
    for n, fila in enumerate(ws.iter_rows(values_only=True), start=1):
        if not any(v is not None for v in fila):
            continue
        if not encabezado_visto:
            encabezado_visto = all(v is not None for v in fila)
            continue
        yield n, fila


def proximo_viernes(d: date) -> date:
    dias = (4 - d.weekday()) % 7
    return d + timedelta(days=dias or 7)


# --------------------------------------------------------------------------
# Catálogos (decisiones de unificación)
# --------------------------------------------------------------------------
# Usuarios: el Excel no dice quién capturó cada venta. Se crean los usuarios
# del caso; las contraseñas NO van en texto plano en un CSV: déjalas vacías y
# crea las cuentas en Supabase Auth.
USUARIOS = [
    {"Nombre": "Carmen Rodríguez", "Email": "carmen@example.com", "Rol": "duena"},
    {"Nombre": "Lupita", "Email": "lupita@example.com", "Rol": "mostrador"},
    {"Nombre": "Karla", "Email": "karla@example.com", "Rol": "mostrador"},
    # Producción: ve los encargos de mañana y captura el conteo de insumos
    {"Nombre": "Toño", "Email": "tono@example.com", "Rol": "produccion"},
]
ID_USUARIO_ENCARGOS = 2  # la hoja dice "los que llegan por whats los apunta Lupita"

# Producto canónico -> categoría. El precio se toma de los datos.
PRODUCTOS = {
    "Concha vainilla": "Pan dulce",
    "Concha chocolate": "Pan dulce",
    "Cuernito": "Pan dulce",
    "Dona chocolate": "Pan dulce",
    "Dona azúcar": "Pan dulce",
    "Empanada de piña": "Pan dulce",
    "Oreja": "Pan dulce",
    "Polvorón": "Pan dulce",
    "Pan de muerto": "Pan dulce",
    "Bolillo": "Pan salado",
    "Telera": "Pan salado",
    "Rebanada de pastel": "Pastelería",
    "Pastel 3 leches chico": "Pastelería",
    "Galleta surtida (kg)": "Galletas",
}
# Variante escrita en el Excel (ya pasada por clave()) -> producto canónico
ALIAS_PRODUCTO = {
    "concha vainilla": "Concha vainilla",
    # Supuesto: "Concha"/"CONCHAS" sin sabor = concha de vainilla (mismo precio $18)
    "concha": "Concha vainilla",
    "conchas": "Concha vainilla",
    "concha chocolate": "Concha chocolate",
    "cuernito": "Cuernito",
    "cuerno": "Cuernito",
    "dona chocolate": "Dona chocolate",
    "dona azucar": "Dona azúcar",
    "empanada de pina": "Empanada de piña",
    "empanada pina": "Empanada de piña",
    "oreja": "Oreja",
    "polvoron": "Polvorón",
    "pan de muerto": "Pan de muerto",
    "bolillo": "Bolillo",
    "telera": "Telera",
    "rebanada pastel": "Rebanada de pastel",
    "pastel 3 leches chico": "Pastel 3 leches chico",
    "galletas (kilo)": "Galleta surtida (kg)",
    "galleta surtida kg": "Galleta surtida (kg)",
}

# Clientes de crédito: "un cliente es un cliente aunque Carmen lo haya escrito de cuatro formas"
CLIENTES = [
    # nombre canónico, días entre cobros, variantes (en clave())
    ("Restaurante La Fogata", 15, ["rest. la fogata", "restaurante la fogata", "la fogata"]),
    ("Tienda Lupita", 7, ["tienda lupita", "tienda de la esquina (lupita)"]),
    ("Abarrotes Don Chuy", 7, ["don chuy", "abarrotes don chuy"]),
    ("Escuela Benito Juárez", 7, ["escuela b. juarez", "escuela benito juarez", "la escuela"]),
    ("Oxxo Mitras", 7, ["oxxo mitras (senor beto)", "beto oxxo"]),
    ("Cafetería El Portal", 7, ["cafeteria el portal", "el portal"]),
]

LUGARES = {
    "harinera del norte (proveedor)": "Harinera del Norte",
    "harinera del norte": "Harinera del Norte",
    "mercado": "Mercado Juárez",
    "mercado juarez": "Mercado Juárez",
}

FACTURA = {"si": "si", "no": "no", "pedir": "pendiente"}

ENCARGO_PAGADO = {"si", "pago en efectivo", "transferencia"}


# --------------------------------------------------------------------------
# Hojas
# --------------------------------------------------------------------------
def limpiar_ventas(ws, id_producto):
    lineas = []          # (fecha, producto_id, cantidad, precio, subtotal)
    notas_por_dia = defaultdict(list)
    ultima_fecha = None
    total_excel_original = None
    suma_excel = 0.0  # suma de los totales que sí venían capturados

    for n, (f, prod, cant, precio, total) in filas_hoja(ws):
        if f is None and clave(total) and clave(precio) == "total mes":
            total_excel_original = a_dinero(total)
            log("Ventas", f"Fila {n}: se descarta la fila 'TOTAL MES' ({total}); el total se calcula.")
            continue
        if f is None and cant is None:
            if prod:
                if ultima_fecha:
                    notas_por_dia[ultima_fecha].append(limpiar_texto(prod))
                log("Ventas", f"Fila {n}: nota suelta '{prod}' -> se guarda en notas de la venta del {ultima_fecha}.")
            continue

        fecha = a_fecha(f)
        nombre = ALIAS_PRODUCTO.get(clave(prod))
        if fecha is None or nombre is None:
            raise ValueError(f"Ventas fila {n}: no se pudo interpretar {f!r} / {prod!r}")
        cantidad = float(cant)
        precio_u = a_dinero(precio)
        calculado = cantidad * precio_u
        tot = a_dinero(total)
        if tot is not None:
            suma_excel += tot
        if tot is None:
            log("Ventas", f"Fila {n}: total vacío ({prod} x{cant} a ${precio_u:g}) -> se calcula {calculado:g}.")
        elif abs(tot - calculado) > 0.01:
            log("Ventas", f"Fila {n}: total {tot:g} no cuadra con {cant} x {precio_u:g} -> se usa {calculado:g}.")
        lineas.append((fecha, id_producto[nombre], cantidad, precio_u, calculado))
        ultima_fecha = fecha

    # Posibles capturas dobles: misma fecha, producto y cantidad. Se conservan
    # (en mostrador es normal vender lo mismo dos veces) pero se reportan.
    repetidas = Counter((l[0], l[1], l[2]) for l in lineas)
    for (fe, pid, ca), veces in repetidas.items():
        if veces > 1:
            log("Ventas", f"Posible duplicado (se conserva): {fe} producto_id={pid} cantidad={ca:g} aparece {veces} veces.")

    # Una venta (cierre del día) por fecha; sus líneas van a detalle_ventas_mostrador
    fechas = sorted({l[0] for l in lineas})
    id_venta = {fe: i for i, fe in enumerate(fechas, start=1)}
    total_dia = defaultdict(float)
    for l in lineas:
        total_dia[l[0]] += l[4]

    ventas = []
    for fe in fechas:
        notas = "; ".join(notas_por_dia.get(fe, [])) or None
        ventas.append({"fecha": fe, "usuario_id": None, "total": total_dia[fe], "notas": notas})

    detalle = [
        {"venta_id": id_venta[l[0]], "producto_id": l[1], "cantidad": l[2],
         "precio_uni": l[3], "subtotal": l[4]}
        for l in sorted(lineas, key=lambda x: x[0])
    ]
    total_limpio = sum(total_dia.values())
    log("Ventas", f"Total del mes limpio: ${total_limpio:,.0f}. 'TOTAL MES' del Excel: "
                  f"${(total_excel_original or 0):,.0f}. Suma de los totales que sí estaban capturados: "
                  f"${suma_excel:,.0f}. El resto (${total_limpio - suma_excel:,.0f}) son totales vacíos "
                  f"que ahora se calculan como cantidad x precio.")
    log("Ventas", "usuario_id queda vacío: el Excel no dice si capturó Lupita o Karla.")
    return ventas, detalle


def construir_productos(ws):
    precios = defaultdict(Counter)
    for _, (f, prod, cant, precio, total) in filas_hoja(ws):
        nombre = ALIAS_PRODUCTO.get(clave(prod))
        if nombre and precio is not None:
            precios[nombre][a_dinero(precio)] += 1
    filas, id_producto = [], {}
    for i, (nombre, cat) in enumerate(PRODUCTOS.items(), start=1):
        if len(precios[nombre]) > 1:
            log("Productos", f"{nombre}: varios precios {dict(precios[nombre])}, se usa el más frecuente.")
        precio = precios[nombre].most_common(1)[0][0] if precios[nombre] else None
        filas.append({"Nombre": nombre, "categoria": cat, "precio_uni": precio,
                      "costo_uni": None, "activo": True})
        id_producto[nombre] = i
    log("Productos", "costo_uni queda vacío: no hay recetas escritas, no se puede calcular todavía.")
    return filas, id_producto


def limpiar_encargos(ws):
    crudos = []
    for n, fila in filas_hoja(ws):
        fp, fe, cliente, tel, desc, anticipo, total, pagado = fila
        if fe is None and cliente is None:
            if any(fila):
                log("Encargos", f"Fila {n}: nota al pie descartada: '{fila[0]}'.")
            continue
        crudos.append((n, fila))

    # Unificar nombres de clientes que solo difieren en acentos/mayúsculas:
    # se queda la variante con acentos (la más "correcta").
    variantes = defaultdict(Counter)
    for _, fila in crudos:
        variantes[clave(fila[2])][limpiar_texto(fila[2])] += 1
    canon = {}
    for k, cnt in variantes.items():
        mejor = max(cnt, key=lambda v: (sum(ord(c) > 127 for c in v), cnt[v]))
        canon[k] = mejor
        if len(cnt) > 1:
            log("Encargos", f"Cliente unificado: {list(cnt)} -> '{mejor}'.")

    # Total por descripción, para rellenar totales vacíos con el precio habitual
    total_por_desc = defaultdict(Counter)
    for _, fila in crudos:
        if fila[6] is not None:
            total_por_desc[clave(fila[4])][a_dinero(fila[6])] += 1

    encargos = []
    for n, (fp, fe, cliente, tel, desc, anticipo, total, pagado) in crudos:
        f_ped, f_ent = a_fecha(fp), a_fecha(fe)
        if f_ped is None or f_ent is None:
            raise ValueError(f"Encargos fila {n}: fecha no interpretable {fp!r} / {fe!r}")
        ant = a_dinero(anticipo) or 0.0
        tot = a_dinero(total)
        if tot is None:
            conocidos = total_por_desc.get(clave(desc))
            if conocidos:
                tot = conocidos.most_common(1)[0][0]
                log("Encargos", f"Fila {n}: total vacío para '{desc}' -> se usa el precio habitual {tot:g}.")
            else:
                log("Encargos", f"Fila {n}: total vacío y sin referencia; queda NULL.")

        texto_pago = clave(pagado)
        if texto_pago in ENCARGO_PAGADO:
            estado = "pagado"
        elif ant > 0:
            estado = "parcial"
        else:
            estado = "pendiente"
        m = re.search(r"falta (\d+)", texto_pago)
        if m and tot is not None and abs((tot - ant) - float(m.group(1))) > 0.01:
            log("Encargos", f"Fila {n}: dice '{pagado}' pero total {tot:g} - anticipo {ant:g} = {tot - ant:g}; "
                            f"se confía en los montos.")
        if f_ent < f_ped:
            log("Encargos", f"Fila {n}: fecha de entrega {f_ent} antes del pedido {f_ped}.")

        telefono = a_telefono(tel)
        if telefono is None:
            log("Encargos", f"Fila {n}: {cliente} sin teléfono.")

        encargos.append({
            "usuario_id": ID_USUARIO_ENCARGOS,
            "nombre_cliente": canon[clave(cliente)],
            "telefono": telefono,
            "fecha_pedido": f_ped,
            "fecha_entrega": f_ent,
            "descripcion": limpiar_texto(desc),
            "anticipo": ant,
            "total": tot,
            "estado_pago": estado,
        })
    por_tel = defaultdict(set)
    for e in encargos:
        if e["telefono"]:
            por_tel[e["telefono"]].add(e["nombre_cliente"])
    for tel, nombres in por_tel.items():
        if len(nombres) > 1:
            log("Encargos", f"Mismo teléfono {tel} para clientes distintos {sorted(nombres)}: verificar con Lupita.")
    log("Encargos", "estado_pago normalizado a: pagado | parcial (dejó anticipo) | pendiente (no ha pagado nada). "
                    "Saldo = total - anticipo cuando no está pagado.")
    return encargos


def limpiar_mayoristas(ws):
    alias = {}
    clientes = []
    for i, (nombre, dias, variantes) in enumerate(CLIENTES, start=1):
        for v in variantes:
            alias[v] = i
        clientes.append({"nombre": nombre, "alias": None, "frecuencia_cobro_dias": dias, "saldo": 0.0})
    vistos = defaultdict(set)

    entregas, pagos = [], []
    for n, fila in filas_hoja(ws):
        cliente, f, desc, monto, pagado, f_pago, saldo_excel = fila
        if f is None and monto is None:
            if cliente:
                log("Mayoristas", f"Fila {n}: nota descartada (preguntar a Carmen): '{cliente}'.")
            continue
        cid = alias.get(clave(cliente))
        if cid is None:
            raise ValueError(f"Mayoristas fila {n}: cliente desconocido {cliente!r}")
        vistos[cid].add(limpiar_texto(cliente))

        fecha = a_fecha(f)
        importe = a_dinero(monto)
        dias = clientes[cid - 1]["frecuencia_cobro_dias"]
        # Fecha en que toca cobrar: los viernes siguientes, salvo quien paga a 15 días
        fecha_cobro = fecha + timedelta(days=dias) if dias != 7 else proximo_viernes(fecha)

        entregas.append({"cliente_mayorista_id": cid, "fecha_entrega": fecha,
                         "descripcion": limpiar_texto(desc), "monto": importe,
                         "fecha_cobro": fecha_cobro})
        entrega_id = len(entregas)

        tp = clave(pagado)
        metodo = "efectivo" if "efectivo" in tp else None
        if tp.startswith("si"):
            fp = a_fecha(f_pago)
            notas = None
            if fp is None and f_pago is not None:
                notas = f"Pagado; fecha original '{f_pago}' (sin día exacto)"
                log("Mayoristas", f"Fila {n}: fecha de pago '{f_pago}' sin día -> fecha_pago NULL, se anota.")
            pagos.append({"cliente_mayorista_id": cid, "entrega_id": entrega_id, "fecha_pago": fp,
                          "monto": importe, "metodo": metodo, "notas": notas})
        elif tp.startswith("parcial"):
            parcial = a_dinero(re.sub(r"[^\d.]", "", tp))
            pagos.append({"cliente_mayorista_id": cid, "entrega_id": entrega_id, "fecha_pago": None,
                          "monto": parcial, "metodo": metodo,
                          "notas": "Pago parcial; fecha no registrada en el Excel"})
            log("Mayoristas", f"Fila {n}: '{pagado}' -> pago de {parcial:g} sin fecha.")
        elif tp == "":
            log("Mayoristas", f"Fila {n}: 'Pagado' vacío -> se toma como NO pagado.")

        if saldo_excel is not None:
            log("Mayoristas", f"Fila {n}: columna Saldo del Excel ({saldo_excel}) se ignora; el saldo se recalcula.")

    # Saldo = entregas - pagos, por cliente
    for e in entregas:
        clientes[e["cliente_mayorista_id"] - 1]["saldo"] += e["monto"]
    for p in pagos:
        clientes[p["cliente_mayorista_id"] - 1]["saldo"] -= p["monto"]
    for i, c in enumerate(clientes, start=1):
        c["alias"] = " | ".join(sorted(vistos[i])) or None
        log("Mayoristas", f"{c['nombre']}: saldo calculado ${c['saldo']:,.0f}. Variantes: {c['alias']}")
    log("Mayoristas", "El saldo de agosto de Don Chuy (~$2,400) NO se incluye: no está documentado.")
    return clientes, entregas, pagos


def limpiar_compras(ws):
    compras, total_excel = [], None
    for n, fila in filas_hoja(ws):
        f, lugar, total, detalle, factura = fila
        if a_fecha(f) is None:
            if clave(lugar) == "total":
                total_excel = a_dinero(total)
                log("Compras", f"Fila {n}: fila TOTAL descartada ({total}).")
            elif any(fila):
                log("Compras", f"Fila {n}: nota descartada: '{fila[0] or lugar}'.")
            continue
        lugar_limpio = LUGARES.get(clave(lugar), limpiar_texto(lugar))
        compras.append({"fecha": a_fecha(f), "lugar": lugar_limpio, "total": a_dinero(total),
                        "detalle": limpiar_texto(detalle),
                        "Factura": FACTURA.get(clave(factura)) if factura else None})
    suma = sum(c["total"] for c in compras)
    log("Compras", f"Suma de tickets ${suma:,.0f} vs TOTAL del Excel ${(total_excel or 0):,.0f}.")
    grupos = Counter((c["fecha"], c["lugar"]) for c in compras)
    for (fe, lu), veces in grupos.items():
        if veces > 1:
            log("Compras", f"Posible ticket duplicado (se conserva): {lu} el {fe} aparece {veces} veces.")
    log("Compras", "Factura: si | no | pendiente ('pedir') | vacío = sin dato.")
    return compras


def limpiar_insumos(ws, fecha_revision):
    insumos = []

    def numero(v):
        if v is None:
            return None
        if isinstance(v, (int, float)):
            return fmt(float(v))
        m = re.search(r"\d+(?:\.\d+)?", str(v))
        return fmt(float(m.group())) if m else None

    for n, fila in filas_hoja(ws):
        nombre, unidad, cant, minimo, prov = fila
        if unidad is None and cant is None:
            if nombre:
                log("Insumos", f"Fila {n}: nota descartada: '{nombre}'.")
            continue
        c, mn = numero(cant), numero(minimo)
        if cant is not None and c != fmt(cant if not isinstance(cant, (int, float)) else float(cant)):
            log("Insumos", f"Fila {n}: cantidad '{cant}' -> {c if c is not None else 'NULL'}.")
        if minimo is None:
            log("Insumos", f"Fila {n}: {nombre} sin mínimo para pedir.")
        insumos.append({"nombre": limpiar_texto(nombre), "unidad": limpiar_texto(unidad),
                        "cantidad_aprox": c, "minimo_pedir": mn,
                        "proveedor": LUGARES.get(clave(prov), limpiar_texto(prov)),
                        "fecha_revision": fecha_revision})
    log("Insumos", f"fecha_revision = {fecha_revision} (supuesto: último lunes de septiembre, el Excel no la trae).")
    return insumos


# --------------------------------------------------------------------------
def main():
    base = Path(__file__).resolve().parent
    excel = Path(sys.argv[1]) if len(sys.argv) > 1 else base / "Panaderia_La_Espiga_Control.xlsx"
    salida = Path(sys.argv[2]) if len(sys.argv) > 2 else base / "csv_supabase"
    salida.mkdir(parents=True, exist_ok=True)

    wb = openpyxl.load_workbook(excel, data_only=True)

    productos, id_producto = construir_productos(wb["Ventas"])
    ventas, detalle = limpiar_ventas(wb["Ventas"], id_producto)
    encargos = limpiar_encargos(wb["Encargos"])
    clientes, entregas, pagos = limpiar_mayoristas(wb["Mayoristas"])
    compras = limpiar_compras(wb["Compras"])
    insumos = limpiar_insumos(wb["Insumos"], date(2026, 9, 28))

    print(f"Escribiendo CSVs en {salida}")
    escribir_csv(salida, "01_usuarios.csv", ["Nombre", "Email", "Rol"], USUARIOS)
    escribir_csv(salida, "02_productos.csv",
                 ["Nombre", "categoria", "precio_uni", "costo_uni", "activo"], productos)
    escribir_csv(salida, "03_clientes_mayoristas.csv",
                 ["nombre", "alias", "frecuencia_cobro_dias"], clientes)  # saldo: vista saldos_clientes
    escribir_csv(salida, "04_insumos.csv",
                 ["nombre", "unidad", "cantidad_aprox", "minimo_pedir", "proveedor", "fecha_revision"], insumos)
    escribir_csv(salida, "05_compras.csv", ["fecha", "lugar", "total", "detalle", "Factura"], compras)
    escribir_csv(salida, "06_ventas.csv", ["fecha", "usuario_id", "total", "notas"], ventas)
    escribir_csv(salida, "07_detalle_ventas_mostrador.csv",
                 ["venta_id", "producto_id", "cantidad", "precio_uni"], detalle)  # subtotal: columna generada
    escribir_csv(salida, "08_encargos.csv",
                 ["usuario_id", "nombre_cliente", "telefono", "fecha_pedido", "fecha_entrega",
                  "descripcion", "anticipo", "total", "estado_pago"], encargos)
    escribir_csv(salida, "09_entregas_credito.csv",
                 ["cliente_mayorista_id", "fecha_entrega", "descripcion", "monto", "fecha_cobro"], entregas)
    escribir_csv(salida, "10_pagos_credito.csv",
                 ["cliente_mayorista_id", "entrega_id", "fecha_pago", "monto", "metodo", "notas"], pagos)

    (salida / "reporte_limpieza.txt").write_text("\n".join(reporte) + "\n", encoding="utf-8")
    print(f"  reporte_limpieza.txt               {len(reporte):>4} decisiones registradas")


if __name__ == "__main__":
    main()
