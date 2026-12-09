/**
 * Noches de Deseo · almacén de "Vuestras cartas" en Google Sheets.
 *
 * Instalación (una sola vez):
 *  1. En la hoja de cálculo: Extensiones > Apps Script. Pega este archivo entero.
 *  2. Ejecuta la función crearClave (menú de arriba > Ejecutar) y acepta los permisos.
 *     En el registro de ejecución aparece tu clave: cópiala.
 *  3. Implementar > Nueva implementación > Tipo: Aplicación web.
 *     Ejecutar como: Yo. Quién tiene acceso: Cualquier usuario.
 *     Copia la URL que termina en /exec.
 *  4. En la app, pestaña "Mías" > Conexión: pega la URL y la clave.
 *
 * La URL y la clave nunca van en el repositorio: se escriben en la app y
 * se guardan solo en el navegador de cada móvil.
 */

const HOJA = 'Cartas';
const CABECERA = ['id', 'mazo', 'nivel', 'texto', 'creada'];
const MAX_TEXTO = 300;

/** Ejecútala una vez para generar la clave. Si la vuelves a ejecutar, la clave cambia. */
function crearClave() {
  const clave = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  PropertiesService.getScriptProperties().setProperty('CLAVE', clave);
  hoja_();
  Logger.log('Tu clave es: ' + clave);
}

function doGet() {
  return json_({ ok: true, mensaje: 'Noches de Deseo: la app web funciona. Conéctala desde la pestaña Mías.' });
}

function doPost(e) {
  let p;
  try {
    p = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Petición no válida' });
  }

  const clave = PropertiesService.getScriptProperties().getProperty('CLAVE');
  if (!clave) return json_({ ok: false, error: 'Falta crear la clave: ejecuta crearClave en Apps Script' });
  if (p.clave !== clave) return json_({ ok: false, error: 'Clave incorrecta' });

  const sh = hoja_();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (p.accion === 'anadir') {
      const filas = (p.cartas || [])
        .filter(valida_)
        .map(c => [Utilities.getUuid(), c.mazo, Number(c.nivel), textoSeguro_(c.texto), new Date()]);
      if (filas.length) sh.getRange(sh.getLastRow() + 1, 1, filas.length, CABECERA.length).setValues(filas);
    } else if (p.accion === 'borrar') {
      const ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(r => String(r[0]));
      const i = ids.indexOf(String(p.id));
      if (i > 0) sh.deleteRow(i + 1);
    } else if (p.accion !== 'leer') {
      return json_({ ok: false, error: 'Acción desconocida' });
    }
    return json_({ ok: true, cartas: leer_(sh) });
  } finally {
    lock.releaseLock();
  }
}

function hoja_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(HOJA);
  if (!sh) {
    sh = ss.insertSheet(HOJA);
    sh.getRange(1, 1, 1, CABECERA.length).setValues([CABECERA]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('D:D').setWrap(true);
  }
  return sh;
}

function leer_(sh) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, 4).getValues()
    .filter(r => r[0] && r[3])
    .map(r => ({ id: String(r[0]), mazo: String(r[1]), nivel: Number(r[2]), texto: String(r[3]) }));
}

function valida_(c) {
  return c && typeof c.texto === 'string' && c.texto.trim() &&
    ['previa', 'accion'].indexOf(c.mazo) >= 0 && [1, 2, 3].indexOf(Number(c.nivel)) >= 0;
}

/** Evita que un texto que empiece por = + - @ se interprete como fórmula. */
function textoSeguro_(t) {
  t = t.trim().slice(0, MAX_TEXTO);
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
