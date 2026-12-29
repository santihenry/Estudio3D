// Escudos distintos en una misma banda. De cada imagen se guarda su silueta y
// el claro-oscuro de adentro; con eso se arma un relieve de tres niveles: el
// fondo del escudo, el dibujo un poco más alto y un borde que lo recorta.

const LADO = 96;       // píxeles: a 15 mm de ancho son 0,16 mm, menos que la boquilla
const ANALISIS = 256;
const FONDO = 0.45;    // altura del campo del escudo, de 0 a 1

async function abrir(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    return await new Promise((ok, mal) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => mal(new Error("no es una imagen que pueda abrir"));
      i.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function lienzo(ancho, alto) {
  const cv = document.createElement("canvas");
  cv.width = ancho;
  cv.height = alto;
  const g = cv.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  return g;
}

/** Qué es escudo y qué es fondo: por la transparencia o vaciando desde el borde. */
export function silueta(d, W, H) {
  const n = W * H;
  const m = new Uint8Array(n);
  let transparentes = 0;
  for (let i = 0; i < n; i++) if (d[i * 4 + 3] < 128) transparentes++;
  if (transparentes > n * 0.01) {
    for (let i = 0; i < n; i++) m[i] = d[i * 4 + 3] >= 128 ? 1 : 0;
    return m;
  }
  m.fill(1);
  const ref = [0, 1, 2].map((k) => {
    const v = [0, W - 1, (H - 1) * W, n - 1].map((i) => d[i * 4 + k]).sort((a, b) => a - b);
    return (v[1] + v[2]) / 2;
  });
  const esFondo = (i) => Math.hypot(d[i * 4] - ref[0], d[i * 4 + 1] - ref[1], d[i * 4 + 2] - ref[2]) < 48;
  const pila = [];
  const ver = (i) => { if (m[i] && esFondo(i)) { m[i] = 0; pila.push(i); } };
  for (let x = 0; x < W; x++) { ver(x); ver((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { ver(y * W); ver(y * W + W - 1); }
  while (pila.length) {
    const i = pila.pop();
    const x = i % W;
    if (x > 0) ver(i - 1);
    if (x < W - 1) ver(i + 1);
    if (i >= W) ver(i - W);
    if (i < n - W) ver(i + W);
  }
  // si no quedó casi nada, el fondo no era fondo: va la imagen entera
  if (m.reduce((s, v) => s + v, 0) < n * 0.03) m.fill(1);
  return m;
}

/** Lee un PNG, JPG o SVG y lo deja recortado a su silueta. */
export async function leerEscudo(archivo) {
  const img = await abrir(archivo);
  const w0 = img.naturalWidth || ANALISIS;
  const h0 = img.naturalHeight || ANALISIS;
  const f = ANALISIS / Math.max(w0, h0);
  const W = Math.max(2, Math.round(w0 * f));
  const H = Math.max(2, Math.round(h0 * f));
  const g = lienzo(W, H);
  g.drawImage(img, 0, 0, W, H);
  const pix = g.getImageData(0, 0, W, H);
  const m = silueta(pix.data, W, H);

  let x0 = W, x1 = -1, y0 = H, y1 = -1;
  for (let i = 0; i < m.length; i++) {
    pix.data[i * 4 + 3] = m[i] ? 255 : 0;
    if (!m[i]) continue;
    const x = i % W;
    const y = (i - x) / W;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < 0) throw new Error("está vacía");
  g.putImageData(pix, 0, 0);

  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  const q = LADO / Math.max(cw, ch);
  const ancho = Math.max(4, Math.round(cw * q));
  const alto = Math.max(4, Math.round(ch * q));
  const s = lienzo(ancho, alto);
  s.drawImage(g.canvas, x0, y0, cw, ch, 0, 0, ancho, alto);
  const d = s.getImageData(0, 0, ancho, alto).data;

  const luz = [];
  for (let i = 0; i < ancho * alto; i++) {
    if (d[i * 4 + 3] >= 128) luz.push(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
  }
  luz.sort((a, b) => a - b);
  const lo = luz[Math.floor(luz.length * 0.03)] ?? 0;
  const hi = luz[Math.floor(luz.length * 0.97)] ?? 255;
  const rango = hi - lo;
  let txt = "";
  let claros = 0;
  for (let i = 0; i < ancho * alto; i++) {
    let v = 0;   // 0 es afuera; adentro, de 1 a 16 según el brillo
    if (d[i * 4 + 3] >= 128) {
      const l = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
      // de un solo color no hay dibujo que levantar
      const t = rango < 12 ? 0 : Math.max(0, Math.min(1, (l - lo) / rango));
      v = 1 + Math.round(t * 15);
      if (t > 0.5) claros++;
    }
    txt += String.fromCharCode(v);
  }
  return {
    nombre: archivo.name.replace(/\.[^.]+$/, ""), ancho, alto, datos: btoa(txt),
    // lo que más ocupa es el campo y queda abajo; lo que resalta es el resto
    invertir: claros > luz.length / 2,
  };
}

const hechos = new Map();

/** Altura de 0 a 1 de cada píxel. `calar` da sólo el dibujo, sin campo ni borde. */
export function alturas(e, calar) {
  const clave = `${calar ? 1 : 0}${e.invertir ? 1 : 0}${e.ancho}x${e.alto}:${e.datos}`;
  let h = hechos.get(clave);
  if (h) return h;
  const s = atob(e.datos);
  const { ancho, alto } = e;
  h = new Float32Array(ancho * alto);
  const dentro = (x, y) => x >= 0 && y >= 0 && x < ancho && y < alto && s.charCodeAt(y * ancho + x) > 0;
  const borde = Math.max(2, Math.round(Math.max(ancho, alto) * 0.045));
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      if (!dentro(x, y)) continue;
      let t = (s.charCodeAt(y * ancho + x) - 1) / 15;
      if (e.invertir) t = 1 - t;
      if (calar) { h[y * ancho + x] = t > 0.5 ? 1 : 0; continue; }
      let orilla = false;
      for (let k = 0; k < 16 && !orilla; k++) {
        const a = (Math.PI * k) / 8;
        orilla = !dentro(Math.round(x + borde * Math.cos(a)), Math.round(y + borde * Math.sin(a)));
      }
      h[y * ancho + x] = orilla ? 1 : FONDO + (1 - FONDO) * t;
    }
  }
  if (hechos.size > 60) hechos.clear();
  hechos.set(clave, h);
  return h;
}

/** Altura en un punto, en mm desde el centro del escudo. */
export function muestraEscudo(b, x, y, paso) {
  const { px, ancho: W, alto: H } = b;
  const leer = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 0 : px[j * W + i]);
  let suma = 0;
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const fx = ((x + (i * paso) / 3) / b.mmAncho + 0.5) * W - 0.5;
      const fy = (0.5 - (y + (j * paso) / 3) / b.mmAlto) * H - 0.5;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      suma += (leer(x0, y0) * (1 - tx) + leer(x0 + 1, y0) * tx) * (1 - ty)
        + (leer(x0, y0 + 1) * (1 - tx) + leer(x0 + 1, y0 + 1) * tx) * ty;
    }
  }
  return suma / 9;
}

/** Miniatura del relieve, para la lista del panel. */
export function miniatura(e) {
  const cv = document.createElement("canvas");
  cv.width = e.ancho;
  cv.height = e.alto;
  const g = cv.getContext("2d");
  const im = g.createImageData(e.ancho, e.alto);
  alturas(e, false).forEach((v, i) => {
    const c = 40 + 200 * v;
    im.data.set([c, c, c, v > 0 ? 255 : 0], i * 4);
  });
  g.putImageData(im, 0, 0);
  return cv;
}
