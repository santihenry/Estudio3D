// Mallas a partir de la grilla de clases y sus columnas de material.
//
// Cada parte (filamento) se arma como prismas apilados. Cada prisma es una
// cáscara cerrada y con cada arista compartida por exactamente dos
// triángulos: sin uniones en T y sin aristas de cuatro caras.

class Lista {
  constructor(Tipo, n = 4096) { this.a = new Tipo(n); this.n = 0; }
  push3(x, y, z) {
    if (this.n + 3 > this.a.length) { const b = new this.a.constructor(this.a.length * 2); b.set(this.a); this.a = b; }
    this.a[this.n++] = x; this.a[this.n++] = y; this.a[this.n++] = z;
  }
  fin() { return this.a.slice(0, this.n); }
}

/**
 * Agrega a (vert, tri) el prisma de las celdas con dentro[clase] entre z0 y z1.
 * Los vértices quedan en unidades de celda en x, y. La fila 0 de la grilla es
 * la de arriba de la imagen, por eso se lee al revés.
 */
function prisma(cls, W, H, dentro, z0, z1, vert, tri, mem) {
  const lleno = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    const c = cls[(H - 1 - y) * W + x];
    return c >= 0 && dentro[c] === 1;
  };
  const F = W + 1;
  const { esquina, ids } = mem;
  esquina.fill(0); ids.fill(-1);

  // Tramos por fila; los que se repiten igual en la fila siguiente se funden
  const rects = [];
  let abiertos = [];
  for (let y = 0; y <= H; y++) {
    const fila = [];
    if (y < H) {
      for (let x = 0; x < W;) {
        if (!lleno(x, y)) { x++; continue; }
        const x0 = x;
        while (x < W && lleno(x, y)) x++;
        fila.push([x0, x, y, 0]);
      }
    }
    let j = 0;
    const sigue = [];
    for (const r of abiertos) {
      while (j < fila.length && fila[j][0] < r[0]) sigue.push(fila[j++]);
      if (j < fila.length && fila[j][0] === r[0] && fila[j][1] === r[1]) { sigue.push(r); j++; } else { r[3] = y; rects.push(r); }
    }
    while (j < fila.length) sigue.push(fila[j++]);
    abiertos = sigue;
  }
  for (const [x0, x1, y0, y1] of rects) {
    esquina[y0 * F + x0] = esquina[y0 * F + x1] = esquina[y1 * F + x0] = esquina[y1 * F + x1] = 1;
  }

  // Donde dos celdas se tocan sólo en diagonal el vértice se duplica
  const id = (x, y, arriba) => {
    let copia = 0;
    if (!arriba) {
      const a = lleno(x - 1, y - 1), b = lleno(x, y - 1), c = lleno(x - 1, y), d = lleno(x, y);
      if (a === d && b === c && a !== b) copia = 1;
    }
    const k = (y * F + x) * 2 + copia;
    if (ids[k] < 0) { ids[k] = vert.n / 3; vert.push3(x, y, z0); vert.push3(x, y, z1); }
    return ids[k];
  };
  const pared = (a, b) => { tri.push3(a, b, b + 1); tri.push3(a, b + 1, a + 1); };

  for (const [x0, x1, y0, y1] of rects) {
    const ab = [], ar = [], xb = [], xr = [];
    for (let x = x0; x <= x1; x++) {
      if (esquina[y0 * F + x]) { ab.push(id(x, y0, false)); xb.push(x); }
      if (esquina[y1 * F + x]) { ar.push(id(x, y1, true)); xr.push(x); }
    }
    let i = 0, j = 0;
    while (i < ab.length - 1 || j < ar.length - 1) {
      if (j === ar.length - 1 || (i < ab.length - 1 && xb[i + 1] <= xr[j + 1])) {
        tri.push3(ab[i] + 1, ab[i + 1] + 1, ar[j] + 1);
        tri.push3(ab[i], ar[j], ab[i + 1]);
        i++;
      } else {
        tri.push3(ab[i] + 1, ar[j + 1] + 1, ar[j] + 1);
        tri.push3(ab[i], ar[j], ar[j + 1]);
        j++;
      }
    }
    for (let k = 0; k < ab.length - 1; k++) if (!lleno(xb[k], y0 - 1)) pared(ab[k], ab[k + 1]);
    for (let k = 0; k < ar.length - 1; k++) if (!lleno(xr[k], y1)) pared(ar[k + 1], ar[k]);
    pared(ar[0], ab[0]);
    pared(ab[ab.length - 1], ar[ar.length - 1]);
  }
}

/** @returns {{vert: Float32Array, tri: Uint32Array}[]} una malla por parte, centrada en x, y */
export function mallasPorParte(cls, W, H, celda, columnas, nPartes) {
  const hay = new Uint8Array(columnas.length);
  for (let i = 0; i < cls.length; i++) if (cls[i] >= 0) hay[cls[i]] = 1;
  const mem = { esquina: new Uint8Array((W + 1) * (H + 1)), ids: new Int32Array((W + 1) * (H + 1) * 2) };
  const res = [];
  for (let p = 0; p < nPartes; p++) {
    const vert = new Lista(Float32Array), tri = new Lista(Uint32Array);
    const cortes = new Set();
    columnas.forEach((col, c) => { if (hay[c]) for (const t of col) if (t.parte === p) { cortes.add(t.z0); cortes.add(t.z1); } });
    const z = [...cortes].sort((a, b) => a - b);
    let previo = null;
    const cerrar = () => { if (previo && previo.dentro.includes(1)) prisma(cls, W, H, previo.dentro, previo.z0, previo.z1, vert, tri, mem); };
    for (let i = 0; i + 1 < z.length; i++) {
      const medio = (z[i] + z[i + 1]) / 2;
      const dentro = Uint8Array.from(columnas, (col, c) => (hay[c] && col.some((t) => t.parte === p && t.z0 < medio && t.z1 > medio) ? 1 : 0));
      if (previo && dentro.every((v, k) => v === previo.dentro[k])) previo.z1 = z[i + 1];
      else { cerrar(); previo = { dentro, z0: z[i], z1: z[i + 1] }; }
    }
    cerrar();
    const v = vert.fin();
    for (let i = 0; i < v.length; i += 3) { v[i] = (v[i] - W / 2) * celda; v[i + 1] = (v[i + 1] - H / 2) * celda; }
    res.push({ vert: v, tri: tri.fin() });
  }
  return res;
}

/**
 * Malla liviana para ver en pantalla (no para imprimir): tapas y paredes con
 * color por vértice.
 * @param clases [{z, color:[r,g,b], tramos:[{z0,z1,color}]}]
 */
export function mallaVista(cls, W, H, celda, clases) {
  const pos = new Lista(Float32Array, 1 << 18), col = new Lista(Float32Array, 1 << 18), nor = new Lista(Float32Array, 1 << 18);
  const X = (x) => (x - W / 2) * celda, Y = (y) => (H / 2 - y) * celda;
  const cara = (a, b, c, d, n, k) => {
    for (const v of [a, b, c, a, c, d]) { pos.push3(...v); col.push3(...k); nor.push3(...n); }
  };
  const en = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : cls[y * W + x]);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W;) {
      const c = en(x, y), x0 = x;
      while (x < W && en(x, y) === c) x++;
      if (c < 0) continue;
      const z = clases[c].z;
      cara([X(x0), Y(y + 1), z], [X(x), Y(y + 1), z], [X(x), Y(y), z], [X(x0), Y(y), z], [0, 0, 1], clases[c].color);
    }
  }
  const paredes = (c, o, hacer) => {
    const zo = o < 0 ? 0 : clases[o].z;
    if (c < 0 || clases[c].z <= zo) return;
    for (const t of clases[c].tramos) if (t.z1 > zo) hacer(Math.max(t.z0, zo), t.z1, t.color);
  };
  for (let y = 0; y <= H; y++) {
    for (let x = 0; x < W;) {
      const a = en(x, y - 1), b = en(x, y), x0 = x;
      while (x < W && en(x, y - 1) === a && en(x, y) === b) x++;
      if (a === b) continue;
      const x1 = x, yy = Y(y);
      paredes(b, a, (z0, z1, k) => cara([X(x1), yy, z0], [X(x0), yy, z0], [X(x0), yy, z1], [X(x1), yy, z1], [0, 1, 0], k));
      paredes(a, b, (z0, z1, k) => cara([X(x0), yy, z0], [X(x1), yy, z0], [X(x1), yy, z1], [X(x0), yy, z1], [0, -1, 0], k));
    }
  }
  for (let x = 0; x <= W; x++) {
    for (let y = 0; y < H;) {
      const a = en(x - 1, y), b = en(x, y), y0 = y;
      while (y < H && en(x - 1, y) === a && en(x, y) === b) y++;
      if (a === b) continue;
      const y1 = y, xx = X(x);
      paredes(b, a, (z0, z1, k) => cara([xx, Y(y0), z0], [xx, Y(y1), z0], [xx, Y(y1), z1], [xx, Y(y0), z1], [-1, 0, 0], k));
      paredes(a, b, (z0, z1, k) => cara([xx, Y(y1), z0], [xx, Y(y0), z0], [xx, Y(y0), z1], [xx, Y(y1), z1], [1, 0, 0], k));
    }
  }
  return { pos: pos.fin(), col: col.fin(), nor: nor.fin() };
}
