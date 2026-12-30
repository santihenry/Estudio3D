# RYHEN 3D · Estudio

Todas las herramientas de RYHEN 3D en una sola web. Es un sitio estático: sin
build, sin cuentas, y todo se procesa en el navegador.

| Página | Qué hace |
|---|---|
| `index.html` | Portada |
| `chopps.html` | Funda símil camiseta para vaso de acero |
| `parches.html` | Texto en relieve sobre una base |
| `imageforge.html` | Imagen a relieve de color por capas |
| `posavasos.html` | Dibujo plano en disco con aro y texto |
| `cuadros.html` | Ilustración en láminas separadas, con sombra y profundidad |
| `vectorizar.html` | Limpia una imagen y la pasa a SVG de formas rellenas, o a PNG en alta |
| `peines.html` | Rejilla a medida para el rebosadero de una pecera, en U, en L o plana |

## Cómo levantarla

```powershell
python web/servidor.py
```

y entrar a `http://localhost:5173`. Conviene no cambiar el puerto: el
navegador guarda los diseños por dirección, y con otro no aparecen los guardados.
Necesita internet para bajar three.js y las tipografías.

## Publicada

Está en https://santihenry.github.io/Estudio3D/ (GitHub Pages, desde la raíz de
`main`). El `index.html` de la raíz sólo lleva a `web/`. Los diseños se guardan en
cada navegador: los de la compu no aparecen en el celular. Para pasarlos, Guardar proyecto y Abrir proyecto (ImageForge,
Posavasos, Cuadros y Peines).

## Archivos

```
web/js/sitio.js      lista de herramientas: arma la barra y la portada
web/js/taller/       chopps y parches (comparten módulos)
web/js/imagen/       ImageForge, Posavasos, Cuadros y Vectorizar (comparten módulos)
web/js/peine/        Peines: ajustes, patrones, geometría, pecera de ejemplo y su 3MF
web/lib/manifold/    Manifold, para unir y restar sólidos (lo usa Peines)
web/css/sitio.css    tema oscuro, barra, botones, panel de ajustes (a la izquierda) y portada
web/css/taller.css   chopps, parches y peines (que suma peine.css)
web/css/imagen.css   ImageForge, Posavasos, Cuadros y Vectorizar
web/datos/           colores y perfiles de Bambu Studio
blender/             generador del chopp en Blender, con un preset de ejemplo y el .max original
docs/cust3d/         notas viejas de Chopps y Parches: el porqué de las decisiones y las trampas conocidas
referencias/         fotos de las asas (el STL grande no va a git, queda sólo en la PC)
```

## 3MF de Bambu Studio

Todas las herramientas lo exportan. Chopps, Parches y Vectorizar usan
`web/js/imagen/tresmf.js`: cada pieza va con su filamento, las del mismo color
comparten bobina y la torre de purga se pone sólo si alguna capa lleva dos
colores. En Chopps el hueco del vaso ya va como pieza negativa, y el asa
es una pieza de un solo color: las franjas se le ponen en el laminador. Si el asa cuelga, el 3MF sale con
soportes de árbol desde la cama. Los tipos de asa están en `taller/asas.js`.

## Sumar una herramienta

1. Crear `web/nueva.html` con esto al principio del `body`:
   `<header id="barra"></header><script src="js/sitio.js"></script>`,
   `css/sitio.css` en el `head` y `class="herramienta"` en el `body`. Adentro, un
   `<main>` con la vista y `<aside id="panel">` con los ajustes en `<details>` y
   los botones de exportar en un `<footer>`.
2. Agregarla a la lista de `web/js/sitio.js`.
3. Poner su imagen de 800 × 500 en `web/img/`. Las actuales son ilustraciones
   provisorias en SVG.

## Qué se guarda solo

Todo queda en el navegador: chopps, parches y peines en `localStorage`, y el último
trabajo de ImageForge, Posavasos, Cuadros y Vectorizar, con su imagen, en IndexedDB
(`web/js/imagen/guardado.js`). También qué secciones del panel dejaste abiertas.

## Mantenimiento

- `python herramientas/generar_datos.py` vuelve a sacar colores y perfiles del
  Bambu Studio instalado.
- `python herramientas/generar_perfiles_peine.py` hace lo mismo con los perfiles de PETG y ASA de Peines.
- `npm test` prueba el motor de imágenes y los peines.
- `node pruebas/laminar.mjs salida` exporta 3MF y los lamina con Bambu Studio;
  `node pruebas/laminar-cuadro.mjs salida` hace lo mismo con Cuadros
  y `node pruebas/laminar-peine.mjs salida` con Peines.
- El logo sale de `Tarjeta/V2/final/1_ejes_perfil.svg`, el mismo de Instagram.
- Chopps, bandas verticales: `tiras.js` cala el cuerpo con Manifold. Vienen apagadas;
  aparte salen acostadas en otra cama del 3MF, o en su propio STL.
- Chopps, probar un parche: `prueba-parche.js` lee el último de Parches. Está fuera
  del grupo del vaso a propósito, para que no entre en ninguna descarga.
- ImageForge, paletas: están en `web/js/imagen/paletas.js`, de oscuro a claro y con
  filamentos del catálogo. Pintan por luz (`modo: 'luz'`), no por parecido.
- ImageForge, frente y fondo: el frente se imprime encima del fondo, así que las
  capas se suman. "Objeto" usa SlimSAM (`objetos.js`), que se baja de internet la
  primera vez (13 MB) y corre en el navegador: la imagen no se sube a ningún lado.
- La cobertura de cada filamento ("Cubre mm" en ImageForge) es una estimación:
  se calibra con una impresión de prueba y queda guardada en el navegador.

El generador de Blender está en `blender/BaseChopp_generador.py` y lee los presets
que se guardan desde `chopps.html`: van al lado, como `chopp-preset.json`.
Blender todavía no hace los patrones nuevos (los reemplaza por la malla), el asa ergonómica, los pliegues de tela, las bandas inclinadas, la cavidad cónica ni los escudos distintos: esos diseños se bajan en STL desde la web.

Con cada descarga de Chopps sale, si está el tilde, un PDF con la capa de cada
cambio de color (`js/taller/instructivo.js`). Usa la altura de capa de la sección
Impresión: tiene que ser la misma que en el slicer.

## Licencia

Todos los derechos reservados: no se puede usar sin permiso (ver `LICENSE`). Lo de
terceros, como Manifold en `web/lib/manifold/`, conserva su propia licencia.
