// El último parche hecho en Parches, apoyado sobre el chopp. Es sólo para
// mirar: vive fuera del grupo del vaso, así que no entra en ningún export, ni
// en el peso, ni en el diseño guardado.

import * as THREE from "three";
import { TessellateModifier } from "three/addons/modifiers/TessellateModifier.js";
import { construirParche, normalizar } from "./parche.js";
import { precargar, recuperarPropias, POR_DEFECTO } from "./fuentes.js";
import { alturaTotal, tramoBanda } from "./params.js";
import { valorEscrito } from "../valor.js";

const CLAVE_PARCHE = "chopp.parche.v1";
const CLAVE = "chopp.pruebaParche";
const $ = (id) => document.getElementById(id);

/** @param cuerpo  función que da la malla del cuerpo */
export function crearPrueba({ escena, P, cuerpo }) {
  const estado = { ver: false, angulo: 270, z: null, modo: "doblado" };
  try { Object.assign(estado, JSON.parse(localStorage.getItem(CLAVE)) || {}); } catch (e) {}

  const grupo = new THREE.Group();
  escena.add(grupo);
  const materiales = [new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 })];
  function material(i, hex) {
    const m = materiales[i] ||= materiales[0].clone();   // con el corte puesto, si está
    m.color.set(hex);
    return m;
  }
  let planas = null;     // [{ geo, material }] todavía sin doblar, centradas
  let medidas = null;
  let parche = null;
  let falta = "";

  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch (e) {} };

  // ------------------------------------------------ el parche
  let fuentes = null;
  async function leer() {
    try { parche = JSON.parse(localStorage.getItem(CLAVE_PARCHE)); } catch (e) { parche = null; }
    if (!parche) { armar(); return; }
    parche = normalizar(parche);
    fuentes ||= recuperarPropias();   // las tipografías que subiste
    await fuentes;
    if (!parche) return;
    precargar([...new Set([parche.fuente || POR_DEFECTO, ...parche.renglones.map((r) => r.fuente)])], armar);
    armar();
  }

  function armar() {
    if (planas) planas.forEach((p) => p.geo.dispose());
    planas = null;
    medidas = null;
    falta = "";
    if (!parche) falta = "Todavía no hiciste ningún parche.";
    else {
      try {
        const r = construirParche(parche);
        if (r.base) {
          const c = r.base.boundingBox.getCenter(new THREE.Vector3());
          medidas = r.medidas;
          planas = [{ hex: parche.colorBase, geo: r.base }, ...r.textos].map(({ hex, geo: g }, i) => {
            g.translate(-c.x, -c.y, 0);
            // para doblarse necesita puntos cada poco
            return { geo: new TessellateModifier(2.5, 40).modify(g), material: material(i, hex) };
          });
        } else falta = r.faltaFuente ? "Bajando la tipografía del parche…" : "El parche está vacío.";
      } catch (e) {
        console.error(e);
        falta = "No se pudo armar el parche: " + e.message;
      }
    }
    ubicar();
  }

  // ------------------------------------------------ apoyarlo
  const centroDeEntrada = () => {
    const i = P.bandas.reduce((m, b, k) => (b.alto > P.bandas[m].alto ? k : m), 0), t = tramoBanda(P, i);
    return Math.round((t.z0 + t.z1) / 2);
  };

  /** Dónde toca: una recta inclinada como la pared, por afuera de todo lo que haya debajo. */
  function apoyo(th, z, ancho, alto) {
    const p = cuerpo().geometry.attributes.position, rigido = estado.modo === "plano";
    const N = 8, topes = new Float64Array(N).fill(-Infinity), puntos = [];
    const medio = (ancho / 2) / Math.max(P.radioInf, P.radioSup);
    for (let i = 0; i < p.count; i++) {
      const dz = p.getZ(i) - z;
      if (Math.abs(dz) > alto / 2) continue;
      const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y);
      if (r < 1) continue;
      let d = Math.atan2(y, x) - th;
      d = Math.abs(d - 2 * Math.PI * Math.round(d / (2 * Math.PI)));
      if (d > (rigido ? Math.min(1.5, medio * 1.6) : medio)) continue;
      if (rigido && r * Math.sin(d) > ancho / 2) continue;
      const v = rigido ? r * Math.cos(d) : r;
      const q = Math.min(N - 1, Math.floor(((dz + alto / 2) / alto) * N));
      topes[q] = Math.max(topes[q], v);
      puntos.push(dz, v);
    }
    if (!puntos.length) return { radio: Math.max(P.radioInf, P.radioSup), k: 0 };
    const hay = [...topes.keys()].filter((q) => topes[q] > 0), a = hay[0], b = hay[hay.length - 1];
    const k = b > a ? (topes[b] - topes[a]) / (((b - a) / N) * alto) : 0;
    let radio = 0;
    for (let i = 0; i < puntos.length; i += 2) radio = Math.max(radio, puntos[i + 1] - k * puntos[i]);
    return { radio, k };
  }

  function vaciar() {
    for (const m of grupo.children.slice()) { grupo.remove(m); m.geometry.dispose(); }
  }

  function ubicar() {
    vaciar();
    const alto = alturaTotal(P);
    if (estado.ver && planas && cuerpo()) {
      const z = Math.max(0, Math.min(alto, estado.z ?? centroDeEntrada())), th = (estado.angulo * Math.PI) / 180;
      const { radio, k } = apoyo(th, z, medidas.ancho, medidas.alto);
      const cos = Math.cos(th), sin = Math.sin(th);
      for (const { geo, material } of planas) {
        const g = geo.clone(), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), r = radio + k * y + p.getZ(i) + 0.03;
          if (estado.modo === "plano") p.setXYZ(i, r * cos - x * sin, r * sin + x * cos, z + y);
          else p.setXYZ(i, r * Math.cos(th + x / radio), r * Math.sin(th + x / radio), z + y);
        }
        g.computeVertexNormals();
        g.computeBoundingSphere();
        const m = new THREE.Mesh(g, material);
        m.userData.parche = true;
        grupo.add(m);
      }
      nota(z, radio, alto);
    } else pintarNota(estado.ver ? falta : "");
    pintarPanel();
  }

  // ------------------------------------------------ panel
  const pintarNota = (t) => { $("parche-nota").textContent = t; };
  function nota(z, radio, alto) {
    const mm = (v) => v.toFixed(0), l = [`Mide ${mm(medidas.ancho)} × ${mm(medidas.alto)} mm.`];
    const vuelta = 2 * Math.PI * radio;
    if (z + medidas.alto / 2 > alto || z - medidas.alto / 2 < 0) l.push("Se sale del chopp por arriba o por abajo.");
    const lejos = Math.abs(estado.angulo > 180 ? estado.angulo - 360 : estado.angulo) / 360 * vuelta;
    if (P.asa && lejos < medidas.ancho / 2 + P.asaChapa / 2) l.push("Choca con el asa.");
    else if (estado.modo === "doblado" && medidas.ancho > vuelta / 2) l.push("Da más de media vuelta al chopp.");
    pintarNota(l.join(" "));
  }
  function pintarPanel() {
    const alto = Math.round(alturaTotal(P)), z = estado.z ?? centroDeEntrada();
    $("parche-ver").checked = estado.ver;
    $("parche-modo").value = estado.modo;
    $("parche-angulo").value = estado.angulo;
    $("parche-z").max = alto;
    $("parche-z").value = z;
    valorAngulo.ver();
    valorZ.ver();
    $("parche-ajustes").hidden = !estado.ver || !planas;
  }

  let agendado = false;
  function pedir() {
    guardar();
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(() => { agendado = false; ubicar(); });
  }
  $("parche-ver").addEventListener("change", (e) => {
    estado.ver = e.target.checked;
    guardar();
    if (estado.ver) leer(); else ubicar();
  });
  $("parche-modo").addEventListener("change", (e) => { estado.modo = e.target.value; pedir(); });
  const valorAngulo = valorEscrito({ min: 0, max: 360, step: 1, u: "°", nombre: "Posición alrededor",
    leer: () => estado.angulo, poner: (v) => { estado.angulo = v; pedir(); } });
  const valorZ = valorEscrito({ min: 0, max: () => Math.round(alturaTotal(P)), step: 1, u: "mm", nombre: "Altura",
    leer: () => estado.z ?? centroDeEntrada(), poner: (v) => { estado.z = v; pedir(); } });
  $("val-parche-angulo").replaceWith(valorAngulo.nodo);
  $("val-parche-z").replaceWith(valorZ.nodo);
  $("parche-angulo").addEventListener("input", (e) => { estado.angulo = +e.target.value; pedir(); });
  $("parche-z").addEventListener("input", (e) => { estado.z = +e.target.value; pedir(); });
  // con Parches abierto en otra pestaña, se actualiza solo
  window.addEventListener("storage", (e) => { if (e.key === CLAVE_PARCHE && estado.ver) leer(); });

  // desde el botón de Parches
  if (new URLSearchParams(location.search).has("parche")) {
    estado.ver = true;
    guardar();
    history.replaceState(null, "", location.pathname + location.hash);
    const d = $("seccion-parche");
    d.open = true;
    requestAnimationFrame(() => d.scrollIntoView({ block: "start" }));
  }
  if (estado.ver) leer(); else pintarPanel();

  return {
    ubicar,
    materiales,
    mallas: () => grupo.children,
    mover(angulo, z) { estado.angulo = angulo; estado.z = z; pedir(); },
    /** Para las fotos que son del diseño. Devuelve cómo volver a mostrarlo. */
    esconder() { grupo.visible = false; return () => { grupo.visible = true; }; },
  };
}
