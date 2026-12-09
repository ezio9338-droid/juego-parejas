/**
 * Noches de Deseo · todas las cartas del juego en Google Sheets.
 *
 * Hoja "Cartas", columnas: id | tipo | nivel | texto | creada
 *   tipo:  Pregunta, Reto, Roleplay o Comodín
 *   nivel: 1 (Suave), 2 (Caliente) o 3 (Sin frenos)
 * Las filas se mantienen ordenadas de menor a mayor nivel y, dentro de cada nivel, por tipo.
 *
 * Instalación o actualización:
 *  1. Extensiones > Apps Script. Sustituye todo el código por este archivo y guarda.
 *  2. Elige la función "instalar" y pulsa Ejecutar. Acepta los permisos.
 *     - Si la hoja tiene un formato anterior (con mazo y categoría), guarda una copia
 *       llamada "Cartas (copia anterior)" y convierte la hoja sin perder ninguna carta.
 *       Los tipos que no son Pregunta, Reto, Roleplay o Comodín (por ejemplo Ritual) pasan a Reto.
 *     - Si la hoja está vacía, carga las cartas del juego.
 *     - Crea la clave si no existía y la muestra en el registro de ejecución.
 *  3. Implementar > Gestionar implementaciones > lápiz > Versión: Nueva versión > Implementar.
 *     (Primera vez: Implementar > Nueva implementación > Aplicación web,
 *      Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario.)
 *
 * Menú "Noches de Deseo" en la hoja:
 *  - Ordenar por nivel: después de editar niveles o tipos a mano.
 *  - Recuperar las cartas del juego que falten: vuelve a añadir las originales que hayas borrado.
 */

const HOJA = 'Cartas';
const CABECERA = ['id', 'tipo', 'nivel', 'texto', 'creada'];
const TIPOS = ['Pregunta', 'Reto', 'Roleplay', 'Comodín'];
const MAX_TEXTO = 300;

/* ---------- configuración ---------- */

function instalar() {
  const props = PropertiesService.getScriptProperties();
  let clave = props.getProperty('CLAVE');
  if (!clave) {
    clave = nuevaClave_();
    props.setProperty('CLAVE', clave);
  }
  const sh = hoja_();
  let nuevas = 0;
  if (sh.getLastRow() < 2) nuevas = cargarIniciales_(sh);
  ordenar_(sh);
  Logger.log('Listo. Cartas en la hoja: ' + (sh.getLastRow() - 1) + (nuevas ? ' (cargadas ahora: ' + nuevas + ')' : '') + '.');
  Logger.log('Tu clave es: ' + clave);
}

/** Genera una clave nueva. Después hay que volver a conectar los móviles. */
function crearClave() {
  const clave = nuevaClave_();
  PropertiesService.getScriptProperties().setProperty('CLAVE', clave);
  Logger.log('Tu clave nueva es: ' + clave);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Noches de Deseo')
    .addItem('Ordenar por nivel', 'ordenarPorNivel')
    .addItem('Recuperar las cartas del juego que falten', 'recuperarCartas')
    .addToUi();
}

function ordenarPorNivel() { ordenar_(hoja_()); }

function recuperarCartas() {
  const sh = hoja_();
  const n = cargarIniciales_(sh);
  ordenar_(sh);
  SpreadsheetApp.getActive().toast(n ? 'Añadidas ' + n + ' cartas.' : 'No faltaba ninguna carta.');
}

/* ---------- app web ---------- */

function doGet() {
  return json_({ ok: true, mensaje: 'Noches de Deseo: la app web funciona. Conéctala desde la pestaña Cartas.' });
}

function doPost(e) {
  let p;
  try {
    p = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Petición no válida' });
  }

  const clave = PropertiesService.getScriptProperties().getProperty('CLAVE');
  if (!clave) return json_({ ok: false, error: 'Falta ejecutar instalar en Apps Script' });
  if (p.clave !== clave) return json_({ ok: false, error: 'Clave incorrecta' });

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = hoja_();
    if (p.accion === 'anadir') {
      const filas = (p.cartas || []).map(fila_).filter(Boolean);
      if (filas.length) {
        sh.getRange(sh.getLastRow() + 1, 1, filas.length, CABECERA.length).setValues(filas);
        ordenar_(sh);
      }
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

/* ---------- hoja ---------- */

function hoja_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(HOJA);
  if (!sh) {
    sh = ss.insertSheet(HOJA);
    formatear_(sh);
    return sh;
  }
  const cab = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(v => String(v).trim().toLowerCase());
  if (cab.slice(0, CABECERA.length).join('|') !== CABECERA.join('|')) migrar_(ss, sh, cab);
  return sh;
}

function formatear_(sh) {
  sh.getRange(1, 1, 1, CABECERA.length).setValues([CABECERA]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange('D:D').setWrap(true);
  sh.setColumnWidth(4, 520);
}

/**
 * Convierte cualquier formato anterior: busca las columnas por su nombre
 * (id, tipo, nivel, texto, creada) y descarta el resto (mazo, categoria…).
 * Antes guarda una copia de la hoja tal como estaba.
 */
function migrar_(ss, sh, cab) {
  const col = nombre => cab.indexOf(nombre);
  const cTexto = col('texto');
  if (cTexto < 0) throw new Error('La hoja "' + HOJA + '" no tiene columna "texto": no sé convertirla.');

  const n = sh.getLastRow() - 1;
  const datos = n > 0 ? sh.getRange(2, 1, n, cab.length).getValues() : [];

  const nombreCopia = HOJA + ' (copia anterior)';
  const vieja = ss.getSheetByName(nombreCopia);
  if (vieja) ss.deleteSheet(vieja);
  sh.copyTo(ss).setName(nombreCopia);

  const filas = datos
    .filter(r => String(r[cTexto]).trim())
    .map(r => [
      col('id') >= 0 && r[col('id')] ? String(r[col('id')]) : Utilities.getUuid(),
      tipoValido_(col('tipo') >= 0 ? r[col('tipo')] : ''),
      nivelValido_(col('nivel') >= 0 ? r[col('nivel')] : 1),
      textoSeguro_(String(r[cTexto])),
      col('creada') >= 0 && r[col('creada')] ? r[col('creada')] : new Date()
    ]);

  sh.clear();
  formatear_(sh);
  if (filas.length) sh.getRange(2, 1, filas.length, CABECERA.length).setValues(filas);
}

function cargarIniciales_(sh) {
  const n = sh.getLastRow() - 1;
  const ya = new Set(n > 0 ? sh.getRange(2, 4, n, 1).getValues().map(r => String(r[0]).trim()) : []);
  const ahora = new Date();
  const filas = CARTAS_INICIALES
    .filter(c => !ya.has(c[2]))
    .map(c => [Utilities.getUuid(), c[0], c[1], textoSeguro_(c[2]), ahora]);
  if (filas.length) sh.getRange(sh.getLastRow() + 1, 1, filas.length, CABECERA.length).setValues(filas);
  return filas.length;
}

/** Nivel 1 → 3; dentro de cada nivel: Pregunta, Reto, Roleplay, Comodín; después, por fecha. */
function ordenar_(sh) {
  const n = sh.getLastRow() - 1;
  if (n < 2) return;
  const rango = sh.getRange(2, 1, n, CABECERA.length);
  const filas = rango.getValues();
  const posTipo = t => { const i = TIPOS.indexOf(String(t)); return i < 0 ? TIPOS.length : i; };
  filas.sort((a, b) =>
    (Number(a[2]) - Number(b[2])) ||
    (posTipo(a[1]) - posTipo(b[1])) ||
    (new Date(a[4]) - new Date(b[4])));
  rango.setValues(filas.map(f => f.map((v, i) => i === 3 ? textoSeguro_(String(v)) : v)));
}

function leer_(sh) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, 4).getValues()
    .filter(r => r[0] && String(r[3]).trim())
    .map(r => ({ id: String(r[0]), tipo: tipoValido_(r[1]), nivel: nivelValido_(r[2]), texto: String(r[3]) }));
}

function fila_(c) {
  if (!c || typeof c.texto !== 'string' || !c.texto.trim()) return null;
  return [Utilities.getUuid(), tipoValido_(c.tipo), nivelValido_(c.nivel), textoSeguro_(c.texto), new Date()];
}

/* ---------- utilidades ---------- */

function tipoValido_(t) {
  t = String(t || '').trim();
  const i = TIPOS.map(x => x.toLowerCase()).indexOf(t.toLowerCase());
  return i >= 0 ? TIPOS[i] : 'Reto';
}

function nivelValido_(n) {
  n = Math.round(Number(n));
  return n >= 1 && n <= 3 ? n : 1;
}

function nuevaClave_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 16);
}

/** Evita que un texto que empiece por = + - @ se interprete como fórmula. */
function textoSeguro_(t) {
  t = t.trim().slice(0, MAX_TEXTO);
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- cartas del juego (solo se cargan con la hoja vacía o desde el menú) ---------- */
/* [tipo, nivel, texto] */
const CARTAS_INICIALES = [
  ["Reto", 1, "Apagad los móviles y dejadlos en otra habitación. Lo que pase esta noche es solo vuestro."],
  ["Reto", 1, "Elegid juntos una canción que marque el inicio del juego. Ponedla y bailadla abrazados de principio a fin."],
  ["Reto", 1, "Miraos a los ojos sin hablar durante 60 segundos. Quien se ría primero, sirve la siguiente bebida."],
  ["Reto", 1, "Bajad las luces y encended una vela (o la linterna del móvil bajo un vaso). A partir de ahora, solo luz tenue."],
  ["Reto", 1, "Acordad vuestra palabra de pausa. Si alguien la dice, se para todo sin preguntas y se cambia de carta."],
  ["Reto", 1, "Cada uno dice en voz alta una cosa que le apetece esta noche y otra que prefiere dejar fuera."],
  ["Reto", 1, "Brindad por algo que os haya salido bien como pareja este último mes."],
  ["Reto", 1, "Respirad juntos: frente con frente, cinco respiraciones lentas sincronizadas. Luego empezáis."],
  ["Reto", 2, "Elegid una prenda cada uno que el otro tendrá que quitaros cuando os toque una carta de nivel 3."],
  ["Pregunta", 1, "¿Qué fue lo primero que te llamó la atención de mí, físicamente?"],
  ["Pregunta", 1, "¿En qué momento exacto supiste que te gustaba de verdad?"],
  ["Pregunta", 1, "¿Qué prenda mía te gusta más verme puesta? ¿Y quitada?"],
  ["Pregunta", 1, "Describe nuestra primera cita como si fuera la sinopsis de una película."],
  ["Pregunta", 1, "¿Qué gesto mío te desarma sin que yo me dé cuenta?"],
  ["Pregunta", 1, "Si esta noche tuviera banda sonora, ¿qué canción sonaría ahora mismo?"],
  ["Reto", 1, "Dile al oído tres cosas que te gustan de su cuerpo, sin repetir ninguna parte."],
  ["Reto", 1, "Haz tu mejor imitación de cómo intento ligar contigo. Tu pareja puntúa del 1 al 10."],
  ["Reto", 1, "Escribe con el dedo una palabra en su espalda. Si la adivina, te debe un beso; si no, se lo debes tú."],
  ["Pregunta", 1, "¿Cuál es el sitio más raro donde te has imaginado besándome?"],
  ["Pregunta", 2, "¿Cuál ha sido el beso nuestro que más recuerdas? Cuéntalo con detalle."],
  ["Pregunta", 2, "¿Qué parte de tu cuerpo te gusta más que te toque y no te atreves a pedir?"],
  ["Pregunta", 2, "Del 1 al 10, ¿cuánto te apetezco ahora mismo? Justifica la nota."],
  ["Pregunta", 2, "¿Qué olor, sonido o palabra te pone de humor al instante?"],
  ["Reto", 2, "Dale un beso en un sitio donde nunca le hayas besado."],
  ["Reto", 2, "Mándale ahora un mensaje al móvil (aunque esté al lado) con lo que le harías si estuvierais solos en un ascensor."],
  ["Pregunta", 2, "¿Qué ropa interior mía es tu favorita? ¿Y qué te gustaría que me comprara?"],
  ["Pregunta", 2, "¿Cuál ha sido el momento más atrevido que hemos vivido juntos?"],
  ["Reto", 2, "Susúrrale una frase que normalmente te daría vergüenza decir en voz alta."],
  ["Pregunta", 2, "¿Qué es lo que más te gusta que te haga… y que te diga mientras tanto?"],
  ["Pregunta", 3, "Si pudieras repetir una noche nuestra exactamente igual, ¿cuál sería?"],
  ["Pregunta", 3, "¿Hay algo que hayamos hecho que te encantó y nunca me lo dijiste?"],
  ["Pregunta", 3, "¿Qué te gustaría probar al menos una vez conmigo? Puedes responder al oído."],
  ["Pregunta", 1, "¿Qué es lo que más valoras de cómo te cuido?"],
  ["Pregunta", 1, "¿Cuándo te has sentido más orgulloso/a de nosotros?"],
  ["Pregunta", 1, "¿Qué plan pequeño te haría feliz esta semana?"],
  ["Pregunta", 1, "¿Qué costumbre nuestra no cambiarías por nada?"],
  ["Reto", 1, "Dile tres cosas que haya hecho por ti últimamente y que quizá no le agradeciste."],
  ["Reto", 1, "Abrazo largo: 20 segundos sin soltarse. Contadlos en silencio."],
  ["Pregunta", 2, "¿En qué momento de nuestra relación te sentiste más cerca de mí?"],
  ["Pregunta", 2, "¿Hay algo que te gustaría que hiciera más a menudo?"],
  ["Pregunta", 2, "¿Qué te hace sentir deseado/a por mí? ¿Y qué echas de menos?"],
  ["Pregunta", 2, "¿Qué es lo que más te cuesta pedirme?"],
  ["Pregunta", 2, "Termina la frase: «Me siento más libre contigo cuando…»"],
  ["Reto", 2, "Coge sus manos y dile una cosa de su forma de ser que te sigue enamorando."],
  ["Pregunta", 2, "¿Cómo te gustaría que fuera nuestra vida dentro de cinco años?"],
  ["Pregunta", 3, "¿Hay algo de nuestra intimidad que te gustaría cambiar y no sabías cómo decirlo? Ahora es el momento, sin juicios."],
  ["Pregunta", 3, "¿Qué te hace sentir seguro/a para dejarte llevar conmigo?"],
  ["Reto", 3, "Escribid cada uno en un papel un deseo para el próximo mes. Doblado, al cofre (o a un cajón). Se abre dentro de 30 días."],
  ["Pregunta", 3, "¿Qué momento nuestro te gustaría recordar cuando seamos mayores?"],
  ["Reto", 1, "Bésale el cuello despacio durante 30 segundos. Sin pasar de ahí."],
  ["Reto", 1, "Siéntate en su regazo de frente y quedaos así hasta la siguiente carta."],
  ["Reto", 1, "Recorre con la yema de los dedos su brazo, desde la muñeca hasta el hombro, lo más lento que puedas."],
  ["Reto", 1, "Beso de película: 30 segundos, sin manos."],
  ["Reto", 1, "Quítale una prenda a tu elección. Solo una."],
  ["Reto", 1, "Muérdele suavemente el lóbulo de la oreja y susúrrale lo que viene a continuación."],
  ["Reto", 2, "Véndale los ojos. Durante un minuto le besas donde quieras y tiene que adivinar cada sitio."],
  ["Reto", 2, "Bésale de los pies a la cabeza en diez besos. Ni uno más, ni uno menos."],
  ["Reto", 2, "Desnúdale despacio usando solo la boca y los dientes para una prenda."],
  ["Reto", 2, "Tu pareja tiene las manos quietas durante dos minutos. Tú decides qué pasa en ese tiempo."],
  ["Reto", 2, "Haz un baile sensual de una canción completa. Tu pareja no puede tocar hasta que acabe."],
  ["Reto", 2, "Usa un cubito de hielo (o algo frío) para dibujar un camino por su espalda. Luego sigue el mismo camino con besos."],
  ["Reto", 2, "Guía su mano por tu cuerpo y enséñale exactamente cómo te gusta que te toque."],
  ["Reto", 2, "Juego del espejo: durante un minuto tiene que copiar exactamente cada caricia que tú le hagas."],
  ["Reto", 2, "Elige una zona de su cuerpo. Durante dos minutos solo puedes dedicarte a esa zona."],
  ["Reto", 3, "Quitaos lo que os quede de ropa. Lo que queda de partida se juega así."],
  ["Reto", 3, "Tres minutos en los que tú mandas: tu pareja hace todo lo que le pidas (dentro de lo acordado)."],
  ["Reto", 3, "Ralentiza todo al máximo: cinco minutos en los que nada puede ir rápido. Quien acelere, pierde y cumple un deseo."],
  ["Reto", 3, "Elige una postura nueva para los dos y probadla, aunque sea solo para reíros."],
  ["Reto", 3, "Llévale a otra habitación de la casa. El juego continúa allí."],
  ["Reto", 3, "Juego de la contención: le provocas todo lo que quieras durante tres minutos y no puede pasar de ahí hasta que suene la alarma."],
  ["Reto", 3, "Tu pareja dice en voz alta lo que quiere que le hagas ahora. Tú lo cumples."],
  ["Reto", 3, "Ducha juntos. Las cartas pueden esperar."],
  ["Reto", 3, "Elige el sitio más inesperado de la casa. Cinco minutos allí, pase lo que pase."],
  ["Reto", 3, "Véndale los ojos y átale las muñecas con un pañuelo, sin apretar. Durante tres minutos decides tú todo lo que pasa."],
  ["Reto", 3, "Ponte encima y marca tú el ritmo de lo que viene. Tu pareja no puede cambiarlo hasta la siguiente carta."],
  ["Reto", 3, "Durante tres minutos solo puedes usar la boca. Las manos, a la espalda."],
  ["Reto", 3, "Dile al oído, con todo detalle, lo que vas a hacerle en los próximos cinco minutos. Y cúmplelo."],
  ["Reto", 3, "Buscad un espejo. Lo que pase en la siguiente carta tiene que verse reflejado en él."],
  ["Reto", 3, "Uno de los dos se queda completamente quieto. El otro tiene cinco minutos para hacerle perder el control."],
  ["Reto", 3, "Aceite o crema por todo su cuerpo, sin saltarte ninguna zona. Tómate todo el tiempo que quieras."],
  ["Reto", 3, "Cambio de mando: quien haya llevado la iniciativa hasta ahora se deja llevar el resto de la noche."],
  ["Reto", 3, "Silencio absoluto hasta la siguiente carta. Quien haga el primer ruido cumple un deseo del otro."],
  ["Pregunta", 1, "¿Qué escenario de película o serie te ha dado ideas alguna vez?"],
  ["Pregunta", 1, "Si pudiéramos escaparnos una noche a cualquier sitio, ¿dónde sería y qué haríamos?"],
  ["Pregunta", 1, "¿Qué disfraz o personaje te gustaría verme interpretar?"],
  ["Roleplay", 2, "Desconocidos en un bar: os conocéis por primera vez. Uno intenta ligar, el otro se hace el difícil. Cinco minutos de personaje."],
  ["Roleplay", 2, "Masajista y cliente: uno ofrece «el tratamiento completo de la casa». El cliente decide si deja propina."],
  ["Roleplay", 2, "Habitación de hotel: uno llega antes y espera. El otro llama a la puerta como si no se conocieran."],
  ["Roleplay", 2, "El/la jefe/a y el/la nuevo/a: alguien tiene que ganarse un ascenso esta noche."],
  ["Pregunta", 2, "Cuéntame una fantasía que tengas, aunque sea solo para imaginarla y no para hacerla."],
  ["Pregunta", 2, "¿Hay algún lugar (que no sea la cama) donde te apetecería hacerlo conmigo?"],
  ["Reto", 2, "Escríbele en un papel una fantasía en tres líneas. Tu pareja la lee en silencio y decide si la guarda para otro día."],
  ["Roleplay", 3, "Tú eres su esclavo/a de deseos durante diez minutos. Él/ella da las órdenes; tú respondes «sí, por supuesto»."],
  ["Roleplay", 3, "Fiesta de máscaras: no podéis ver los ojos del otro (antifaz o venda). Nadie dice su nombre en toda la escena."],
  ["Roleplay", 3, "Reencuentro de ex: hace años que no os veis y la tensión sigue ahí. ¿Quién cede primero?"],
  ["Pregunta", 3, "¿Cuál es la fantasía que más te cuesta confesar? Puedes decirla al oído o escribirla."],
  ["Reto", 3, "Cuéntale con todo detalle, en susurros, cómo empezaría vuestra noche perfecta. Él/ella no puede interrumpir."],
  ["Roleplay", 3, "El masaje que se va de las manos: empieza como el del Bono 1 y quien lo recibe decide cuándo deja de ser profesional."],
  ["Roleplay", 3, "Llamada indecente: id a habitaciones distintas y llamaos por teléfono. Solo podéis contar lo que haríais si estuvierais juntos. Quien no aguante más va a buscar al otro."],
  ["Reto", 3, "Elegid una de las fantasías que hayáis confesado esta noche y hacedla realidad ahora, dentro de lo acordado."],
  ["Comodín", 1, "Descarta la próxima carta que no te guste sin cumplirla."],
  ["Comodín", 1, "Cambio de turno: ahora la carta la cumple quien la ha leído."],
  ["Comodín", 2, "Doble o nada: saca otra carta. Tenéis que cumplir las dos a la vez."],
  ["Comodín", 2, "Cupón instantáneo: tu pareja te debe un deseo que podrás canjear cuando quieras esta semana."],
  ["Comodín", 2, "Inviertes los papeles: durante la próxima carta, quien suele llevar la iniciativa la cede."],
  ["Comodín", 2, "Prohibido usar las manos hasta nueva carta."],
  ["Comodín", 3, "Subida de nivel: la siguiente carta se saca del nivel 3, os toque lo que os toque."],
  ["Comodín", 3, "Tú eliges: inventa el reto que quieras. Tu pareja puede vetarlo una sola vez."],
  ["Comodín", 3, "Fin del juego: guardad las cartas. A partir de aquí, sin reglas."],
  ["Comodín", 3, "Doble turno: tu pareja saca dos cartas de nivel 3 y elige cuál te toca."]
];
