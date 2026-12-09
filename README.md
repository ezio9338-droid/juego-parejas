# Noches de Deseo

Juego de cartas para parejas: Mazo Previa y Mazo Acción, tres niveles de intensidad, comodines y vuestras propias cartas. Todas las cartas viven en una hoja de Google, ordenadas de menor a mayor nivel.

## Qué hay en el repositorio

| Archivo | Para qué sirve |
| --- | --- |
| `index.html` | La app. GitHub Pages la sirve tal cual. |
| `manifest.webmanifest`, `icons/` | Icono y modo pantalla completa al añadirla a la pantalla de inicio. |
| `apps-script/Code.gs` | El script de la hoja de Google, con las 110 cartas del juego dentro. No lo usa GitHub. |

La dirección del script y la clave **no** están en el repositorio. Se escriben en la app y se guardan solo en el navegador de cada móvil.

## 1. GitHub Pages

En el repositorio: **Settings > Pages**. *Source*: **Deploy from a branch**, rama `main`, carpeta `/ (root)`. La app queda en `https://ezio9338-droid.github.io/juego-parejas/`.

## 2. La hoja de Google

1. Abre la hoja (o crea una nueva) y ve a **Extensiones > Apps Script**.
2. Sustituye todo el código por el de `apps-script/Code.gs` y guarda.
3. Elige la función **instalar** y pulsa **Ejecutar**. Acepta los permisos (si Google avisa de que la app no está verificada: *Configuración avanzada > Ir a… (no seguro)*; es tu propio script). Esto:
   - crea la clave si no existía y la muestra en el **Registro de ejecución**;
   - crea la pestaña *Cartas* o convierte la de la versión anterior conservando vuestras cartas;
   - carga las 110 cartas del juego sin duplicar las que ya estén;
   - lo ordena todo por nivel (1 → 3; dentro de cada nivel, Previa antes que Acción y por categoría).
4. Implementa la app web:
   - **Primera vez:** *Implementar > Nueva implementación > Aplicación web*. Ejecutar como: **Yo**. Quién tiene acceso: **Cualquier usuario**. Copia la URL que termina en `/exec`.
   - **Si ya estaba implementada:** *Implementar > Gestionar implementaciones*, lápiz, *Versión: Nueva versión*, *Implementar*. La URL no cambia.

Columnas de la pestaña *Cartas*: `id`, `mazo` (`previa` o `accion`), `categoria`, `nivel` (1–3), `tipo`, `texto`, `creada`. Puedes editar cualquier carta directamente en la hoja. Si cambias niveles a mano, usa el menú **Noches de Deseo > Ordenar por nivel**. Si borras cartas del juego y quieres recuperarlas, **Noches de Deseo > Recuperar las cartas del juego que falten**.

## 3. Conectar la app

En la pestaña **Cartas** de la app, pega la URL `/exec` y la clave y pulsa **Conectar**. Hazlo en los dos móviles. Las cartas quedan guardadas en el móvil, así que el juego funciona aunque no haya conexión; **Actualizar** trae los cambios hechos en la hoja o en el otro móvil.

Para cambiar la clave, ejecuta `crearClave` en Apps Script y vuelve a conectar los móviles.
