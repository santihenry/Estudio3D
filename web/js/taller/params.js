// Parámetros del generador. Todo en milímetros.

import { ASAS, asaCuelga } from "./asas.js";

export const ROLES = ["principal", "franja", "vivo", "detalle"];

export const NOMBRE_ROL = {
  principal: "Principal",
  franja: "Franja",
  vivo: "Vivo",
  detalle: "Detalle",
};

export function porDefecto() {
  return {
    archivo: "",           // nombre de lo que se descarga; vacío, "chopp"

    // cuerpo
    radioInf: 47,
    radioSup: 45,
    resZ: 0.9,

    // chaflanes
    chaflan: 0.6,
    chaflanBase: 1.2,
    chaflanTope: 0.8,

    // patrón de superficie
    patron: "liso",
    celda: 4.0,
    profundidad: 0,
    muestras: 4,
    muestrasExport: 8,
    segmentosMin: 150,

    // motivos calados en la pared. Van en las bandas que tengan el tilde.
    calado: {
      motivo: "ninguno",
      modo: "calado",        // calado | grabado | relieve
      prof: 1.5,             // mm, para grabado y relieve
      tamano: 16,            // mm de ancho
      separacion: 5,
      giro: 0,
      trabado: true,         // filas corridas medio paso
      esquivar: true,        // no calar donde hay calcas
      imagen: null,          // { nombre, ancho, alto, datos }
      escudos: [],           // [{ nombre, ancho, alto, datos, invertir }]
      invertir: false,
      grises: false,
      umbral: 50,            // %
    },

    // arrugas de tela. Van en las bandas que tengan el tilde.
    pliegues: { prof: 0, cantidad: 15, variante: 1 },

    // tiras a lo alto del vaso, impresas con él o para encastrar (tiras.js)
    verticales: {
      activas: false, aparte: true,
      reparto: "parejas",    // parejas | grupos | mano
      cantidad: 8, ancho: 20, giro: 0,
      grupos: 4, porGrupo: 2, separacion: 6,
      lista: [],             // a mano: [{ ang, ancho }], con 0° en el asa
      desde: 30, hasta: 160, prof: 1.5, sale: 0.8,
      pliegues: true, textura: false,   // lo que copian de la tela
      luz: 0.15,             // por lado, entre la tira y su hueco
      rol: "franja",
    },

    // canaletas del cuello
    canas: 40,
    canasProf: 0.6,

    // asa: los tipos y sus medidas están en asas.js
    asa: true,
    asaTipo: "recta",
    asaDedos: 2.4,         // hondo de las marcas, sólo en la anatómica
    asaPliegues: 0,
    asaPatron: "general",  // general | bandas | uno de PATRONES
    asaSoportes: true,     // en el 3MF, debajo del asa
    asaBrazo: 21,
    asaChapa: 13,
    asaHueco: 32,
    asaRadio: 16,
    asaPerfil: 6,
    asaZSup: 0.86,
    asaZInf: 0.30,
    asaEmpotre: 9,
    asaSeccion: 48,

    // cavidad (pieza negativa para el slicer)
    vasoDiam: 80,          // arriba, en la boca
    vasoDiamInf: 80,       // abajo, en el fondo
    vasoProf: 168,
    vasoHolgura: 0.4,

    // impresión
    boquilla: 0.4,
    capa: 0.2,             // para el instructivo de cambio de color
    primeraCapa: 0.2,

    colores: { ...PALETAS.blanco.colores },

    // escudos, logos y texto en relieve
    calcas: [],

    bandas: MODELOS.plano.bandas.map((b) => ({ ...b })),
  };
}

// --- paletas (sólo los cuatro colores) -----------------------------------

export const PALETAS = {
  blanco: {
    nombre: "Blanco",
    colores: { principal: "#e9edf1", franja: "#0fa3dc", vivo: "#14365a", detalle: "#e9edf1" },
  },
  boca: {
    nombre: "Azul y oro",
    colores: { principal: "#0b1a3f", franja: "#f2ad0f", vivo: "#ecebe6", detalle: "#0b1a3f" },
  },
  afa: {
    nombre: "Celeste y blanco",
    colores: { principal: "#f2f4f7", franja: "#5fb3e4", vivo: "#ffffff", detalle: "#d4a829" },
  },
  river: {
    nombre: "Banda roja",
    colores: { principal: "#f4f4f4", franja: "#d8232a", vivo: "#1b1b1b", detalle: "#e8e8e8" },
  },
  racing: {
    nombre: "Celeste",
    colores: { principal: "#6ab3e0", franja: "#ffffff", vivo: "#123a63", detalle: "#6ab3e0" },
  },
  independiente: {
    nombre: "Rojo",
    colores: { principal: "#c8102e", franja: "#f2f2f2", vivo: "#1c1c1c", detalle: "#a00c24" },
  },
  dorado: {
    nombre: "Azul y amarillo con dorado",
    colores: { principal: "#1450c8", franja: "#f5d922", vivo: "#f2f2f2", detalle: "#c99a2e" },
  },
  verde: {
    nombre: "Verde y blanco",
    colores: { principal: "#0f5c3f", franja: "#f4f4f0", vivo: "#0a3d29", detalle: "#0f5c3f" },
  },
  negro: {
    nombre: "Monocromo",
    colores: { principal: "#2a2d33", franja: "#c9ccd2", vivo: "#f5f6f8", detalle: "#1d2025" },
  },
};

// --- modelos (reparto de bandas, patrón y relieves) ----------------------

// Todos tienen su franja de zócalo de 18 mm, lista para los escudos.
// Además de bandas y patrón, un modelo puede traer su propia `forma`: otros
// parámetros que hacen falta para que se vea como tiene que ser.
export const MODELOS = {
  // con el que arranca: sin relieves ni textura. El zócalo está aparte pero es
  // del mismo color, así que no se nota hasta que le pongas escudos o color
  plano: {
    nombre: "Plano",
    patron: "liso",
    profundidad: 0,
    bandas: [
      { alto: 18, rol: "detalle", relieve: 0.0, tejido: false, canas: false },
      { alto: 167, rol: "principal", relieve: 0.0, tejido: false, canas: false },
    ],
  },
  camiseta: {
    nombre: "Camiseta con franjas",
    patron: "malla",
    profundidad: 0.35,
    bandas: [
      { alto: 4, rol: "vivo", relieve: 1.4, tejido: false, canas: false },
      { alto: 18, rol: "detalle", relieve: 0.6, tejido: false, canas: false },
      { alto: 4, rol: "vivo", relieve: 1.4, tejido: false, canas: false },
      { alto: 23.2, rol: "franja",    relieve: 0.9, tejido: false, canas: false },
      { alto: 66.3, rol: "principal", relieve: 0.0, tejido: true,  canas: false },
      { alto: 3.1,  rol: "vivo",      relieve: 1.4, tejido: false, canas: false },
      { alto: 26.2, rol: "franja",    relieve: 0.9, tejido: false, canas: false },
      { alto: 3.1,  rol: "vivo",      relieve: 1.4, tejido: false, canas: false },
      { alto: 13.7, rol: "principal", relieve: 0.0, tejido: true,  canas: false },
      { alto: 2.9,  rol: "vivo",      relieve: 1.4, tejido: false, canas: false },
      { alto: 7.7,  rol: "franja",    relieve: 0.9, tejido: false, canas: false },
      { alto: 2.9,  rol: "vivo",      relieve: 1.4, tejido: false, canas: false },
      { alto: 9.9,  rol: "detalle",   relieve: 1.2, tejido: false, canas: true  },
    ],
  },
  // como referencias/chipp_ref1.jpg: la camiseta puesta, cuello elastizado y
  // un zócalo con escudos en relieve
  tela: {
    nombre: "Camiseta con pliegues",
    patron: "malla",
    profundidad: 0.25,
    forma: {
      radioInf: 44.5, radioSup: 50.5, celda: 2.6, canas: 90, canasProf: 0.8,
      asaTipo: "anatomica", ...ASAS.anatomica.forma,
      pliegues: { prof: 4.5, cantidad: 24, variante: 1 },
      calado: { motivo: "escudo", modo: "relieve", prof: 0.9, tamano: 11, separacion: 4 },
    },
    bandas: [
      { alto: 5,  rol: "principal", relieve: 4.8, tejido: false, canas: false },
      { alto: 18, rol: "detalle",   relieve: 0.8, vuelo: 2.8, tejido: false, canas: false, calado: true },
      { alto: 4,  rol: "principal", relieve: 2.4, tejido: false, canas: false },
      { alto: 34, rol: "principal", relieve: 0.0, tejido: true,  canas: false, pliegues: true },
      { alto: 43, rol: "franja",    relieve: 0.0, tejido: true,  canas: false, pliegues: true },
      { alto: 53, rol: "principal", relieve: 0.0, tejido: true,  canas: false, pliegues: true },
      { alto: 28, rol: "franja",    relieve: 3.0, tejido: false, canas: true },
    ],
  },
  // como el chopp de la AFA de ejemplos/2b.jpg: cuerpo liso y el juego de
  // franjas sólo en el zócalo
  zocalo: {
    nombre: "Liso con zócalo",
    patron: "liso",
    profundidad: 0,
    bandas: [
      { alto: 6, rol: "detalle", relieve: 0.9, tejido: false, canas: false },
      { alto: 4, rol: "franja", relieve: 1.2, tejido: false, canas: false },
      { alto: 18, rol: "vivo", relieve: 0.6, tejido: false, canas: false },
      { alto: 4, rol: "franja", relieve: 1.2, tejido: false, canas: false },
      { alto: 6, rol: "detalle", relieve: 1.2, tejido: false, canas: false },
      { alto: 140, rol: "principal", relieve: 0.0, tejido: false, canas: false },
      { alto: 7, rol: "principal", relieve: 0.6, tejido: false, canas: false },
    ],
  },
  rugby: {
    nombre: "Tres franjas anchas",
    patron: "pique",
    profundidad: 0.3,
    bandas: [
      { alto: 4, rol: "vivo", relieve: 1.3, tejido: false, canas: false },
      { alto: 18, rol: "detalle", relieve: 0.8, tejido: false, canas: false },
      { alto: 4, rol: "vivo", relieve: 1.3, tejido: false, canas: false },
      { alto: 44, rol: "franja", relieve: 0.6, tejido: false, canas: false },
      { alto: 4, rol: "vivo", relieve: 1.3, tejido: false, canas: false },
      { alto: 48, rol: "principal", relieve: 0.0, tejido: true, canas: false },
      { alto: 4, rol: "vivo", relieve: 1.3, tejido: false, canas: false },
      { alto: 44, rol: "franja", relieve: 0.6, tejido: false, canas: false },
      { alto: 5, rol: "vivo", relieve: 1.3, tejido: false, canas: false },
      { alto: 10, rol: "detalle", relieve: 1.2, tejido: false, canas: true },
    ],
  },
  desnudo: {
    nombre: "Liso con bordes",
    patron: "liso",
    profundidad: 0,
    bandas: [
      { alto: 4, rol: "detalle", relieve: 0.8, tejido: false, canas: false },
      { alto: 18, rol: "detalle", relieve: 0.0, tejido: false, canas: false },
      { alto: 4, rol: "detalle", relieve: 0.8, tejido: false, canas: false },
      { alto: 152, rol: "principal", relieve: 0.0, tejido: false, canas: false },
      { alto: 7, rol: "detalle", relieve: 0.8, tejido: false, canas: false },
    ],
  },
};

/** El modelo define bandas, patrón y forma; los colores y las calcas quedan. */
export function aplicarModelo(P, m) {
  const base = porDefecto();
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const completo = (k, v) => (typeof v === "object" ? { ...base[k], ...v } : v);
  const formas = Object.values(MODELOS).map((x) => x.forma || {});
  // los escudos que subiste no se pierden al cambiar de modelo
  const { escudos } = P.calado;
  const conEscudos = P.calado.motivo === "escudos" && escudos.length > 0;
  P.calado.escudos = [];
  for (const k of new Set(formas.flatMap(Object.keys))) {
    if (k === "calado" && conEscudos) continue;
    if (k.startsWith("asa")) continue;   // va toda junta, más abajo
    if (m.forma && k in m.forma) P[k] = completo(k, m.forma[k]);
    // lo que había puesto otro modelo y no se tocó, vuelve a lo normal
    else if (formas.some((f) => k in f && igual(P[k], completo(k, f[k])))) P[k] = base[k];
  }
  // el asa: la del modelo, o la normal si la que hay la puso otro modelo y
  // quedó sin tocar. Una elegida a mano se respeta.
  const deAsa = (f) => Object.fromEntries(Object.entries(f || {}).filter(([k]) => k.startsWith("asa") && k !== "asaSoportes"));
  const suya = deAsa(m.forma);
  if (suya.asaTipo) Object.assign(P, suya);
  else if (formas.map(deAsa).some((f) => f.asaTipo && Object.keys(f).every((k) => igual(P[k], f[k])))) {
    Object.assign(P, deAsa(base), { asa: P.asa });
  }
  P.calado.escudos = escudos;
  P.bandas = clonar(m.bandas);
  P.patron = m.patron;
  P.profundidad = m.profundidad;
  marcarCalado(P);
}

// --- esquema de controles ------------------------------------------------

const conAsa = (P) => P.asa;
const conVerticales = (P) => P.verticales.activas;
const reparto = (r) => (P) => P.verticales.activas && P.verticales.reparto === r;
const noMano = (P) => P.verticales.activas && P.verticales.reparto !== "mano";
const conCalado = (P) => P.calado.motivo !== "ninguno";

// `si` dice cuándo se muestra un control; sin `si`, siempre.
export const ESQUEMA = [
  {
    titulo: "Cuerpo",
    campos: [
      { k: "alturaTotal", n: "Alto total",  t: "range", min: 110, max: 280, step: 1,   u: "mm" },
      { k: "radioInf",    n: "Radio abajo", t: "range", min: 28,  max: 75,  step: 0.5, u: "mm" },
      { k: "radioSup",    n: "Radio arriba", t: "range", min: 28, max: 75,  step: 0.5, u: "mm" },
    ],
  },
  {
    titulo: "Patrón general",
    ayuda: "Lo llevan las bandas que digan General. Cada banda puede tener el "
      + "suyo: se elige en Bandas.",
    campos: [
      { k: "patron",       n: "Patrón",     t: "patron" },
      { k: "celda",        n: "Celda",      t: "range", min: 1.5, max: 20,  step: 0.1,  u: "mm" },
      { k: "profundidad",  n: "Relieve",    t: "range", min: 0,   max: 1.2, step: 0.05, u: "mm" },
      { k: "muestras",     n: "Resolución del preview", t: "range", min: 3, max: 10, step: 1 },
      { k: "canas",        n: "Canaletas del cuello",   t: "range", min: 8, max: 90, step: 1 },
      { k: "canasProf",    n: "Relieve de canaletas",   t: "range", min: 0, max: 1.5, step: 0.05, u: "mm" },
    ],
  },
  {
    titulo: "Pliegues de tela",
    ayuda: "Arrugas como las de una camiseta puesta. Van en las bandas con el "
      + "tilde Pliegues, y se aplanan debajo de los escudos y textos.",
    campos: [
      { k: "pliegues.prof",     n: "Cuánto salen", t: "range", min: 0, max: 5,  step: 0.1, u: "mm" },
      { k: "pliegues.cantidad", n: "Cantidad",     t: "range", min: 6, max: 36, step: 3 },
      { k: "pliegues.variante", n: "Otra caída",   t: "range", min: 1, max: 40, step: 1 },
    ],
  },
  {
    titulo: "Bandas verticales",
    ayuda: "Franjas a lo alto del vaso, que copian la tela que tienen debajo. Como pieza aparte, el cuerpo sale "
      + "calado y cada banda se imprime acostada, en otra cama, para pegarla "
      + "en su lugar.",
    campos: [
      { k: "verticales.activas",    n: "Con bandas verticales", t: "check" },
      { k: "verticales.aparte",     n: "Pieza aparte, para encastrar", t: "check", si: conVerticales },
      { k: "verticales.pliegues",   n: "Con los pliegues de la tela", t: "check", si: conVerticales },
      { k: "verticales.textura",    n: "Con el patrón de la tela", t: "check", si: conVerticales },
      { k: "verticales.prof",       n: "Profundidad del calado", t: "range", min: 0.6, max: 5, step: 0.1, u: "mm", si: conVerticales },
      { k: "verticales.sale",       n: "Cuánto sobresale", t: "range", min: 0, max: 4, step: 0.1, u: "mm", si: conVerticales },
      { k: "verticales.luz",        n: "Luz por lado", t: "range", min: 0, max: 0.5, step: 0.05, u: "mm", si: (P) => conVerticales(P) && P.verticales.aparte },
      { k: "verticales.reparto",    n: "Cómo se reparten", t: "select", opciones: "repartos", si: conVerticales },
      { k: "verticales.cantidad",   n: "Cantidad", t: "range", min: 1, max: 40, step: 1, si: reparto("parejas") },
      { k: "verticales.grupos",     n: "Grupos en la vuelta", t: "range", min: 1, max: 16, step: 1, si: reparto("grupos") },
      { k: "verticales.porGrupo",   n: "Bandas por grupo", t: "range", min: 1, max: 8, step: 1, si: reparto("grupos") },
      { k: "verticales.separacion", n: "Separación en el grupo", t: "range", min: 0.5, max: 60, step: 0.1, u: "mm", si: (P) => reparto("grupos")(P) && P.verticales.porGrupo > 1 },
      { k: "verticales.ancho",      n: "Ancho de cada una", t: "range", min: 2, max: 60, step: 0.1, u: "mm", si: noMano },
      { k: "verticales.giro",       n: "Giro de todo el reparto", t: "range", min: -180, max: 180, step: 0.5, u: "°", si: noMano },
      { k: "verticales.lista",      n: "Bandas", t: "tiras", si: reparto("mano") },
      { k: "verticales.aire",       t: "aire", si: conVerticales },
      { k: "verticales.desde",      n: "Desde", t: "range", min: 3, max: 277, step: 1, u: "mm", si: conVerticales },
      { k: "verticales.hasta",      n: "Hasta", t: "range", min: 3, max: 277, step: 1, u: "mm", si: conVerticales },
      { k: "verticales.rol",        n: "Color", t: "select", opciones: "roles", si: conVerticales },
    ],
  },
  {
    titulo: "Calado y escudos del zócalo",
    ayuda: "Se aplica en las bandas que tengan el tilde Calado. Al elegir un "
      + "motivo se marca sola una. Para poner escudos distintos, elegí "
      + "Mis escudos.",
    campos: [
      { k: "calado.motivo",     n: "Motivo", t: "select", opciones: "motivos" },
      { k: "calado.imagen",     n: "Subir imagen", t: "imagen", si: (P) => P.calado.motivo === "imagen" },
      { k: "calado.escudos",    n: "Agregar escudos", t: "escudos", si: (P) => P.calado.motivo === "escudos" },
      { k: "calado.modo",       n: "Cómo",   t: "select", opciones: "modos", si: conCalado },
      { k: "calado.prof",       n: "Profundidad", t: "range", min: 0.2, max: 6, step: 0.1, u: "mm", si: (P) => conCalado(P) && P.calado.modo !== "calado" },
      { k: "calado.tamano",     n: "Ancho de cada uno", t: "range", min: 4, max: 150, step: 0.5, u: "mm", si: conCalado },
      { k: "calado.separacion", n: "Separación",  t: "range", min: 0, max: 40, step: 0.5, u: "mm", si: conCalado },
      { k: "calado.giro",       n: "Giro",        t: "range", min: -180, max: 180, step: 1, u: "°", si: (P) => conCalado(P) && P.calado.motivo !== "escudos" },
      { k: "calado.trabado",    n: "Filas intercaladas", t: "check", si: conCalado },
      { k: "calado.esquivar",   n: "Dejar lugar a las calcas", t: "check", si: conCalado },
      { k: "calado.invertir",   n: "Invertir la imagen", t: "check", si: (P) => P.calado.motivo === "imagen" },
      { k: "calado.grises",     n: "Usar los grises como altura", t: "check", si: (P) => P.calado.motivo === "imagen" && P.calado.modo !== "calado" },
      { k: "calado.umbral",     n: "Corte de la imagen", t: "range", min: 5, max: 95, step: 1, u: "%", si: (P) => P.calado.motivo === "imagen" && !(P.calado.grises && P.calado.modo !== "calado") },
    ],
  },
  {
    titulo: "Asa",
    campos: [
      { k: "asa",         n: "Con asa",            t: "check" },
      { k: "asaTipo",     n: "Tipo",               t: "select", opciones: "asas", si: conAsa },
      { k: "asaBrazo",    n: "Ancho del brazo",    t: "range", min: 10, max: 40, step: 0.5, u: "mm", si: conAsa },
      { k: "asaChapa",    n: "Espesor de chapa",   t: "range", min: 6,  max: 32, step: 0.5, u: "mm", si: conAsa },
      { k: "asaHueco",    n: "Luz para los dedos", t: "range", min: 18, max: 60, step: 0.5, u: "mm", si: conAsa },
      { k: "asaRadio",    n: "Radio de esquinas",  t: "range", min: 0,  max: 40, step: 0.5, u: "mm", si: (P) => conAsa(P) && !ASAS[P.asaTipo]?.curva && !ASAS[P.asaTipo]?.viva },
      { k: "asaPerfil",   n: "Canto (2 redondo, 8 recto)", t: "range", min: 2, max: 8, step: 0.25, si: (P) => conAsa(P) && !ASAS[P.asaTipo]?.mapa },
      { k: "asaDedos",    n: "Marcas de los dedos", t: "range", min: 0, max: 5, step: 0.1, u: "mm", si: (P) => conAsa(P) && !!ASAS[P.asaTipo]?.dedos },
      { k: "asaPatron",   n: "Patrón del asa",     t: "select", opciones: "patronesAsa", si: conAsa },
      { k: "asaPliegues", n: "Pliegues de tela",   t: "range", min: 0, max: 3, step: 0.1, u: "mm", si: conAsa },
      { k: "asaZSup",     n: "Brazo superior",     t: "range", min: 0.4, max: 0.97, step: 0.005, si: conAsa },
      { k: "asaZInf",     n: "Brazo inferior",     t: "range", min: 0.05, max: 0.6, step: 0.005, si: conAsa },
      { k: "asaSoportes", n: "Soportes debajo del asa en el 3MF", t: "check", si: asaCuelga },
    ],
  },
  {
    titulo: "Cavidad (pieza negativa)",
    campos: [
      { k: "vasoDiam",    n: "Diámetro arriba", t: "range", min: 30, max: 130, step: 0.5, u: "mm" },
      { k: "vasoDiamInf", n: "Diámetro abajo",  t: "range", min: 20, max: 130, step: 0.5, u: "mm" },
      { k: "vasoProf",    n: "Profundidad",       t: "range", min: 40, max: 260, step: 1,   u: "mm" },
      { k: "vasoHolgura", n: "Holgura por lado",  t: "range", min: 0,  max: 1.5, step: 0.05, u: "mm" },
    ],
  },
  {
    titulo: "Impresión",
    ayuda: "Con la boquilla se avisa qué detalles son muy finos. Las capas son "
      + "para el instructivo de color: poné las mismas que en el slicer.",
    campos: [
      { k: "boquilla",        n: "Boquilla",             t: "range",  min: 0.2, max: 1.0, step: 0.05, u: "mm" },
      { k: "capa",        n: "Altura de capa",  t: "range", min: 0.08, max: 0.32, step: 0.02, u: "mm" },
      { k: "primeraCapa", n: "Primera capa",    t: "range", min: 0.1,  max: 0.32, step: 0.02, u: "mm" },
    ],
  },
];

// alturaTotal es derivado: es la suma de los altos de banda.

export function alturaTotal(P) {
  return P.bandas.reduce((s, b) => s + b.alto, 0);
}

// --- forma de cada banda --------------------------------------------------
// Una banda sale `relieve` del cuerpo arriba y `relieve + vuelo` abajo. Con
// vuelo queda inclinada, como un zócalo que se abre hacia la base. Se guarda
// como diferencia con el cuerpo para que lo acompañe si cambia de tamaño.

export function radioBase(P, z, altura) {
  const t = Math.max(0, Math.min(1, z / (altura || 1)));
  return P.radioInf + (P.radioSup - P.radioInf) * t;
}

/** Radio de la cavidad a una altura, con la holgura. Es un cono parejo. */
export function radioVaso(P, z) {
  const f = (alturaTotal(P) - z) / Math.max(1, P.vasoProf);   // 0 en la boca, 1 en el fondo
  return Math.max(1, P.vasoDiam / 2 + ((P.vasoDiamInf - P.vasoDiam) / 2) * Math.min(1, f)) + P.vasoHolgura;
}

/** Cuánto sale la banda del cuerpo. f: 0 abajo de la banda, 1 arriba. */
export const relieveEn = (b, f) => (b.vuelo ? b.relieve + b.vuelo * (1 - Math.max(0, Math.min(1, f))) : b.relieve);

export function tramoBanda(P, i) {
  const altura = alturaTotal(P), zIni = P.chaflanBase, span = Math.max(0.001, altura - P.chaflanTope - zIni);
  const cum = P.bandas.slice(0, i).reduce((s, b) => s + b.alto, 0);
  return { altura, z0: zIni + (cum / altura) * span, z1: zIni + ((cum + P.bandas[i].alto) / altura) * span };
}

export function diametrosBanda(P, i) {
  const { altura, z0, z1 } = tramoBanda(P, i), b = P.bandas[i];
  return { abajo: 2 * (radioBase(P, z0, altura) + relieveEn(b, 0)), arriba: 2 * (radioBase(P, z1, altura) + relieveEn(b, 1)) };
}

/** Cambia un borde de la banda y deja el otro donde estaba. */
export function ponerDiametro(P, i, borde, d) {
  const { altura, z0, z1 } = tramoBanda(P, i), b = P.bandas[i];
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const abajo = borde === "abajo" ? d / 2 - radioBase(P, z0, altura) : relieveEn(b, 0);
  if (borde === "arriba") b.relieve = r3(d / 2 - radioBase(P, z1, altura));
  b.vuelo = r3(abajo - b.relieve);
}

export function leer(P, k) {
  if (k === "alturaTotal") return Math.round(alturaTotal(P) * 10) / 10;
  return k.split(".").reduce((o, parte) => o[parte], P);
}

export function escribir(P, k, v) {
  if (k === "alturaTotal") {
    const actual = alturaTotal(P);
    if (actual > 0.001 && v > 0) {
      const f = v / actual;
      P.bandas.forEach((b) => { b.alto = Math.round(b.alto * f * 100) / 100; });
    }
    return;
  }
  const partes = k.split(".");
  const ultima = partes.pop();
  partes.reduce((o, parte) => o[parte], P)[ultima] = v;
}

// Si hay motivo elegido y ninguna banda marcada, marca la más alta. Hace falta
// al elegirlo por primera vez y al cambiar de modelo, que trae bandas nuevas.
export function marcarCalado(P) {
  if (P.calado.motivo === "ninguno" || P.bandas.some((b) => b.calado)) return;
  // los escudos van en el zócalo: la primera franja de abajo donde se lean
  const zocalo = P.calado.motivo === "escudos"
    && P.bandas.find((b) => b.alto >= 10 && b.alto <= 40);
  (zocalo || P.bandas.reduce((a, b) => (b.alto > a.alto ? b : a))).calado = true;
}

/** Al prenderlas por primera vez, las reparte en la tela sin que caigan bajo el asa. */
export function marcarVerticales(P) {
  const v = P.verticales, base = porDefecto().verticales;
  if (!v.activas || Object.keys(base).some((k) => k !== "activas" && JSON.stringify(v[k]) !== JSON.stringify(base[k]))) return;
  // el tramo de tela más alto o, si no hay, la banda más alta
  const zonas = [];
  P.bandas.forEach((b, i) => {
    const { z0, z1 } = tramoBanda(P, i), tela = !!(b.pliegues || b.tejido), previa = zonas[zonas.length - 1];
    if (tela && previa && previa.tela) previa.z1 = z1;
    else zonas.push({ z0, z1, tela });
  });
  const lista = zonas.some((q) => q.tela) ? zonas.filter((q) => q.tela) : zonas;
  const { z0, z1 } = lista.reduce((a, b) => (b.z1 - b.z0 > a.z1 - a.z0 ? b : a));
  v.desde = Math.max(3, Math.ceil(z0 + 8));
  v.hasta = Math.floor(z1 - 8);
  const R = Math.min(P.radioInf, P.radioSup);
  if (P.asa) v.ancho = Math.max(6, Math.min(v.ancho, Math.floor(4 * ((Math.PI * R) / v.cantidad - P.asaChapa / 2 - 1.6)) / 2));
}

/** Al elegir el patrón general, que se vea en algún lado. */
export function marcarPatron(P) {
  if (P.patron === "liso") return;
  if (!(P.profundidad > 0)) P.profundidad = 0.35;
  if (!P.bandas.some((b) => b.tejido)) P.bandas.reduce((a, b) => (b.alto > a.alto ? b : a)).tejido = true;
}

export function bandaNueva() {
  return { alto: 10, rol: "franja", relieve: 0.8, tejido: false, canas: false };
}

export function clonar(P) {
  return JSON.parse(JSON.stringify(P));
}

// las franjas de aquel chopp, tal como eran
const BANDAS_VIEJAS = [
  { alto: 8.8,  rol: "principal", relieve: 0.8, tejido: true,  canas: false },
  { alto: 23.2, rol: "franja",    relieve: 0.9, tejido: false, canas: false },
  { alto: 83.5, rol: "principal", relieve: 0.0, tejido: true,  canas: false },
  { alto: 3.1,  rol: "vivo",      relieve: 1.4, tejido: false, canas: false },
  { alto: 26.2, rol: "franja",    relieve: 0.9, tejido: false, canas: false },
  { alto: 3.1,  rol: "vivo",      relieve: 1.4, tejido: false, canas: false },
  { alto: 13.7, rol: "principal", relieve: 0.0, tejido: true,  canas: false },
  { alto: 2.9,  rol: "vivo",      relieve: 1.4, tejido: false, canas: false },
  { alto: 7.7,  rol: "franja",    relieve: 0.9, tejido: false, canas: false },
  { alto: 2.9,  rol: "vivo",      relieve: 1.4, tejido: false, canas: false },
  { alto: 9.9,  rol: "detalle",   relieve: 1.2, tejido: false, canas: true  },
];

// ¿Es el chopp con el que arrancaba antes, sin tocar? Queda guardado en el
// navegador con sólo abrir la página, y taparía el arranque nuevo.
export function esArranqueViejo(P) {
  const viejo = {
    ...porDefecto(), patron: "malla", profundidad: 0.35,
    colores: PALETAS.boca.colores, bandas: BANDAS_VIEJAS,
  };
  const n = normalizar(P);
  const plano = (o) => JSON.stringify(o, (k, v) => (v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
  return Object.keys(viejo).every((k) => plano(normalizar(viejo)[k]) === plano(n[k]));
}

// Rellena lo que falte de un preset cargado desde disco.
export function normalizar(P) {
  const base = porDefecto();
  const out = Object.assign({}, base, P);
  // antes la cavidad tenía un solo diámetro
  if (!(P.vasoDiamInf > 0)) out.vasoDiamInf = out.vasoDiam;
  out.colores = Object.assign({}, base.colores, P.colores || {});
  out.calado = Object.assign({}, base.calado, P.calado || {});
  if (!Array.isArray(out.calado.escudos)) out.calado.escudos = [];
  out.pliegues = Object.assign({}, base.pliegues, P.pliegues || {});
  // las primeras bandas verticales iban siempre en grupos
  const vert = P.verticales || {}, sinReparto = !vert.reparto;
  out.verticales = Object.assign({}, base.verticales, sinReparto && !vert.activas ? {} : vert);
  if (sinReparto && vert.activas) out.verticales.reparto = "grupos";
  out.verticales.lista = (Array.isArray(vert.lista) ? vert.lista : [])
    .filter((t) => t && Number.isFinite(t.ang) && t.ancho > 0).map(({ ang, ancho }) => ({ ang, ancho }));
  if (!ROLES.includes(out.verticales.rol)) out.verticales.rol = base.verticales.rol;
  out.archivo = String(out.archivo || "");
  delete out.caladoPlan;   // sólo para Blender
  // las siluetas son sólo para Blender: acá se recalculan, y en el link pesarían
  out.calcas = (Array.isArray(P.calcas) ? P.calcas : [])
    .map(({ siluetas, ...c }) => c);
  if (!Array.isArray(P.bandas) || P.bandas.length === 0) {
    out.bandas = base.bandas;
  } else {
    out.bandas = P.bandas.map((b) => ({
      alto: Number(b.alto) || 1,
      rol: ROLES.includes(b.rol) ? b.rol : "principal",
      relieve: Number(b.relieve) || 0,
      vuelo: Number(b.vuelo) || 0,
      tejido: !!b.tejido,
      // patrón propio de la banda; sin esto usa el general
      textura: b.textura && typeof b.textura === "object" ? {
        patron: String(b.textura.patron),
        celda: Number(b.textura.celda) || base.celda,
        prof: Number(b.textura.prof) || 0,
      } : null,
      canas: !!b.canas,
      calado: !!b.calado,
      pliegues: !!b.pliegues,
    }));
  }
  return out;
}
