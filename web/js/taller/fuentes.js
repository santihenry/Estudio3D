// Registro único de tipografías, para parches y para calcas.
//
// Hay dos clases de fuente y se usan igual desde afuera:
//   - typeface.json, las que trae three. Pocas y genéricas.
//   - .ttf de verdad, parseadas con opentype.js. Acá están las display y las
//     manuscritas, que son las que sirven para un parche.
//
// Las .ttf salen del repo de Google Fonts por jsDelivr. También podés subir la
// tuya, y queda guardada en el navegador.

import * as THREE from "three";
import { FontLoader } from "three/addons/loaders/FontLoader.js";

const CDN_OPENTYPE = "https://cdn.jsdelivr.net/npm/opentype.js@1.3.4/dist/opentype.module.js";
const G = "https://cdn.jsdelivr.net/gh/google/fonts@main/";
const T = "https://unpkg.com/three@0.169.0/examples/fonts/";

const ttf = (nombre, grupo, ruta) => ({ nombre, grupo, tipo: "ttf", url: G + ruta });
const tfc = (nombre, grupo, archivo) => ({ nombre, grupo, tipo: "typeface", url: T + archivo });

export const CATALOGO = {
  // --- manuscritas ---
  lobster:      ttf("Lobster", "Manuscritas", "ofl/lobster/Lobster-Regular.ttf"),
  lobstertwo:   ttf("Lobster Two negrita", "Manuscritas", "ofl/lobstertwo/LobsterTwo-Bold.ttf"),
  pacifico:     ttf("Pacifico", "Manuscritas", "ofl/pacifico/Pacifico-Regular.ttf"),
  kaushan:      ttf("Kaushan Script", "Manuscritas", "ofl/kaushanscript/KaushanScript-Regular.ttf"),
  courgette:    ttf("Courgette", "Manuscritas", "ofl/courgette/Courgette-Regular.ttf"),
  satisfy:      ttf("Satisfy", "Manuscritas", "apache/satisfy/Satisfy-Regular.ttf"),
  marker:       ttf("Permanent Marker", "Manuscritas", "apache/permanentmarker/PermanentMarker-Regular.ttf"),
  shrikhand:    ttf("Shrikhand", "Manuscritas", "ofl/shrikhand/Shrikhand-Regular.ttf"),
  yellowtail:   ttf("Yellowtail", "Manuscritas", "apache/yellowtail/Yellowtail-Regular.ttf"),
  oleo:         ttf("Oleo Script negrita", "Manuscritas", "ofl/oleoscript/OleoScript-Bold.ttf"),
  damion:       ttf("Damion", "Manuscritas", "ofl/damion/Damion-Regular.ttf"),
  leckerli:     ttf("Leckerli One", "Manuscritas", "ofl/leckerlione/LeckerliOne-Regular.ttf"),
  molle:        ttf("Molle", "Manuscritas", "ofl/molle/Molle-Regular.ttf"),
  playball:     ttf("Playball", "Manuscritas", "ofl/playball/Playball-Regular.ttf"),
  sonsie:       ttf("Sonsie One", "Manuscritas", "ofl/sonsieone/SonsieOne-Regular.ttf"),
  norican:      ttf("Norican", "Manuscritas", "ofl/norican/Norican-Regular.ttf"),
  grandhotel:   ttf("Grand Hotel", "Manuscritas", "ofl/grandhotel/GrandHotel-Regular.ttf"),
  cookie:       ttf("Cookie", "Manuscritas", "ofl/cookie/Cookie-Regular.ttf"),
  berkshire:    ttf("Berkshire Swash", "Manuscritas", "ofl/berkshireswash/BerkshireSwash-Regular.ttf"),
  galada:       ttf("Galada", "Manuscritas", "ofl/galada/Galada-Regular.ttf"),
  greatvibes:   ttf("Great Vibes", "Manuscritas", "ofl/greatvibes/GreatVibes-Regular.ttf"),
  rocksalt:     ttf("Rock Salt", "Manuscritas", "apache/rocksalt/RockSalt-Regular.ttf"),

  // --- deportivas ---
  graduate:     ttf("Graduate (universitaria)", "Deportivas", "ofl/graduate/Graduate-Regular.ttf"),
  saira:        ttf("Saira Stencil", "Deportivas", "ofl/sairastencilone/SairaStencilOne-Regular.ttf"),
  racing:       ttf("Racing Sans", "Deportivas", "ofl/racingsansone/RacingSansOne-Regular.ttf"),
  russo:        ttf("Russo One", "Deportivas", "ofl/russoone/RussoOne-Regular.ttf"),
  squada:       ttf("Squada One", "Deportivas", "ofl/squadaone/SquadaOne-Regular.ttf"),
  jockey:       ttf("Jockey One", "Deportivas", "ofl/jockeyone/JockeyOne-Regular.ttf"),
  fugaz:        ttf("Fugaz One", "Deportivas", "ofl/fugazone/FugazOne-Regular.ttf"),
  faster:       ttf("Faster One", "Deportivas", "ofl/fasterone/FasterOne-Regular.ttf"),
  jersey10:     ttf("Jersey 10", "Deportivas", "ofl/jersey10/Jersey10-Regular.ttf"),
  changa:       ttf("Changa One", "Deportivas", "ofl/changaone/ChangaOne-Regular.ttf"),
  audiowide:    ttf("Audiowide", "Deportivas", "ofl/audiowide/Audiowide-Regular.ttf"),

  // --- de cartel ---
  anton:        ttf("Anton", "De cartel", "ofl/anton/Anton-Regular.ttf"),
  bebas:        ttf("Bebas Neue", "De cartel", "ofl/bebasneue/BebasNeue-Regular.ttf"),
  archivo:      ttf("Archivo Black", "De cartel", "ofl/archivoblack/ArchivoBlack-Regular.ttf"),
  lilita:       ttf("Lilita One", "De cartel", "ofl/lilitaone/LilitaOne-Regular.ttf"),
  titan:        ttf("Titan One", "De cartel", "ofl/titanone/TitanOne-Regular.ttf"),
  sigmar:       ttf("Sigmar One", "De cartel", "ofl/sigmarone/SigmarOne-Regular.ttf"),
  bowlby:       ttf("Bowlby One", "De cartel", "ofl/bowlbyone/BowlbyOne-Regular.ttf"),
  alfaslab:     ttf("Alfa Slab One", "De cartel", "ofl/alfaslabone/AlfaSlabOne-Regular.ttf"),
  righteous:    ttf("Righteous", "De cartel", "ofl/righteous/Righteous-Regular.ttf"),
  staatliches:  ttf("Staatliches", "De cartel", "ofl/staatliches/Staatliches-Regular.ttf"),
  bungee:       ttf("Bungee", "De cartel", "ofl/bungee/Bungee-Regular.ttf"),
  blackops:     ttf("Black Ops One", "De cartel", "ofl/blackopsone/BlackOpsOne-Regular.ttf"),
  rubikmono:    ttf("Rubik Mono One", "De cartel", "ofl/rubikmonoone/RubikMonoOne-Regular.ttf"),
  pressstart:   ttf("Press Start 2P", "De cartel", "ofl/pressstart2p/PressStart2P-Regular.ttf"),
  paytone:      ttf("Paytone One", "De cartel", "ofl/paytoneone/PaytoneOne-Regular.ttf"),
  passion:      ttf("Passion One negrita", "De cartel", "ofl/passionone/PassionOne-Bold.ttf"),
  bangers:      ttf("Bangers", "De cartel", "ofl/bangers/Bangers-Regular.ttf"),
  luckiest:     ttf("Luckiest Guy", "De cartel", "apache/luckiestguy/LuckiestGuy-Regular.ttf"),
  chango:       ttf("Chango", "De cartel", "ofl/chango/Chango-Regular.ttf"),
  rammetto:     ttf("Rammetto One", "De cartel", "ofl/rammettoone/RammettoOne-Regular.ttf"),
  carter:       ttf("Carter One", "De cartel", "ofl/carterone/CarterOne.ttf"),
  chewy:        ttf("Chewy", "De cartel", "apache/chewy/Chewy-Regular.ttf"),
  fjalla:       ttf("Fjalla One", "De cartel", "ofl/fjallaone/FjallaOne-Regular.ttf"),
  francois:     ttf("Francois One", "De cartel", "ofl/francoisone/FrancoisOne-Regular.ttf"),
  poppins:      ttf("Poppins extra negra", "De cartel", "ofl/poppins/Poppins-Black.ttf"),
  ultra:        ttf("Ultra", "De cartel", "apache/ultra/Ultra-Regular.ttf"),
  abril:        ttf("Abril Fatface", "De cartel", "ofl/abrilfatface/AbrilFatface-Regular.ttf"),

  // --- góticas ---
  unifraktur:   ttf("UnifrakturCook", "Góticas", "ofl/unifrakturcook/UnifrakturCook-Bold.ttf"),
  maguntia:     ttf("UnifrakturMaguntia", "Góticas", "ofl/unifrakturmaguntia/UnifrakturMaguntia-Book.ttf"),
  pirata:       ttf("Pirata One", "Góticas", "ofl/pirataone/PirataOne-Regular.ttf"),
  newrocker:    ttf("New Rocker", "Góticas", "ofl/newrocker/NewRocker-Regular.ttf"),

  // --- retro y western ---
  rye:          ttf("Rye", "Retro y western", "ofl/rye/Rye-Regular.ttf"),
  sancreek:     ttf("Sancreek", "Retro y western", "ofl/sancreek/Sancreek-Regular.ttf"),
  ewert:        ttf("Ewert", "Retro y western", "ofl/ewert/Ewert-Regular.ttf"),
  limelight:    ttf("Limelight", "Retro y western", "ofl/limelight/Limelight-Regular.ttf"),
  monoton:      ttf("Monoton", "Retro y western", "ofl/monoton/Monoton-Regular.ttf"),
  vt323:        ttf("VT323", "Retro y western", "ofl/vt323/VT323-Regular.ttf"),

  // --- las de siempre ---
  gentilis_bold:      tfc("Gentilis negrita", "Básicas", "gentilis_bold.typeface.json"),
  helvetiker_bold:    tfc("Helvetiker negrita", "Básicas", "helvetiker_bold.typeface.json"),
  helvetiker_regular: tfc("Helvetiker", "Básicas", "helvetiker_regular.typeface.json"),
  optimer_bold:       tfc("Optimer negrita", "Básicas", "optimer_bold.typeface.json"),
};

export const POR_DEFECTO = "lobster";

const CLAVE_PROPIAS = "chopp.fuentes.v1";

const cargadas = new Map();   // clave -> { tipo, font }
const enVuelo = new Map();
let opentype = null;
const avisados = new Set();

// ------------------------------------------------------------ carga

async function traerOpentype() {
  if (!opentype) opentype = await import(CDN_OPENTYPE);
  return opentype;
}

export function listo(clave) {
  return cargadas.has(clave);
}

export function fuenteDe(clave) {
  const e = cargadas.get(clave);
  return e ? e.font : null;
}

export function entradaDe(clave) {
  return CATALOGO[clave] || null;
}

export async function cargar(clave) {
  if (cargadas.has(clave)) return cargadas.get(clave);
  if (enVuelo.has(clave)) return enVuelo.get(clave);
  const def = CATALOGO[clave];
  if (!def) return null;

  const tarea = (async () => {
    if (def.tipo === "typeface") {
      const json = await (await fetch(def.url)).json();
      const font = new FontLoader().parse(json);
      const e = { tipo: "typeface", font };
      cargadas.set(clave, e);
      return e;
    }
    const ot = await traerOpentype();
    const buf = def.datos || await (await fetch(def.url)).arrayBuffer();
    const font = ot.parse(buf);
    const e = { tipo: "ttf", font };
    cargadas.set(clave, e);
    return e;
  })();

  enVuelo.set(clave, tarea);
  try {
    return await tarea;
  } catch (err) {
    console.warn("No se pudo cargar la tipografía", clave, err.message);
    return null;
  } finally {
    enVuelo.delete(clave);
  }
}

/** Carga unas cuantas y avisa cada vez que entra una. */
export function precargar(claves, alLlegar) {
  for (const k of claves) {
    if (!k || cargadas.has(k)) continue;
    cargar(k).then((e) => { if (e && alLlegar) alLlegar(k); });
  }
}

// ------------------------------------------------------------ formas

function formasTypeface(font, texto, tam, sep) {
  const datos = font.data || {};
  const res = datos.resolution || 1000;
  const glifos = datos.glyphs || {};
  const escala = tam / res;
  const anchoEspacio = ((glifos[" "] && glifos[" "].ha) || res * 0.3) * escala;
  const todas = [];
  let x = 0;
  for (const ch of Array.from(texto)) {
    if (ch === " ") { x += anchoEspacio + sep; continue; }
    const g = glifos[ch] || glifos["?"];
    let fs = [];
    try { fs = font.generateShapes(ch, tam); } catch (e) { fs = []; }
    for (const f of fs) trasladar(f, x, 0);
    todas.push(...fs);
    x += ((g && g.ha) || res * 0.5) * escala + sep;
  }
  return todas;
}

// segmentos por curva al aplanar los contornos de una letra
const PASOS_CURVA = 8;

function areaDe(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

function adentro(p, pts) {
  let si = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y)
        && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) si = !si;
  }
  return si;
}

// Contorno aplanado, sin puntos repetidos y con un corrimiento de una
// diezmilésima de milímetro. Al triangular, earcut descarta los puntos que
// quedan exactamente alineados; las paredes sí los usan, y entonces la tapa y
// la pared no comparten arista y la malla queda abierta. Corridos así ya no
// están alineados, y en la pieza no se nota.
export function limpiarContorno(pts) {
  const out = [];
  for (const p of pts) {
    const u = out[out.length - 1];
    if (!u || Math.hypot(p.x - u.x, p.y - u.y) > 1e-4) out.push(p);
  }
  while (out.length > 1
      && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) <= 1e-4) {
    out.pop();
  }
  return out.map((p, i) => new THREE.Vector2(
    p.x + 1e-4 * Math.sin(i * 12.9898 + 1),
    p.y + 1e-4 * Math.sin(i * 78.233 + 2),
  ));
}

// De los contornos de UNA letra a formas con huecos, con la regla "nonzero",
// que es la que usan las tipografías: se suma el sentido de giro de los
// contornos que rodean a cada uno, y es borde sólo si de un lado da cero y del
// otro no.
//
// No alcanza con ShapePath.toShapes: decide qué es hueco mirando el sentido del
// primer contorno, y hay letras donde el primero justamente es un hueco (la R
// de Satisfy, el 8 de Lobster Two) o donde los acentos giran al revés que la
// letra (Rubik Mono).
function formasDeContornos(contornos) {
  const cs = contornos
    .map(limpiarContorno)
    .filter((pts) => pts.length >= 3 && Math.abs(areaDe(pts)) > 1e-6)
    .map((pts) => ({ pts, area: areaDe(pts) }));

  // por mayoría de puntos, así un roce entre contornos no cambia el resultado
  const contiene = (a, b) => Math.abs(a.area) > Math.abs(b.area)
    && b.pts.filter((p) => adentro(p, a.pts)).length > b.pts.length / 2;

  const llenos = [];
  const huecos = [];
  for (const c of cs) {
    let afuera = 0;
    for (const o of cs) if (o !== c && contiene(o, c)) afuera += Math.sign(o.area);
    const dentro = afuera + Math.sign(c.area);
    if (afuera === 0) llenos.push(c);
    else if (dentro === 0) huecos.push(c);
    // si los dos lados son relleno, el contorno sobra
  }

  for (const c of llenos) c.forma = new THREE.Shape(c.pts);
  for (const h of huecos) {
    const duenos = llenos.filter((c) => contiene(c, h))
      .sort((a, b) => Math.abs(a.area) - Math.abs(b.area));
    if (duenos.length) duenos[0].forma.holes.push(new THREE.Path(h.pts));
  }
  return llenos.map((c) => c.forma);
}

function formasTTF(font, texto, tam, sep) {
  const escala = tam / font.unitsPerEm;
  const chars = Array.from(texto);
  const todas = [];
  let x = 0;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const g = font.charToGlyph(ch);
    if (ch !== " ") {
      const camino = new THREE.ShapePath();
      // opentype devuelve la Y hacia abajo; la damos vuelta
      for (const c of g.getPath(x, 0, tam).commands) {
        if (c.type === "M") camino.moveTo(c.x, -c.y);
        else if (c.type === "L") camino.lineTo(c.x, -c.y);
        else if (c.type === "Q") camino.quadraticCurveTo(c.x1, -c.y1, c.x, -c.y);
        else if (c.type === "C") camino.bezierCurveTo(c.x1, -c.y1, c.x2, -c.y2, c.x, -c.y);
      }
      todas.push(...formasDeContornos(
        camino.subPaths.map((s) => s.getPoints(PASOS_CURVA))));
    }
    x += (g.advanceWidth || font.unitsPerEm * 0.5) * escala + sep;
    const sig = chars[i + 1];
    if (sig) {
      try { x += font.getKerningValue(g, font.charToGlyph(sig)) * escala; } catch (e) {}
    }
  }
  return todas;
}

function trasladar(forma, dx, dy) {
  const porCamino = (c0) => {
    for (const c of c0.curves) {
      for (const k of ["v0", "v1", "v2"]) if (c[k]) { c[k].x += dx; c[k].y += dy; }
      if (c.points) for (const p of c.points) { p.x += dx; p.y += dy; }
      if (c.aX !== undefined) { c.aX += dx; c.aY += dy; }
    }
  };
  porCamino(forma);
  for (const h of forma.holes || []) porCamino(h);
}

/** Las formas de un texto, en milímetros, con la línea base en y=0. */
export function formasDe(clave, texto, tam, sep) {
  const e = cargadas.get(clave);
  if (!e || !texto) return [];
  return e.tipo === "ttf"
    ? formasTTF(e.font, texto, tam, sep || 0)
    : formasTypeface(e.font, texto, tam, sep || 0);
}

/** Caracteres que la fuente no sabe dibujar. */
export function faltan(texto, clave) {
  const e = cargadas.get(clave);
  if (!e || !texto) return [];
  const falta = new Set();
  for (const ch of Array.from(texto)) {
    if (ch === " " || ch === "\n" || ch === "\t") continue;
    if (e.tipo === "ttf") {
      if (!e.font.charToGlyphIndex(ch)) falta.add(ch);
    } else {
      const g = (e.font.data && e.font.data.glyphs) || {};
      if (!(ch in g)) falta.add(ch);
    }
  }
  return [...falta];
}

// ------------------------------------------------------------ propias

function aBase64(buf) {
  const b = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < b.length; i += 8192) {
    s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
  }
  return btoa(s);
}

function deBase64(txt) {
  const s = atob(txt);
  const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a.buffer;
}

function propiasGuardadas() {
  try { return JSON.parse(localStorage.getItem(CLAVE_PROPIAS)) || {}; }
  catch (e) { return {}; }
}

/** Registra una .ttf/.otf subida por el usuario y la deja guardada. */
export async function subirFuente(archivo) {
  const buf = await archivo.arrayBuffer();
  const ot = await traerOpentype();
  const font = ot.parse(buf);           // si no es una fuente válida, tira acá
  const nombre = (font.names.fullName && font.names.fullName.en)
    || (font.names.fontFamily && font.names.fontFamily.en)
    || archivo.name.replace(/\.[^.]+$/, "");
  const clave = "propia_" + nombre.toLowerCase().replace(/[^a-z0-9]+/g, "_");

  CATALOGO[clave] = { nombre: nombre + " (tuya)", grupo: "Tuyas", tipo: "ttf", url: "" };
  cargadas.set(clave, { tipo: "ttf", font });

  const guardadas = propiasGuardadas();
  guardadas[clave] = { nombre, datos: aBase64(buf) };
  try {
    localStorage.setItem(CLAVE_PROPIAS, JSON.stringify(guardadas));
  } catch (e) {
    avisar("No entra en el navegador: la vas a tener que volver a subir.");
  }
  return clave;
}

/** Vuelve a registrar las que el usuario subió antes. */
export async function recuperarPropias() {
  const guardadas = propiasGuardadas();
  const claves = Object.keys(guardadas);
  if (!claves.length) return [];
  let ot;
  try { ot = await traerOpentype(); } catch (e) { return []; }
  const listas = [];
  for (const clave of claves) {
    try {
      const font = ot.parse(deBase64(guardadas[clave].datos));
      CATALOGO[clave] = {
        nombre: guardadas[clave].nombre + " (tuya)",
        grupo: "Tuyas", tipo: "ttf", url: "",
      };
      cargadas.set(clave, { tipo: "ttf", font });
      listas.push(clave);
    } catch (e) { /* una fuente rota no frena al resto */ }
  }
  return listas;
}

export function borrarPropia(clave) {
  const guardadas = propiasGuardadas();
  delete guardadas[clave];
  try { localStorage.setItem(CLAVE_PROPIAS, JSON.stringify(guardadas)); } catch (e) {}
  delete CATALOGO[clave];
  cargadas.delete(clave);
}

function avisar(msg) {
  if (avisados.has(msg)) return;
  avisados.add(msg);
  console.warn(msg);
}

/** Para armar los <select>: [[grupo, [[clave, nombre], ...]], ...] */
export function porGrupos() {
  const grupos = new Map();
  for (const [k, v] of Object.entries(CATALOGO)) {
    if (!grupos.has(v.grupo)) grupos.set(v.grupo, []);
    grupos.get(v.grupo).push([k, v.nombre]);
  }
  return [...grupos.entries()];
}
