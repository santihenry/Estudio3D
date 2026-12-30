import * as THREE from "three";
import { STLExporter } from "three/addons/exporters/STLExporter.js";
import { crearVista, barraDeVista } from "./vista.js";

import { porDefecto, normalizar, esArranqueViejo, alturaTotal, diametrosBanda, tramoBanda, radioVaso, NOMBRE_ROL, ROLES, PALETAS } from "./params.js";
import {
  construirCuerpo, construirAsa, construirNegativo, texturaBandas, apoyoCalca, radioEnZ, texturaBanda, texturasAsa,
  volumen, construirPorBanda,
} from "./geometria.js";
import { hayCalado, pedazosSueltos, planCalado, planParaPreset } from "./calado.js";
import { armarZip } from "./zip.js";
import { campoNombre, nombreLimpio } from "../nombre.js";
import { asaCuelga } from "./asas.js";
import { armar3mf, miniatura, selectorImpresora } from "../imagen/tresmf.js";
import {
  construirCalca, limpiarCache, registrarIds, faltanGlifos, precargar, cargar, listo,
  conSiluetas,
  POR_DEFECTO,
} from "./calcas.js";
import { valorEscrito } from "../valor.js";
import { crearUI } from "./ui.js";
import { acostar, crearTiras, pielTiras, planTiras, tirasAparte } from "./tiras.js";
import { cajasDeCalcas } from "./calcas.js";
import { crearPrueba } from "./prueba-parche.js";
import { crearMedidas, cm } from "./medidas.js";
import { tramosDeColor, pdfInstructivo } from "./instructivo.js";

clearTimeout(window.__boot);

const P = porDefecto();
let ui = null;

// ------------------------------------------------------------------ escena

const lienzo = document.getElementById("lienzo");

// preserveDrawingBuffer para la captura PNG; alpha para poder sacarla con
// fondo transparente
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true,
  alpha: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(lienzo.clientWidth, lienzo.clientHeight);
renderer.shadowMap.enabled = false;
lienzo.appendChild(renderer.domElement);

const escena = new THREE.Scene();
escena.background = new THREE.Color(0x24364b);

const vista = crearVista({
  renderer,
  lienzo,
  objetivo: new THREE.Vector3(0, 0, 92),
  distancia: 470,
  fov: 38,
});
const controles = vista.controles;
barraDeVista(lienzo, vista, (que) => {
  if (que === "encuadrar") vista.encuadrar(grupo);
});

escena.add(new THREE.HemisphereLight(0xd8e4ff, 0x2a2622, 1.5));

const luz1 = new THREE.DirectionalLight(0xffffff, 2.2);
luz1.position.set(240, -300, 400);
escena.add(luz1);

const luz2 = new THREE.DirectionalLight(0xbfd4ff, 0.9);
luz2.position.set(-320, 180, 120);
escena.add(luz2);

const luz3 = new THREE.DirectionalLight(0xffffff, 0.5);
luz3.position.set(0, 400, -260);
escena.add(luz3);

const piso = new THREE.Mesh(
  new THREE.CircleGeometry(400, 64),
  new THREE.MeshBasicMaterial({ color: 0x2c4058 }),
);
piso.position.z = -0.4;
escena.add(piso);

const medidas = crearMedidas(escena);

// botones para sacar las medidas o la lata de la vista; se recuerdan
function botonVista(clave, texto, titulo, ver, deEntrada = true) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = texto;
  b.title = titulo;
  let si = deEntrada;
  try { si = (localStorage.getItem(clave) || (deEntrada ? "si" : "no")) === "si"; } catch (e) {}
  const pintar = () => { b.setAttribute("aria-pressed", si); ver(si); };
  b.addEventListener("click", () => {
    si = !si;
    try { localStorage.setItem(clave, si ? "si" : "no"); } catch (e) {}
    pintar();
  });
  pintar();
  lienzo.querySelector(".barra-vista").appendChild(b);
}
botonVista("chopp.verMedidas", "Medidas", "Regla, diámetro y cama cuadriculada", medidas.verCotas);
botonVista("chopp.verLata", "Lata", "Una lata de 354 ml para comparar el tamaño", medidas.verLata,
  lienzo.clientWidth > 600);   // en el celular no entra al lado del vaso

// ------------------------------------------------------------------ modelo

let textura = texturaBandas(P);
const material = new THREE.MeshStandardMaterial({
  map: textura,
  roughness: 0.68,
  metalness: 0.0,
});

// un material plano por rol, para las calcas
const matsRol = {};
for (const r of ROLES) {
  matsRol[r] = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 });
}

// materiales para los colores que vienen dentro del SVG
const matsColor = new Map();
function materialColor(hex) {
  let m = matsColor.get(hex);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 });
    m.color.set(hex);
    matsColor.set(hex, m);
    vestirCorte(m);
  }
  return m;
}

// --------------------------------------------------- vista en corte

const planoCorte = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let enCorte = false;

function vestirCorte(m) {
  m.clippingPlanes = enCorte ? [planoCorte] : [];
  // de un solo lado no se vería el interior de la pared cortada
  m.side = enCorte ? THREE.DoubleSide : THREE.FrontSide;
  m.needsUpdate = true;
}

function aplicarCorte() {
  renderer.localClippingEnabled = enCorte;
  vestirCorte(material);
  vestirCorte(matAcero);
  for (const m of Object.values(matsRol)) vestirCorte(m);
  for (const m of matsColor.values()) vestirCorte(m);
  prueba.materiales.forEach(vestirCorte);
  // en corte el alambre del negativo tapa todo; mejor una superficie
  matNegativo.wireframe = !enCorte;
  matNegativo.opacity = enCorte ? 0.4 : 0.22;
  matNegativo.clippingPlanes = enCorte ? [planoCorte] : [];
  matNegativo.needsUpdate = true;
}

const grupo = new THREE.Group();
escena.add(grupo);

const matNegativo = new THREE.MeshBasicMaterial({
  color: 0x5fb3e4, wireframe: true, transparent: true, opacity: 0.22,
});
// el vaso de adentro, que se ve a través del calado
const matAcero = new THREE.MeshStandardMaterial({
  color: 0xb9bec6, roughness: 0.35, metalness: 0.55,
});
let mallaNegativo = null;
let mostrarNegativo = false;

let zObjetivo = 92;

let mallaCuerpo = null;
let mallasCalcas = [];
let trisBase = 0;
const prueba = crearPrueba({ escena, P, cuerpo: () => mallaCuerpo });

function limpiar() {
  for (const hijo of grupo.children.slice()) {
    grupo.remove(hijo);
    hijo.geometry.dispose();
  }
  mallaNegativo = null;
  mallaCuerpo = null;
  mallasCalcas = [];
}

// Las tipografías llegan del CDN después del primer dibujo. Sólo se bajan las
// que el diseño usa: el catálogo entero son más de setenta.
//
// Se piden en cada reconstrucción y no sólo al arrancar, porque un preset, un
// diseño guardado o un deshacer pueden traer una que todavía no está. Cada una
// se intenta una sola vez: si falla, no hay que insistir en cada redibujado.
const fuentesPedidas = new Set();

function fuentesDe(cfg) {
  const s = new Set();
  for (const c of cfg.calcas || []) {
    if (c.tipo === "texto" && c.fuente) s.add(c.fuente);
  }
  return [...s];
}

function pedirFuentes() {
  const nuevas = fuentesDe(P).filter((k) => !fuentesPedidas.has(k));
  nuevas.forEach((k) => fuentesPedidas.add(k));
  precargar(nuevas, () => pedir("geo"));
}

// Las calcas se rehacen solas, sin tocar el cuerpo: es lo que permite
// arrastrarlas por el vaso sin que se trabe.
function reconstruirCalcas() {
  for (const m of mallasCalcas) {
    grupo.remove(m);
    m.geometry.dispose();
  }
  mallasCalcas = [];

  let tris = 0;
  for (const c of P.calcas) {
    for (const parte of construirCalca(c, ...apoyoCalca(P, c))) {
      const mat = c.svgColores && parte.color
        ? materialColor(parte.color)
        : (matsRol[c.rol] || matsRol.principal);
      const malla = new THREE.Mesh(parte.geo, mat);
      malla.userData.calca = c;
      grupo.add(malla);
      mallasCalcas.push(malla);
      tris += parte.geo.attributes.position.count / 3;
    }
  }
  return tris;
}

// ------------------------------------------------- bandas verticales

// el motor de sólidos pesa medio mega: se baja recién cuando se usan
let tiras = null, bajandoTiras = null, falloTiras = "";
function cargarTiras() {
  bajandoTiras ||= import("../../lib/manifold/manifold.js").then(async ({ default: Modulo }) => {
    const wasm = await Modulo();
    wasm.setup();
    tiras = crearTiras(wasm);
    falloTiras = "";
  }).catch((e) => { bajandoTiras = null; throw e; });
  return bajandoTiras;
}

/** De malla suelta a geometría, con el color por altura que usa el cuerpo. */
function aGeometria({ vert, tri, normal }) {
  const g = new THREE.BufferGeometry(), n = vert.length / 3, uv = new Float32Array(2 * n);
  const z0 = P.chaflanBase, span = Math.max(0.001, alturaTotal(P) - P.chaflanTope - z0);
  for (let i = 0; i < n; i++) uv[2 * i + 1] = Math.min(1, Math.max(0, (vert[3 * i + 2] - z0) / span));
  g.setAttribute("position", new THREE.BufferAttribute(vert, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(tri, 1));
  if (normal) g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  return g;
}

/** El mismo cuerpo, o un tramo, con los huecos abiertos. */
function calarTiras(geo, plan) {
  const r = tiras.calar(deGeometria(geo), P, plan);
  geo.dispose();
  return aGeometria(r);
}
const deGeometria = (geo) => ({ vert: geo.attributes.position.array, tri: Uint32Array.from(geo.index.array) });

/** Las mallas de las tiras, cada una en su lugar. */
function mallasTiras(plan, muestras) {
  if (!plan.siguen) return tiras.tiras(P, plan);
  const piel = construirCuerpo(pielTiras(P), muestras);
  try { return tiras.tiras(P, plan, deGeometria(piel)); } finally { piel.dispose(); }
}

/** Las mismas, acostadas para imprimir. */
function tirasAcostadas(plan, muestras) {
  return mallasTiras(plan, muestras).map((m, i) => acostar(m, plan.piezas[i]));
}

/** Las tiras puestas en el vaso, una geometría por cada una. */
const tirasPuestas = (plan, muestras) => mallasTiras(plan, muestras).map(aGeometria);

/** El plan, sólo si hay algo para calar y el motor ya está. */
async function planListo() {
  const plan = planTiras(P);
  if (!plan || !plan.piezas.length) return null;
  await cargarTiras();
  return plan;
}

function reconstruir() {
  const t0 = performance.now();
  limpiar();
  pedirFuentes();

  let tris = 0;
  let hayAsa = true;
  try {
    let gc = construirCuerpo(P);
    const plan = planTiras(P);
    falloTiras = "";
    if (plan && plan.piezas.length) {
      if (tiras) {
        try {
          gc = calarTiras(gc, plan);
          for (const g of tirasPuestas(plan)) {
            grupo.add(new THREE.Mesh(g, matsRol[P.verticales.rol]));
            tris += g.index.count / 3;
          }
        } catch (e) { console.error(e); falloTiras = e.message; }
      } else {
        cargarTiras().then(() => pedir("geo"), (e) => { falloTiras = e.message; mostrarAvisos(revisar(P, true)); });
      }
    }
    mallaCuerpo = new THREE.Mesh(gc, material);
    grupo.add(mallaCuerpo);
    tris += gc.index.count / 3;

    if (P.asa) {
      const ga = construirAsa(P);
      if (ga) {
        grupo.add(new THREE.Mesh(ga, material));
        tris += ga.index.count / 3;
      } else {
        hayAsa = false;
      }
    }

    trisBase = tris;
    tris += reconstruirCalcas();
  } catch (e) {
    console.error(e);
    document.getElementById("info").textContent = "Error al generar: " + e.message;
    return;
  }

  if (mostrarNegativo) {
    mallaNegativo = new THREE.Mesh(construirNegativo(P), matNegativo);
    grupo.add(mallaNegativo);
  }

  // Por los agujeros se tiene que ver el vaso de acero. Es sólo para mirar: no
  // se exporta ni cuenta para el volumen.
  if (hayCalado(P) && P.calado.modo === "calado") {
    const largo = Math.min(P.vasoProf, alturaTotal(P)) - 1;
    const boca = alturaTotal(P) - 1;
    const g = new THREE.CylinderGeometry(radioVaso(P, boca), radioVaso(P, boca - largo), largo, 128, 1, true);
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, alturaTotal(P) - 1 - largo / 2);
    const acero = new THREE.Mesh(g, matAcero);
    acero.userData.soloVista = true;
    grupo.add(acero);
  }

  // las bandas definen color y geometría a la vez, así que el mapa de
  // colores se redibuja en cada reconstrucción
  actualizarColor();

  prueba.ubicar();

  // recentrar sin saltos bruscos de cámara
  const altura = alturaTotal(P);
  const nuevoZ = altura / 2;
  const d = nuevoZ - zObjetivo;
  if (Math.abs(d) > 0.01) {
    controles.target.z += d;
    vista.camara().position.z += d;
    zObjetivo = nuevoZ;
  }

  const caja = new THREE.Box3().setFromObject(grupo);
  const tam = caja.getSize(new THREE.Vector3());
  const ms = Math.round(performance.now() - t0);

  const conAsa = P.asa && hayAsa;
  mallaCuerpo.geometry.computeBoundingBox();
  const cb = mallaCuerpo.geometry.boundingBox;
  const arriba = P.bandas[P.bandas.length - 1];
  medidas.actualizar({
    altura,
    radio: Math.max(-cb.min.x, cb.max.y, -cb.min.y),
    radioTapa: Math.min(tam.y / 2, P.radioSup + arriba.relieve + (arriba.canas ? P.canasProf : 0)),
    asaX: conAsa ? caja.max.x : 0,
  });

  document.getElementById("info").innerHTML =
    `<b>${cm(altura)} cm de alto × ${cm(tam.x)} cm de ancho${conAsa ? " con el asa" : ""}</b><br>` +
    `<span id="volumen">calculando…</span><br>` +
    `<span id="conteo">${Math.round(tris).toLocaleString("es-AR")}</span> triángulos · ${ms} ms`;

  mostrarAvisos(revisar(P, hayAsa));
  pedirVolumen();
}

// --------------------------------------------------- capacidad y material

// El volumen es caro de calcular sobre 150.000 triángulos, así que no se hace
// en cada cuadro: se deja para cuando el usuario suelta el slider.
let ultimoVolumen = 0;   // mm³ de material macizo, sin descontar la cavidad
let tVol = 0;

function pedirVolumen() {
  clearTimeout(tVol);
  tVol = setTimeout(() => {
    let v = 0;
    for (const hijo of grupo.children) {
      if (hijo !== mallaNegativo && !hijo.userData.soloVista) v += volumen(hijo.geometry);
    }
    ultimoVolumen = v;
    const destino = document.getElementById("volumen");
    if (destino) {
      const capacidad = volumenCono(P.vasoDiam / 2, P.vasoDiamInf / 2, P.vasoProf) / 1000;
      destino.textContent =
        `capacidad ~${Math.round(capacidad)} ml · ` +
        `volumen macizo ~${(macizoCm3() ).toFixed(0)} cm³`;
    }
  }, 350);
}

const volumenCono = (a, b, alto) => (Math.PI * alto * (a * a + a * b + b * b)) / 3;

// Volumen de la funda en cm³, ya descontado el hueco del vaso.
function macizoCm3() {
  const altura = alturaTotal(P);
  const prof = Math.min(P.vasoProf, altura);
  const hueco = volumenCono(radioVaso(P, altura), radioVaso(P, altura - prof), prof);
  return Math.max(0, ultimoVolumen - hueco) / 1000;
}

// --------------------------------------------------- avisos

function revisar(P, hayAsa) {
  const avisos = [];
  const altura = alturaTotal(P);
  // la pared en su parte más fina, y a qué altura
  let pared = Infinity, zFina = 0;
  for (let z = Math.max(0, altura - P.vasoProf); z <= altura; z += 0.5) {
    const e = radioEnZ(P, z) - radioVaso(P, z);
    if (e < pared - 0.01) { pared = e; zFina = z; }
  }
  if (pared < 0) {
    avisos.push(`La cavidad se sale del chopp por ${(-pared).toFixed(1)} mm, a ${cm(zFina)} cm de la base. `
      + `Achicá el diámetro de ${zFina < altura - P.vasoProf / 2 ? "abajo" : "arriba"} de la cavidad o agrandá el cuerpo.`);
  } else if (pared < 2) {
    avisos.push(`La pared queda en ${pared.toFixed(1)} mm a ${cm(zFina)} cm de la base. Agrandá el `
      + "cuerpo o achicá la cavidad.");
  }
  if (P.vasoDiamInf > P.vasoDiam) {
    avisos.push("La cavidad es más ancha abajo que arriba: un vaso no va a poder entrar.");
  }
  P.bandas.forEach((b, i) => {
    if (!b.vuelo) return;
    const d = diametrosBanda(P, i), t = tramoBanda(P, i);
    if ((d.arriba - d.abajo) / 2 > (t.z1 - t.z0) * 1.05) {
      avisos.push(`La banda ${i + 1} desde abajo (${NOMBRE_ROL[b.rol]}) se abre hacia arriba más de 45°: `
        + "va a necesitar soportes. Hacela más alta o acercá los diámetros.");
    }
  });
  if (P.vasoProf > altura - 3) {
    avisos.push("La cavidad llega hasta el piso: no queda base abajo.");
  }
  if (P.asa && !hayAsa) {
    avisos.push("El asa no se genera: los brazos están demasiado juntos.");
  }
  for (const c of P.calcas) {
    const medio = c.tipo === "texto" ? c.tamano * 0.8 : c.tamano * 0.7;
    const nombre = c.tipo === "texto" ? `"${c.texto}"` : (c.nombre || "el escudo");
    if (c.z + medio > altura || c.z - medio < 0) {
      avisos.push(`La calca ${nombre} se sale del vaso.`);
    }
    if (c.tipo === "texto" && c.texto && !listo(c.fuente)) {
      avisos.push(`La calca ${nombre} no se ve todavía: falta bajar su `
        + "tipografía. Si no aparece, revisá internet o elegí otra.");
    }
    if (c.tipo === "texto") {
      const faltan = faltanGlifos(c.texto, c.fuente);
      if (faltan.length) {
        avisos.push(`La fuente no tiene ${faltan.join(" ")} — en el vaso van a `
          + "salir como signos de pregunta. Probá con Gentilis negrita.");
      }
    }
    if (c.relieve < P.boquilla) {
      avisos.push(`La calca ${nombre} tiene ${c.relieve} mm de relieve: con `
        + `boquilla de ${P.boquilla} mm casi no se va a notar.`);
    }
  }

  if (P.calado.motivo === "imagen" && !P.calado.imagen) {
    avisos.push("Falta subir la imagen del calado.");
  } else if (P.calado.motivo === "escudos" && !P.calado.escudos.length) {
    avisos.push("Subí tus escudos en Calado y escudos del zócalo.");
  } else if (P.calado.motivo !== "ninguno" && !hayCalado(P)) {
    avisos.push("Ninguna banda tiene el tilde Calado: no se cala nada.");
  }
  const plan = planCalado(P, P.muestras);
  if (plan) {
    if (!plan.total) {
      avisos.push("El motivo del calado no entra en la banda. Achicalo o marcá "
        + "una banda más alta.");
    }
    if (P.calado.motivo === "escudos" && plan.total) {
      const n = P.calado.escudos.length;
      const entran = Math.max(...Object.values(plan.bandas).map((b) => b.centros.length));
      if (entran < n) {
        avisos.push(`Entran ${entran} de tus ${n} escudos. Achicá el ancho o la separación.`);
      }
    }
    const sueltos = pedazosSueltos(P, plan);
    if (sueltos) {
      avisos.push(`El calado deja ${sueltos} pedazos sueltos, como el centro de `
        + "una O: se caen al imprimir. Usá un dibujo con puentes (tipo esténcil) o "
        + "pasá a Grabado.");
    }
    if (P.calado.modo === "grabado" && pared - P.calado.prof < 0.8) {
      avisos.push(`El grabado deja ${Math.max(0, pared - P.calado.prof).toFixed(1)} mm `
        + "de pared: se puede agujerear.");
    }
    if (P.calado.modo === "calado" && P.calado.motivo !== "imagen" && P.calado.separacion < 2) {
      avisos.push(`Entre agujeros quedan ${P.calado.separacion} mm: la pared puede `
        + "salir frágil. Conviene 2 mm o más.");
    }
  }

  const vert = planTiras(P);
  if (vert) {
    const v = P.verticales;
    if (falloTiras) avisos.push("No se pudieron hacer las bandas verticales: " + falloTiras);
    if (vert.corta) avisos.push("Las bandas verticales no entran: separá más Desde y Hasta.");
    else {
      if (vert.pared < 1.2) {
        avisos.push(`El calado de las bandas verticales deja ${Math.max(0, vert.pared).toFixed(1)} mm de pared: `
          + "bajá la profundidad o el ancho, o agrandá el cuerpo.");
      }
      if (vert.aire < 0) avisos.push(`Las bandas verticales se pisan ${(-vert.aire).toFixed(1)} mm: bajá la cantidad o el ancho.`);
      else if (vert.aire - (v.aparte ? 2 * v.luz : 0) < 0.8) avisos.push("Entre dos bandas verticales queda una pared muy fina: separalas un poco más.");
      if (vert.bajoAsa) avisos.push(`${vert.bajoAsa === 1 ? "Una banda vertical cae" : `${vert.bajoAsa} bandas verticales caen`} bajo el asa y no se ${vert.bajoAsa === 1 ? "pone" : "ponen"}. ${v.reparto === "mano" ? "Cambiale la posición" : "Probá con Giro o con Una por una"}.`);
      if (v.aparte && vert.grueso < 1.2) avisos.push(`Las bandas verticales quedan de ${vert.grueso.toFixed(1)} mm de espesor: son muy finas para manipularlas.`);
      if (cajasDeCalcas(P.calcas).some((c) => c.z + c.hz > vert.z0 && c.z - c.hz < vert.arriba
        && vert.piezas.some((q) => Math.abs(Math.atan2(Math.sin(q.rad - c.ang), Math.cos(q.rad - c.ang))) * vert.R < c.hx + q.ancho / 2))) {
        avisos.push("Hay un escudo o texto encima de una banda vertical: movelo, o puede quedar tapado.");
      }
      if (!v.pliegues && P.pliegues.prof > 0 && P.bandas.some((b, i) => { const t = tramoBanda(P, i); return b.pliegues && t.z0 < vert.arriba && t.z1 > vert.z0; })) {
        avisos.push("Las bandas verticales cruzan los pliegues de tela, que las pueden tapar: tildá Con los pliegues de la tela, o hacelas sobresalir más.");
      }
    }
  }

  // lo que no sobrevive a la boquilla
  const usadas = [...P.bandas.map((b) => texturaBanda(P, b)), ...(P.asa ? texturasAsa(P).todas : [])].filter(Boolean);
  // los tejidos meten varias mechas por celda: cada una tiene que poder imprimirse
  const finas = usadas.find((t) => t.pat.partes > 1 && t.celda >= P.boquilla * 3 && t.celda / t.pat.partes < P.boquilla * 3);
  if (finas) {
    avisos.push(`"${finas.pat.nombre}" tiene detalles muy finos con celda de ${finas.celda} mm. `
      + `Para que se note, subila a ${Math.ceil(finas.pat.partes * P.boquilla * 3)} mm o más.`);
  }
  const chicas = [...new Set(usadas.map((t) => t.celda))].filter((c) => c < P.boquilla * 3);
  if (chicas.length) {
    avisos.push(`La celda del patrón (${chicas.join(", ")} mm) es muy chica para una `
      + `boquilla de ${P.boquilla} mm: se va a perder.`);
  }
  const planas = [...new Set(usadas.map((t) => t.prof))].filter((p) => p < P.boquilla * 0.4);
  if (planas.length) avisos.push(`El relieve del patrón (${planas.join(", ")} mm) va a salir casi plano.`);
  if (P.asa && P.asaChapa < P.boquilla * 4) {
    avisos.push(`La chapa del asa (${P.asaChapa} mm) queda muy fina para `
      + `boquilla de ${P.boquilla} mm.`);
  }

  return avisos;
}

function mostrarAvisos(lista) {
  const cont = document.getElementById("avisos");
  cont.textContent = "";
  const visibles = lista.slice(0, 4);
  for (const a of visibles) {
    const d = document.createElement("div");
    d.textContent = a;
    cont.appendChild(d);
  }
  if (lista.length > visibles.length) {
    const d = document.createElement("div");
    d.textContent = `y ${lista.length - visibles.length} aviso(s) más.`;
    cont.appendChild(d);
  }
}

function actualizarColor() {
  texturaBandas(P, material.map);
  for (const r of ROLES) matsRol[r].color.set(P.colores[r]);
  pintarInstructivo();
}

// Un rebuild por frame como mucho.
//
// Ojo con requestAnimationFrame solo: si la pestaña pasa a segundo plano el
// navegador lo pausa, y si marcás "ya hay uno agendado" con un flag, ese flag
// queda prendido para siempre y la app no vuelve a dibujar nunca más. Por eso
// va también un setTimeout de respaldo: gana el que llegue primero.
let pendGeo = false;
let pendColor = false;
let agendado = false;

function pedir(tipo) {
  anotar();
  if (tipo === "geo") pendGeo = true;
  else if (tipo === "color") pendColor = true;
  if (agendado) return;
  agendado = true;

  let hecho = false;
  const correr = () => {
    if (hecho) return;
    hecho = true;
    agendado = false;
    if (pendGeo) reconstruir();        // reconstruir refresca colores
    else if (pendColor) actualizarColor();
    pendGeo = false;
    pendColor = false;
  };

  requestAnimationFrame(correr);
  setTimeout(correr, 150);
}

// Scheduler liviano para cuando sólo se mueven las calcas: no toca el cuerpo.
let pendCalcas = false;
function pedirCalcas() {
  if (pendCalcas) return;
  pendCalcas = true;
  let hecho = false;
  const correr = () => {
    if (hecho) return;
    hecho = true;
    pendCalcas = false;
    const t = reconstruirCalcas();
    const nodo = document.getElementById("conteo");
    if (nodo) nodo.textContent = Math.round(trisBase + t).toLocaleString("es-AR");
  };
  requestAnimationFrame(correr);
  setTimeout(correr, 100);
}

// --------------------------------------------------- arrastrar las calcas

const rayo = new THREE.Raycaster();
const puntero = new THREE.Vector2();
const lienzoGL = renderer.domElement;
let arrastrando = null;
const agarrables = () => [...mallasCalcas, ...prueba.mallas()];

function aPuntero(ev) {
  const r = lienzoGL.getBoundingClientRect();
  puntero.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
  puntero.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
}

lienzoGL.addEventListener("pointerdown", (ev) => {
  if (ev.button !== 0 || !agarrables().length) return;
  aPuntero(ev);
  rayo.setFromCamera(puntero, vista.camara());
  const toque = rayo.intersectObjects(agarrables(), false)[0];
  if (!toque) return;
  arrastrando = toque.object.userData.calca || prueba;
  controles.enabled = false;
  lienzoGL.style.cursor = "grabbing";
  try { lienzoGL.setPointerCapture(ev.pointerId); } catch (e) {}
});

lienzoGL.addEventListener("pointermove", (ev) => {
  aPuntero(ev);
  rayo.setFromCamera(puntero, vista.camara());

  if (!arrastrando) {
    if (agarrables().length) {
      const sobre = rayo.intersectObjects(agarrables(), false).length > 0;
      lienzoGL.style.cursor = sobre ? "grab" : "";
    }
    return;
  }

  // el destino se lee sobre la pared del vaso, no sobre la calca
  if (!mallaCuerpo) return;
  const toque = rayo.intersectObject(mallaCuerpo, false)[0];
  if (!toque) return;
  const p = toque.point;
  const grados = (Math.atan2(p.y, p.x) * 180) / Math.PI;
  if (arrastrando === prueba) {
    prueba.mover(Math.round((grados + 360) % 360), Math.round(p.z));
    return;
  }
  arrastrando.angulo = Math.round((grados + 360) % 360);
  arrastrando.z = Math.round(p.z);
  pedirCalcas();
});

function soltar(ev) {
  if (!arrastrando) return;
  const eraParche = arrastrando === prueba;
  arrastrando = null;
  controles.enabled = true;
  lienzoGL.style.cursor = "";
  try { lienzoGL.releasePointerCapture(ev.pointerId); } catch (e) {}
  if (eraParche) return;        // no es parte del diseño
  if (ui) ui.redibujarTodo();   // que el panel muestre los números nuevos
  pedir("geo");                 // avisos y volumen al día
}

lienzoGL.addEventListener("pointerup", soltar);
lienzoGL.addEventListener("pointercancel", soltar);

// --------------------------------------------------- historial y autoguardado

const CLAVE = "chopp.config.v1";
const historia = [];
let iHistoria = -1;
let restaurando = false;
let tAnotar = 0;

function anotar() {
  if (restaurando) return;
  clearTimeout(tAnotar);
  tAnotar = setTimeout(() => {
    const s = JSON.stringify(P);
    if (historia[iHistoria] === s) return;
    historia.splice(iHistoria + 1);
    historia.push(s);
    if (historia.length > 40) historia.shift();
    iHistoria = historia.length - 1;
    try { localStorage.setItem(CLAVE, s); } catch (e) {}
    pintarHistoria();
  }, 500);
}

const btnDeshacer = document.getElementById("btn-deshacer");
const btnRehacer = document.getElementById("btn-rehacer");
function pintarHistoria() {
  btnDeshacer.disabled = iHistoria <= 0;
  btnRehacer.disabled = iHistoria >= historia.length - 1;
}
btnDeshacer.addEventListener("click", () => viajar(-1));
btnRehacer.addEventListener("click", () => viajar(1));

function viajar(paso) {
  const i = iHistoria + paso;
  if (i < 0 || i >= historia.length) return;
  iHistoria = i;
  restaurando = true;
  reemplazarParams(JSON.parse(historia[i]));
  if (ui) ui.redibujarTodo();
  reconstruir();
  restaurando = false;
  try { localStorage.setItem(CLAVE, historia[i]); } catch (e) {}
  pintarHistoria();
}

// ------------------------------------------------------------------ export

const verNombre = campoNombre(document.querySelector("#panel footer"), {
  leer: () => P.archivo, sugerido: () => "chopp",
  escribir: (v) => { P.archivo = v; anotar(); },
});
const nombreArchivo = (final) => (nombreLimpio(P.archivo) || "chopp") + final;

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

async function exportarSTL() {
  let plan;
  try { plan = await planListo(); } catch (e) { window.alert("No se pudieron hacer las bandas verticales: " + e.message); return; }
  const aparte = plan && tirasAparte(P);
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial();
  const partes = [construirCuerpo(P, P.muestrasExport)];
  if (plan) partes[0] = calarTiras(partes[0], plan);
  // impresas con el vaso llenan justo su hueco: el slicer las funde
  if (plan && !aparte) partes.push(...tirasPuestas(plan, P.muestrasExport));
  if (P.asa) {
    const ga = construirAsa(P, P.muestrasExport);
    if (ga) partes.push(ga);
  }
  for (const c of P.calcas) {
    // cada calca son varias piezas: una por color y por repetición
    for (const parte of construirCalca(c, ...apoyoCalca(P, c))) partes.push(parte.geo);
  }
  for (const p of partes) g.add(new THREE.Mesh(p, m));
  g.updateMatrixWorld(true);
  const datos = new STLExporter().parse(g, { binary: true });
  if (aparte) {
    descargar(armarZip([
      { nombre: nombreArchivo(".stl"), datos: new Uint8Array(datos.buffer, datos.byteOffset, datos.byteLength) },
      ...stlTiras(plan, ""),
    ]), nombreArchivo("-con-bandas.zip"));
  } else descargar(new Blob([datos], { type: "model/stl" }), nombreArchivo(".stl"));
  partes.forEach((p) => p.dispose());
  const guia = conInstructivo();
  // un rato después: dos descargas pegadas hay navegadores que las cortan
  if (guia) setTimeout(() => descargar(guia, nombreArchivo(PDF_COLOR)), 600);
}

// --------------------------------------------------- instructivo de color

const PDF_COLOR = "-cambio-de-color.pdf";
const CLAVE_GUIA = "chopp.instructivo";
const tildeGuia = document.getElementById("con-instructivo");
try { tildeGuia.checked = localStorage.getItem(CLAVE_GUIA) !== "no"; } catch (e) {}
tildeGuia.addEventListener("change", () => {
  try { localStorage.setItem(CLAVE_GUIA, tildeGuia.checked ? "si" : "no"); } catch (e) {}
});

function pintarInstructivo() {
  const n = tramosDeColor(P).tramos.length - 1;
  tildeGuia.disabled = n < 1;
  document.getElementById("btn-instructivo").disabled = n < 1;
  document.getElementById("nota-instructivo").textContent = n < 1
    ? "Este diseño es de un solo color: no hace falta."
    : `${n} ${n === 1 ? "cambio" : "cambios"} con capa de ${String(P.capa).replace(".", ",")} mm. `
      + "Se cambia en Impresión.";
}

// el vaso solo, sobre blanco, para la tapa del instructivo
function fotoDelVaso() {
  const ancho = 660;
  const alto = 900;
  const lado = renderer.getSize(new THREE.Vector2());
  const pr = renderer.getPixelRatio();
  const fondoPrevio = escena.background;
  const pisoPrevio = piso.visible;
  const conMedidas = medidas.esconder(), conParche = prueba.esconder();
  const mostrar = () => { conMedidas(); conParche(); };
  const caja = new THREE.Box3().setFromObject(grupo);
  const centro = caja.getCenter(new THREE.Vector3());
  const tam = caja.getSize(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(24, ancho / alto, 1, 5000);
  cam.up.set(0, 0, 1);
  const d = (Math.max(tam.z * 1.15, (tam.x * 1.12 * alto) / ancho) / 2) / Math.tan((12 * Math.PI) / 180) + tam.y / 2;
  cam.position.set(centro.x, centro.y - d, centro.z + d * 0.16);
  cam.lookAt(centro);
  let url;
  try {
    escena.background = new THREE.Color(0xffffff);
    piso.visible = false;
    renderer.setPixelRatio(1);
    renderer.setSize(ancho, alto, false);
    renderer.render(escena, cam);
    url = renderer.domElement.toDataURL("image/jpeg", 0.9);
  } finally {
    escena.background = fondoPrevio;
    piso.visible = pisoPrevio;
    mostrar();
    renderer.setPixelRatio(pr);
    renderer.setSize(lado.x, lado.y);
    vista.dibujar(escena);
  }
  return { ancho, alto, datos: Uint8Array.from(atob(url.split(",")[1]), (c) => c.charCodeAt(0)) };
}

const armarInstructivo = () => pdfInstructivo(P, fotoDelVaso());
const comoPdf = (datos) => new Blob([datos], { type: "application/pdf" });

function conInstructivo() {
  return tildeGuia.checked && !tildeGuia.disabled ? comoPdf(armarInstructivo()) : null;
}

document.getElementById("btn-instructivo").addEventListener("click", () => {
  descargar(comoPdf(armarInstructivo()), nombreArchivo(PDF_COLOR));
});

// Un STL por color, empaquetados. Cada tramo de banda sale como sólido
// cerrado: apilados reconstruyen el vaso, y el slicer les asigna un filamento
// a cada uno.
function stlDe(geo) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial()));
  g.updateMatrixWorld(true);
  const dv = new STLExporter().parse(g, { binary: true });
  return new Uint8Array(dv.buffer.slice(dv.byteOffset, dv.byteOffset + dv.byteLength));
}

/** Las bandas verticales acostadas, listas para imprimir. Si son iguales va una, con la cantidad en el nombre. */
function stlTiras(plan, cola) {
  const todas = tirasAcostadas(plan, P.muestrasExport);
  return (plan.iguales ? todas.slice(0, 1) : todas).map((m, i) => {
    const geo = aGeometria(m), datos = stlDe(geo);
    geo.dispose();
    return { nombre: `banda-vertical-${plan.iguales ? `x${todas.length}` : dosDigitos(plan.piezas[i].n)}${cola}.stl`, datos };
  });
}

function dosDigitos(n) {
  return String(n).padStart(2, "0");
}

async function armarPaquete() {
  const plan = await planListo();
  const m = P.muestrasExport;
  const archivos = [];

  const piezas = construirPorBanda(P, m);
  piezas.forEach((p, i) => {
    if (plan) p.geo = calarTiras(p.geo, plan);
    const nombre = `cuerpo-${dosDigitos(i + 1)}-${p.rol}.stl`;
    archivos.push({ nombre, datos: stlDe(p.geo) });
    p.geo.dispose();
  });

  if (plan && tirasAparte(P)) archivos.push(...stlTiras(plan, `-${P.verticales.rol}`));
  else if (plan) {
    tirasPuestas(plan, m).forEach((geo, i) => {
      archivos.push({ nombre: `banda-vertical-${dosDigitos(plan.piezas[i].n)}-${P.verticales.rol}.stl`, datos: stlDe(geo) });
      geo.dispose();
    });
  }

  if (P.asa) {
    const ga = construirAsa(P, m);
    if (ga) {
      archivos.push({ nombre: "asa.stl", datos: stlDe(ga) });
      ga.dispose();
    }
  }

  let n = 0;
  for (const c of P.calcas) {
    for (const parte of construirCalca(c, ...apoyoCalca(P, c))) {
      n += 1;
      const usa = c.svgColores && parte.color;
      const etiqueta = usa ? parte.color.replace("#", "") : c.rol;
      const nombre = `calca-${dosDigitos(n)}-${etiqueta}.stl`;
      archivos.push({ nombre, datos: stlDe(parte.geo) });
      parte.geo.dispose();
    }
  }

  const neg = construirNegativo(P);
  archivos.push({ nombre: "negativo-vaso.stl", datos: stlDe(neg) });
  neg.dispose();

  if (tildeGuia.checked && !tildeGuia.disabled) {
    archivos.push({ nombre: PDF_COLOR, datos: armarInstructivo() });
  }
  return armarZip(archivos);
}

// Proyecto de Bambu Studio: cada tramo con su filamento y el hueco del vaso ya
// puesto como pieza negativa.
const sel3mf = document.getElementById("impresora");
selectorImpresora(sel3mf);

async function exportar3MF() {
  const btn = document.getElementById("btn-3mf");
  const antes = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Armando el 3MF…";
  await new Promise((r) => setTimeout(r, 30));   // que se vea el cartel
  const piezas = [], sueltas = [];
  try {
    const m = P.muestrasExport, plan = await planListo();
    construirPorBanda(P, m).forEach((p, i) => {
      piezas.push({ nombre: `Cuerpo ${i + 1} (${p.rol})`, hex: P.colores[p.rol], geo: plan ? calarTiras(p.geo, plan) : p.geo });
    });
    if (plan) {
      const hex = P.colores[P.verticales.rol];
      if (tirasAparte(P)) {
        tirasAcostadas(plan, m).forEach((malla, i) => sueltas.push({ nombre: `Banda vertical ${plan.piezas[i].n}`, hex, ...malla }));
      } else tirasPuestas(plan, m).forEach((geo, i) => piezas.push({ nombre: `Banda vertical ${plan.piezas[i].n}`, hex, geo }));
    }
    // El asa, una sola pieza de un color: las franjas se le ponen en el laminador
    const asa = P.asa && construirAsa(P, m);
    if (asa) piezas.push({ nombre: "Asa", hex: P.colores.principal, geo: asa, tipo: "aparte" });
    for (const c of P.calcas) {
      for (const parte of construirCalca(c, ...apoyoCalca(P, c))) {
        const hex = c.svgColores && parte.color ? parte.color : P.colores[c.rol];
        piezas.push({ nombre: `${c.tipo === "svg" ? "Escudo" : "Texto"} ${hex}`, hex, geo: parte.geo });
      }
    }
    piezas.push({ nombre: "Hueco del vaso", hex: "#000000", geo: construirNegativo(P), tipo: "negativa" });
    const foto = await createImageBitmap(new Blob([fotoDelVaso().datos], { type: "image/jpeg" }));
    const r = await armar3mf({
      titulo: "Chopp", piezas, sueltas, h: P.capa, primera: P.primeraCapa, impresora: sel3mf.value,
      soportes: asaCuelga(P) && P.asaSoportes,
      miniatura: await miniatura(foto),
    });
    descargar(r.blob, nombreArchivo(".3mf"));
    if (!r.entra) window.alert(`El chopp no entra en la cama de la ${r.impresora}.`);
    if (!r.entranSueltas) window.alert(`Las bandas verticales no entran acostadas en la cama de la ${r.impresora}: hacelas más cortas.`);
  } catch (e) {
    console.error(e);
    window.alert("No se pudo armar el 3MF: " + e.message);
  } finally {
    piezas.forEach((p) => p.geo.dispose());
    btn.disabled = false;
    btn.textContent = antes;
  }
}
document.getElementById("btn-3mf").addEventListener("click", exportar3MF);

function exportarNegativo() {
  const g = new THREE.Group();
  const geo = construirNegativo(P);
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial()));
  g.updateMatrixWorld(true);
  const datos = new STLExporter().parse(g, { binary: true });
  descargar(new Blob([datos], { type: "model/stl" }), nombreArchivo("-negativo.stl"));
  geo.dispose();
}

document.getElementById("btn-stl").addEventListener("click", exportarSTL);
document.getElementById("btn-stl-negativo").addEventListener("click", exportarNegativo);

document.getElementById("btn-guardar").addEventListener("click", () => {
  // sin sangría: los contornos de los escudos ocuparían miles de renglones
  const blob = new Blob([JSON.stringify({
    ...P, calcas: conSiluetas(P.calcas), caladoPlan: planParaPreset(P),
  })], { type: "application/json" });
  descargar(blob, nombreArchivo("-preset.json"));
});

const archivo = document.getElementById("archivo");
document.getElementById("btn-cargar").addEventListener("click", () => archivo.click());
archivo.addEventListener("change", () => {
  const f = archivo.files && archivo.files[0];
  if (!f) return;
  const fr = new FileReader();
  fr.onload = () => {
    try {
      reemplazarParams(JSON.parse(fr.result));
      ui.redibujarTodo();
      pedir("geo");
    } catch (e) {
      alert("No pude leer ese archivo: " + e.message);
    }
  };
  fr.readAsText(f);
  archivo.value = "";
});

// ------------------------------------------------- link compartible

function aBase64(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function deBase64(txt) {
  const s = atob(txt.replace(/-/g, "+").replace(/_/g, "/"));
  const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}

async function aCodigo(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream !== "function") return "r" + aBase64(bytes);
  const cs = new CompressionStream("deflate-raw");
  const w = cs.writable.getWriter();
  w.write(bytes);
  w.close();
  const comp = new Uint8Array(await new Response(cs.readable).arrayBuffer());
  return "z" + aBase64(comp);
}

async function deCodigo(codigo) {
  const bytes = deBase64(codigo.slice(1));
  if (codigo[0] === "r") return JSON.parse(new TextDecoder().decode(bytes));
  const ds = new DecompressionStream("deflate-raw");
  const w = ds.writable.getWriter();
  w.write(bytes);
  w.close();
  const plano = new Uint8Array(await new Response(ds.readable).arrayBuffer());
  return JSON.parse(new TextDecoder().decode(plano));
}

function avisarBoton(btn, texto) {
  const antes = btn.textContent;
  btn.textContent = texto;
  setTimeout(() => { btn.textContent = antes; }, 1600);
}

const btnLink = document.getElementById("btn-link");
btnLink.addEventListener("click", async () => {
  try {
    const codigo = await aCodigo(P);
    const url = location.origin + location.pathname + "#" + codigo;
    history.replaceState(null, "", "#" + codigo);
    try {
      await navigator.clipboard.writeText(url);
      avisarBoton(btnLink, "¡Copiado!");
    } catch (e) {
      window.prompt("Copiá el link:", url);
    }
  } catch (e) {
    console.error(e);
    avisarBoton(btnLink, "Falló");
  }
});

document.getElementById("btn-reset").addEventListener("click", () => {
  if (!window.confirm("¿Volver a los valores por defecto? Se pierde lo que tengas.")) return;
  try { localStorage.removeItem(CLAVE); } catch (e) {}
  history.replaceState(null, "", location.pathname);
  reemplazarParams(porDefecto());
  ui.redibujarTodo();
  pedir("geo");
});

document.getElementById("btn-zip").addEventListener("click", async () => {
  try {
    descargar(await armarPaquete(), nombreArchivo("-por-color.zip"));
  } catch (e) {
    console.error(e);
    window.alert("No se pudo armar el ZIP: " + e.message);
  }
});

document.getElementById("btn-png").addEventListener("click", async () => {
  const fondo = document.getElementById("fondo-png").value;
  const fondoPrev = escena.background;
  const pisoPrev = piso.visible;
  // sobre claro o transparente va el vaso solo
  const mostrar = fondo === "oscuro" ? () => {} : medidas.esconder();

  if (fondo === "claro") {
    escena.background = new THREE.Color(0xf2f3f5);
    piso.visible = false;
  } else if (fondo === "transparente") {
    escena.background = null;
    piso.visible = false;
    renderer.setClearAlpha(0);
  }

  // toDataURL es sincrónico, así que podemos restaurar la escena enseguida
  renderer.render(escena, vista.camara());
  const url = renderer.domElement.toDataURL("image/png");

  escena.background = fondoPrev;
  piso.visible = pisoPrev;
  mostrar();
  renderer.setClearAlpha(1);
  renderer.render(escena, vista.camara());

  descargar(await (await fetch(url)).blob(), nombreArchivo(".png"));
});

// Una hoja con el mismo vaso en todas las paletas, para el catálogo.
// --------------------------------------------------- biblioteca de diseños

const CLAVE_BIB = "chopp.biblioteca.v1";

function leerBiblioteca() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_BIB)) || {};
  } catch (e) {
    return {};
  }
}

function guardarBiblioteca(b) {
  try {
    localStorage.setItem(CLAVE_BIB, JSON.stringify(b));
  } catch (e) {
    window.alert("No entra en el navegador. Borrá algún diseño guardado.");
  }
}

function pintarBiblioteca() {
  const cont = document.getElementById("biblioteca");
  cont.textContent = "";
  const bib = leerBiblioteca();
  const nombres = Object.keys(bib).sort((a, b) => a.localeCompare(b, "es"));

  if (!nombres.length) {
    const p = document.createElement("p");
    p.className = "ayuda";
    p.textContent = "Todavía no guardaste ninguno.";
    cont.appendChild(p);
    return;
  }

  for (const n of nombres) {
    const fila = document.createElement("div");
    fila.className = "diseno";

    const tintas = document.createElement("div");
    tintas.className = "tintas";
    try {
      const cfg = JSON.parse(bib[n]);
      for (const r of ROLES) {
        const t = document.createElement("div");
        t.className = "tinta";
        t.style.background = (cfg.colores && cfg.colores[r]) || "#888";
        tintas.appendChild(t);
      }
    } catch (e) { /* diseño corrupto: va sin muestras */ }

    const nom = document.createElement("span");
    nom.className = "nombre";
    nom.textContent = n;
    nom.title = "Abrir este diseño";
    nom.addEventListener("click", () => {
      try {
        reemplazarParams(JSON.parse(bib[n]));
        ui.redibujarTodo();
        pedir("geo");
        document.getElementById("nombre-diseno").value = n;
      } catch (e) {
        window.alert("Ese diseño quedó ilegible: " + e.message);
      }
    });

    const borrar = document.createElement("button");
    borrar.className = "chico";
    borrar.textContent = "✕";
    borrar.title = "Borrar";
    borrar.addEventListener("click", () => {
      if (!window.confirm(`¿Borrar "${n}"?`)) return;
      const b = leerBiblioteca();
      delete b[n];
      guardarBiblioteca(b);
      pintarBiblioteca();
    });

    fila.append(tintas, nom, borrar);
    cont.appendChild(fila);
  }
}

document.getElementById("btn-guardar-diseno").addEventListener("click", () => {
  const campo = document.getElementById("nombre-diseno");
  const n = campo.value.trim();
  if (!n) { campo.focus(); return; }
  const b = leerBiblioteca();
  if (b[n] && !window.confirm(`Ya hay uno que se llama "${n}". ¿Lo piso?`)) return;
  b[n] = JSON.stringify(P);
  guardarBiblioteca(b);
  pintarBiblioteca();
});

// --------------------------------------------------- hoja de catálogo

function armarHoja(items) {
  const claves = items;
  const estadoPrevio = JSON.stringify(P);
  const fondoPrevio = escena.background;
  const pisoPrevio = piso.visible;
  const anchoPrevio = renderer.domElement.width;
  const altoPrevio = renderer.domElement.height;
  const conMedidas = medidas.esconder(), conParche = prueba.esconder();
  const mostrar = () => { conMedidas(); conParche(); };

  const ancho = 420;
  const alto = 520;
  const pie = 44;
  const cols = Math.min(4, claves.length);
  const filas = Math.ceil(claves.length / cols);

  const hoja = document.createElement("canvas");
  hoja.width = cols * ancho;
  hoja.height = filas * alto;
  const g = hoja.getContext("2d");
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, hoja.width, hoja.height);

  escena.background = new THREE.Color(0xffffff);
  piso.visible = false;
  // la hoja se arma siempre en perspectiva, para que todas las celdas se vean
  // igual aunque estés mirando en ortográfica
  const eraOrto = vista.esOrto();
  if (eraOrto) vista.usarOrto(false);
  renderer.setSize(ancho, alto - pie, false);
  const cam = vista.camara();
  cam.aspect = ancho / (alto - pie);
  cam.updateProjectionMatrix();

  claves.forEach((it, i) => {
    it.preparar();
    renderer.render(escena, vista.camara());
    const x = (i % cols) * ancho;
    const y = Math.floor(i / cols) * alto;
    g.drawImage(renderer.domElement, x, y);
    g.fillStyle = "#1b1e25";
    g.font = "600 20px system-ui, -apple-system, sans-serif";
    g.textAlign = "center";
    g.fillText(it.nombre, x + ancho / 2, y + alto - 16);
  });

  reemplazarParams(JSON.parse(estadoPrevio));
  if (ui) ui.redibujarTodo();
  reconstruir();
  escena.background = fondoPrevio;
  piso.visible = pisoPrevio;
  mostrar();
  renderer.setSize(anchoPrevio, altoPrevio, false);
  if (eraOrto) vista.usarOrto(true);
  vista.ajustar();
  renderer.render(escena, vista.camara());

  return hoja;
}

function itemsDePaletas() {
  return Object.values(PALETAS).map((pal) => ({
    nombre: pal.nombre,
    preparar: () => {
      Object.assign(P.colores, pal.colores);
      actualizarColor();
    },
  }));
}

function itemsDeBiblioteca() {
  const bib = leerBiblioteca();
  return Object.keys(bib)
    .sort((a, b) => a.localeCompare(b, "es"))
    .map((nombre) => ({
      nombre,
      preparar: () => {
        reemplazarParams(JSON.parse(bib[nombre]));
        reconstruir();
      },
    }));
}

document.getElementById("btn-catalogo").addEventListener("click", async () => {
  const url = armarHoja(itemsDePaletas()).toDataURL("image/png");
  descargar(await (await fetch(url)).blob(), nombreArchivo("-catalogo.png"));
});

document.getElementById("btn-catalogo-mis").addEventListener("click", async () => {
  const items = itemsDeBiblioteca();
  if (!items.length) {
    window.alert("Todavía no guardaste ningún diseño.");
    return;
  }
  // la hoja se arma de un tirón: las tipografías tienen que estar antes
  const bib = leerBiblioteca();
  const claves = new Set(items.flatMap((it) => fuentesDe(JSON.parse(bib[it.nombre]))));
  await Promise.all([...claves].map((k) => cargar(k)));
  const url = armarHoja(items).toDataURL("image/png");
  descargar(await (await fetch(url)).blob(), "mis-chopps.png");
});

// calidad de export
const inpME = document.getElementById("muestrasExport");
const valME = document.getElementById("val-muestrasExport");
function pintarCalidad() {
  inpME.value = P.muestrasExport;
  valorME.ver();
}
const valorME = valorEscrito({
  min: 4, max: 12, step: 1, nombre: "Calidad de export",
  leer: () => P.muestrasExport, poner: (v) => { P.muestrasExport = v; inpME.value = v; },
});
valME.replaceWith(valorME.nodo);
pintarCalidad();
inpME.addEventListener("input", () => {
  P.muestrasExport = parseInt(inpME.value, 10);
  valorME.ver();
});

document.getElementById("nota-export").innerHTML =
  "El STL sale sólido y el asa va como segundo sólido pegado al cuerpo: " +
  "cualquier slicer los fusiona al laminar. La cavidad se hace cargando " +
  "el <em>STL del negativo</em> como pieza negativa. El 3MF ya la trae puesta.";

// ------------------------------------------------------------------ arranque

function reemplazarParams(nuevo) {
  limpiarCache();
  Object.keys(P).forEach((k) => delete P[k]);
  Object.assign(P, normalizar(nuevo));
  registrarIds(P.calcas);
  pintarCalidad();
  verNombre();
}

// el link manda; si no hay, retomamos lo último que estuvo abierto
if (location.hash.length > 2) {
  try {
    reemplazarParams(await deCodigo(location.hash.slice(1)));
  } catch (e) {
    console.warn("El link no se pudo leer:", e.message);
  }
} else {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE));
    if (guardado && !esArranqueViejo(guardado)) reemplazarParams(guardado);
  } catch (e) {
    console.warn("No pude recuperar lo guardado:", e.message);
  }
}

ui = crearUI(P, pedir);
pintarBiblioteca();
reconstruir();
historia.push(JSON.stringify(P));
iHistoria = 0;
document.getElementById("cargando").classList.add("oculto");
window.__arrancado = true;

// la de las calcas nuevas, para que esté lista cuando agregues la primera
precargar([POR_DEFECTO], () => pedir("geo"));

window.addEventListener("keydown", (e) => {
  const t = e.target;
  if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) {
    return;   // si está escribiendo en el panel, los atajos no van
  }
  const meta = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (meta && k === "z") {
    e.preventDefault();
    viajar(e.shiftKey ? 1 : -1);
  } else if (meta && k === "y") {
    e.preventDefault();
    viajar(1);
  } else if (k === "n") {
    verCavidad.checked = !verCavidad.checked;
    mostrarNegativo = verCavidad.checked;
    pedir("geo");
  }
});

const verCorte = document.getElementById("ver-corte");
const verCavidad = document.getElementById("ver-cavidad");

verCorte.addEventListener("change", () => {
  enCorte = verCorte.checked;
  aplicarCorte();
  // en corte conviene ver dónde cae el hueco del vaso
  if (enCorte && !verCavidad.checked) {
    verCavidad.checked = true;
    mostrarNegativo = true;
    pedir("geo");
  }
});

verCavidad.addEventListener("change", () => {
  mostrarNegativo = verCavidad.checked;
  pedir("geo");
});

window.addEventListener("resize", () => vista.ajustar());
vista.ajustar();

// para depurar desde la consola del navegador
window.__chopp = {
  P, grupo, escena, vista, controles, renderer,
  camara: vista.camara(),
  reconstruir, pedir, aCodigo, deCodigo, viajar, armarPaquete, armarHoja,
};

function bucle() {
  requestAnimationFrame(bucle);
  medidas.orientar(vista.camara(), controles.target);
  vista.dibujar(escena);
}
bucle();
