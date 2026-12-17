/**
 * Congelados Guichi Menéndez Pelayo — conexión con Google Sheets.
 *
 * Pega este archivo en Extensiones → Apps Script de tu hoja de Google y publícalo como
 * "Aplicación web" (Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario).
 * Los pasos completos están en el README.md del repositorio.
 *
 * Crea dos pestañas en la hoja:
 *   - Inventario: un producto por fila, con lo que hay en cada congelador.
 *   - Pedidos:    historial de los pedidos copiados o enviados por WhatsApp.
 */

const HOJA = 'Inventario';
const HOJA_PEDIDOS = 'Pedidos';
const COLS = ['id', 'orden', 'nombre', 'minimo', 'unidad', 'c1', 'c2', 'c3', 'actualizado', 'por'];
const TITULOS = ['id', 'Orden', 'Producto', 'Mínimo', 'Unidad', 'Congelador 1', 'Congelador 2', 'Congelador 3', 'Actualizado', 'Por'];
const EDITABLES = ['orden', 'nombre', 'minimo', 'unidad', 'c1', 'c2', 'c3'];

function doGet() {
  return salida_({ products: leer_() });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const op = JSON.parse(e.postData.contents);
    const sh = hoja_();
    switch (op.action) {
      case 'stock': stock_(sh, op); break;
      case 'product': producto_(sh, op.product, op.by); break;
      case 'delete': borrar_(sh, op.id); break;
      case 'seed': cargar_(sh, op.products); break;
      case 'order': pedido_(op); break;
      default: throw new Error('Acción desconocida: ' + op.action);
    }
    SpreadsheetApp.flush();
    return salida_({ products: leer_() });
  } catch (err) {
    return salida_({ error: String((err && err.message) || err) });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Ayudantes ---------- */

function salida_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function hoja_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(HOJA);
  if (!sh) {
    sh = ss.insertSheet(HOJA, 0);
    sh.getRange(1, 1, 1, TITULOS.length).setValues([TITULOS]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.hideColumns(1); // el id es interno
  }
  return sh;
}

function col_(k) { return COLS.indexOf(k) + 1; }

function leer_() {
  const sh = hoja_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, COLS.length).getValues()
    .filter(function (r) { return r[0] !== ''; })
    .map(function (r) {
      const o = {};
      COLS.forEach(function (k, i) {
        let v = r[i];
        if (v instanceof Date) v = v.toISOString();
        o[k] = v === '' ? null : v;
      });
      return o;
    });
}

function fila_(sh, id) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return -1;
  const ids = sh.getRange(2, 1, n, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function valor_(v) {
  return v === null || v === undefined ? '' : v;
}

function stock_(sh, op) {
  if (['c1', 'c2', 'c3'].indexOf(op.freezer) < 0) throw new Error('Congelador no válido');
  const r = fila_(sh, op.id);
  if (r < 0) throw new Error('Producto no encontrado');
  const v = op.value === null || op.value === '' ? '' : Number(op.value);
  sh.getRange(r, col_(op.freezer)).setValue(v);
  sh.getRange(r, col_('actualizado'), 1, 2).setValues([[new Date(), op.by || '']]);
}

function producto_(sh, p, by) {
  if (!p || !p.id) throw new Error('Producto sin id');
  let r = fila_(sh, p.id);
  if (r < 0) {
    r = sh.getLastRow() + 1;
    sh.getRange(r, 1).setValue(p.id);
  }
  EDITABLES.forEach(function (k) {
    if (k in p) sh.getRange(r, col_(k)).setValue(valor_(p[k]));
  });
}

function borrar_(sh, id) {
  const r = fila_(sh, id);
  if (r > 0) sh.deleteRow(r);
}

function cargar_(sh, products) {
  if (leer_().length) throw new Error('La hoja ya tiene productos');
  const filas = (products || []).map(function (p) {
    return COLS.map(function (k) { return k === 'actualizado' ? '' : valor_(p[k]); });
  });
  if (filas.length) sh.getRange(2, 1, filas.length, COLS.length).setValues(filas);
}

function pedido_(op) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(HOJA_PEDIDOS);
  if (!sh) {
    sh = ss.insertSheet(HOJA_PEDIDOS);
    sh.getRange(1, 1, 1, 3).setValues([['Fecha', 'Por', 'Pedido']]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.setColumnWidth(3, 420);
  }
  sh.appendRow([new Date(), op.by || '', op.text || '']);
}
