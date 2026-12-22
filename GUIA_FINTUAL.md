# Actualización automática desde Fintual

Tocas **"Enviar a mi mail"** en Fintual → un script en tu Gmail lee el certificado → el panel en la nube
toma tus posiciones en su siguiente actualización (15 min en horario de mercado, 2 h fuera de él).

```
Fintual ──correo con PDF──▶ Gmail ──▶ Script de Google (tu cuenta)
                                         │  lee el PDF y guarda: símbolo, empresa, nº de acciones, precio promedio
                                         ▼
           GitHub Actions ──pide con clave secreta──▶ enlace privado del script
```

**Qué sale de tu cuenta de Google:** solo símbolo, nombre de la empresa, número de acciones, precio
promedio, tus compras, ventas y dividendos (fecha, cantidad y monto) y los dólares que compraste o vendiste. Tu nombre, RUT y el resto del PDF no salen de Google. GitHub no tiene acceso a tu correo.

## Qué certificado pedir en Fintual
Fintual › Perfil › Certificados:

| Certificado | Qué actualiza | Cuándo usarlo |
|---|---|---|
| **Certificado de transacciones y eventos de capital en Acciones** | Cantidades **y precio promedio exacto** (compras, ventas, splits) | Recomendado: la primera vez y después de comprar |
| Certificado de inversión en Acciones (balance) | Solo cantidades y efectivo pendiente | Rápido; si aparece una acción nueva, el script te pedirá el de transacciones |

## Instalación (una vez, ~10 minutos)

1. Abre https://script.google.com con la misma cuenta de Gmail donde te llegan los correos de Fintual
   → **Nuevo proyecto**. Cámbiale el nombre arriba a la izquierda a `Panel Fintual`.
2. Borra todo el contenido de `Código.gs` y pega el contenido de **`gmail_fintual.gs`**. Guarda (Cmd + S).
3. En el menú izquierdo, junto a **Servicios**, toca **+** → elige **Drive API** → **Agregar**.
4. Arriba, en la lista de funciones, elige **`configurar`** y toca **Ejecutar**.
   - Google pedirá permisos: **Revisar permisos** → tu cuenta → **Configuración avanzada** →
     **Ir a Panel Fintual (no seguro)** → **Permitir**. Aparece "no seguro" porque el script es tuyo y
     no pasó por la verificación de Google para apps públicas.
   - En el **Registro de ejecución** (abajo) aparecerá una clave larga: cópiala.
5. En GitHub, crea el secreto **`FINTUAL_KEY`** con esa clave:
   https://github.com/juaneduardo1233/panel-mercado/settings/secrets/actions/new
6. En Apps Script: **Implementar › Nueva implementación** → engranaje → **Aplicación web**
   - Ejecutar como: **Yo** · Quién tiene acceso: **Cualquier usuario** → **Implementar**
   - Copia la **URL de la aplicación web** (termina en `/exec`).
   - "Cualquier usuario" es necesario para que GitHub pueda consultarla; sin la clave secreta no entrega nada.
7. En GitHub, crea el secreto **`FINTUAL_URL`** con esa URL (mismo enlace del paso 5).
8. En Fintual pide el **certificado de transacciones** (Enviar a mi mail). En menos de 10 minutos te llegará
   un correo **"[Panel de Mercado] Panel actualizado desde Fintual"** con el resumen.
9. Para verlo de inmediato: https://github.com/juaneduardo1233/panel-mercado/actions/workflows/panel.yml
   → **Run workflow**. Si no, se aplica solo en la siguiente actualización programada.

## Despertador del panel (recomendado)

Las tareas programadas de GitHub se atrasan o se saltan. El script de Google hace de reloj: pide a
GitHub una actualización **cada 15 minutos con el mercado de EE.UU. abierto**, cada 2 horas fuera de él,
y **de inmediato** cuando llega un certificado de Fintual.

1. Crea un token en https://github.com/settings/personal-access-tokens/new
   - Nombre `panel-despertador` · Expiración: la más larga que te ofrezca
   - Repository access: **Only select repositories → panel-mercado**
   - Permissions › Repository permissions: **Actions: Read and write** (nada más)
   - Este permiso solo permite lanzar actualizaciones: no puede leer secretos ni cambiar el código.
2. En Apps Script: **Configuración del proyecto** (engranaje, menú izquierdo) › **Propiedades del script**
   › **Agregar propiedad del script** → Propiedad: `GITHUB_TOKEN` · Valor: el token → **Guardar**.
3. Vuelve al **Editor**, elige la función `probarDespertador` y toca **Ejecutar** (Google pedirá un permiso
   nuevo: "conectarse a un servicio externo"). Debe decir **"OK: GitHub está actualizando el panel."**
4. Elige `configurar` y **Ejecutar** una vez más (deja la revisión cada 5 minutos; la clave no cambia).

Si el token vence o falla, te llega un correo y el panel sigue con la actualización de respaldo de GitHub.

## Ver tus compras, tus ventas y el resultado en pesos

"Mi cartera" muestra cuánto y cuándo compraste, lo que ganaste al vender y el efecto del dólar en pesos
(estimado con el dólar de mercado de cada día: el certificado no trae pesos). Si instalaste
el script antes de que existiera esta función:

1. En https://script.google.com abre `Panel Fintual`, reemplaza todo `Código.gs` por el nuevo
   **`gmail_fintual.gs`** y guarda. La clave, el token y las otras carteras no se pierden.
2. **Implementar › Gestionar implementaciones** → lápiz → Versión: **Nueva versión** → **Implementar**.
3. En Fintual pide el **certificado de transacciones** (Enviar a mi mail). El de inversión no trae compras ni ventas.

Los movimientos nuevos aparecen cada vez que llega un certificado de transacciones.

### Tu total: acciones + efectivo en dólares

Para ver **Ganancia total** (con el efectivo sin invertir y el efecto del dólar), pide el mismo día tres certificados:

1. **Transacciones y eventos de capital en Acciones**: compras, ventas y dividendos.
2. **Transacciones en moneda extranjera**: los dólares que compraste y vendiste, con los pesos reales.
3. **Inversión en Acciones** (en dólares o en pesos): las cantidades de hoy y el efectivo sin invertir.

Si después llega solo el de transacciones, el total se oculta hasta el próximo certificado de inversión, para no
mostrar un saldo viejo. Sin el de moneda extranjera, los pesos se estiman con el dólar de mercado.

Con los tres también verás la comparación con el S&P 500 (la misma plata en las mismas fechas) y las comisiones e
impuestos. Las comisiones se estiman con las tarifas de Fintual; si cambian, se ajustan en `FEE_FX`, `FEE_FREE` y
`FEE_ORDER` de `panel_mercado.py`.

## Agregar la cartera de otra persona (por ejemplo, un familiar)

Sirve si esa persona también invierte en **Fintual Acciones** y está de acuerdo. Sus certificados llegan a
su correo, se reenvían solos a tu Gmail y el script los guarda aparte: nunca se mezclan con los tuyos.

**Respeta el orden: primero los pasos 1 a 3 y después el reenvío.** Si su certificado llega antes de que el
script la conozca, el script lo tomaría como tuyo (se arregla pidiendo de nuevo tu certificado de transacciones).

1. En https://script.google.com abre `Panel Fintual`, reemplaza todo `Código.gs` por el nuevo
   **`gmail_fintual.gs`** y guarda. La clave y el token no se pierden.
2. **Configuración del proyecto › Propiedades del script › Agregar propiedad**
   - Propiedad: `CARTERA_2` · Valor: `Nombre | correo@gmail.com` (el correo donde esa persona recibe a Fintual)
   - Para más personas: `CARTERA_3`, `CARTERA_4`…
   - Ejecuta **`verCarteras`**: debe mostrar el nombre con "sin certificado todavía".
3. **Implementar › Gestionar implementaciones** → lápiz → Versión: **Nueva versión** → **Implementar**.
   La URL no cambia, así que en GitHub no hay que tocar nada.
4. En el Gmail **de esa persona** (desde un computador):
   - **Configuración › Ver toda la configuración › Reenvío y correo POP/IMAP › Agregar una dirección de
     reenvío** → tu Gmail. A ti te llega un correo de confirmación: ábrelo y acepta.
   - Deja marcado **Inhabilitar el reenvío**: así no se reenvía todo su correo, solo lo del filtro.
   - **Filtros y direcciones bloqueadas › Crear un filtro nuevo** → De: `fintual` · marca
     **Contiene archivos adjuntos** → **Crear filtro** → **Reenviarlo a** tu Gmail.
   - ¿No usa Gmail, o prefiere no automatizarlo? Basta con que te **reenvíe a mano** el correo con el PDF.
5. En la app de Fintual de esa persona, pedir el **certificado de transacciones y eventos de capital en
   Acciones** (Enviar a mi mail). Te llega el aviso "Panel actualizado desde Fintual · Nombre" y en 2–3
   minutos aparece su cartera en el selector del panel.

**Privacidad:** quien tenga la contraseña del panel ve todas las carteras, la tuya y la de esa persona.

**En el Mac:** `.venv/bin/python fintual.py certificados/<su archivo>.pdf --guardar --cartera "Nombre"`

## Si algo falla
- **Te llega "No pude leer un certificado de Fintual":** en Apps Script ejecuta `probarUltimoCertificado`
  y revisa el Registro de ejecución (muestra cuántas compras/filas leyó).
- **Ver la clave otra vez:** ejecuta `verClave`.
- **Si GitHub no puede consultar el script,** el panel sigue con las posiciones anteriores (no se rompe).
- **No quieres los correos de aviso:** en el script cambia `AVISAR_POR_CORREO = true` a `false`.

## En el Mac (opcional)
Para que el panel local también use Fintual en vez del Excel, guarda el certificado de transacciones en la
carpeta `certificados/` y ejecuta:
`.venv/bin/python fintual.py certificados/<archivo>.pdf --guardar`
