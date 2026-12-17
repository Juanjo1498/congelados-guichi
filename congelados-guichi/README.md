# Congelados Guichi Menéndez Pelayo

Web app para controlar los congelados del local y preparar el pedido diario a cocina central.

- **Contar**: eliges el congelador (1, 2 o 3) y apuntas lo que queda de cada producto. Puedes usar `−`/`+` o tocar el número para escribirlo con medias bolsas o cuartos (½, ¼, ¾).
- **Stock**: muestra el total de cada producto, en qué congelador está y si está por debajo del mínimo.
- **Pedido**: calcula lo que falta para llegar al mínimo y redondea hacia arriba a bolsas enteras. Genera el texto para WhatsApp con el encabezado *Congelados Guichi Menéndez Pelayo*. Puedes subir o bajar cantidades antes de copiarlo.
- **Ajustes**: tu nombre, la conexión con la hoja de Google y la lista de productos con sus mínimos (añadir, editar, ordenar y borrar).

Los datos se guardan en una **hoja de Google**, así que todos los compañeros ven el mismo inventario. Sin conexión, la app sigue funcionando: guarda los cambios y los sube cuando vuelve la red. En la hoja verás también la pestaña **Pedidos**, con el historial de cada pedido copiado o enviado.

---

## 1. Subir la app a GitHub (por la web)

1. Entra en <https://github.com/new>.
2. En *Repository name* escribe `congelados-guichi`. Déjalo **Public**, que es lo que necesita GitHub Pages gratis, y pulsa **Create repository**.
3. En la página del repositorio, pulsa **uploading an existing file** (o *Add file → Upload files*).
4. Arrastra **todo el contenido** de esta carpeta, incluida la carpeta `google-apps-script`, y pulsa **Commit changes**.
5. Ve a **Settings → Pages**. En *Branch*, elige `main` y `/ (root)` y pulsa **Save**.
6. En uno o dos minutos la app estará en `https://TU-USUARIO.github.io/congelados-guichi/`.

## 2. Crear la hoja de Google compartida (una sola vez, unos 5 minutos)

1. Entra en <https://sheets.new> con tu cuenta de Google. Ponle de nombre, por ejemplo, *Congelados Guichi*.
2. Menú **Extensiones → Apps Script**.
3. Borra lo que aparece, pega todo el contenido de `google-apps-script/Code.gs` y guarda (icono del disquete).
4. Arriba a la derecha, pulsa **Implementar → Nueva implementación**.
   - Tipo (ruedecita): **Aplicación web**.
   - *Ejecutar como*: **Yo**.
   - *Quién tiene acceso*: **Cualquier usuario**. Así tus compañeros no necesitan cuenta.
   - Pulsa **Implementar** y autoriza los permisos con tu cuenta. Si sale *"Google no ha verificado esta aplicación"*, pulsa *Configuración avanzada → Ir a … (no seguro)*: el script es tuyo.
5. Copia la **URL de la aplicación web**, la que acaba en `/exec`.

## 3. Conectar la app y pasarla a los compañeros

1. Abre la app en tu móvil, ve a **Ajustes → Conexión**, pega la URL y pulsa **Conectar**.
2. La primera vez, la hoja estará vacía y la app te preguntará si sube el inventario. Acepta.
3. Pulsa **Enlace equipo** y mándalo por WhatsApp. Al abrirlo, ya entran conectados.
4. En el móvil: *Compartir → Añadir a pantalla de inicio* para tenerla como una app más.

> ⚠️ Quien tenga ese enlace puede cambiar el inventario. Pásalo solo al equipo. Si algún día quieres cortar el acceso, en Apps Script haz *Implementar → Gestionar implementaciones*, archiva la actual, crea una nueva y comparte el enlace nuevo.

## Cómo se calcula el pedido

`pedido = mínimo − (C1 + C2 + C3)`, redondeado hacia arriba. Si queda ½ bolsa y el mínimo es 2, se piden 2.
Los productos sin mínimo no se piden solos (aparecen avisados). Los que se cuentan en **unidades** (tacos de pringa, tablas de queso) salen en el mensaje como «X unidades».

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html`, `app.css`, `app.js` | La app |
| `seed.js` | Lista inicial: mínimos del folio y recuento del 17/12/2026 |
| `config.js` | Opcional: URL de la hoja fija para todos |
| `google-apps-script/Code.gs` | Script que se pega en la hoja de Google |

Próxima ampliación prevista: mejorar la ubicación de cada producto dentro de cada congelador.
