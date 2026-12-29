import {
  $, h, fmt, aviso, descargar, pedir, recalculador, candidatos, elegirFilamento, nombreFil, enlazar, llenarImpresoras,
  Imagen, entradaDeImagen, Pantalla, IMPRESORAS, guardarLocal, leerLocal, conBoton, retomar, habilitar, leerProyecto,
} from './comun.js';
import { VisorCuadro } from './visor-cuadro.js';
import { autoguardado } from './guardado.js';
import { LABIO } from './laminas.js';
import { masParecido, oklabDeHex } from './color.js';

const NEGRO = { id: '10101', tipo: 'PLA Basic', nombre: 'Negro', hex: '#000000' };
const BLANCO = { id: '10100', tipo: 'PLA Basic', nombre: 'Blanco jade', hex: '#FFFFFF' };
const INICIAL = {
  n: 6, orden: 'oscuros', soloMios: false, modo: 'paspartu', ancho: 160, alto: 200, marco: 15, colgar: true,
  aire: 3, lamina: 1.2, vuelo: 2, escalon: 0, zoom: 1, x: 50, y: 50, brillo: 0, contraste: 0, saturacion: 0, fondoHex: '#FFFFFF',
  suave: 1, pieza: 4, pernos: true, impresora: 'p2s', h: 0.2, celda: 0.25,
};
const PREFERENCIAS = ['orden', 'soloMios', 'modo', 'marco', 'colgar', 'aire', 'lamina', 'vuelo', 'escalon', 'suave', 'pieza', 'pernos', 'impresora', 'h', 'celda'];
const estado = { ...INICIAL, ...leerLocal('forge.cuadros', {}) };
let colorCaja = NEGRO;
let laminas = [];  // de atrás hacia adelante: {id, tipo: 'color'|'extra'|'marco', color, lab, hex, parte, centro, fil, manual}
let puntos = [];   // zonas movidas a mano: {x, y, id}
let base = null;   // imagen ya separada en colores
let ultimo = null; // lo último armado
let trayendo = null, serie = 0, respetarOrden = false;

/** Vista 2D con la sombra que cada lámina tira sobre las de atrás. */
class PantallaCuadro extends Pantalla {
  crearVisor(caja) { return new VisorCuadro(caja); }
  async armar3d(d) { return d.piezas; }
  simular({ cls, W, H, hexes, sombra }) {
    const img = new ImageData(W, H), u = new Uint32Array(img.data.buffer), n = hexes.length;
    const tono = (hex, f) => { const v = parseInt(hex.slice(1), 16), c = (k) => Math.round(((v >> k) & 255) * f); return (0xff000000 | (c(0) << 16) | (c(8) << 8) | c(16)) >>> 0; };
    const luz = hexes.map((x) => tono(x, 1)), osc = hexes.map((x) => tono(x, 0.62));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, k = cls[i];
      if (k < 0) continue;
      let tapa = false;
      for (let m = 1; m < n - k && !tapa; m++) {
        const a = x - Math.round(m * sombra * 0.7), b = y - Math.round(m * sombra);
        if (a < 0 || b < 0) break;
        tapa = cls[b * W + a] >= k + m;
      }
      u[i] = tapa ? osc[k] : luz[k];
    }
    return img;
  }
}

const imagen = new Imagen('cuadro_');
const pantalla = new PantallaCuadro($('#pantalla'));
llenarImpresoras($('#impresora'));
const anotar = autoguardado('cuadros', () => ({ nombre: imagen.nombre, elegido: imagen.elegido, estado: { ...estado }, colorCaja, laminas, puntos, blob: imagen.blob }));
imagen.conNombre(anotar);

const activas = () => laminas.filter((l) => l.tipo !== 'marco' || estado.modo === 'paspartu');

/** La imagen sobre la grilla. Con caja va sólo en la parte que queda adentro. */
function encuadrada(W, H, medidas) {
  const m = medidas.modo === 'caja' ? Math.round((medidas.marco - LABIO) / medidas.celda) : 0;
  const c = h('canvas', { width: W, height: H }), ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(imagen.encuadrar(Math.max(1, W - 2 * m), Math.max(1, H - 2 * m), medidas), m, m);
  return c;
}

const VALOR = { oscuros: (l) => -l.lab[0], claros: (l) => l.lab[0], centro: (l) => l.centro };
function ordenar() {
  const v = VALOR[estado.orden], marco = laminas.find((l) => l.tipo === 'marco');
  laminas = [...laminas.filter((l) => l !== marco).sort((a, b) => v(a) - v(b)), marco];
}

const separar = recalculador(async () => {
  if (!imagen.lienzo) return;
  const medidas = { ...estado }, { celda } = medidas;
  const W = Math.round(medidas.ancho / celda), H = Math.round(medidas.alto / celda);
  const original = encuadrada(W, H, medidas);
  const r = await pedir('colorearCuadro', {
    pix: original.getContext('2d').getImageData(0, 0, W, H).data, W, H, celda, n: medidas.n, p: { ...medidas, detalle: 0.8, rellenar: true },
  });
  // Si salieron los mismos colores se conserva el orden y lo elegido a mano
  const lista = candidatos(medidas.soloMios), viejas = laminas.filter((l) => l.tipo === 'color');
  const nuevas = r.colores.map((c, color) => {
    const v = viejas.find((a) => Math.hypot(a.lab[0] - c.lab[0], a.lab[1] - c.lab[1], a.lab[2] - c.lab[2]) < 0.05);
    if (v) viejas.splice(viejas.indexOf(v), 1);
    return { id: v?.id || 'c' + ++serie, tipo: 'color', color, ...c, fil: v?.manual ? v.fil : masParecido(c.lab, lista), manual: !!v?.manual, vieja: v };
  });
  const iguales = laminas.length && !viejas.length && nuevas.every((l) => l.vieja);
  const marco = laminas.find((l) => l.tipo === 'marco') || { id: 'marco', tipo: 'marco', fil: BLANCO };
  if (iguales) laminas = laminas.map((l) => nuevas.find((x) => x.id === l.id) || l);
  else {
    if (respetarOrden && laminas.length) aviso('Cambiaron los colores, así que volví a ordenar las láminas.');
    laminas = [...nuevas, marco];
    puntos = []; respetarOrden = false;
    ordenar();
  }
  for (const l of laminas) delete l.vieja;
  base = { ...r, W, H, celda, original };
  await armar();
});

async function armar() {
  if (!base) return;
  const medidas = { ...estado, celda: base.celda }, lista = activas(), { W, H, celda, cls, original } = base;
  const niveles = [];
  lista.forEach((l, k) => { if (l.tipo === 'color') niveles[l.color] = k; });
  const r = await pedir('armarCuadro', {
    cls, W, H, celda, p: medidas, niveles, n: lista.length, nivelMarco: lista.findIndex((l) => l.tipo === 'marco'),
    puntos: puntos.map((q) => ({ ...q, nivel: lista.findIndex((l) => l.id === q.id) })).filter((q) => q.nivel >= 0),
  });
  ultimo = { ...r, W, H, celda, medidas, lista, original };
  mostrar();
}
const rearmar = recalculador(armar);

const filDe = (p) => (p.lamina < 0 ? colorCaja : ultimo.lista[p.lamina].fil);
const nombrePieza = (p) => (p.lamina < 0 ? 'Marco' : `Lámina ${ultimo.piezas.indexOf(p) + 1}`);

function mostrar() {
  const { nivel, W, H, celda, medidas, piezas, lista, total, sueltas, cuelga, original } = ultimo;
  // En 2D la caja es una clase más, por delante de todo
  let cls = nivel;
  const hexes = lista.map((l) => l.fil.hex);
  if (medidas.modo === 'caja') {
    const m = medidas.marco / celda;
    cls = Int16Array.from(nivel, (v, i) => { const x = i % W, y = (i - x) / W; return Math.min(x + 0.5, y + 0.5, W - x - 0.5, H - y - 0.5) < m ? hexes.length : v; });
    hexes.push(colorCaja.hex);
  }
  pantalla.poner({
    cls, W, H, celda, hexes, original, ancho: medidas.ancho, alto: medidas.alto, sombra: ((medidas.aire + medidas.lamina) * 0.3) / celda,
    piezas: piezas.map((p) => ({ ...p, hex: filDe(p).hex })),
  });
  $('#cuantas').textContent = `${piezas.length} para imprimir`;
  const g = piezas.reduce((s, p) => s + p.gramos, 0), n = piezas.reduce((s, p) => s + p.piezas, 0);
  $('#datos').replaceChildren(...[
    ['Tamaño', `${fmt(medidas.ancho)} × ${fmt(medidas.alto)} mm`], ['Profundidad', fmt(total, 1) + ' mm'], ['Láminas', String(piezas.length)],
    ['Piezas sueltas', String(n)], ['Filamento', `unos ${fmt(g, 0)} g`],
  ].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));
  const imp = IMPRESORAS[medidas.impresora], al = [];
  if (medidas.ancho > imp.ancho || medidas.alto > imp.fondo) al.push(`No entra en la cama de la ${imp.nombre} (${imp.ancho} × ${imp.fondo} mm).`);
  if (medidas.pernos && sueltas) al.push(`${sueltas === 1 ? 'Hay 1 pieza' : `Hay ${sueltas} piezas`} sin lugar para el perno: ${sueltas === 1 ? 'se ubica' : 'se ubican'} a ojo. Subí “Pieza más chica” para tener menos.`);
  if (n > 60) al.push(`Son ${n} piezas para pegar. Con menos colores, o más “Suavizar” y “Pieza más chica”, el armado es más fácil.`);
  if (medidas.colgar && !cuelga && medidas.modo === 'paspartu') al.push('Para el agujero de colgar hacen falta un marco de 14 mm o más, 2,4 mm de aire y que el marco no sea la lámina de atrás.');
  if (medidas.colgar && !cuelga && medidas.modo === 'caja') al.push('Para el agujero de colgar hace falta un marco de 11 mm o más.');
  $('#alertas').replaceChildren(...al.map((t) => h('p.alerta', {}, t)));
  pintarLaminas();
  habilitar('#exportar', '#exportar-stl', '#guardar');
  imagen.lista.then(anotar);
}

// ---------------------------------------------------------------- panel

function traer(id) {
  trayendo = id;
  document.body.classList.toggle('eligiendo', !!id);
  $('#ayuda-zona').textContent = id ? 'Tocá en la imagen lo que quieras pasar a la lámina marcada.' : '';
  if (id && pantalla.modo !== '2d') pantalla.cambiar('2d');
  pintarLaminas();
}

function pintarLaminas() {
  const lista = activas();
  const mover = (l, d) => {
    const i = laminas.indexOf(l), j = laminas.indexOf(lista[lista.indexOf(l) + d]);
    [laminas[i], laminas[j]] = [laminas[j], laminas[i]];
    respetarOrden = true;
    pintarLaminas(); rearmar();
  };
  $('#laminas').replaceChildren(...lista.map((l, k) => {
    const visible = ultimo?.lista.includes(l) ? ultimo.visibles[ultimo.lista.indexOf(l)] : 1;
    const que = l.tipo === 'marco' ? 'Marco' : l.tipo === 'extra' && !visible ? 'Vacía' : visible ? fmt(visible * 100, visible < 0.1 ? 1 : 0) + ' % a la vista' : 'Tapada, no se imprime';
    return h('li' + (visible ? '' : '.oculta'), {},
      h('button.muestra', { type: 'button', style: 'background:' + l.fil.hex, title: 'Cambiar filamento', 'aria-label': 'Cambiar ' + nombreFil(l.fil), onclick: async () => {
        const f = await elegirFilamento({ actual: l.fil });
        if (f) { l.fil = f; l.manual = true; if (ultimo) mostrar(); }
      } }),
      h('div.quien', {}, h('b', {}, nombreFil(l.fil)), h('small', {}, que)),
      h('div.acciones', {},
        l.tipo !== 'marco' && h('button.traer', { type: 'button', 'aria-pressed': String(trayendo === l.id), onclick: () => traer(trayendo === l.id ? null : l.id) }, 'Traer zona'),
        l.tipo === 'extra' && h('button.icono', { type: 'button', title: 'Quitar lámina', 'aria-label': 'Quitar lámina', onclick: () => {
          laminas = laminas.filter((x) => x !== l); puntos = puntos.filter((q) => q.id !== l.id);
          if (trayendo === l.id) traer(null);
          pintarLaminas(); rearmar();
        } }, '×'),
        h('button.icono', { type: 'button', disabled: k === lista.length - 1, title: 'Traer adelante', 'aria-label': `Traer adelante ${nombreFil(l.fil)}`, onclick: () => mover(l, 1) }, '↑'),
        h('button.icono', { type: 'button', disabled: k === 0, title: 'Mandar atrás', 'aria-label': `Mandar atrás ${nombreFil(l.fil)}`, onclick: () => mover(l, -1) }, '↓')));
  }).reverse());
  $('#deshacer-zona').disabled = !puntos.length;
}

function pintarMarco() {
  $('#nota-marco').hidden = estado.modo !== 'paspartu';
  $('#campo-marco').hidden = $('#campo-colgar').hidden = estado.modo === 'sin';
  $('#color-caja').replaceChildren(...(estado.modo !== 'caja' ? [] : ['Color de la caja',
    h('button.fil-boton', { type: 'button', 'aria-label': 'Color de la caja: ' + nombreFil(colorCaja), onclick: async () => {
      const f = await elegirFilamento({ actual: colorCaja });
      if (f) { colorCaja = f; pintarMarco(); if (ultimo) mostrar(); }
    } }, h('span.muestra', { style: 'background:' + colorCaja.hex }), nombreFil(colorCaja))]));
}

// Lo que cambia la separación de colores; el resto sólo rearma las piezas
const DE_IMAGEN = ['n', 'soloMios', 'ancho', 'alto', 'zoom', 'x', 'y', 'brillo', 'contraste', 'saturacion', 'fondoHex', 'suave', 'pieza', 'celda'];
const refrescar = enlazar($('#panel'), estado, (k) => {
  guardarLocal('forge.cuadros', Object.fromEntries(PREFERENCIAS.map((x) => [x, estado[x]])));
  if (k === 'modo') pintarMarco();
  // Si se corre la imagen, las zonas marcadas ya no caen donde estaban
  if (['zoom', 'x', 'y', 'ancho', 'alto'].includes(k) && puntos.length) { puntos = []; aviso('Al cambiar el encuadre se borraron las zonas movidas a mano.'); }
  if (k === 'orden' && laminas.length) { respetarOrden = false; ordenar(); }
  if (DE_IMAGEN.includes(k) || (k === 'modo') || (k === 'marco' && estado.modo === 'caja')) separar(); else rearmar();
});
$('#mis').onclick = async () => { await elegirFilamento({ soloMarcar: true }); if (estado.soloMios) separar(); };
$('#agregar').onclick = async () => {
  if (!base) return;
  const f = await elegirFilamento();
  if (!f) return;
  const l = { id: 'e' + ++serie, tipo: 'extra', fil: f, manual: true, lab: oklabDeHex(f.hex), centro: 0 };
  const m = laminas.findIndex((x) => x.tipo === 'marco');
  laminas.splice(m === laminas.length - 1 ? m : laminas.length, 0, l);
  await rearmar();
  traer(l.id);
};
$('#deshacer-zona').onclick = () => { puntos.pop(); rearmar(); };
$('#lienzo').addEventListener('click', (e) => {
  if (!trayendo || !base || pantalla.modo !== '2d') return;
  // El lienzo se ve con object-fit: contain
  const c = e.currentTarget, r = c.getBoundingClientRect(), f = Math.min(r.width / c.width, r.height / c.height);
  const x = ((e.clientX - r.left - (r.width - c.width * f) / 2) / f) / c.width, y = ((e.clientY - r.top - (r.height - c.height * f) / 2) / f) / c.height;
  if (x < 0 || y < 0 || x >= 1 || y >= 1) return;
  puntos.push({ x, y, id: trayendo });
  rearmar();
});
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && trayendo && !$('dialog[open]')) traer(null); });

// ---------------------------------------------------------------- entrada

function estrenar() {
  const a = imagen.aspecto, LADO = Math.min(200, IMPRESORAS[estado.impresora].ancho - 6);
  Object.assign(estado, { zoom: 1, x: 50, y: 50, brillo: 0, contraste: 0, saturacion: 0,
    ancho: Math.max(60, Math.round(a >= 1 ? LADO : LADO * a)), alto: Math.max(60, Math.round(a >= 1 ? LADO / a : LADO)) });
  laminas = []; puntos = []; respetarOrden = false;
  traer(null); refrescar();
  return separar();
}
entradaDeImagen($('#pantalla'), $('#archivo'), async (blob, nombre) => {
  try { await imagen.cargar(blob, nombre); } catch (e) { aviso('No se pudo abrir: ' + e.message, 'error'); return; }
  estrenar();
});
$('#ejemplo').onclick = async () => {
  imagen.desdeLienzo(960, 1200, bosque, 'ejemplo');
  await estrenar();
  // Los pinos de adelante se salen del marco, para que se vea que se puede
  laminas.splice(-2, 2, laminas.at(-1), laminas.at(-2));
  rearmar();
};

function bosque(c, W, H) {
  const s = W / 100, lleno = (k, f) => { c.fillStyle = k; c.beginPath(); f(); c.fill(); };
  const loma = (k, y, a, b, fase) => lleno(k, () => { c.moveTo(0, H); for (let x = 0; x <= 100; x += 0.5) c.lineTo(x * s, (y + Math.sin(x / a + fase) * b + Math.sin(x / a / 2.3 + fase * 2) * b) * s); c.lineTo(W, H); });
  const pino = (k, x, y, t) => lleno(k, () => { for (const [a, b] of [[0, -1], [0.2, -0.62], [0.11, -0.62], [0.29, -0.28], [0.16, -0.28], [0.37, 0.1], [0.07, 0.1], [0.07, 0.5], [-0.07, 0.5], [-0.07, 0.1], [-0.37, 0.1], [-0.16, -0.28], [-0.29, -0.28], [-0.11, -0.62], [-0.2, -0.62]]) c.lineTo((x + a * t) * s, (y + b * t) * s); });
  c.fillStyle = '#f7a58c'; c.fillRect(0, 0, W, H);
  lleno('#ffe9b8', () => c.arc(62 * s, 40 * s, 17 * s, 0, 7));
  loma('#d9627a', 62, 9, 5, 1); loma('#8a4a8f', 78, 13, 5, 3.4); loma('#4a3a78', 94, 11, 4, 0.6);
  for (const [x, y, t] of [[25, 88, 34], [83, 91, 26], [50, 92, 22]]) pino('#4a3a78', x, y, t);
  loma('#171a38', 106, 15, 3, 2);
  for (const [x, y, t] of [[13, 102, 44], [89, 104, 38], [36, 106, 24], [66, 107, 22]]) pino('#171a38', x, y, t);
}

// ---------------------------------------------------------------- salida

function textoGuia() {
  const { medidas, piezas, total } = ultimo, caja = medidas.modo === 'caja';
  return [`Cuadro · ${imagen.nombre}`, '',
    `Tamaño: ${fmt(medidas.ancho)} × ${fmt(medidas.alto)} mm, ${fmt(total, 1)} mm de profundidad`,
    `Altura de capa: ${fmt(medidas.h)} mm (primera capa: 0,2 mm)`, '',
    'Imprimí cada archivo tal como viene: la cara va contra la cama, sin soportes.', '',
    'Orden, de atrás hacia adelante:', '',
    ...piezas.map((p) => `  ${nombrePieza(p)}: ${nombreFil(filDe(p))} (${filDe(p).hex}), ${p.piezas === 1 ? '1 pieza' : p.piezas + ' piezas'}, ${fmt(p.alto, 1)} mm de alto`), '',
    'Armado:',
    '  1. Apoyá la lámina 1 con la cara hacia arriba.',
    `  2. Pegá encima la que sigue, una por una.${medidas.pernos ? ' Los pernos de atrás entran en los agujeros de la anterior.' : ''}`,
    ...(caja ? ['  3. Meté todo en el marco desde atrás y pegá el borde de la lámina 1.'] : []),
  ].join('\r\n') + '\r\n';
}
async function exportar(formato) {
  await separar();
  const { piezas, medidas } = ultimo;
  const { blob } = await pedir('exportarCuadro', {
    formato, titulo: 'Cuadro ' + imagen.nombre, h: medidas.h, impresora: IMPRESORAS[medidas.impresora], guia: textoGuia(), miniatura: await pantalla.miniatura(),
    piezas: piezas.map((p, i) => { const f = filDe(p); return { nombre: `${nombrePieza(p)} · ${nombreFil(f)}`, archivo: `${imagen.archivo}_${i + 1}_${p.lamina < 0 ? 'marco' : 'lamina'}_${f.hex.slice(1)}`, hex: f.hex, vert: p.vert, tri: p.tri }; }),
  });
  descargar(blob, imagen.archivo + (formato === '3mf' ? '.3mf' : '_stl.zip'));
  aviso(`Listo: ${piezas.length} láminas, ${fmt(blob.size / 1048576, 1)} MB.`);
}
$('#exportar').onclick = (e) => conBoton(e.currentTarget, 'Armando el 3MF…', () => exportar('3mf'));
$('#exportar-stl').onclick = (e) => conBoton(e.currentTarget, 'Armando los STL…', () => exportar('stl'));

$('#guardar').onclick = () => {
  const datos = { app: 'cuadros', version: 1, nombre: imagen.nombre, elegido: imagen.elegido, estado, colorCaja, laminas, puntos, imagen: imagen.lienzo.toDataURL('image/png') };
  descargar(new Blob([JSON.stringify(datos)], { type: 'application/json' }), imagen.archivo + '.forge.json');
};
async function abrir(d, blob) {
  await imagen.cargar(blob, d.nombre + '.');
  imagen.nombrar(d.elegido);
  for (const k of Object.keys(INICIAL)) if (typeof d.estado?.[k] === typeof INICIAL[k]) estado[k] = d.estado[k];
  colorCaja = d.colorCaja || NEGRO;
  laminas = d.laminas; puntos = d.puntos || [];
  serie = Math.max(0, ...laminas.map((l) => parseInt(l.id.slice(1), 10) || 0));
  respetarOrden = true;
  traer(null); refrescar(); pintarMarco();
  await separar();
}
$('#abrir').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const d = await leerProyecto(f, 'cuadros');
    await abrir(d, await (await fetch(d.imagen)).blob());
  } catch (err) { aviso('No se pudo abrir el proyecto: ' + err.message, 'error'); }
};
pintarMarco();
retomar('cuadros', imagen, abrir);
