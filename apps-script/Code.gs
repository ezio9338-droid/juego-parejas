/**
 * Noches de Deseo · todas las cartas del juego en Google Sheets.
 *
 * Hoja "Cartas", columnas: id | mazo | categoria | nivel | tipo | texto | creada
 * Las filas se mantienen ordenadas de menor a mayor nivel.
 *
 * Instalación (o actualización desde la versión anterior):
 *  1. En la hoja de cálculo: Extensiones > Apps Script. Sustituye todo el código por este archivo.
 *  2. Elige la función "instalar" y pulsa Ejecutar. Acepta los permisos.
 *     - Crea la clave si no existía (y la muestra en el registro de ejecución).
 *     - Crea la hoja "Cartas" o convierte la de la versión anterior sin perder vuestras cartas.
 *     - Carga las 110 cartas del juego (sin duplicar las que ya estén) y lo ordena todo por nivel.
 *  3. Primera vez: Implementar > Nueva implementación > Aplicación web
 *     (Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario) y copia la URL /exec.
 *     Si ya la tenías implementada: Implementar > Gestionar implementaciones > editar (lápiz) >
 *     Versión: Nueva versión > Implementar. Así la URL no cambia.
 *
 * Si editas niveles a mano en la hoja, usa el menú "Noches de Deseo > Ordenar por nivel".
 */

const HOJA = 'Cartas';
const CABECERA = ['id', 'mazo', 'categoria', 'nivel', 'tipo', 'texto', 'creada'];
const CABECERA_ANTIGUA = ['id', 'mazo', 'nivel', 'texto', 'creada'];
const MAX_TEXTO = 300;
const CATEGORIAS = [
  ['Rituales para empezar', 'previa'],
  ['Romper el hielo', 'previa'],
  ['Conexión emocional', 'previa'],
  ['Subir la temperatura', 'accion'],
  ['Fantasías y roleplay', 'accion'],
  ['Modo sorpresa', 'accion'],
  ['Vuestras cartas', null]   // mazo libre
];
const TIPOS = ['Reto', 'Pregunta', 'Roleplay', 'Ritual', 'Comodín', 'Vuestra carta'];

/* ---------- configuración ---------- */

function instalar() {
  const props = PropertiesService.getScriptProperties();
  let clave = props.getProperty('CLAVE');
  if (!clave) {
    clave = nuevaClave_();
    props.setProperty('CLAVE', clave);
  }
  const sh = hoja_();
  const nuevas = cargarIniciales_(sh);
  ordenar_(sh);
  Logger.log('Listo. Cartas añadidas ahora: ' + nuevas + '. Total en la hoja: ' + (sh.getLastRow() - 1) + '.');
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
  const cab = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(String);
  if (cab.slice(0, CABECERA_ANTIGUA.length).join('|') === CABECERA_ANTIGUA.join('|') && cab[2] !== 'categoria') {
    migrar_(sh);
  }
  return sh;
}

function formatear_(sh) {
  sh.getRange(1, 1, 1, CABECERA.length).setValues([CABECERA]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange('F:F').setWrap(true);
  sh.setColumnWidth(6, 480);
}

/** Convierte la hoja de la versión anterior (id, mazo, nivel, texto, creada). */
function migrar_(sh) {
  const n = sh.getLastRow() - 1;
  const viejas = n > 0 ? sh.getRange(2, 1, n, 5).getValues() : [];
  sh.clear();
  formatear_(sh);
  const filas = viejas.filter(r => r[0] && r[3]).map(r =>
    [String(r[0]), r[1] === 'previa' ? 'previa' : 'accion', 'Vuestras cartas', Number(r[2]) || 1, 'Vuestra carta', r[3], r[4] || new Date()]);
  if (filas.length) sh.getRange(2, 1, filas.length, CABECERA.length).setValues(filas);
}

function cargarIniciales_(sh) {
  const n = sh.getLastRow() - 1;
  const ya = new Set(n > 0 ? sh.getRange(2, 6, n, 1).getValues().map(r => String(r[0]).trim()) : []);
  const ahora = new Date();
  const filas = CARTAS_INICIALES
    .filter(c => !ya.has(c[4]))
    .map(c => [Utilities.getUuid(), c[0], c[1], c[2], c[3], textoSeguro_(c[4]), ahora]);
  if (filas.length) sh.getRange(sh.getLastRow() + 1, 1, filas.length, CABECERA.length).setValues(filas);
  return filas.length;
}

/** Nivel 1 → 3; dentro de cada nivel, mazo Previa antes que Acción y por categoría. */
function ordenar_(sh) {
  const n = sh.getLastRow() - 1;
  if (n < 2) return;
  const rango = sh.getRange(2, 1, n, CABECERA.length);
  const filas = rango.getValues();
  const posCat = nombre => {
    const i = CATEGORIAS.findIndex(c => c[0] === nombre);
    return i < 0 ? CATEGORIAS.length : i;
  };
  filas.sort((a, b) =>
    (Number(a[3]) - Number(b[3])) ||
    ((a[1] === 'previa' ? 0 : 1) - (b[1] === 'previa' ? 0 : 1)) ||
    (posCat(a[2]) - posCat(b[2])) ||
    (new Date(a[6]) - new Date(b[6])));
  rango.setValues(filas.map(f => f.map((v, i) => i === 5 ? textoSeguro_(String(v)) : v)));
}

function leer_(sh) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, 6).getValues()
    .filter(r => r[0] && r[5])
    .map(r => ({ id: String(r[0]), mazo: String(r[1]), categoria: String(r[2]), nivel: Number(r[3]), tipo: String(r[4]), texto: String(r[5]) }));
}

function fila_(c) {
  if (!c || typeof c.texto !== 'string' || !c.texto.trim()) return null;
  const cat = CATEGORIAS.find(x => x[0] === c.categoria);
  if (!cat) return null;
  const mazo = cat[1] || (c.mazo === 'previa' ? 'previa' : c.mazo === 'accion' ? 'accion' : null);
  const nivel = Number(c.nivel);
  if (!mazo || [1, 2, 3].indexOf(nivel) < 0) return null;
  const tipo = TIPOS.indexOf(c.tipo) >= 0 ? c.tipo : 'Reto';
  return [Utilities.getUuid(), mazo, cat[0], nivel, tipo, textoSeguro_(c.texto), new Date()];
}

/* ---------- utilidades ---------- */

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

/* ---------- las 110 cartas del juego ---------- */
/* [mazo, categoría, nivel, tipo, texto] */
const CARTAS_INICIALES = [
  ["previa", "Rituales para empezar", 1, "Ritual", "Apagad los móviles y dejadlos en otra habitación. Lo que pase esta noche es solo vuestro."],
  ["previa", "Rituales para empezar", 1, "Ritual", "Elegid juntos una canción que marque el inicio del juego. Ponedla y bailadla abrazados de principio a fin."],
  ["previa", "Rituales para empezar", 1, "Ritual", "Miraos a los ojos sin hablar durante 60 segundos. Quien se ría primero, sirve la siguiente bebida."],
  ["previa", "Rituales para empezar", 1, "Ritual", "Bajad las luces y encended una vela (o la linterna del móvil bajo un vaso). A partir de ahora, solo luz tenue."],
  ["previa", "Rituales para empezar", 1, "Ritual", "Acordad vuestra palabra de pausa. Si alguien la dice, se para todo sin preguntas y se cambia de carta."],
  ["previa", "Rituales para empezar", 1, "Ritual", "Cada uno dice en voz alta una cosa que le apetece esta noche y otra que prefiere dejar fuera."],
  ["previa", "Rituales para empezar", 1, "Ritual", "Brindad por algo que os haya salido bien como pareja este último mes."],
  ["previa", "Rituales para empezar", 1, "Ritual", "Respirad juntos: frente con frente, cinco respiraciones lentas sincronizadas. Luego empezáis."],
  ["previa", "Rituales para empezar", 2, "Ritual", "Elegid una prenda cada uno que el otro tendrá que quitaros cuando os toque una carta de nivel 3."],
  ["previa", "Romper el hielo", 1, "Pregunta", "¿Qué fue lo primero que te llamó la atención de mí, físicamente?"],
  ["previa", "Romper el hielo", 1, "Pregunta", "¿En qué momento exacto supiste que te gustaba de verdad?"],
  ["previa", "Romper el hielo", 1, "Pregunta", "¿Qué prenda mía te gusta más verme puesta? ¿Y quitada?"],
  ["previa", "Romper el hielo", 1, "Pregunta", "Describe nuestra primera cita como si fuera la sinopsis de una película."],
  ["previa", "Romper el hielo", 1, "Pregunta", "¿Qué gesto mío te desarma sin que yo me dé cuenta?"],
  ["previa", "Romper el hielo", 1, "Pregunta", "Si esta noche tuviera banda sonora, ¿qué canción sonaría ahora mismo?"],
  ["previa", "Romper el hielo", 1, "Reto", "Dile al oído tres cosas que te gustan de su cuerpo, sin repetir ninguna parte."],
  ["previa", "Romper el hielo", 1, "Reto", "Haz tu mejor imitación de cómo intento ligar contigo. Tu pareja puntúa del 1 al 10."],
  ["previa", "Romper el hielo", 1, "Reto", "Escribe con el dedo una palabra en su espalda. Si la adivina, te debe un beso; si no, se lo debes tú."],
  ["previa", "Romper el hielo", 1, "Pregunta", "¿Cuál es el sitio más raro donde te has imaginado besándome?"],
  ["previa", "Romper el hielo", 2, "Pregunta", "¿Cuál ha sido el beso nuestro que más recuerdas? Cuéntalo con detalle."],
  ["previa", "Romper el hielo", 2, "Pregunta", "¿Qué parte de tu cuerpo te gusta más que te toque y no te atreves a pedir?"],
  ["previa", "Romper el hielo", 2, "Pregunta", "Del 1 al 10, ¿cuánto te apetezco ahora mismo? Justifica la nota."],
  ["previa", "Romper el hielo", 2, "Pregunta", "¿Qué olor, sonido o palabra te pone de humor al instante?"],
  ["previa", "Romper el hielo", 2, "Reto", "Dale un beso en un sitio donde nunca le hayas besado."],
  ["previa", "Romper el hielo", 2, "Reto", "Mándale ahora un mensaje al móvil (aunque esté al lado) con lo que le harías si estuvierais solos en un ascensor."],
  ["previa", "Romper el hielo", 2, "Pregunta", "¿Qué ropa interior mía es tu favorita? ¿Y qué te gustaría que me comprara?"],
  ["previa", "Romper el hielo", 2, "Pregunta", "¿Cuál ha sido el momento más atrevido que hemos vivido juntos?"],
  ["previa", "Romper el hielo", 2, "Reto", "Susúrrale una frase que normalmente te daría vergüenza decir en voz alta."],
  ["previa", "Romper el hielo", 2, "Pregunta", "¿Qué es lo que más te gusta que te haga… y que te diga mientras tanto?"],
  ["previa", "Romper el hielo", 3, "Pregunta", "Si pudieras repetir una noche nuestra exactamente igual, ¿cuál sería?"],
  ["previa", "Romper el hielo", 3, "Pregunta", "¿Hay algo que hayamos hecho que te encantó y nunca me lo dijiste?"],
  ["previa", "Romper el hielo", 3, "Pregunta", "¿Qué te gustaría probar al menos una vez conmigo? Puedes responder al oído."],
  ["previa", "Conexión emocional", 1, "Pregunta", "¿Qué es lo que más valoras de cómo te cuido?"],
  ["previa", "Conexión emocional", 1, "Pregunta", "¿Cuándo te has sentido más orgulloso/a de nosotros?"],
  ["previa", "Conexión emocional", 1, "Pregunta", "¿Qué plan pequeño te haría feliz esta semana?"],
  ["previa", "Conexión emocional", 1, "Pregunta", "¿Qué costumbre nuestra no cambiarías por nada?"],
  ["previa", "Conexión emocional", 1, "Reto", "Dile tres cosas que haya hecho por ti últimamente y que quizá no le agradeciste."],
  ["previa", "Conexión emocional", 1, "Reto", "Abrazo largo: 20 segundos sin soltarse. Contadlos en silencio."],
  ["previa", "Conexión emocional", 2, "Pregunta", "¿En qué momento de nuestra relación te sentiste más cerca de mí?"],
  ["previa", "Conexión emocional", 2, "Pregunta", "¿Hay algo que te gustaría que hiciera más a menudo?"],
  ["previa", "Conexión emocional", 2, "Pregunta", "¿Qué te hace sentir deseado/a por mí? ¿Y qué echas de menos?"],
  ["previa", "Conexión emocional", 2, "Pregunta", "¿Qué es lo que más te cuesta pedirme?"],
  ["previa", "Conexión emocional", 2, "Pregunta", "Termina la frase: «Me siento más libre contigo cuando…»"],
  ["previa", "Conexión emocional", 2, "Reto", "Coge sus manos y dile una cosa de su forma de ser que te sigue enamorando."],
  ["previa", "Conexión emocional", 2, "Pregunta", "¿Cómo te gustaría que fuera nuestra vida dentro de cinco años?"],
  ["previa", "Conexión emocional", 3, "Pregunta", "¿Hay algo de nuestra intimidad que te gustaría cambiar y no sabías cómo decirlo? Ahora es el momento, sin juicios."],
  ["previa", "Conexión emocional", 3, "Pregunta", "¿Qué te hace sentir seguro/a para dejarte llevar conmigo?"],
  ["previa", "Conexión emocional", 3, "Reto", "Escribid cada uno en un papel un deseo para el próximo mes. Doblado, al cofre (o a un cajón). Se abre dentro de 30 días."],
  ["previa", "Conexión emocional", 3, "Pregunta", "¿Qué momento nuestro te gustaría recordar cuando seamos mayores?"],
  ["accion", "Subir la temperatura", 1, "Reto", "Bésale el cuello despacio durante 30 segundos. Sin pasar de ahí."],
  ["accion", "Subir la temperatura", 1, "Reto", "Siéntate en su regazo de frente y quedaos así hasta la siguiente carta."],
  ["accion", "Subir la temperatura", 1, "Reto", "Recorre con la yema de los dedos su brazo, desde la muñeca hasta el hombro, lo más lento que puedas."],
  ["accion", "Subir la temperatura", 1, "Reto", "Beso de película: 30 segundos, sin manos."],
  ["accion", "Subir la temperatura", 1, "Reto", "Quítale una prenda a tu elección. Solo una."],
  ["accion", "Subir la temperatura", 1, "Reto", "Muérdele suavemente el lóbulo de la oreja y susúrrale lo que viene a continuación."],
  ["accion", "Subir la temperatura", 2, "Reto", "Véndale los ojos. Durante un minuto le besas donde quieras y tiene que adivinar cada sitio."],
  ["accion", "Subir la temperatura", 2, "Reto", "Bésale de los pies a la cabeza en diez besos. Ni uno más, ni uno menos."],
  ["accion", "Subir la temperatura", 2, "Reto", "Desnúdale despacio usando solo la boca y los dientes para una prenda."],
  ["accion", "Subir la temperatura", 2, "Reto", "Tu pareja tiene las manos quietas durante dos minutos. Tú decides qué pasa en ese tiempo."],
  ["accion", "Subir la temperatura", 2, "Reto", "Haz un baile sensual de una canción completa. Tu pareja no puede tocar hasta que acabe."],
  ["accion", "Subir la temperatura", 2, "Reto", "Usa un cubito de hielo (o algo frío) para dibujar un camino por su espalda. Luego sigue el mismo camino con besos."],
  ["accion", "Subir la temperatura", 2, "Reto", "Guía su mano por tu cuerpo y enséñale exactamente cómo te gusta que te toque."],
  ["accion", "Subir la temperatura", 2, "Reto", "Juego del espejo: durante un minuto tiene que copiar exactamente cada caricia que tú le hagas."],
  ["accion", "Subir la temperatura", 2, "Reto", "Elige una zona de su cuerpo. Durante dos minutos solo puedes dedicarte a esa zona."],
  ["accion", "Subir la temperatura", 3, "Reto", "Quitaos lo que os quede de ropa. Lo que queda de partida se juega así."],
  ["accion", "Subir la temperatura", 3, "Reto", "Tres minutos en los que tú mandas: tu pareja hace todo lo que le pidas (dentro de lo acordado)."],
  ["accion", "Subir la temperatura", 3, "Reto", "Ralentiza todo al máximo: cinco minutos en los que nada puede ir rápido. Quien acelere, pierde y cumple un deseo."],
  ["accion", "Subir la temperatura", 3, "Reto", "Elige una postura nueva para los dos y probadla, aunque sea solo para reíros."],
  ["accion", "Subir la temperatura", 3, "Reto", "Llévale a otra habitación de la casa. El juego continúa allí."],
  ["accion", "Subir la temperatura", 3, "Reto", "Juego de la contención: le provocas todo lo que quieras durante tres minutos y no puede pasar de ahí hasta que suene la alarma."],
  ["accion", "Subir la temperatura", 3, "Reto", "Tu pareja dice en voz alta lo que quiere que le hagas ahora. Tú lo cumples."],
  ["accion", "Subir la temperatura", 3, "Reto", "Ducha juntos. Las cartas pueden esperar."],
  ["accion", "Subir la temperatura", 3, "Reto", "Elige el sitio más inesperado de la casa. Cinco minutos allí, pase lo que pase."],
  ["accion", "Subir la temperatura", 3, "Reto", "Véndale los ojos y átale las muñecas con un pañuelo, sin apretar. Durante tres minutos decides tú todo lo que pasa."],
  ["accion", "Subir la temperatura", 3, "Reto", "Ponte encima y marca tú el ritmo de lo que viene. Tu pareja no puede cambiarlo hasta la siguiente carta."],
  ["accion", "Subir la temperatura", 3, "Reto", "Durante tres minutos solo puedes usar la boca. Las manos, a la espalda."],
  ["accion", "Subir la temperatura", 3, "Reto", "Dile al oído, con todo detalle, lo que vas a hacerle en los próximos cinco minutos. Y cúmplelo."],
  ["accion", "Subir la temperatura", 3, "Reto", "Buscad un espejo. Lo que pase en la siguiente carta tiene que verse reflejado en él."],
  ["accion", "Subir la temperatura", 3, "Reto", "Uno de los dos se queda completamente quieto. El otro tiene cinco minutos para hacerle perder el control."],
  ["accion", "Subir la temperatura", 3, "Reto", "Aceite o crema por todo su cuerpo, sin saltarte ninguna zona. Tómate todo el tiempo que quieras."],
  ["accion", "Subir la temperatura", 3, "Reto", "Cambio de mando: quien haya llevado la iniciativa hasta ahora se deja llevar el resto de la noche."],
  ["accion", "Subir la temperatura", 3, "Reto", "Silencio absoluto hasta la siguiente carta. Quien haga el primer ruido cumple un deseo del otro."],
  ["accion", "Fantasías y roleplay", 1, "Pregunta", "¿Qué escenario de película o serie te ha dado ideas alguna vez?"],
  ["accion", "Fantasías y roleplay", 1, "Pregunta", "Si pudiéramos escaparnos una noche a cualquier sitio, ¿dónde sería y qué haríamos?"],
  ["accion", "Fantasías y roleplay", 1, "Pregunta", "¿Qué disfraz o personaje te gustaría verme interpretar?"],
  ["accion", "Fantasías y roleplay", 2, "Roleplay", "Desconocidos en un bar: os conocéis por primera vez. Uno intenta ligar, el otro se hace el difícil. Cinco minutos de personaje."],
  ["accion", "Fantasías y roleplay", 2, "Roleplay", "Masajista y cliente: uno ofrece «el tratamiento completo de la casa». El cliente decide si deja propina."],
  ["accion", "Fantasías y roleplay", 2, "Roleplay", "Habitación de hotel: uno llega antes y espera. El otro llama a la puerta como si no se conocieran."],
  ["accion", "Fantasías y roleplay", 2, "Roleplay", "El/la jefe/a y el/la nuevo/a: alguien tiene que ganarse un ascenso esta noche."],
  ["accion", "Fantasías y roleplay", 2, "Pregunta", "Cuéntame una fantasía que tengas, aunque sea solo para imaginarla y no para hacerla."],
  ["accion", "Fantasías y roleplay", 2, "Pregunta", "¿Hay algún lugar (que no sea la cama) donde te apetecería hacerlo conmigo?"],
  ["accion", "Fantasías y roleplay", 2, "Reto", "Escríbele en un papel una fantasía en tres líneas. Tu pareja la lee en silencio y decide si la guarda para otro día."],
  ["accion", "Fantasías y roleplay", 3, "Roleplay", "Tú eres su esclavo/a de deseos durante diez minutos. Él/ella da las órdenes; tú respondes «sí, por supuesto»."],
  ["accion", "Fantasías y roleplay", 3, "Roleplay", "Fiesta de máscaras: no podéis ver los ojos del otro (antifaz o venda). Nadie dice su nombre en toda la escena."],
  ["accion", "Fantasías y roleplay", 3, "Roleplay", "Reencuentro de ex: hace años que no os veis y la tensión sigue ahí. ¿Quién cede primero?"],
  ["accion", "Fantasías y roleplay", 3, "Pregunta", "¿Cuál es la fantasía que más te cuesta confesar? Puedes decirla al oído o escribirla."],
  ["accion", "Fantasías y roleplay", 3, "Reto", "Cuéntale con todo detalle, en susurros, cómo empezaría vuestra noche perfecta. Él/ella no puede interrumpir."],
  ["accion", "Fantasías y roleplay", 3, "Roleplay", "El masaje que se va de las manos: empieza como el del Bono 1 y quien lo recibe decide cuándo deja de ser profesional."],
  ["accion", "Fantasías y roleplay", 3, "Roleplay", "Llamada indecente: id a habitaciones distintas y llamaos por teléfono. Solo podéis contar lo que haríais si estuvierais juntos. Quien no aguante más va a buscar al otro."],
  ["accion", "Fantasías y roleplay", 3, "Reto", "Elegid una de las fantasías que hayáis confesado esta noche y hacedla realidad ahora, dentro de lo acordado."],
  ["accion", "Modo sorpresa", 1, "Comodín", "Descarta la próxima carta que no te guste sin cumplirla."],
  ["accion", "Modo sorpresa", 1, "Comodín", "Cambio de turno: ahora la carta la cumple quien la ha leído."],
  ["accion", "Modo sorpresa", 2, "Comodín", "Doble o nada: saca otra carta. Tenéis que cumplir las dos a la vez."],
  ["accion", "Modo sorpresa", 2, "Comodín", "Cupón instantáneo: tu pareja te debe un deseo que podrás canjear cuando quieras esta semana."],
  ["accion", "Modo sorpresa", 2, "Comodín", "Inviertes los papeles: durante la próxima carta, quien suele llevar la iniciativa la cede."],
  ["accion", "Modo sorpresa", 2, "Comodín", "Prohibido usar las manos hasta nueva carta."],
  ["accion", "Modo sorpresa", 3, "Comodín", "Subida de nivel: la siguiente carta se saca del nivel 3, os toque lo que os toque."],
  ["accion", "Modo sorpresa", 3, "Comodín", "Tú eliges: inventa el reto que quieras. Tu pareja puede vetarlo una sola vez."],
  ["accion", "Modo sorpresa", 3, "Comodín", "Fin del juego: guardad las cartas. A partir de aquí, sin reglas."],
  ["accion", "Modo sorpresa", 3, "Comodín", "Doble turno: tu pareja saca dos cartas de nivel 3 y elige cuál te toca."]
];
