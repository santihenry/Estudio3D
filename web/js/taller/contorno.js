// Contorno "recortado": agarra las letras, las engorda unos milímetros y
// devuelve el borde resultante como THREE.Shape, listo para extruir.
//
// Va por rasterizado + marching squares en vez de hacer offset exacto de
// polígonos. El offset exacto necesita una librería de clipping entera y se
// rompe justo donde más lo necesitás: letras que se tocan, curvas, acentos
// sueltos. Rasterizar aguanta cualquier cosa, y a 6 muestras por milímetro el
// error del borde queda por debajo de la décima de milímetro, que es menos de
// lo que resuelve una boquilla de 0,4.

import * as THREE from "three";

const CASOS = [
  [],                      // 0
  [["L", "B"]],            // 1  d
  [["B", "R"]],            // 2  c
  [["L", "R"]],            // 3  c d
  [["T", "R"]],            // 4  b
  [["T", "R"], ["L", "B"]],// 5  b d   (silla)
  [["T", "B"]],            // 6  b c
  [["L", "T"]],            // 7  b c d
  [["L", "T"]],            // 8  a
  [["T", "B"]],            // 9  a d
  [["L", "T"], ["B", "R"]],// 10 a c   (silla)
  [["T", "R"]],            // 11 a c d
  [["L", "R"]],            // 12 a b
  [["B", "R"]],            // 13 a b d
  [["L", "B"]],            // 14 a b c
  [],                      // 15
];


function puntosDeFormas(formas, segmentos) {
  const salida = [];
  for (const f of formas) {
    const p = f.extractPoints(segmentos);
    salida.push({
      contorno: p.shape.map((v) => [v.x, v.y]),
      huecos: (p.holes || []).map((h) => h.map((v) => [v.x, v.y])),
    });
  }
  return salida;
}


function caja(trazos) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const t of trazos) {
    for (const lista of [t.contorno].concat(t.huecos)) {
      for (const [x, y] of lista) {
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      }
    }
  }
  return { x0, y0, x1, y1 };
}


// --------------------------------------------------- trazado de bordes

function marchar(bin, w, h) {
  const seg = [];
  const porVertice = new Map();

  const clave = (p) => p[0] * 100000 + p[1];
  const punto = (x, y, lado) => {
    if (lado === "T") return [2 * x + 1, 2 * y];
    if (lado === "R") return [2 * x + 2, 2 * y + 1];
    if (lado === "B") return [2 * x + 1, 2 * y + 2];
    return [2 * x, 2 * y + 1];
  };

  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const a = bin[y * w + x];
      const b = bin[y * w + x + 1];
      const c = bin[(y + 1) * w + x + 1];
      const d = bin[(y + 1) * w + x];
      const idx = (a << 3) | (b << 2) | (c << 1) | d;
      for (const [u, v] of CASOS[idx]) {
        const p = punto(x, y, u);
        const q = punto(x, y, v);
        const i = seg.length;
        seg.push([p, q, false]);
        for (const extremo of [p, q]) {
          const k = clave(extremo);
          if (!porVertice.has(k)) porVertice.set(k, []);
          porVertice.get(k).push(i);
        }
      }
    }
  }

  // coser los segmentos en lazos cerrados
  const lazos = [];
  for (let i = 0; i < seg.length; i++) {
    if (seg[i][2]) continue;
    const lazo = [];
    let actual = i;
    let desde = seg[i][0];
    seg[i][2] = true;
    lazo.push(desde);
    let hacia = seg[i][1];

    for (let guarda = 0; guarda < seg.length + 5; guarda++) {
      lazo.push(hacia);
      const vecinos = porVertice.get(clave(hacia)) || [];
      let siguiente = -1;
      for (const j of vecinos) {
        if (!seg[j][2]) { siguiente = j; break; }
      }
      if (siguiente < 0) break;
      seg[siguiente][2] = true;
      const [p, q] = seg[siguiente];
      hacia = (clave(p) === clave(hacia)) ? q : p;
      actual = siguiente;
      if (clave(hacia) === clave(lazo[0])) break;
    }
    if (lazo.length > 3) lazos.push(lazo);
  }
  return lazos;
}


// Erosión por transformada de distancia (chamfer 3-4, dos pasadas).
// Junto con una dilatación más grande forma un cierre morfológico: tapa las
// aberturas angostas —la boca de la C, el hueco entre dos letras— sin correr
// el borde de afuera, que es lo que pasaría si simplemente subieras el margen.
function erosionar(bin, w, h, radioPx) {
  const INF = 1 << 28;
  const d = new Int32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = bin[i] ? INF : 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!d[i]) continue;
      let m = d[i];
      if (y > 0) {
        if (x > 0) m = Math.min(m, d[i - w - 1] + 4);
        m = Math.min(m, d[i - w] + 3);
        if (x < w - 1) m = Math.min(m, d[i - w + 1] + 4);
      }
      if (x > 0) m = Math.min(m, d[i - 1] + 3);
      d[i] = m;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!d[i]) continue;
      let m = d[i];
      if (y < h - 1) {
        if (x < w - 1) m = Math.min(m, d[i + w + 1] + 4);
        m = Math.min(m, d[i + w] + 3);
        if (x > 0) m = Math.min(m, d[i + w - 1] + 4);
      }
      if (x < w - 1) m = Math.min(m, d[i + 1] + 3);
      d[i] = m;
    }
  }

  const umbral = radioPx * 3;   // el chamfer mide en tercios de píxel
  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = d[i] > umbral ? 1 : 0;
  return out;
}


function chaikin(pts, vueltas) {
  for (let v = 0; v < vueltas; v++) {
    const nuevos = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      nuevos.push([0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]]);
      nuevos.push([0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1]]);
    }
    pts = nuevos;
  }
  return pts;
}


// Douglas-Peucker iterativo. Es lo que saca el serrucho: con una tolerancia
// mayor al paso del píxel, una escalera diagonal colapsa a la recta que
// representa, en vez de quedar como peldaños.
function dp(pts, tol) {
  const n = pts.length;
  if (n < 3) return pts.slice();
  const guardar = new Uint8Array(n);
  guardar[0] = 1;
  guardar[n - 1] = 1;
  const pila = [[0, n - 1]];

  while (pila.length) {
    const [i0, i1] = pila.pop();
    if (i1 <= i0 + 1) continue;
    const [x1, y1] = pts[i0];
    const [x2, y2] = pts[i1];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const L = Math.hypot(dx, dy) || 1;
    let peor = 0;
    let idx = -1;
    for (let i = i0 + 1; i < i1; i++) {
      const d = Math.abs((pts[i][0] - x1) * dy - (pts[i][1] - y1) * dx) / L;
      if (d > peor) { peor = d; idx = i; }
    }
    if (peor > tol && idx > 0) {
      guardar[idx] = 1;
      pila.push([i0, idx], [idx, i1]);
    }
  }

  const out = [];
  for (let i = 0; i < n; i++) if (guardar[i]) out.push(pts[i]);
  return out;
}

// El lazo es cerrado: lo partimos al medio para que el DP no se coma el
// tramo que une el final con el principio.
function simplificar(pts, tol) {
  if (tol <= 0 || pts.length < 6) return pts;
  const n = pts.length;
  const m = Math.floor(n / 2);
  const a = dp(pts.slice(0, m + 1), tol);
  const b = dp(pts.slice(m).concat([pts[0]]), tol);
  return a.slice(0, -1).concat(b.slice(0, -1));
}


function area(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    s += x1 * y2 - x2 * y1;
  }
  return s / 2;
}


function dentro(p, poly) {
  let d = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if ((yi > p[1]) !== (yj > p[1]) &&
        p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) {
      d = !d;
    }
  }
  return d;
}


// --------------------------------------------------- principal

/**
 * @param {THREE.Shape[]} formas  las letras
 * @param {number} margen         mm que sobresale la base alrededor del texto
 * @returns {{formas: THREE.Shape[], islas: number}}
 */
export function contornoDeFormas(formas, margen, opciones = {}) {
  const px = opciones.px || 9;
  const cierre = Math.max(0, opciones.cierre || 0);
  const tol = opciones.suavizado === undefined ? 0.35 : opciones.suavizado;
  const trazos = puntosDeFormas(formas, opciones.segmentos || 16);
  if (!trazos.length) return { formas: [], islas: 0 };

  const bb = caja(trazos);
  const pad = margen + cierre + 2;
  const anchoMM = bb.x1 - bb.x0 + 2 * pad;
  const altoMM = bb.y1 - bb.y0 + 2 * pad;

  // el canvas tiene techo: con textos largos bajamos la resolución antes que
  // reventar la memoria
  let escala = px;
  const techo = opciones.techo || 1800;
  escala = Math.min(escala, techo / anchoMM, techo / altoMM);
  const w = Math.max(8, Math.ceil(anchoMM * escala));
  const h = Math.max(8, Math.ceil(altoMM * escala));

  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const g = cv.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#000";
  g.strokeStyle = "#000";
  g.lineJoin = "round";
  g.lineCap = "round";
  // se engorda de más; después la erosión devuelve el borde a su lugar y, de
  // paso, deja tapadas las aberturas angostas
  g.lineWidth = Math.max(0.01, 2 * (margen + cierre) * escala);

  const aPx = (x, y) => [
    (x - bb.x0 + pad) * escala,
    h - (y - bb.y0 + pad) * escala,
  ];

  // Una letra por vez. Si se dibujaran todas en un mismo path, el relleno
  // evenodd cancelaría las zonas donde dos letras se pisan y ahí quedaría un
  // agujero en la base, justo donde las letras se tocan.
  for (const t of trazos) {
    g.beginPath();
    for (const lista of [t.contorno].concat(t.huecos)) {
      if (lista.length < 2) continue;
      let [X, Y] = aPx(lista[0][0], lista[0][1]);
      g.moveTo(X, Y);
      for (let i = 1; i < lista.length; i++) {
        [X, Y] = aPx(lista[i][0], lista[i][1]);
        g.lineTo(X, Y);
      }
      g.closePath();
    }
    // engordar: el trazo con unión redonda es la dilatación, el relleno tapa
    // el interior de la letra
    if (margen > 0.001) g.stroke();
    g.fill("evenodd");
  }

  const datos = g.getImageData(0, 0, w, h).data;
  let bin = new Uint8Array(w * h);
  for (let i = 0, j = 3; i < bin.length; i++, j += 4) {
    bin[i] = datos[j] > 128 ? 1 : 0;
  }
  if (cierre > 0.001) bin = erosionar(bin, w, h, cierre * escala);

  // borde limpio para que ningún lazo quede abierto contra el canto
  for (let x = 0; x < w; x++) { bin[x] = 0; bin[(h - 1) * w + x] = 0; }
  for (let y = 0; y < h; y++) { bin[y * w] = 0; bin[y * w + w - 1] = 0; }

  const lazosPx = marchar(bin, w, h);

  // a milímetros, suavizado y raleado
  const aMM = ([dx, dy]) => [
    bb.x0 - pad + (dx / 2) / escala,
    bb.y0 - pad + (h - dy / 2) / escala,
  ];
  // Primero el DP, que es el que aplasta la escalera del rasterizado; después
  // Chaikin para redondear los vértices que quedaron, y un DP fino para no
  // arrastrar puntos de más.
  let lazos = lazosPx
    .map((l) => l.map(aMM))
    .map((l) => simplificar(l, tol))
    .map((l) => (l.length > 3 ? chaikin(l, 2) : l))
    .map((l) => simplificar(l, tol * 0.12))
    .filter((l) => l.length > 5 && Math.abs(area(l)) > 0.5);

  if (!lazos.length) return { formas: [], islas: 0 };

  // anidado: un lazo metido dentro de un número impar de otros es un hueco
  const nivel = lazos.map((l) =>
    lazos.reduce((n, otro) => (otro !== l && dentro(l[0], otro) ? n + 1 : n), 0));

  const exteriores = [];
  const huecos = [];
  lazos.forEach((l, i) => (nivel[i] % 2 === 0 ? exteriores : huecos).push(l));

  // Con `rellenar` la base sale maciza: el ojo de la C, el de la A y el de la
  // U quedan con base abajo en vez de dejar ver el fondo. Es lo que uno
  // espera de un parche; el hueco sólo tiene sentido si lo querés calado.
  const rellenar = opciones.rellenar !== false;

  const salida = exteriores.map((ext) => {
    const s = new THREE.Shape(ext.map(([x, y]) => new THREE.Vector2(x, y)));
    if (!rellenar) {
      for (const hu of huecos) {
        if (dentro(hu[0], ext)) {
          s.holes.push(new THREE.Path(hu.map(([x, y]) => new THREE.Vector2(x, y))));
        }
      }
    }
    return s;
  });

  return { formas: salida, islas: exteriores.length, huecos: huecos.length };
}
