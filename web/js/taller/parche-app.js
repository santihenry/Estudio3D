import * as THREE from "three";
import { STLExporter } from "three/addons/exporters/STLExporter.js";
import { crearVista, barraDeVista } from "./vista.js";

import {
  porGrupos, cargar, precargar, faltan, subirFuente, recuperarPropias,
  listo, POR_DEFECTO,
} from "./fuentes.js";
import { FORMAS, porDefecto, normalizar, renglonNuevo, construirParche } from "./parche.js";
import { armarZip } from "./zip.js";
import { valorEscrito } from "../valor.js";
import { campoNombre, nombreLimpio } from "../nombre.js";
import { armar3mf, miniatura, selectorImpresora } from "../imagen/tresmf.js";

clearTimeout(window.__boot);

const CLAVE = "chopp.parche.v1";
let P = porDefecto();
try {
  const guardado = localStorage.getItem(CLAVE);
  if (guardado) P = normalizar(JSON.parse(guardado));
} catch (e) { /* arrancamos de cero */ }

// ------------------------------------------------------------------ escena

const lienzo = document.getElementById("lienzo");
const renderer = new THREE.WebGLRenderer({
  antialias: true, preserveDrawingBuffer: true, alpha: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(lienzo.clientWidth, lienzo.clientHeight);
lienzo.appendChild(renderer.domElement);

const escena = new THREE.Scene();
escena.background = new THREE.Color(0x24364b);

const vista = crearVista({
  renderer,
  lienzo,
  objetivo: new THREE.Vector3(0, 0, 0),
  distancia: 170,
  fov: 32,
});
barraDeVista(lienzo, vista, (que) => {
  if (que === "encuadrar") vista.encuadrar(grupo);
});

escena.add(new THREE.HemisphereLight(0xd8e4ff, 0x2a2622, 1.5));
const luz1 = new THREE.DirectionalLight(0xffffff, 2.3);
luz1.position.set(80, -120, 180);
escena.add(luz1);
const luz2 = new THREE.DirectionalLight(0xbfd4ff, 0.8);
luz2.position.set(-120, 80, 60);
escena.add(luz2);

const piso = new THREE.Mesh(
  new THREE.CircleGeometry(260, 64),
  new THREE.MeshBasicMaterial({ color: 0x2c4058 }),
);
piso.position.z = -0.6;
escena.add(piso);

const matBase = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0 });
const matsTexto = [];      // uno por color de texto
function matTexto(i, hex) {
  const m = matsTexto[i] ||= new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
  m.color.set(hex);
  return m;
}

const grupo = new THREE.Group();
escena.add(grupo);

// ------------------------------------------------------------------ modelo

function limpiar() {
  for (const hijo of grupo.children.slice()) {
    grupo.remove(hijo);
    hijo.geometry.dispose();
  }
}

function reconstruir() {
  verNombre();
  const t0 = performance.now();
  limpiar();
  matBase.color.set(P.colorBase);

  let r;
  try {
    r = construirParche(P);
  } catch (e) {
    console.error(e);
    avisar(["Error al generar: " + e.message]);
    return;
  }

  let tris = 0;
  if (r.base) {
    grupo.add(new THREE.Mesh(r.base, matBase));
    tris += r.base.attributes.position.count / 3;
  }
  r.textos.forEach((t, i) => {
    grupo.add(new THREE.Mesh(t.geo, matTexto(i, t.hex)));
    tris += t.geo.attributes.position.count / 3;
  });

  const ms = Math.round(performance.now() - t0);
  const info = document.getElementById("info");
  if (r.medidas) {
    info.innerHTML =
      `${Math.round(tris).toLocaleString("es-AR")} triángulos · ${ms} ms<br>` +
      `${r.medidas.ancho.toFixed(1)} × ${r.medidas.alto.toFixed(1)} × ` +
      `${r.medidas.espesor.toFixed(1)} mm`;
  } else {
    info.textContent = "Escribí algo en un renglón.";
  }

  const avisos = [];
  if (r.faltaFuente) avisos.push("La tipografía todavía se está bajando.");
  if (r.islas > 1) {
    avisos.push(`La base quedó en ${r.islas} pedazos sueltos. Subí el margen `
      + "para que las letras se unan, o elegí una forma geométrica.");
  }
  for (const ren of P.renglones) {
    const sin = faltan(ren.texto, ren.fuente || P.fuente);
    if (sin.length) {
      avisos.push(`La tipografía no tiene ${sin.join(" ")}: esos caracteres no `
        + "se van a dibujar. Probá con otra.");
    }
  }
  avisar(avisos);
  guardar();
}

function avisar(lista) {
  const cont = document.getElementById("avisos");
  cont.textContent = "";
  for (const a of lista.slice(0, 4)) {
    const d = document.createElement("div");
    d.textContent = a;
    cont.appendChild(d);
  }
}

let tGuardar = 0;
function guardar() {
  clearTimeout(tGuardar);
  tGuardar = setTimeout(() => {
    try { localStorage.setItem(CLAVE, JSON.stringify(P)); } catch (e) {}
  }, 400);
}

let agendado = false;
function pedir() {
  if (agendado) return;
  agendado = true;
  let hecho = false;
  const correr = () => {
    if (hecho) return;
    hecho = true;
    agendado = false;
    reconstruir();
  };
  requestAnimationFrame(correr);
  setTimeout(correr, 150);
}

// ------------------------------------------------------------------ panel

const ESQUEMA = [
  {
    titulo: "Texto",
    campos: [
      { k: "fuente",     n: "Tipografía",  t: "fuente" },
      { k: "tamano",     n: "Alto de letra", t: "range", min: 4, max: 60, step: 0.5, u: "mm" },
      { k: "separacion", n: "Separación entre letras", t: "range", min: -2, max: 10, step: 0.1, u: "mm" },
      { k: "anchoTexto", n: "Ancho del texto", t: "range", min: 50, max: 180, step: 1, u: "%" },
      { k: "interlinea", n: "Interlínea",    t: "range", min: 0.5, max: 3, step: 0.05 },
    ],
  },
  {
    titulo: "Base",
    campos: [
      { k: "forma",      n: "Forma",        t: "select", ops: () => Object.entries(FORMAS) },
      { k: "margen",     n: "Margen",       t: "range", min: 0.5, max: 25, step: 0.5, u: "mm" },
      { k: "cierre",     n: "Cerrar aberturas", t: "range", min: 0, max: 12, step: 0.25, u: "mm" },
      { k: "suavizado",  n: "Suavizar el borde", t: "range", min: 0, max: 1.5, step: 0.05, u: "mm" },
      { k: "rellenarBase", n: "Rellenar los ojos de las letras", t: "check" },
      { k: "altoBase",   n: "Alto de base", t: "range", min: 0.8, max: 10, step: 0.2, u: "mm" },
      { k: "altoTexto",  n: "Alto de letra en relieve", t: "range", min: 0.4, max: 8, step: 0.2, u: "mm" },
      { k: "biselTexto", n: "Bisel",        t: "range", min: 0, max: 1.5, step: 0.1, u: "mm" },
    ],
  },
];

function el(tag, clase, texto) {
  const n = document.createElement(tag);
  if (clase) n.className = clase;
  if (texto !== undefined) n.textContent = texto;
  return n;
}

const refs = [];

// Un <select> de tipografías, agrupado. `heredar` agrega la opción de usar la
// general del parche.
function selectDeFuente(valor, heredar, alElegir) {
  const sel = document.createElement("select");
  const rellenar = () => {
    sel.textContent = "";
    if (heredar) {
      const o = document.createElement("option");
      o.value = "";
      o.textContent = "La general";
      sel.appendChild(o);
    }
    for (const [grupo, items] of porGrupos()) {
      const g = document.createElement("optgroup");
      g.label = grupo;
      for (const [k, nombre] of items) {
        const o = document.createElement("option");
        o.value = k;
        o.textContent = nombre;
        g.appendChild(o);
      }
      sel.appendChild(g);
    }
    sel.value = valor() || "";
  };
  rellenar();
  sel.addEventListener("change", () => {
    const k = sel.value;
    alElegir(k);
    // las .ttf se bajan la primera vez que las elegís
    if (k && !listo(k)) cargar(k).then(() => pedir());
    pedir();
  });
  return { sel, rellenar };
}

function campo(c) {
  if (c.t === "fuente") {
    const lab = el("label", "campo");
    lab.appendChild(el("span", null, c.n));
    const f = selectDeFuente(() => P[c.k], false, (k) => { P[c.k] = k; });
    lab.appendChild(f.sel);
    refs.push(f.rellenar);
    return lab;
  }
  if (c.t === "check") {
    const lab = el("label", "campo-check");
    const inp = document.createElement("input");
    inp.type = "checkbox";
    inp.checked = P[c.k] !== false;
    inp.addEventListener("change", () => { P[c.k] = inp.checked; pedir(); });
    lab.append(inp, document.createTextNode(c.n));
    refs.push(() => { inp.checked = P[c.k] !== false; });
    return lab;
  }

  const lab = el("label", "campo");
  const cab = el("span");
  cab.appendChild(el("span", null, c.n));

  if (c.t === "select") {
    lab.appendChild(cab);
    const sel = document.createElement("select");
    for (const [v, t] of c.ops()) {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = t;
      sel.appendChild(o);
    }
    sel.value = P[c.k];
    sel.addEventListener("change", () => { P[c.k] = sel.value; pedir(); });
    lab.appendChild(sel);
    refs.push(() => { sel.value = P[c.k]; });
    return lab;
  }

  const nodo = el("div", "campo");
  const inp = document.createElement("input");
  inp.type = "range";
  inp.min = c.min; inp.max = c.max; inp.step = c.step;
  inp.setAttribute("aria-label", c.n);
  const valor = valorEscrito({ ...c, nombre: c.n, leer: () => P[c.k], poner: (v) => { P[c.k] = v; inp.value = v; pedir(); } });
  cab.appendChild(valor.nodo);
  inp.value = P[c.k];
  inp.addEventListener("input", () => {
    P[c.k] = parseFloat(inp.value);
    valor.ver();
    pedir();
  });
  nodo.append(cab, inp);
  refs.push(() => { inp.value = P[c.k]; valor.ver(); });
  return nodo;
}

const cont = document.getElementById("controles");
for (const grupoEsq of ESQUEMA) {
  const sec = el("details", "grupo");
  sec.open = true;
  sec.appendChild(el("summary", null, grupoEsq.titulo));
  for (const c of grupoEsq.campos) sec.appendChild(campo(c));
  cont.appendChild(sec);
}

// --------------------------------------------------- renglones

const contRen = document.getElementById("renglones");

function num(etiqueta, valor, min, max, step, fn) {
  const lab = el("label");
  lab.appendChild(el("span", null, etiqueta));
  const inp = document.createElement("input");
  inp.type = "number";
  inp.min = min; inp.max = max; inp.step = step;
  inp.value = valor;
  inp.addEventListener("input", () => {
    const v = parseFloat(inp.value);
    if (!isNaN(v)) fn(v);
  });
  lab.appendChild(inp);
  return lab;
}

function boton(txt, titulo, fn) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = txt;
  b.title = titulo;
  b.addEventListener("click", fn);
  return b;
}

// Sin color propio muestra el general y lo sigue si cambia.
let seguirColor = [];
function colorDeRenglon(r) {
  const lab = el("label");
  const cab = el("span", null, "Color ");
  const inp = document.createElement("input");
  inp.type = "color";
  const volver = boton("usar el general", "Volver al color general del texto", (e) => {
    e.preventDefault();
    r.color = "";
    ver();
    pedir();
  });
  volver.className = "enlace";
  const ver = () => { inp.value = r.color || P.colorTexto; volver.hidden = !r.color; };
  inp.addEventListener("input", () => { r.color = inp.value; ver(); pedir(); });
  cab.appendChild(volver);
  lab.append(cab, inp);
  seguirColor.push(ver);
  ver();
  return lab;
}

function pintarRenglones() {
  contRen.textContent = "";
  seguirColor = [];
  P.renglones.forEach((r, i) => {
    const caja = el("div", "banda");

    const top = el("div", "banda-top");
    top.style.gridTemplateColumns = "1fr auto";
    const txt = document.createElement("input");
    txt.type = "text";
    txt.value = r.texto;
    txt.placeholder = "Renglón " + (i + 1);
    txt.addEventListener("input", () => { r.texto = txt.value; pedir(); });
    top.appendChild(txt);

    const acc = el("div", "banda-acciones");
    acc.append(
      boton("↑", "Subirlo", () => mover(i, -1)),
      boton("↓", "Bajarlo", () => mover(i, +1)),
      boton("✕", "Borrarlo", () => {
        if (P.renglones.length <= 1) return;
        P.renglones.splice(i, 1);
        pintarRenglones();
        pedir();
      }),
    );
    top.appendChild(acc);
    caja.appendChild(top);

    const g1 = el("div", "banda-bajo");
    const labF = el("label");
    labF.appendChild(el("span", null, "Tipografía"));
    labF.appendChild(selectDeFuente(
      () => r.fuente || "",
      true,
      (k) => { r.fuente = k; },
    ).sel);
    g1.appendChild(labF);
    g1.appendChild(num("Tamaño (%)", r.tamano, 10, 300, 5,
      (v) => { r.tamano = v; pedir(); }));
    caja.appendChild(g1);

    const g2 = el("div", "banda-bajo");
    g2.appendChild(num("Correr ← → (mm)", r.dx, -200, 200, 0.5,
      (v) => { r.dx = v; pedir(); }));
    g2.appendChild(num("Correr ↓ ↑ (mm)", r.dy, -200, 200, 0.5,
      (v) => { r.dy = v; pedir(); }));
    caja.appendChild(g2);

    const g3 = el("div", "banda-bajo");
    g3.appendChild(num("Separación extra (mm)", r.sep || 0, -3, 15, 0.1,
      (v) => { r.sep = v; pedir(); }));
    g3.appendChild(colorDeRenglon(r));
    caja.appendChild(g3);

    contRen.appendChild(caja);
  });
}

function mover(i, d) {
  const j = i + d;
  if (j < 0 || j >= P.renglones.length) return;
  const t = P.renglones[i];
  P.renglones[i] = P.renglones[j];
  P.renglones[j] = t;
  pintarRenglones();
  pedir();
}

document.getElementById("btn-renglon").addEventListener("click", () => {
  P.renglones.push(renglonNuevo(""));
  pintarRenglones();
  pedir();
});

// --------------------------------------------------- colores

const inpBase = document.getElementById("color-base");
const inpTexto = document.getElementById("color-texto");
inpBase.value = P.colorBase;
inpTexto.value = P.colorTexto;
inpBase.addEventListener("input", () => {
  P.colorBase = inpBase.value;
  matBase.color.set(P.colorBase);
  guardar();
});
inpTexto.addEventListener("input", () => {
  P.colorTexto = inpTexto.value;
  seguirColor.forEach((f) => f());
  pedir();
});

// ------------------------------------------------------------------ export

function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function stlDe(geos) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial();
  for (const geo of geos) g.add(new THREE.Mesh(geo, m));
  g.updateMatrixWorld(true);
  const dv = new STLExporter().parse(g, { binary: true });
  return new Uint8Array(dv.buffer.slice(dv.byteOffset, dv.byteOffset + dv.byteLength));
}

function nombreSugerido() {
  const t = (P.renglones.map((r) => r.texto).join("-") || "parche")
    .toLowerCase().replace(/[^a-z0-9áéíóúñ-]+/gi, "-").replace(/-+/g, "-");
  return t.slice(0, 40).replace(/^-|-$/g, "") || "parche";
}
const nombreArchivo = () => nombreLimpio(P.archivo) || nombreSugerido();
const verNombre = campoNombre(document.querySelector("#panel footer"), {
  leer: () => P.archivo, sugerido: nombreSugerido,
  escribir: (v) => { P.archivo = v; guardar(); },
});

document.getElementById("btn-stl").addEventListener("click", () => {
  const r = construirParche(P);
  if (!r.base) return;
  descargar(new Blob([stlDe([r.base, ...r.textos.map((t) => t.geo)])], { type: "model/stl" }),
    nombreArchivo() + ".stl");
});

document.getElementById("btn-probar").addEventListener("click", () => {
  clearTimeout(tGuardar);
  try { localStorage.setItem(CLAVE, JSON.stringify(P)); } catch (e) {}
  location.href = "chopps.html?parche";
});

const sel3mf = document.getElementById("impresora");
selectorImpresora(sel3mf);
document.getElementById("btn-3mf").addEventListener("click", async (ev) => {
  const r = construirParche(P);
  if (!r.base) return;
  const btn = ev.currentTarget;
  btn.disabled = true;
  try {
    renderer.render(escena, vista.camara());   // sin el cubito
    const s = await armar3mf({
      titulo: nombreArchivo(), impresora: sel3mf.value, miniatura: await miniatura(renderer.domElement),
      piezas: [{ nombre: "Base", hex: P.colorBase, geo: r.base }, ...r.textos],
    });
    descargar(s.blob, nombreArchivo() + ".3mf");
    if (!s.entra) window.alert(`El parche no entra en la cama de la ${s.impresora}.`);
  } catch (e) {
    console.error(e);
    window.alert("No se pudo armar el 3MF: " + e.message);
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("btn-zip").addEventListener("click", () => {
  const r = construirParche(P);
  if (!r.base) return;
  const limpio = (t) => t.toLowerCase().replace(/[^a-z0-9áéíóúñ]+/gi, "-").replace(/^-|-$/g, "").slice(0, 40);
  const partes = r.textos.map((t, i) => ({
    ...t, archivo: r.textos.length > 1 ? `texto-${i + 1}-${limpio(t.nombre.slice(6))}.stl` : "texto.stl",
  }));
  const texto = [
    "PARCHE - PIEZAS POR COLOR",
    "",
    "base.stl  ->  " + P.colorBase,
    ...partes.map((t) => `${t.archivo} ->  ${t.hex}`),
    "",
    "Importá todos juntos y decile al slicer que son un solo objeto con",
    "varias partes: ya vienen en posición. Despues un filamento a cada una.",
    "",
    r.medidas ? `Mide ${r.medidas.ancho.toFixed(1)} x ${r.medidas.alto.toFixed(1)} x ${r.medidas.espesor.toFixed(1)} mm.` : "",
  ].join("\n");
  const zip = armarZip([
    { nombre: "base.stl", datos: stlDe([r.base]) },
    ...partes.map((t) => ({ nombre: t.archivo, datos: stlDe([t.geo]) })),
    { nombre: "leeme.txt", datos: new TextEncoder().encode(texto) },
  ]);
  descargar(zip, nombreArchivo() + "-por-color.zip");
});

document.getElementById("btn-png").addEventListener("click", async () => {
  renderer.render(escena, vista.camara());   // sin el cubito
  const url = renderer.domElement.toDataURL("image/png");
  descargar(await (await fetch(url)).blob(), nombreArchivo() + ".png");
});

document.getElementById("btn-reset").addEventListener("click", () => {
  if (!window.confirm("¿Volver a los valores por defecto?")) return;
  try { localStorage.removeItem(CLAVE); } catch (e) {}
  P = porDefecto();
  inpBase.value = P.colorBase;
  inpTexto.value = P.colorTexto;
  pintarRenglones();
  refs.forEach((f) => f());
  pedir();
});

// ------------------------------------------------------------------ arranque

function fuentesEnUso() {
  const s = new Set([P.fuente || POR_DEFECTO]);
  for (const r of P.renglones) if (r.fuente) s.add(r.fuente);
  return [...s];
}

function refrescarFuentes() {
  refs.forEach((f) => f());
  pintarRenglones();
}

document.getElementById("btn-fuente").addEventListener("click", () =>
  document.getElementById("archivo-fuente").click());

document.getElementById("archivo-fuente").addEventListener("change", async (ev) => {
  const f = ev.target.files && ev.target.files[0];
  ev.target.value = "";
  if (!f) return;
  try {
    const clave = await subirFuente(f);
    P.fuente = clave;
    refrescarFuentes();
    pedir();
  } catch (e) {
    window.alert("No pude leer esa tipografía: " + e.message);
  }
});

pintarRenglones();
reconstruir();
document.getElementById("cargando").classList.add("oculto");
window.__arrancado = true;

// las tuyas primero, después las que use el diseño
recuperarPropias().then(() => {
  refrescarFuentes();
  precargar(fuentesEnUso(), () => pedir());
  // las propias ya quedaron cargadas, así que precargar() no avisa por ellas:
  // sin este pedido el parche se queda vacío al recargar
  pedir();
});

window.addEventListener("resize", () => vista.ajustar());
vista.ajustar();

window.__parche = {
  P, grupo, escena, vista, renderer, reconstruir, construirParche,
  camara: vista.camara(),
};

function bucle() {
  requestAnimationFrame(bucle);
  vista.dibujar(escena);
}
bucle();
