> Copia histórica de Cust3D. Las rutas son las de aquel proyecto: hoy la web está en
> `web/js/taller/`, `chopps.html` y `parches.html`, y el generador en `blender/`.

# Prompt para seguir en otra sesión

Pegá todo lo que sigue —desde la línea de abajo hasta el final— en una sesión
nueva abierta en `C:\Users\santi\Documents\RYHEN3D\Custom3D\Cust3D`.

---

Estoy continuando un proyecto que ya está bastante avanzado. Leé el `README.md`
de la carpeta antes de tocar nada: está al día y explica el porqué de las
decisiones, no sólo el qué.

## Qué es

Hago y vendo chopps (jarras) impresos en 3D con una funda que imita una
camiseta de fútbol, y parches de texto en relieve. Hay tres herramientas:

1. **`BaseChopp_generador.py`** — generador paramétrico del chopp en Blender
   (verificado en Blender 5.2). Lee los mismos parámetros que la web: bajás un
   preset desde el navegador, lo dejás como `chopp-preset.json` al lado del
   `.py`, y Blender arma ese vaso exacto. Sirve para renderizar en Cycles.
   `chopp-preset.json` está en la carpeta como ejemplo.

2. **`web/index.html`** — generador web del chopp. Cuerpo paramétrico, bandas
   editables, siete patrones de superficie, asa tipo chapa, calcas (texto y
   SVG) repetibles alrededor, presets de modelo y de paleta, biblioteca de
   diseños, costeo, avisos de imprimibilidad, link compartible, export STL y
   STL por color en ZIP.

3. **`web/parche.html`** — generador de parches. Renglones ilimitados con su
   tipografía y tamaño, siete formas de base incluida la "recortada" que sigue
   el contorno de las letras, export en dos colores.

Las dos páginas web comparten módulos y tienen solapas arriba para ir y venir.

## Cómo levantarlo

```powershell
python web/servidor.py
```

y entrás a `http://localhost:5173`. **No uses `python -m http.server`**: sirve
sin `Cache-Control` y el navegador se queda con módulos viejos, lo que te hace
perder horas creyendo que tu código no anda cuando en realidad ni se cargó.

Si aun así sospechás de la caché, el servidor se come un prefijo de versión:
`http://localhost:5173/v7/index.html` sirve lo mismo con URLs nuevas para todos
los módulos. Cambiás el número y no queda nada viejo. Esto es imprescindible
para probar cambios desde un navegador embebido.

Si algo falla al arrancar, la página muestra el error textual en pantalla con
el diagnóstico, en vez de quedarse en "Cargando…". Si te pasa, leé ese cartel.

## Los archivos

```
web/js/
  main.js        (1068)  app del chopp: escena, controles, export, catálogo
  geometria.js   (545)   cuerpo de revolución, bandas, asa, patrones
  ui.js          (497)   panel del chopp
  parche-app.js  (549)   app del parche
  contorno.js    (383)   el contorno "recortado" de los parches
  fuentes.js     (304)   registro de tipografías, compartido
  params.js      (291)   parámetros, presets de modelo y paleta
  parche.js      (274)   geometría del parche
  vista.js       (256)   ViewCube, perspectiva/ortográfica, encuadrar
  calcas.js      (242)   calcas del vaso: texto y SVG curvados
  zip.js         (105)   escritor de ZIP sin dependencias
```

Todo en castellano: nombres, comentarios, interfaz. Seguí así.

## Decisiones que ya están tomadas, no las vuelvas a discutir

- **Las piezas no se unen con booleanas.** Ni el asa a las calcas, ni las
  calcas al cuerpo, ni el texto del parche a su base. Salen como sólidos
  separados que se penetran; el slicer los fusiona al laminar. Lo probé de las
  dos maneras: unir deja cientos de aristas no-manifold por las tangencias
  contra el relieve del patrón, y tarda diez veces más. (El asa sí se une al
  cuerpo en Blender, porque ahí la booleana sale limpia.)

- **El color no está en la geometría.** Las UV usan la altura normalizada y el
  material lleva una tira pintada desde la tabla de bandas. Por eso los bordes
  de las franjas quedan nítidos incluso en el asa, donde la malla no está
  alineada con las bandas, y cambiar un color no recalcula nada.

- **El contorno recortado va por rasterizado**, no por offset exacto de
  polígonos. El offset exacto necesita una librería de clipping entera y se
  rompe con letras que se tocan, curvas y acentos sueltos.

- **El ZIP se escribe a mano** (`zip.js`, cien líneas, sin comprimir). Para STL
  binario la compresión no ganaba casi nada.

## Trampas que ya me comí, para que no las repitas

- **Los vértices del cuerpo se sueldan antes de la booleana.** Las 14.208
  aristas no-manifold que le achacábamos al solver `MANIFOLD` eran anillos sin
  soldar. Con la malla cerrada, `MANIFOLD` y `EXACT` dan cero los dos.

- **`requestAnimationFrame` se pausa en segundo plano.** Si marcás "ya hay un
  redibujado pendiente" con un flag y el rAF no llega, el flag queda prendido
  para siempre y la app deja de dibujar en silencio. Por eso todo redibujado
  se agenda con rAF **y** un `setTimeout` de respaldo.

- **Al rasterizar las letras, una por path.** Si van todas en un mismo path, el
  relleno `evenodd` cancela las zonas donde dos letras se pisan y queda un
  agujero en la base justo donde se tocan.

- **No uses `toShapes` para las letras.** Decide qué es hueco según el primer
  contorno, y en la R de Satisfy o el 8 de Lobster Two el primero es un hueco.
  `fuentes.js` lo resuelve letra por letra con la regla nonzero. La prueba es
  comparar el área contra la letra dibujada en un canvas.

- **Un hueco abierto no se tapa rellenando.** El ojo de la C está abierto por
  la boca de la letra: no es un agujero cerrado. Se tapa con un cierre
  morfológico (engordar de más y erosionar), que es el control "Cerrar
  aberturas".

- **El borde rasterizado sale como serrucho si lo "suavizás" redondeando.**
  Hay que simplificar primero con Douglas-Peucker a una tolerancia mayor al
  paso del píxel, que aplasta la escalera a la recta que representa, y recién
  después redondear. En "VILLA CLUB" la diferencia es 95.896 triángulos contra
  7.764.

- **Las tipografías no avisan cuando les falta un carácter**, simplemente no lo
  dibujan. Por eso hay un aviso en pantalla diciendo cuál falta.

## Cómo me gusta que trabajes

- **Verificá en el navegador de verdad**, no supongas. Levantá el servidor,
  abrí la página con un prefijo de versión nuevo, revisá la consola y sacá
  capturas. Los números concretos (triángulos, milímetros, aristas no-manifold)
  valen más que "debería andar".

- Para probar el `.py`, Blender corre headless:
  `"/c/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --factory-startup --python archivo.py`

- Desde la consola del navegador tenés `window.__chopp` y `window.__parche`
  con el estado, la escena, la vista y las funciones internas. Usalos para
  diagnosticar en vez de instrumentar código.
  **Ojo**: si importás un módulo desde la consola, usá el mismo prefijo de
  versión que la página (`/v7/js/fuentes.js`), si no creás una instancia
  aparte del módulo y te volvés loco.

- Decime lo que no funcionó y lo que no pudiste probar. No puedo probar los
  botones de descarga por vos, así que verificá lo que está atrás (que el blob
  se genere, el tamaño, la estructura) y decime que el click queda para mí.

- Actualizá el `README.md` con lo que agregues, explicando el porqué.

## Lo que quedó pendiente

- Three.js y las tipografías se bajan de CDN; sin internet la app no arranca.
  Se podrían dejar guardadas en `web/vendor/` para que ande offline.
- El generador de parches todavía no tiene biblioteca de diseños ni link
  compartible, que el del chopp sí.

Arrancá preguntándome qué quiero hacer, o mirando el README si querés contexto
de algo puntual.
