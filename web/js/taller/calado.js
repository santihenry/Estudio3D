// Calado de la pared: motivos repetidos (estrellas, hexágonos...) o una imagen
// tuya usada como alpha.
//
// No hay booleanas. El cuerpo es una grilla de radios, así que calar es correr
// los puntos para adentro y la malla sigue siendo una sola pieza cerrada. Como
// el vaso se exporta macizo y la cavidad la vacía la pieza negativa, para
// atravesar la pared alcanza con hundir el motivo hasta pasar la cavidad.

import { alturaTotal, radioVaso } from "./params.js";
import { cajasDeCalcas } from "./calcas.js";
import { alturas, muestraEscudo } from "./escudos.js";

export const MODOS = {
  calado:  { nombre: "Calado de lado a lado" },
  grabado: { nombre: "Grabado (hundido)" },
  relieve: { nombre: "En relieve" },
};

// cuánto pasa el fondo del calado por dentro de la cavidad, para que el
// negativo lo abra seguro
const PASE = 0.3;

const LADO_IMAGEN = 192;   // píxeles: más no se llega a imprimir

// ---------------------------------------------------------------- motivos

function regular(n, giro) {
  return Array.from({ length: n }, (_, i) => {
    const a = giro + (2 * Math.PI * i) / n;
    return [Math.cos(a), Math.sin(a)];
  });
}

function estrella(puntas, interior) {
  return Array.from({ length: puntas * 2 }, (_, i) => {
    const a = Math.PI / 2 + (Math.PI * i) / puntas;
    const r = i % 2 ? interior : 1;
    return [r * Math.cos(a), r * Math.sin(a)];
  });
}

function corazon() {
  return Array.from({ length: 48 }, (_, i) => {
    const t = (2 * Math.PI * i) / 48;
    return [16 * Math.sin(t) ** 3,
      13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)];
  });
}

export const MOTIVOS = {
  ninguno:   { nombre: "Sin calado" },
  estrella:  { nombre: "Estrellas", pts: estrella(5, 0.42) },
  estrella6: { nombre: "Estrellas de 6 puntas", pts: estrella(6, 0.55) },
  circulo:   { nombre: "Círculos", pts: regular(40, 0) },
  hexagono:  { nombre: "Hexágonos", pts: regular(6, Math.PI / 2) },
  rombo:     { nombre: "Rombos", pts: [[0, 1.4], [-1, 0], [0, -1.4], [1, 0]] },
  triangulo: { nombre: "Triángulos", pts: regular(3, Math.PI / 2) },
  corazon:   { nombre: "Corazones", pts: corazon() },
  rayo:      { nombre: "Rayos", pts: [[0.15, 1], [-0.5, -0.1], [-0.08, -0.1], [-0.25, -1], [0.5, 0.22], [0.06, 0.22], [0.45, 1]] },
  escudo:    { nombre: "Escudos", pts: [[-1, 1], [-1, -0.1], [-0.9, -0.45], [-0.65, -0.8], [-0.35, -1.05], [0, -1.25], [0.35, -1.05], [0.65, -0.8], [0.9, -0.45], [1, -0.1], [1, 1]] },
  camiseta:  { nombre: "Camisetas", pts: [[-0.3, 1], [-0.55, 0.95], [-1, 0.5], [-0.75, 0.2], [-0.52, 0.38], [-0.52, -0.95], [0.52, -0.95], [0.52, 0.38], [0.75, 0.2], [1, 0.5], [0.55, 0.95], [0.3, 1], [0.15, 0.83], [-0.15, 0.83]] },
  imagen:    { nombre: "Mi imagen (alpha)" },
  escudos:   { nombre: "Mis escudos (varios distintos)" },
};

// Contorno del motivo en mm, centrado, girado y con el ancho pedido.
function contornoDe(motivo, ancho, giro) {
  const pts = MOTIVOS[motivo].pts;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const y0 = Math.min(...ys), y1 = Math.max(...ys);
  const f = ancho / (x1 - x0);
  const c = Math.cos(giro), s = Math.sin(giro);
  return pts.map(([x, y]) => {
    const a = (x - (x0 + x1) / 2) * f;
    const b = (y - (y0 + y1) / 2) * f;
    return [a * c - b * s, a * s + b * c];
  });
}

// ---------------------------------------------------------------- imagen

/**
 * Lee un PNG, JPG o SVG y lo deja como grises de 0 a 255 listos para viajar en
 * el preset y en el link. Si la imagen trae transparencia se usa su canal
 * alpha; si no, el brillo.
 */
export async function leerImagen(archivo) {
  const url = URL.createObjectURL(archivo);
  let img;
  try {
    img = await new Promise((ok, mal) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => mal(new Error("el archivo no es una imagen que pueda abrir"));
      i.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
  const w0 = img.naturalWidth || LADO_IMAGEN;
  const h0 = img.naturalHeight || LADO_IMAGEN;
  const f = LADO_IMAGEN / Math.max(w0, h0);
  const ancho = Math.max(2, Math.round(w0 * f));
  const alto = Math.max(2, Math.round(h0 * f));
  const cv = document.createElement("canvas");
  cv.width = ancho;
  cv.height = alto;
  const g = cv.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, ancho, alto);
  const d = g.getImageData(0, 0, ancho, alto).data;

  let transparentes = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) transparentes++;
  const usarAlpha = transparentes > ancho * alto * 0.01;

  let txt = "";
  let borde = 0;
  let nBorde = 0;
  for (let i = 0; i < ancho * alto; i++) {
    const k = i * 4;
    let v = usarAlpha ? d[k + 3] : 0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2];
    v = Math.round(Math.round(v / 8.5) * 8.5);   // 31 niveles: el link comprime mejor
    txt += String.fromCharCode(Math.min(255, v));
    const x = i % ancho;
    const y = (i - x) / ancho;
    if (x === 0 || y === 0 || x === ancho - 1 || y === alto - 1) { borde += v; nBorde++; }
  }
  return {
    imagen: { nombre: archivo.name, ancho, alto, datos: btoa(txt) },
    // dibujo oscuro sobre fondo claro: lo que se cala es el dibujo, no el fondo
    invertir: borde / nBorde > 127,
  };
}

let ultima = { datos: null, px: null };
function pixeles(imagen) {
  if (ultima.datos !== imagen.datos) {
    const s = atob(imagen.datos);
    const px = new Float32Array(s.length);
    for (let i = 0; i < s.length; i++) px[i] = s.charCodeAt(i) / 255;
    ultima = { datos: imagen.datos, px };
  }
  return ultima.px;
}

// ---------------------------------------------------------------- reparto

export function hayCalado(P) {
  const c = P.calado;
  return !!c && c.motivo !== "ninguno" && !!MOTIVOS[c.motivo]
    && (c.motivo !== "imagen" || !!c.imagen)
    && (c.motivo !== "escudos" || c.escudos.length > 0) && P.bandas.some((b) => b.calado);
}

/** Radio al que llega el fondo cuando el motivo atraviesa la pared. */
export function radioPasante(P, z) {
  return radioVaso(P, z) - PASE;
}

// paso de la grilla, en mm
function pasoDe(c, muestras) {
  // el dibujo de un escudo es fino: se muestrea más tupido que un motivo
  if (c.motivo === "escudos") return Math.max(0.25, 1.4 / muestras);
  // con menos de 6 el borde se ve blando, aunque el resto del vaso aguante
  return Math.max(0.2, Math.min(3.2, c.tamano / 2.5) / Math.max(6, muestras));
}

/**
 * Dónde va cada motivo. Se ponen sólo los que entran enteros en la banda, y se
 * saltean los que caerían bajo el asa o bajo una calca: un agujero ahí dejaría
 * el asa sin de dónde agarrarse o una letra en el aire.
 */
export function planCalado(P, muestras) {
  if (!hayCalado(P)) return null;
  const c = P.calado;
  const altura = alturaTotal(P);
  const zIni = P.chaflanBase;
  const span = Math.max(0.001, altura - P.chaflanTope - zIni);
  const giro = (c.giro * Math.PI) / 180;
  const paso = pasoDe(c, muestras);

  const ocupado = [];
  if (P.asa) {
    const hx = P.asaChapa / 2;
    const hz = P.asaBrazo / 2;
    ocupado.push({ ang: 0, z: P.asaZSup * altura, hx, hz });
    ocupado.push({ ang: 0, z: P.asaZInf * altura, hx, hz });
  }
  if (c.esquivar) ocupado.push(...cajasDeCalcas(P.calcas));

  const bandas = {};
  let total = 0;
  let cum = 0;
  P.bandas.forEach((b, k) => {
    const z0 = zIni + (cum / altura) * span;
    cum += b.alto;
    const z1 = zIni + (cum / altura) * span;
    if (!b.calado) return;

    const zm = (z0 + z1) / 2;
    const R = P.radioInf + (P.radioSup - P.radioInf) * (zm / altura) + b.relieve + (b.vuelo || 0) / 2;
    const vuelta = 2 * Math.PI * R;

    // con separación 0 el motivo se estira apenas para cerrar la vuelta justa
    let ancho = Math.min(c.tamano, vuelta);
    if (c.separacion <= 0) ancho = vuelta / Math.max(1, Math.round(vuelta / ancho));

    let contorno = null;
    let alto;
    let hx;
    let hz;
    let escudos = null;
    const aire = P.chaflan + 1;   // que no muerda el borde de la banda
    if (c.motivo === "escudos") {
      // cada uno entra en un casillero igual, sin deformarse
      const tope = Math.max(1, z1 - z0 - 2 * aire);
      escudos = c.escudos.map((e) => {
        const f = Math.min(ancho / e.ancho, tope / e.alto);
        return {
          px: alturas(e, c.modo === "calado"), ancho: e.ancho, alto: e.alto,
          mmAncho: e.ancho * f, mmAlto: e.alto * f,
        };
      });
      alto = 0;
      hx = Math.max(...escudos.map((e) => e.mmAncho)) / 2;
      hz = Math.max(...escudos.map((e) => e.mmAlto)) / 2;
    } else if (c.motivo === "imagen") {
      alto = (ancho * c.imagen.alto) / c.imagen.ancho;
      const co = Math.abs(Math.cos(giro)), si = Math.abs(Math.sin(giro));
      hx = (ancho * co + alto * si) / 2;
      hz = (ancho * si + alto * co) / 2;
    } else {
      contorno = contornoDe(c.motivo, ancho, giro);
      alto = 0;
      hx = Math.max(...contorno.map((p) => Math.abs(p[0])));
      hz = Math.max(...contorno.map((p) => Math.abs(p[1])));
    }

    const sep = Math.max(0, c.separacion);
    let cols = Math.max(1, Math.floor((vuelta + 0.01) / (2 * hx + sep)));
    if (escudos && cols > escudos.length) {
      // vueltas completas si no deja mucho hueco; si no, al menos que en el
      // cierre no queden dos iguales pegados
      const resto = cols % escudos.length;
      if (resto <= cols * 0.25 || resto === 1) cols -= resto;
    }
    const pasoZ = 2 * hz + sep;
    const filas = Math.max(0, Math.floor((z1 - z0 - 2 * aire + sep + 1e-6) / pasoZ));

    const centros = [];
    for (let f = 0; f < filas; f++) {
      const z = zm + (f - (filas - 1) / 2) * pasoZ;
      for (let i = 0; i < cols; i++) {
        // medio paso de entrada: así el asa cae entre dos motivos
        const corr = c.trabado && f % 2 ? 1 : 0.5;
        const ang = (2 * Math.PI * (i + corr)) / cols;
        const choca = ocupado.some((o) => {
          let da = Math.abs(ang - o.ang) % (2 * Math.PI);
          if (da > Math.PI) da = 2 * Math.PI - da;
          return da * R < hx + o.hx + 1.5 && Math.abs(z - o.z) < hz + o.hz + 1.5;
        });
        if (!choca) centros.push(escudos ? [ang, z, centros.length % escudos.length] : [ang, z]);
      }
    }
    total += centros.length;
    bandas[k] = { R, ancho, alto, hx, hz, contorno, escudos, centros };
  });

  return {
    modo: c.modo, prof: c.prof, fondo: (z) => radioPasante(P, z), paso, total, bandas,
    giro, invertir: !!c.invertir, umbral: c.umbral / 100,
    // al atravesar la pared no hay grises que valgan: está o no está
    grises: !!c.grises && c.modo !== "calado",
  };
}

// ---------------------------------------------------------------- muestreo

// distancia con signo al polígono: negativa adentro
function distancia(pts, x, y) {
  let d = Infinity;
  let dentro = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const ax = pts[i][0], ay = pts[i][1];
    const ex = pts[j][0] - ax, ey = pts[j][1] - ay;
    const wx = x - ax, wy = y - ay;
    const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
    if ((ay > y) !== (pts[j][1] > y) && x < (ex * (y - ay)) / ey + ax) dentro = !dentro;
  }
  return (dentro ? -1 : 1) * Math.sqrt(d);
}

function muestraImagen(plan, b, img, px, x, y) {
  const co = Math.cos(plan.giro), si = Math.sin(plan.giro);
  let suma = 0;
  // promedio de 3×3 del tamaño de un paso: sin esto el borde sale escalonado
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const a = x + (i * plan.paso) / 3;
      const c = y + (j * plan.paso) / 3;
      const u = (a * co + c * si) / b.ancho + 0.5;
      const v = 0.5 - (-a * si + c * co) / b.alto;
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const fx = Math.max(0, Math.min(img.ancho - 1, u * img.ancho - 0.5));
      const fy = Math.max(0, Math.min(img.alto - 1, v * img.alto - 0.5));
      const x0 = Math.min(img.ancho - 2, Math.floor(fx));
      const y0 = Math.min(img.alto - 2, Math.floor(fy));
      const tx = fx - x0, ty = fy - y0;
      const o = y0 * img.ancho + x0;
      let w = (px[o] * (1 - tx) + px[o + 1] * tx) * (1 - ty)
        + (px[o + img.ancho] * (1 - tx) + px[o + img.ancho + 1] * tx) * ty;
      if (plan.invertir) w = 1 - w;
      if (!plan.grises) w = Math.max(0, Math.min(1, (w - plan.umbral) * 6 + 0.5));
      suma += w;
    }
  }
  return suma / 9;
}

/**
 * Cuánto se cala cada punto de un anillo, de 0 a 1, o null si por esa altura no
 * pasa ningún motivo. El borde baja en rampa del ancho de un paso, que es
 * lo que hace que las diagonales salgan rectas y no en escalera.
 */
export function anilloCalado(plan, k, z, SEG, imagen) {
  const b = plan && plan.bandas[k];
  if (!b) return null;
  const rampa = plan.paso * 1.1;
  const px = b.contorno || b.escudos ? null : pixeles(imagen);
  let out = null;
  for (const [ang, cz, cual] of b.centros) {
    const y = z - cz;
    if (Math.abs(y) > b.hz + rampa) continue;
    if (!out) out = new Float32Array(SEG);
    const medio = (b.hx + rampa) / b.R;
    const j0 = Math.ceil(((ang - medio) * SEG) / (2 * Math.PI));
    const j1 = Math.min(j0 + SEG - 1, Math.floor(((ang + medio) * SEG) / (2 * Math.PI)));
    for (let j = j0; j <= j1; j++) {
      const x = ((2 * Math.PI * j) / SEG - ang) * b.R;
      const v = b.escudos ? muestraEscudo(b.escudos[cual], x, y, plan.paso) : b.contorno
        ? Math.max(0, Math.min(1, 0.5 - distancia(b.contorno, x, y) / rampa))
        : muestraImagen(plan, b, imagen, px, x, y);
      const q = ((j % SEG) + SEG) % SEG;
      if (v > out[q]) out[q] = v;
    }
  }
  return out;
}

export function aplicarCalado(plan, r, v, z) {
  if (plan.modo === "calado") return r + (Math.min(r, plan.fondo(z)) - r) * v;
  return r + (plan.modo === "relieve" ? plan.prof : -plan.prof) * v;
}

/**
 * Cuántos pedazos de pared quedan sueltos al calar de lado a lado: el centro de
 * una O, por ejemplo. Recorre la pared desplegada y cuenta las partes macizas
 * que no llegan ni al borde de arriba ni al de abajo.
 * Un trazo fino que se cala a medias cuenta como hueco: la lámina que deja no
 * sostiene nada.
 */
export function pedazosSueltos(P, plan) {
  if (!plan || plan.modo !== "calado" || !plan.total) return 0;
  const altura = alturaTotal(P);
  const piso = altura - P.vasoProf;   // por debajo no hay cavidad: nada se suelta
  const span = Math.max(0.001, altura - P.chaflanTope - P.chaflanBase);
  const paso = Math.max(0.35, plan.paso);
  const SEG = Math.ceil((2 * Math.PI * P.radioInf) / paso);
  const filas = Math.ceil(altura / paso);
  const hueco = new Uint8Array(SEG * filas);
  const topes = [];
  let cum = 0;
  for (const b of P.bandas) { cum += b.alto; topes.push(P.chaflanBase + (cum / altura) * span); }
  for (let f = 0; f < filas; f++) {
    const z = (f + 0.5) * paso;
    if (z < piso) continue;
    const k = topes.findIndex((t) => z < t);
    const an = k < 0 ? null : anilloCalado(plan, k, z, SEG, P.calado.imagen);
    if (an) for (let j = 0; j < SEG; j++) if (an[j] > 0.5) hueco[f * SEG + j] = 1;
  }

  const visto = new Uint8Array(SEG * filas);
  const pila = [];
  let sueltos = 0;
  for (let i = 0; i < hueco.length; i++) {
    if (hueco[i] || visto[i]) continue;
    let sujeto = false;
    let celdas = 0;
    visto[i] = 1;
    pila.push(i);
    while (pila.length) {
      const q = pila.pop();
      const j = q % SEG;
      const f = (q - j) / SEG;
      celdas++;
      if (f === 0 || f === filas - 1) sujeto = true;
      const vecinos = [f * SEG + ((j + 1) % SEG), f * SEG + ((j + SEG - 1) % SEG)];
      if (f > 0) vecinos.push(q - SEG);
      if (f < filas - 1) vecinos.push(q + SEG);
      for (const v of vecinos) if (!hueco[v] && !visto[v]) { visto[v] = 1; pila.push(v); }
    }
    if (!sujeto && celdas > 1) sueltos++;
  }
  return sueltos;
}

/** El reparto ya resuelto, para que Blender no tenga que repetir las cuentas. */
export function planParaPreset(P) {
  const plan = planCalado(P, P.muestrasExport);
  // Blender no sabe hacer escudos distintos: el vaso le va sin ellos
  if (!plan || P.calado.motivo === "escudos") return undefined;
  return JSON.parse(JSON.stringify(plan, (_, v) => (
    typeof v === "number" ? Math.round(v * 1e5) / 1e5 : v)));
}
