> Copia histórica de Cust3D. Las rutas son las de aquel proyecto: hoy la web está en
> `web/js/taller/`, `chopps.html` y `parches.html`, y el generador en `blender/`.

# BaseChopp

Generador paramétrico en Blender de la base del chopp con funda símil camiseta.
Sin parches ni escudos: solo la estructura, lista para recolorear.

## Cómo correrlo

Blender → pestaña **Scripting** → **Open** → `BaseChopp_generador.py` → **Run Script** (`Alt+P`).

Cada vez que lo corrés borra el resultado anterior y regenera, así que podés tocar
un parámetro y volver a ejecutar sin limpiar nada a mano.

Verificado en Blender 5.2 (headless): malla cerrada, 0 aristas no-manifold,
0 vértices sueltos, normales hacia afuera.

### Lee los presets de la web

Las dos herramientas comparten los mismos parámetros. En el generador web
tocás **Guardar preset**, dejás el `.json` al lado de este archivo con el
nombre `chopp-preset.json`, y Blender arma exactamente ese vaso: bandas,
colores, patrón, asa y calcas. Si querés otra ruta, ponela en `PRESET`.

Sirve para lo que el navegador no puede: cuando un cliente te manda su link,
lo abrís en la web, bajás el preset y lo renderizás en Cycles para la foto de
catálogo, con iluminación y materiales de verdad.

`chopp-preset.json` viene de ejemplo, con un escudo repetido diez veces en el
zócalo y un texto en relieve.

Sin preset usa los valores de `DEFECTO`, que son los mismos que trae la web.

La carpeta se detecta sola, también desde la pestaña Scripting. Ahí `__file__`
no sirve: Blender lo arma con la ruta del `.blend`, y si no está guardado apunta
a la raíz del disco. El script usa la ruta del bloque de texto.

### Las tipografías en Blender

El texto de las calcas sale con la misma tipografía y a la misma medida que en
la web. La primera vez que un preset usa una, el script la baja a `fuentes/` (no
va al repo) desde la dirección que figura en `web/js/fuentes.js`, para no
mantener dos listas. Si no la consigue, avisa y usa la de Blender.

Blender escala el texto por la altura de caja de la fuente y la web por el em,
así que el tamaño se corrige con los datos del propio `.ttf`. Las genéricas de
three vienen en `.typeface.json`, que Blender no lee: el script arma la curva a
mano. Lo único que puede variar un poco es el kerning de algunos pares, como AV.

### Los escudos de varios colores en Blender

Blender no tiene con qué recortar, así que **Guardar preset** incluye los
contornos ya resueltos (`siluetas`) y los dos usan los mismos. Un preset guardado
antes de este cambio sale de un solo color y el script te avisa: abrilo en la web
y volvé a guardarlo.

### Detalles de la versión Blender

**El cuerpo se suelda antes de seguir.** Cada corte de banda y cada tapa emiten
su propio anillo de vértices; sin soldarlos la malla queda abierta. Con asa lo
tapaba la booleana, pero sin asa salían 14.208 aristas no-manifold.

**Las calcas no se unen al cuerpo con booleanas.** Quedan como objetos
`Calca_01`, `Calca_02`… que penetran la pared, igual que en la web. Lo probé
de las dos maneras: unirlas deja el cuerpo con cientos de aristas no-manifold
por las tangencias contra el relieve del patrón, y además tarda diez veces
más. Así quedan en cero. Para el STL se exportan todas juntas y el slicer las
fusiona al laminar.

**El asa sí se une**, porque ahí la booleana sale limpia y conviene que el
cuerpo sea una sola pieza.

El importador de SVG es un addon de Blender: el script lo habilita solo, así
que funciona también con `--factory-startup`.

## Medidas que da por defecto

| | |
|---|---|
| Alto total | 185 mm |
| Diámetro del cuerpo | 94 mm |
| Ancho total con asa | 148 mm |
| Caras | ~218.000 |
| STL exportado | ~21 MB |

## Los parámetros que vas a tocar

Están todos arriba de todo del script, en milímetros.

- `ALTURA`, `RADIO_INF`, `RADIO_SUP` — proporción general y conicidad.
- `BANDAS` — la tabla que define las franjas, de abajo hacia arriba. Cada fila es
  `(desde, hasta, material, relieve, tejido, canaletas)` con las alturas en
  fracción de `ALTURA`. Agregar, sacar o mover una franja es editar esta tabla.
- `TEJIDO_CELDA` / `TEJIDO_PROF` — tamaño y profundidad de la malla deportiva.
- `MUESTRAS` — resolución. **Bajalo a 4 mientras iterás**: genera en menos de un
  segundo. Dejalo en 8 para la versión final.
- `ASA_*` — el asa es una chapa en C, como la del chopp de la AFA
  (`ejemplos/2b.jpg`). `ASA_BRAZO` es el ancho del brazo visto de perfil,
  `ASA_CHAPA` el espesor de la plancha, `ASA_HUECO` la luz libre para los dedos,
  `ASA_RADIO` el redondeo de las esquinas externas y `ASA_PERFIL` va de 2
  (sección elíptica) a 6 (chapa con cantos apenas redondeados).

## Colores

El objeto sale con 4 slots nombrados por función, no por color:

`Color_Principal` · `Color_Franja` · `Color_Vivo` · `Color_Detalle`

Cambiar de colorway es tocar esos cuatro swatches. Para impresión multimaterial,
`P` → *By Material* separa el modelo en una pieza por color.

## La cavidad

El modelo sale **sólido**. El script genera aparte un objeto `NEGATIVO_Vaso`
(cilindro, mostrado en wireframe, excluido del render) con el diámetro del vaso
de acero más holgura:

- `VASO_DIAM` — diámetro exterior del vaso
- `VASO_PROF` — profundidad de la cavidad desde el borde superior
- `VASO_HOLGURA` — holgura radial por lado (0.4 mm por defecto)

Exportalo como STL propio y cargalo en el slicer como **pieza negativa**
(Bambu Studio y PrusaSlicer: *Add negative part*). Así cambiás el vaso sin
tocar el modelo.

Con los valores por defecto la pared queda en ~6.6 mm.

## Para imprimir

- El modelo ya trae chaflán de 1.2 mm abajo, así que no hay pata de elefante.
- La parte de abajo del asa es un voladizo: va a pedir soporte, o imprimila con
  el asa apoyada si tu impresora lo permite.
- La malla (0.35 mm de profundidad, celda de 4 mm) entra bien con boquilla de
  0.4 y capa de 0.2.
- Para exportar desde el script: poné `EXPORTAR_STL = True` y ajustá `RUTA_STL`.

## Generador web

En `web/` hay la misma geometría portada a JavaScript, con preview 3D en vivo,
editor de bandas, patrones, colores y export a STL. Es un sitio estático: no
necesita build ni servidor propio, solo que lo sirvas por HTTP (los módulos ES
no funcionan abriendo el `index.html` con doble clic).

```powershell
python web/servidor.py
```

Y abrís `http://localhost:5173`.

Es `http.server` con `Cache-Control: no-store`. Suena a detalle pero no lo es:
con el server pelado de Python el navegador se queda con los módulos viejos y
pensás que tu código no anda cuando en realidad ni se cargó.

Hay navegadores embebidos que cachean el grafo de módulos ES por origen y se
saltan el `no-store` igual. Para esos, el servidor se come un prefijo de
versión: `http://localhost:5173/v7/index.html` sirve lo mismo pero con URLs
nuevas para todos los módulos. Cambiás el número y no queda nada viejo.

Three.js y las fuentes se cargan desde unpkg con un import map, así que la
primera carga necesita internet.

### Si no carga

La página te dice qué pasó: si algo falla al arrancar, en vez de quedarse en
"Cargando…" muestra el error textual y qué hacer. Los dos casos habituales:

- **"El navegador se quedó con archivos viejos en caché"** — `Ctrl+F5`. Si
  sigue, levantalo con `python web/servidor.py` (manda `no-store`) en vez de
  `python -m http.server`, o entrá por `/v2/index.html` cambiando el número.
- **"No se pudo bajar Three.js"** — falta internet. Se puede dejar guardado en
  la carpeta para que ande offline; hoy no está.

Si el error aparece con la página ya andando, el cartel trae **Cerrar y
seguir**: no perdés lo que estabas haciendo.

Si abrís el `index.html` con doble clic te lo avisa de entrada: los módulos ES
no funcionan por `file://`.

### Qué podés tocar

- **Modelo** — el reparto de bandas y el patrón, de una. *Camiseta con franjas*
  es el chopp de Boca; *Liso con zócalo* es el de la AFA, cuerpo liso y las
  franjas sólo abajo; también hay *Tres franjas anchas* y *Liso entero*.
- **Paleta** — los cuatro colores, sin tocar las bandas. Están separados a
  propósito: el modelo es la forma, la paleta es el equipo.
- **Cuerpo** — alto total, radio abajo y arriba.
- **Patrón de superficie** — siete patrones (liso, malla deportiva, piqué,
  cruzado, panal, rayas, canaletas), con tamaño de celda y profundidad.
  El relieve es geometría real, así que viaja en el STL.
- **Asa** — chapa en C: ancho del brazo, espesor, luz para los dedos, radio de
  esquinas, canto y a qué altura agarra.
- **Bandas** — agregar, borrar, duplicar, reordenar, y por banda: alto en mm,
  rol de color, relieve y si lleva patrón o canaletas. El alto del vaso es la
  suma de los altos de banda.
- **Calcas** — escudos, logos y texto en relieve. El texto usa una de cuatro
  tipografías; los escudos se suben como SVG. Por calca: tamaño, relieve,
  altura, giro, posición alrededor del vaso y rol de color.
- **Colores** — cuatro roles. Los presets de equipo cambian los cuatro de una.

### El calado

En la sección **Calado** se elige un motivo (estrellas, círculos, hexágonos,
corazones, rayos, escudos, camisetas...) y se repite por toda la pared. Va en las
bandas que tengan el tilde **Calado**; si no marcaste ninguna, se marca sola la
más alta. Hay tres maneras:

- **De lado a lado**: agujerea la pared y se ve el vaso de acero.
- **Grabado**: hundido, con la profundidad que elijas.
- **En relieve**: hacia afuera.

**Con tu propia imagen**: motivo *Mi imagen (alpha)* y subís un PNG, JPG o SVG. Si
tiene transparencia se usa eso; si no, el contraste. Cuando el fondo es claro se
invierte sola, para calar el dibujo y no el fondo. En grabado y relieve, *Usar los
grises como altura* la toma como mapa de alturas. Se achica a 192 píxeles de lado:
más detalle no se llega a imprimir, y así entra en el preset y en el link.

No hay booleanas: la pared es una grilla de radios y calar es correr los puntos
para adentro, así que la malla sigue cerrada. Por eso mismo **el calado de lado a
lado recién se abre cuando restás la cavidad en el slicer**. El fondo del motivo
queda 0,3 mm por dentro de ella. Debajo del piso del vaso no hay cavidad, así que
ahí queda hondo pero ciego.

Sólo se ponen los motivos que entran enteros en la banda, y se saltean los que
caerían donde se agarra el asa o debajo de una calca: si no, quedaría el asa sin
apoyo o una letra en el aire.

**Ojo con los pedazos sueltos.** Al calar de lado a lado, el centro de una O o de
una R no está agarrado a nada y se cae. La web los cuenta y avisa; se arregla con
un dibujo con puentes, tipo esténcil, o pasando a grabado.

Blender no recalcula dónde va cada motivo: el preset ya lleva el reparto hecho
(`caladoPlan`). Si cambiás el calado a mano en el `.json`, volvé a guardarlo desde
la web.

### Sobre las calcas

Se construyen planas, se extruyen, se teselean a 2 mm de arista y recién ahí se
curvan sobre el cilindro. El teselado es el paso que importa: sin él, una línea
recta de 60 mm al curvarse quedaría como una cuerda que atraviesa la pared en
vez de apoyarse encima.

**Las tipografías** salen de `js/fuentes.js`, el mismo registro que usa el
generador de parches: setenta, agrupadas por estilo en el desplegable, más las
cuatro genéricas que trae three.

Si la tipografía elegida no tiene un carácter —una Ñ, un acento— aparece un
aviso diciendo cuál. Importa: no da error, simplemente no lo dibuja, y te
enterarías con el vaso ya impreso.

El SVG tiene que ser de contornos rellenos. Si el escudo está hecho con trazos,
convertilo a curvas antes de subirlo.

Si el archivo trae más de un color de relleno, el escudo se arma con una pieza
por color y se respetan los colores del SVG. Hay un tilde para apagarlo y
pintarlo todo del rol que elijas.

**Los colores no se enciman.** Un SVG se pinta por capas: debajo del círculo
blanco sigue estando el escudo rojo. En 3D serían dos piezas en el mismo lugar,
que se ven mezcladas y que el slicer no sabe de qué color imprimir. Por eso
`js/recorte.js` le saca a cada color lo que tapan los de arriba, y las piezas
encajan como un rompecabezas. Usa Clipper, que se baja del CDN y trabaja con
enteros: no se rompe cuando los bordes coinciden, que en un escudo es lo normal.
Las formas sin relleno no cuentan, porque no tapan nada.

Si el diseño usa una tipografía que todavía no se bajó —al abrir un preset, un
diseño guardado o un link— se pide en el momento, y mientras tanto un aviso dice
qué calca falta.

Como el asa, cada calca es un sólido aparte que penetra la pared 0,9 mm. El
slicer las fusiona al laminar.

### Repetir una calca alrededor

Cada calca tiene **Repetir** y **Arco**. Con repetir en 12 y arco en 360 armás
el cinturón de escuditos del zócalo, igual que el chopp de Boca de
`ejemplos/1.jpg`. Con un arco menor a 360 quedan agrupadas en un sector en vez
de dar la vuelta entera.

Las copias comparten la geometría plana en cache, así que repetir sale
prácticamente gratis: sólo se recalcula el curvado de cada una.

### El cubo de vista

Arriba a la derecha hay un ViewCube, en las dos secciones. Le hacés clic a una
cara y la cámara viaja a esa vista; a una arista o a una esquina, y te lleva a
la vista en diagonal. El cubo no se mueve: lleva la rotación inversa de la
cámara, así que lo que ves es la orientación del mundo desde donde estás
parado.

Debajo están **Perspectiva / Ortográfica** y **Encuadrar**. La ortográfica
sirve para medir y comparar sin que la perspectiva te engañe; se arma con el
mismo encuadre aparente que la perspectiva, así que al cambiar no salta.

El clic sobre el cubo se come el evento antes de que llegue al resto del
lienzo, para que no te mueva una calca sin querer. Fuera de su recuadro, no
molesta: arrastrar calcas y orbitar siguen igual.

### Mover las calcas

Se arrastran directo sobre el vaso. El cursor cambia a una manito cuando pasás
por encima de una; mientras arrastrás, la órbita de cámara se desactiva sola y
el destino se lee sobre la pared, no sobre la calca, así que no se te escapa.
Al soltar, los números del panel se actualizan.

Arrastrar rehace **sólo** las calcas, no el cuerpo. Es lo que lo hace fluido:
rehacer el vaso entero son 40–180 ms y se sentiría pegajoso; rehacer una calca
son un par de milisegundos.

### Mis diseños

El autoguardado se acuerda de **uno** solo: el último que tocaste. Para tener
varios, ponele nombre y guardalo en **Mis diseños**. Quedan listados con sus
cuatro colores de muestra; se abren con un click y se borran con la cruz.

**Catálogo de mis diseños** hace la hoja con los tuyos en vez de con las
paletas. Acá cada celda reconstruye la geometría entera, porque cada diseño
puede tener otras bandas, otro patrón y otras calcas: tres diseños tardan unos
tres segundos.

### Costo y precio

La sección **Impresión y costo** te da gramos, horas, costo y precio sugerido.
Los precios que vienen cargados son de ejemplo: ponelos a tus valores.

El relleno no escala lineal —en una pieza de pared gruesa mandan los
perímetros— así que en vez de pedirte un porcentaje de infill te pide
**material efectivo**: cuánto del volumen macizo terminás extruyendo de verdad.
Arranca en 25%, que es razonable para estas paredes; calibralo una vez contra
lo que te diga el slicer y queda.

Las horas salen del volumen extruido dividido por un ritmo en cm³/h, que
también es tuyo para ajustar.

### Deshacer y autoguardado

<kbd>Ctrl</kbd>+<kbd>Z</kbd> deshace y <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd>
(o <kbd>Ctrl</kbd>+<kbd>Y</kbd>) rehace, hasta 40 pasos. Se anota un paso cuando
el cambio se asienta, no en cada movimiento del slider, así que arrastrar una
barra de punta a punta es un solo deshacer.

Todo se guarda solo en el navegador: cerrás la pestaña y al volver está como lo
dejaste. **Empezar de cero** lo borra y vuelve a los valores por defecto.

Los atajos se ignoran mientras escribís en un campo del panel, para que
escribir una Ñ o una N en el texto de una calca no te prenda la vista de la
cavidad.

En el teléfono el panel va arriba y el vaso abajo, con más lugar para el vaso.
Las calcas se arrastran igual, con el dedo.

## Generador de parches

Segundo apartado, en `web/parche.html` (hay solapas arriba del panel para ir y
venir). Escribís texto y sale un parche de dos colores: una base con las letras
en relieve encima, listo para imprimir.

**Renglones**: los que quieras. Cada uno con su texto, su tipografía —la
general o una propia—, su tamaño en porcentaje, separación extra entre letras
y corrimiento en milímetros hacia los lados y hacia arriba o abajo. Se
reordenan con las flechas.

**Tipografías**: setenta, en cinco grupos —*Manuscritas*, *Deportivas*, *De
cartel*, *Góticas* y *Retro y western*—, más las cuatro genéricas de three, que
no tienen todos los acentos. Las de trazo fino (Great Vibes, Cookie, Damion) y
las de líneas (Monoton, Ewert, Faster One) necesitan tamaño grande: en chico el
trazo queda más angosto que la boquilla.

Para sumar otra alcanza con un renglón en `CATALOGO`, en `js/fuentes.js`, con la
ruta del `.ttf` dentro del repo de Google Fonts; Blender la toma de ahí. Tiene
que ser un archivo estático: los variables, los que llevan `[wght]` en el nombre,
salen siempre en su peso base.

Y podés **subir tu propia `.ttf` o `.otf`**, que queda guardada en el navegador.

Las `.ttf` se parsean con opentype.js y se bajan del repo de Google Fonts por
jsDelivr, sólo cuando las elegís: el catálogo entero son unos cuantos megas. Las
genéricas de three siguen entrando por el camino viejo, pero desde afuera se
usan igual.

Qué es relleno y qué es hueco se decide letra por letra con la regla *nonzero*,
que es la que usan las tipografías. Antes lo resolvía `toShapes` de three, pero
mira el sentido del primer contorno, y hay letras donde el primero justo es un
hueco: la R de Satisfy salía con 45% de relleno de más y el 8 de Lobster Two,
con 14%. La prueba es comparar el área contra la letra dibujada en un canvas:
sobre unas 5.700 letras de las 74 tipografías, ninguna se aparta más de 3%.

Los puntos de cada contorno se corren una diezmilésima de milímetro. Al
triangular, los que están perfectamente alineados se descartan en la tapa pero
no en la pared, y la malla queda abierta. Quedan doce letras con alguna arista
suelta: la R, la i y el ? de Bowlby, el 8 de Press Start, la f de Optimer, la N y
la Ñ de Damion, la H de Norican, el 3 de Racing Sans, la X de New Rocker y la ñ
y la Ñ de VT323.

**Texto**: separación entre letras, ancho (para condensar o estirar) e
interlínea. Los renglones se arman letra por letra en vez de usar
`generateShapes` de una, que es lo que permite meter la separación; con
separación cero el avance es idéntico al de siempre.

**Formas de la base**: *Recortado*, que sigue el contorno de las letras, más
círculo, óvalo, rectángulo, cuadrado, hexágono y escudo.

### Los tres controles del recortado

- **Margen** — cuánta base sobresale alrededor de las letras.
- **Cerrar aberturas** — tapa los huecos de hasta el doble de este valor. Es
  lo que te deja base abajo del ojo de la C, de la U o entre dos letras
  separadas. Son huecos *abiertos*, así que no alcanza con rellenar: se hace
  con un cierre morfológico, engordando de más y erosionando después, que
  tapa lo angosto sin correr el borde de afuera.
- **Suavizar el borde** — la tolerancia con la que se simplifica el contorno.
  Sin esto el borde sale como serrucho, porque viene de rasterizar: un
  Douglas-Peucker con tolerancia mayor al paso del píxel aplasta la escalera
  a la recta que representa, y recién después se redondea. En "VILLA CLUB"
  pasa de 95.896 triángulos en crudo a 7.764 suavizado, que son los mismos
  peldaños que ya no están.

Y **Rellenar los ojos de las letras**, para los huecos cerrados como el de la
A o la O. Se puede apagar si lo querés calado.

El texto sale como pieza aparte apoyada sobre la base, así que el STL por color
son dos archivos y en el slicer le ponés un filamento a cada uno.

### Cómo se hace el recortado

Es la parte interesante. Agarra los contornos de las letras, los engorda los
milímetros del margen y traza el borde que queda.

No lo hace con offset exacto de polígonos: eso necesita una librería de
clipping entera y se rompe justo donde más la necesitás —letras que se tocan,
curvas, acentos sueltos—. Va por rasterizado: dibuja las letras en un canvas,
las engorda trazándolas con línea gruesa de unión redonda (que es exactamente
una dilatación), y después saca el borde con marching squares, lo cose en
lazos cerrados, lo suaviza con Chaikin y lo convierte en `THREE.Shape`.

A 9 muestras por milímetro el error del borde queda por debajo de la décima de
milímetro, menos de lo que resuelve una boquilla de 0,4.

Cada letra se dibuja en su propio path. Si fueran todas en uno solo, el relleno
`evenodd` cancelaría las zonas donde dos letras se pisan y ahí quedaría un
agujero en la base, justo donde las letras se tocan.

Los lazos anidados se resuelven por paridad: uno metido dentro de un número
impar de otros es un hueco.

Si el margen es chico las letras no llegan a unirse y la base queda en varios
pedazos sueltos: te avisa con cuántos, para que lo subas o cambies de forma.

### Las formas contienen el texto

Las geométricas se agrandan lo necesario para que el texto entre entero. Suena
obvio pero no lo es: un círculo de radio igual a la mitad del lado más largo
deja las esquinas del texto afuera. El que sirve es el circunscripto, y para el
óvalo, la elipse más chica que contiene el rectángulo, que es la de semiejes
multiplicados por raíz de dos.

## Compartir, medir y exportar

**Copiar link** mete toda la configuración en el hash de la URL: medidas,
bandas, colores, patrón y las calcas con su SVG incluido. Va comprimida con
`deflate-raw` y en base64url, así que un vaso con escudo entra en unos 900
caracteres. El cliente te manda el link y vos abrís exactamente su vaso. No hay
backend ni base de datos: el link *es* el estado.

**STL por color (ZIP)** es el que vas a usar para imprimir en varios colores.
Parte el vaso en un sólido cerrado por tramo de banda y empaqueta todo junto:
un `.stl` por tramo, el asa, una pieza por color de cada calca, el negativo del
vaso y un `leeme.txt` que dice qué color va en cada archivo.

Importás todos los `.stl` juntos y, cuando el slicer pregunte si son un solo
objeto con varias partes, le decís que sí: ya vienen en posición, no hay nada
que alinear. Después le asignás un filamento a cada parte.

Los tramos se cierran con tapas planas en los cortes, así que cada uno es un
sólido de verdad y apilados reconstruyen el vaso exacto: la suma de sus
volúmenes da igual al del cuerpo entero, sin huecos ni superposiciones. El asa
sale de una sola pieza, de un color.

El ZIP se arma a mano, sin librerías: `js/zip.js` son unas cien líneas que
escriben entradas sin comprimir. Para STL binario la compresión no ganaba casi
nada y no valía traerse una dependencia.

**Captura PNG** baja lo que estés viendo, para catálogo o para pasarle una
previa al cliente. Podés elegir el fondo: como se ve, claro, o transparente
(sin piso, para recortar sobre cualquier cosa).

Abajo a la izquierda, además de triángulos y medidas, sale la **capacidad en
ml** (calculada del vaso de acero, no de la funda) y el **volumen de material**.
Ojo con ese número: es el volumen macizo. Con relleno al 15% vas a gastar
bastante menos de los gramos que dice.

Arriba a la izquierda aparecen **avisos** cuando algo no va a imprimir bien:
pared demasiado fina, cavidad que se come el piso, asa que no cierra, calca que
se sale del vaso, o detalle que no sobrevive a la boquilla. Esto último se mide
contra el diámetro de boquilla que cargues: una celda de patrón más chica que
tres veces la boquilla se pierde, un relieve por debajo de 0,4 boquillas sale
plano, y una chapa de asa de menos de cuatro boquillas queda endeble. Se
muestran hasta cuatro y el resto se cuenta.

**Hoja de catálogo** baja un PNG con el mismo vaso en las siete paletas, cada
uno con su nombre, sobre blanco. Es para publicar, no hay que montar nada a
mano.

### Ver en corte

El tilde **Ver en corte** parte el vaso al medio con un plano de recorte y
prende la cavidad como superficie translúcida, para que midas de un vistazo el
espesor de pared que queda entre la funda y el vaso de acero. Es la
comprobación que conviene hacer antes de mandar a imprimir, sobre todo si
tocaste el radio del cuerpo o el diámetro del vaso.

### Detalles de implementación

El color no está en la geometría: las UV de todas las piezas usan
`v = (z − chaflán) / alto`, y el material tiene una tira de 8×2048 px pintada a
partir de la tabla de bandas. Por eso los bordes de las franjas quedan nítidos
aun en el asa, donde la malla no está alineada con las bandas, y cambiar un
color no recalcula nada.

El asa **no** se une por booleana como en Blender: sale como un segundo sólido
que penetra el cuerpo. Todos los slicers los fusionan al laminar, y así el
sitio no tiene que cargar una librería de CSG. Si en algún momento querés un
STL de una sola pieza cerrada, el camino es `manifold-3d` (WASM).

El preview usa una resolución baja (`Resolución del preview`) y el export
regenera todo con la calidad de export, que es un slider aparte.

El redibujado se agenda con `requestAnimationFrame` **y** un `setTimeout` de
respaldo. No es redundancia: si la pestaña pasa a segundo plano el navegador
pausa los rAF, y como el agendador marca "ya hay uno pendiente", ese flag queda
prendido para siempre y la app no vuelve a dibujar hasta que recargues. El
respaldo garantiza que el pendiente se ejecute igual.

Desde la consola del navegador tenés `window.__chopp` con `P`, `grupo`,
`escena`, `camara`, `controles`, `renderer`, `reconstruir`, `pedir`, `viajar`,
`aCodigo` y `deCodigo`, para hurgar sin tener que instrumentar nada.

## Archivos

- `BaseChopp_generador.py` — el generador en Blender
- `chopp-preset.json` — preset de ejemplo, el que lee Blender
- `web/` — el generador web (`servidor.py` para levantarlo)
  - `index.html` — chopps · `parche.html` — parches
- `fuentes/` — tipografías que baja Blender (se crea sola, no va al repo)
- `ejemplos/` — fotos de referencia
- `previews/` — renders de verificación
- `BaseChoopsV1.max` — el arranque original en 3ds Max
- `LICENSE` — todos los derechos reservados: no se puede usar sin permiso
