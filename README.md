# Noches de Deseo

Juego de cartas para parejas: dos mazos, tres niveles de intensidad, guía de masajes, plan de 4 semanas y cuatro casos de misterio. Las cartas que escribáis vosotros se guardan en una hoja de Google.

## Qué hay en el repositorio

| Archivo | Para qué sirve |
| --- | --- |
| `index.html` | La app entera. GitHub Pages la sirve tal cual. |
| `apps-script/Code.gs` | El script que se pega en la hoja de Google. No lo usa GitHub. |

La dirección del script y la clave **no** están en el repositorio. Se escriben en la app y se guardan solo en el navegador de cada móvil.

## 1. Publicar la app en GitHub Pages

1. Crea un repositorio nuevo (por ejemplo `noches`) y sube `index.html` y la carpeta `apps-script`.
2. En el repositorio: **Settings > Pages > Build and deployment**. En *Source* elige **Deploy from a branch**, rama `main`, carpeta `/ (root)`, y guarda.
3. Al cabo de un minuto la app está en `https://<tu-usuario>.github.io/noches/`.

Con una cuenta gratuita de GitHub, Pages solo funciona con repositorios públicos: cualquiera que tenga el enlace puede ver el juego base. La página lleva `noindex` para que no salga en buscadores, y vuestras cartas no son visibles sin la clave.

## 2. Preparar la hoja de Google

1. Crea una hoja de cálculo nueva en Google Drive (por ejemplo *Noches – cartas*).
2. **Extensiones > Apps Script**. Borra lo que haya y pega el contenido de `apps-script/Code.gs`. Guarda.
3. En el desplegable de funciones elige **crearClave** y pulsa **Ejecutar**. Acepta los permisos (Google avisará de que la app no está verificada: *Configuración avanzada > Ir a… (no seguro)*; es tu propio script).
4. Abre el **Registro de ejecución**: pone `Tu clave es: …`. Cópiala. La hoja *Cartas* se crea sola.
5. **Implementar > Nueva implementación**. Tipo: **Aplicación web**. Ejecutar como: **Yo**. Quién tiene acceso: **Cualquier usuario**. Pulsa *Implementar* y copia la URL que termina en `/exec`.

## 3. Conectar la app

1. Abre la app en el móvil y ve a la pestaña **Mías**.
2. En *Conexión con tu hoja de Google* pega la URL y la clave y pulsa **Conectar**.
3. Si ya teníais cartas guardadas en ese móvil, se suben a la hoja al conectar.

Haced lo mismo en el móvil de tu pareja: las dos apps leerán y escribirán en la misma hoja. Usad **Actualizar** para traer las cartas que haya añadido el otro.

## Mantenimiento

- **Cambiar el script:** después de editar `Code.gs`, ve a *Implementar > Gestionar implementaciones*, edita la implementación y elige *Nueva versión*. Así la URL no cambia.
- **Cambiar la clave:** vuelve a ejecutar `crearClave` y conecta de nuevo los móviles con la clave nueva.
- **Editar cartas a mano:** puedes cambiar el texto, el mazo (`previa` o `accion`) o el nivel (1, 2 o 3) directamente en la hoja. Para añadir filas a mano, rellena también la columna `id` con cualquier texto único.
- **Añadir a la pantalla de inicio:** en el móvil, abre la app y usa *Compartir > Añadir a pantalla de inicio* (iPhone) o *⋮ > Añadir a pantalla de inicio* (Android).
