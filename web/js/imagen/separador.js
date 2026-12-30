// Ventana para marcar qué es frente y qué es fondo: tocando un objeto, por
// rango de tono en la rueda, o a pincel. Todo suma o saca de la misma máscara.

import { $, $$, h, aviso } from './comun.js';
import { hexDeLineal, linealDeByte, linealDeOklab, oklab } from './color.js';
import { limpiar } from './motor.js';
import { valorEscrito } from '../valor.js';

const LADO = 1024; // resolución de la máscara: sobra para una boquilla
const VUELTA = 360;
const vuelta = (g) => ((g % VUELTA) + VUELTA) % VUELTA;

let obrero = null, serie = 0, alProgreso = null;
const esperas = new Map();
function pedirObjeto(tarea, datos) {
  if (!obrero) {
    obrero = new Worker(new URL('./objetos.js', import.meta.url), { type: 'module' });
    obrero.onmessage = ({ data }) => {
      if ('progreso' in data) { alProgreso?.(data.progreso); return; }
      const e = esperas.get(data.id); esperas.delete(data.id);
      if ('error' in data) e.no(new Error(data.error)); else e.si(data.ok);
    };
    obrero.onerror = (e) => { for (const x of esperas.values()) x.no(new Error(e.message || 'no arrancó')); esperas.clear(); obrero = null; };
  }
  return new Promise((si, no) => { const id = ++serie; esperas.set(id, { si, no }); obrero.postMessage({ id, tarea, datos }); });
}

/**
 * @param foto    canvas con la imagen entera
 * @param previa  canvas con la máscara anterior, o null
 * @returns canvas con la máscara (blanco = frente), o null si se cancela
 */
export function separar(foto, previa) {
  const f = Math.min(1, LADO / Math.max(foto.width, foto.height));
  const W = Math.max(1, Math.round(foto.width * f)), H = Math.max(1, Math.round(foto.height * f));
  const chica = h('canvas', { width: W, height: H }), cc = chica.getContext('2d', { willReadFrequently: true });
  cc.imageSmoothingQuality = 'high'; cc.drawImage(foto, 0, 0, W, H);
  const px = cc.getImageData(0, 0, W, H).data;

  let mascara = new Uint8Array(W * H);
  if (previa) {
    const c = h('canvas', { width: W, height: H }).getContext('2d');
    c.drawImage(previa, 0, 0, W, H);
    const d = c.getImageData(0, 0, W, H).data;
    for (let i = 0; i < mascara.length; i++) mascara[i] = d[i * 4] > 127 ? 1 : 0;
  }
  const pasado = [], futuro = [];
  let modo = 'objeto', suma = true, zoom = 1, cerrado = false;

  // ------------------------------------------------ máscara
  const anotar = () => { pasado.push(mascara.slice()); if (pasado.length > 40) pasado.shift(); futuro.length = 0; };
  const poner = (m) => { mascara = m; pintar(); };
  /** La máscara `base` con `zona` sumada o sacada. */
  const combinar = (base, zona) => base.map((v, i) => (zona[i] ? (suma ? 1 : 0) : v));

  // ------------------------------------------------ dibujo
  const lienzo = h('canvas', { width: W, height: H, 'aria-label': 'Tocá la imagen para marcar el frente' }), ctx = lienzo.getContext('2d');
  const velo = new ImageData(W, H), v32 = new Uint32Array(velo.data.buffer);
  const capa = h('canvas', { width: W, height: H }), cx = capa.getContext('2d');
  let pendiente = 0;
  function pintar() {
    if (pendiente) return;
    pendiente = requestAnimationFrame(() => { pendiente = 0; dibujar(); });
  }
  function dibujar() {
    const hay = mascara.includes(1);
    const g = Math.max(1, Math.round((W / Math.max(1, lienzo.clientWidth)) * 1.2));   // borde de ~2 px en pantalla
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!hay) { v32[i] = 0; continue; }
        const m = mascara[i];
        const borde = m && ((x >= g && !mascara[i - g]) || (x < W - g && !mascara[i + g]) || (y >= g && !mascara[i - g * W]) || (y < H - g && !mascara[i + g * W]));
        v32[i] = borde ? 0xffe6b12e : m ? 0 : 0xb8160e0a;   // ABGR
      }
    }
    cx.putImageData(velo, 0, 0);
    ctx.drawImage(chica, 0, 0);
    ctx.drawImage(capa, 0, 0);
    $('#s-deshacer', dlg).disabled = !pasado.length;
    $('#s-rehacer', dlg).disabled = !futuro.length;
    $('#s-listo', dlg).disabled = !hay || !mascara.includes(0);
  }

  // ------------------------------------------------ objeto
  let foto_ = null, opciones = null; // opciones: recortes alternativos del último toque
  const estado = h('p.nota', { role: 'status' });
  const otra = h('button', { type: 'button', hidden: true, onclick: () => {
    opciones.k = (opciones.k + 1) % opciones.ms.length;
    poner(combinar(opciones.base, opciones.ms[opciones.k]));
  } }, 'Probar otro recorte');
  const olvidar = () => { opciones = null; otra.hidden = true; };
  function alistarFoto() {
    if (foto_) return foto_;
    estado.textContent = 'Preparando la imagen…';
    alProgreso = (p) => { estado.textContent = p < 1 ? `Bajando el detector de objetos, sólo la primera vez: ${Math.round(p * 100)} %` : 'Preparando la imagen…'; };
    foto_ = pedirObjeto('cargar', { px: new Uint8ClampedArray(px), W, H });
    foto_.then(() => { estado.textContent = 'Listo: tocá lo que va al frente.'; }, (e) => {
      console.error(e); foto_ = null;
      estado.textContent = 'No se pudo cargar el detector de objetos. Necesita internet la primera vez. Mientras tanto podés usar Color o Pincel.';
    });
    return foto_;
  }
  async function tocarObjeto(x, y) {
    try { await alistarFoto(); } catch { return; }
    estado.textContent = 'Buscando el objeto…';
    try {
      const ms = await pedirObjeto('tocar', { x, y });
      if (cerrado) return;
      anotar();
      opciones = { ms, k: 0, base: mascara.slice() };
      poner(combinar(mascara, ms[0]));
      otra.hidden = false;
      estado.textContent = 'Tocá otra parte para seguir, o probá otro recorte si no era eso.';
    } catch (e) { console.error(e); estado.textContent = 'No se pudo recortar ahí. Probá en otro punto.'; }
  }

  // ------------------------------------------------ color
  const rango = { desde: 20, hasta: 80, sat: 5 };
  let tonos = null, baseColor = null;
  function medirTonos() {
    if (tonos) return;
    tonos = { h: new Float32Array(W * H), c: new Float32Array(W * H) };
    for (let i = 0; i < W * H; i++) {
      const [, a, b] = oklab(linealDeByte(px[i * 4]), linealDeByte(px[i * 4 + 1]), linealDeByte(px[i * 4 + 2]));
      tonos.h[i] = vuelta((Math.atan2(b, a) * 180) / Math.PI);
      tonos.c[i] = px[i * 4 + 3] > 127 ? Math.hypot(a, b) * 100 : 0;
    }
  }
  function aplicarColor() {
    medirTonos();
    // Mientras se ajusta el rango se rehace desde donde estaba, no se acumula
    if (!baseColor) { anotar(); baseColor = mascara.slice(); }
    const ancho = vuelta(rango.hasta - rango.desde) || VUELTA;
    const zona = Int16Array.from(tonos.h, (t, i) => (tonos.c[i] >= rango.sat && vuelta(t - rango.desde) <= ancho ? 1 : 0));
    limpiar(zona, W, H, 60);
    poner(combinar(baseColor, zona));
  }
  const R = 78;
  const manija = (k, nombre) => h('button.manija', { type: 'button', role: 'slider', 'aria-label': nombre, 'aria-valuemin': 0, 'aria-valuemax': 359,
    onpointerdown: (e) => { e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault(); e.currentTarget.focus(); },
    onpointermove: (e) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const r = rueda.getBoundingClientRect();
      rango[k] = vuelta(Math.round((Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2)) * 180) / Math.PI));
      ponerRueda(); aplicarColor();
    },
    onkeydown: (e) => {
      const d = { ArrowRight: 2, ArrowUp: 2, ArrowLeft: -2, ArrowDown: -2 }[e.key];
      if (!d) return;
      e.preventDefault(); rango[k] = vuelta(rango[k] + d); ponerRueda(); aplicarColor();
    } });
  const mDesde = manija('desde', 'Desde qué tono'), mHasta = manija('hasta', 'Hasta qué tono');
  const colorDe = (g, L = 0.74, c = 0.14) => hexDeLineal(linealDeOklab(L, c * Math.cos((g * Math.PI) / 180), c * Math.sin((g * Math.PI) / 180)));
  const aro = h('div.aro', { style: `background:conic-gradient(${Array.from({ length: 25 }, (_, i) => colorDe(i * 15)).join(',')})` });
  const sombra = h('div.aro.sombra');
  const rueda = h('div.rueda', {}, aro, sombra, mDesde, mHasta);
  function ponerRueda() {
    for (const [m, k] of [[mDesde, 'desde'], [mHasta, 'hasta']]) {
      const a = (rango[k] * Math.PI) / 180;
      m.style.cssText = `left:${90 + R * Math.sin(a)}px;top:${90 - R * Math.cos(a)}px;background:${colorDe(rango[k])}`;
      m.setAttribute('aria-valuenow', rango[k]);
    }
    const ancho = vuelta(rango.hasta - rango.desde);
    sombra.style.background = `conic-gradient(from ${rango.desde}deg, transparent ${ancho}deg, #0d1622cc ${ancho}deg)`;
  }
  const APAGADOS = 'Ignorar los colores apagados';
  const ponerSat = (v) => { rango.sat = v; sat.value = v; satEscrito.ver(); aplicarColor(); };
  const sat = h('input', { type: 'range', min: 0, max: 20, step: 0.5, value: rango.sat, 'aria-label': APAGADOS, oninput: (e) => ponerSat(+e.target.value) });
  const satEscrito = valorEscrito({ min: 0, max: 20, step: 0.5, nombre: APAGADOS, leer: () => rango.sat, poner: ponerSat });
  function tocarColor(x, y) {
    medirTonos();
    // El promedio de alrededor: un píxel solo puede ser ruido
    let a = 0, b = 0, n = 0;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      const u = Math.round(x) + i, v = Math.round(y) + j;
      if (u < 0 || v < 0 || u >= W || v >= H) continue;
      const k = v * W + u, t = (tonos.h[k] * Math.PI) / 180;
      a += tonos.c[k] * Math.cos(t); b += tonos.c[k] * Math.sin(t); n++;
    }
    const c = Math.hypot(a, b) / n;
    if (c < 2) { aviso('Ese punto es casi gris y no tiene tono. Para eso usá Objeto o Pincel.'); return; }
    const g = Math.round(vuelta((Math.atan2(b, a) * 180) / Math.PI));
    rango.desde = vuelta(g - 22); rango.hasta = vuelta(g + 22);
    rango.sat = Math.min(rango.sat, Math.max(0, Math.floor(c / 2)));
    sat.value = rango.sat; satEscrito.ver();
    baseColor = null;
    ponerRueda(); aplicarColor();
  }

  // ------------------------------------------------ pincel
  const tam = h('input', { type: 'range', min: 4, max: 200, step: 1, value: 40, 'aria-label': 'Tamaño', oninput: () => tamEscrito.ver() });
  const tamEscrito = valorEscrito({ min: 4, max: 200, step: 1, nombre: 'Tamaño', leer: () => +tam.value, poner: (v) => { tam.value = v; } });
  const punta = h('div.punta', { hidden: true });
  function trazo(x0, y0, x1, y1) {
    const r = tam.value / 2, n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / Math.max(1, r / 3)));
    for (let k = 0; k <= n; k++) {
      const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n;
      for (let v = Math.max(0, Math.ceil(y - r)); v <= Math.min(H - 1, y + r); v++) {
        const a = Math.sqrt(Math.max(0, r * r - (v - y) ** 2));
        mascara.fill(suma ? 1 : 0, v * W + Math.max(0, Math.ceil(x - a)), v * W + Math.max(0, Math.min(W, Math.floor(x + a) + 1)));
      }
    }
    pintar();
  }

  const donde = (e) => { const r = lienzo.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
  let ultimo = null;
  lienzo.onpointerdown = (e) => {
    if (e.button) return;
    const [x, y] = donde(e);
    if (modo === 'objeto') tocarObjeto(x, y);
    else if (modo === 'color') tocarColor(x, y);
    else { lienzo.setPointerCapture(e.pointerId); anotar(); ultimo = [x, y]; trazo(x, y, x, y); }
  };
  lienzo.onpointermove = (e) => {
    if (modo !== 'pincel') return;
    const r = lienzo.getBoundingClientRect(), d = (tam.value * r.width) / W, z = hoja.getBoundingClientRect();
    punta.hidden = false;
    punta.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - z.left}px;top:${e.clientY - z.top}px`;
    if (ultimo) { const q = donde(e); trazo(...ultimo, ...q); ultimo = q; }
  };
  lienzo.onpointerup = lienzo.onpointercancel = () => { ultimo = null; };
  lienzo.onpointerleave = () => { punta.hidden = true; };

  // ------------------------------------------------ ventana
  const hoja = h('div.s-hoja', {}, lienzo, punta), escena = h('div.s-escena', {}, hoja);
  function encajar() {
    const w = escena.clientWidth - 24, alto = escena.clientHeight - 24;
    hoja.style.width = Math.max(40, Math.floor(Math.min(w, (alto * W) / H) * zoom)) + 'px';
    pintar();
  }
  const acercar = (k) => { zoom = Math.max(1, Math.min(6, zoom * k)); encajar(); };
  const boton = (id, texto, fn, titulo) => h('button', { type: 'button', id, title: titulo, onclick: fn }, texto);
  const grupo = (nombre, clave, ops) => h('div.segmentos', { role: 'group', 'aria-label': nombre }, ops.map(([v, t]) => h('button', { type: 'button', [`data-${clave}`]: v }, t)));
  const soltar = () => { baseColor = null; olvidar(); };
  const ir = (desde, hacia) => { if (!desde.length) return; hacia.push(mascara); soltar(); poner(desde.pop()); };

  const dlg = h('dialog.dlg.separador', { 'aria-label': 'Separar frente y fondo' },
    h('header', {}, h('h2', {}, 'Separar frente y fondo'), h('button.icono', { type: 'button', 'aria-label': 'Cerrar', onclick: () => dlg.close() }, '×')),
    h('div.s-cuerpo', {},
      h('div.s-lado', {},
        grupo('Herramienta', 'modo', [['objeto', 'Objeto'], ['color', 'Color'], ['pincel', 'Pincel']]),
        grupo('Qué hace', 'suma', [['1', '+ Sumar'], ['0', '− Sacar']]),
        h('div', { 'data-de': 'objeto' }, h('p', {}, 'Tocá un objeto y se marca entero. Tocá otros para sumarlos.'), estado, otra),
        h('div', { 'data-de': 'color' }, h('p', {}, 'Tocá un color en la imagen, o mové los dos puntos para elegir el rango de tonos.'), rueda,
          h('label', {}, APAGADOS, satEscrito.nodo, sat)),
        h('div', { 'data-de': 'pincel' }, h('p', {}, 'Pintá para retocar lo que falte o sobre.'), h('label', {}, 'Tamaño', tamEscrito.nodo, tam)),
        h('div.botones.par', {},
          boton('s-deshacer', 'Deshacer', () => ir(pasado, futuro), 'Ctrl + Z'), boton('s-rehacer', 'Rehacer', () => ir(futuro, pasado), 'Ctrl + Y'),
          boton('s-invertir', 'Invertir', () => { soltar(); anotar(); poner(mascara.map((v) => 1 - v)); }, 'Lo marcado pasa a ser fondo'),
          boton('s-borrar', 'Empezar de nuevo', () => { soltar(); anotar(); poner(new Uint8Array(W * H)); }))),
      h('div.s-vista', {}, escena, h('div.s-zoom', {}, boton('s-menos', '−', () => acercar(1 / 1.4), 'Alejar'), boton('s-mas', '+', () => acercar(1.4), 'Acercar')))),
    h('footer', {}, h('p.nota', {}, 'Lo iluminado es el frente. Se imprime encima del fondo, con sus propios colores.'),
      boton('s-cancelar', 'Cancelar', () => dlg.close()), h('button.primario', { type: 'button', id: 's-listo', onclick: () => { salida = terminar(); dlg.close(); } }, 'Separar')));
  let salida = null;
  function terminar() {
    const c = h('canvas', { width: W, height: H }), im = new ImageData(W, H);
    for (let i = 0; i < mascara.length; i++) im.data.set(mascara[i] ? [255, 255, 255, 255] : [0, 0, 0, 255], i * 4);
    c.getContext('2d').putImageData(im, 0, 0);
    return c;
  }
  function elegirModo(m) {
    modo = m; soltar();
    for (const b of $$('[data-modo]', dlg)) b.setAttribute('aria-pressed', String(b.dataset.modo === m));
    for (const d of $$('[data-de]', dlg)) d.hidden = d.dataset.de !== m;
    lienzo.style.cursor = m === 'pincel' ? 'none' : 'crosshair';
    punta.hidden = true;
    if (m === 'objeto') alistarFoto().catch(() => {});
  }
  function elegirSuma(v) {
    suma = v; soltar();
    for (const b of $$('[data-suma]', dlg)) b.setAttribute('aria-pressed', String((b.dataset.suma === '1') === v));
  }
  for (const b of $$('[data-modo]', dlg)) b.onclick = () => elegirModo(b.dataset.modo);
  for (const b of $$('[data-suma]', dlg)) b.onclick = () => elegirSuma(b.dataset.suma === '1');
  dlg.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) ir(pasado, futuro); else if (k === 'y' || k === 'z') ir(futuro, pasado); else return;
    e.preventDefault(); e.stopPropagation();
  });

  return new Promise((si) => {
    const mirar = new ResizeObserver(encajar);
    dlg.onclose = () => { cerrado = true; alProgreso = null; mirar.disconnect(); dlg.remove(); si(salida); };
    document.body.append(dlg);
    ponerRueda(); elegirSuma(true);
    dlg.showModal();
    mirar.observe(escena);
    elegirModo('objeto');
  });
}
