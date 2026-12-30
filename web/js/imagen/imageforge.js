import {
  $, $$, h, fmt, todos, mios, aviso, descargar, pedir, recalculador, candidatos, elegirFilamento, guardarCobertura, porId, nombreFil,
  enlazar, llenarImpresoras, unificar, gramos, Imagen, entradaDeImagen, Pantalla, IMPRESORAS, guardarLocal, leerLocal, hexDeLineal, conBoton, retomar, habilitar, leerProyecto,
} from './comun.js';
import { escribible } from '../valor.js';
import { ubicar } from './exportar.js';
import { autoguardado } from './guardado.js';
import { PALETAS, repartirCapas, resolverPaleta } from './paletas.js';
import { separar } from './separador.js';
import { ajustarAltura, apilar, capasQueTapan, coloresPila, columnasRelieve, redondear, PRIMERA_CAPA } from './motor.js';

const INICIAL = {
  ancho: 160, alto: 120, proporcion: true, forma: 'rect', radio: 8, base: 1, h: 0.08, celda: 0.25, detalle: 0.4,
  mezcla: 'nitido', marco: 0, marcoFil: 0, brillo: 0, contraste: 0, saturacion: 0, zoom: 1, x: 50, y: 50,
  transparente: 'recortar', fondoHex: '#FFFFFF', quitarFondo: false, tolerancia: 12,
  impresora: 'p2s', maxCapas: 20, nColores: 0, soloMios: false,
  modo: 'color', invertir: false, paleta: 'auto',
};
const PREFERENCIAS = ['base', 'h', 'celda', 'detalle', 'impresora', 'maxCapas', 'soloMios'];
const estado = { ...INICIAL, ...leerLocal('forge.imageforge', {}) };
let pila = [];
let hasta = null; // capas visibles, null = todas
let ultimo = null; // último resultado del worker

// Con la imagen separada, `pila` y los colores de `estado` son los de la parte
// que se está editando; los de la otra esperan acá.
let mascara = null; // canvas: blanco = frente
let activa = 'fondo', otra = null;
const DE_PARTE = ['modo', 'invertir', 'paleta'];

const imagen = new Imagen();
const pantalla = new Pantalla($('#pantalla'));
llenarImpresoras($('#impresora'));
const anotar = autoguardado('imageforge', () => ({ nombre: imagen.nombre, elegido: imagen.elegido, estado: { ...estado }, pila, division: division(), blob: imagen.blob }));
imagen.conNombre(anotar);

const parteActual = () => ({ pila, modo: estado.modo, invertir: estado.invertir, paleta: estado.paleta, automatica });
/** Fondo y, si hay, frente: en el orden en que se imprimen. */
const partes = () => (!otra ? [parteActual()] : activa === 'fondo' ? [parteActual(), otra] : [otra, parteActual()]);
const completas = () => partes().every((q) => q.pila.length);
const region = () => (otra && activa === 'frente' ? 1 : 0);
const division = () => (mascara ? { activa, otra, mascara: mascara.toDataURL('image/png') } : null);
const celdaReal = () => (estado.mezcla === 'nitido' ? estado.celda : Math.max(0.6, estado.celda));
const zBase = () => ajustarAltura(estado.base, estado.h);
const paramsMotor = () => ({ ...estado, rellenar: estado.transparente === 'rellenar' });

function entrada(celda) {
  const W = Math.max(8, Math.round(estado.ancho / celda)), H = Math.max(8, Math.round(estado.alto / celda));
  const e = { pix: imagen.pixeles(W, H, estado), W, H, celda, p: paramsMotor() };
  if (mascara) {
    const m = imagen.encuadrar(W, H, estado, mascara).getContext('2d').getImageData(0, 0, W, H).data;
    e.mascara = Uint8Array.from({ length: W * H }, (_, i) => (m[i * 4] > 127 ? 1 : 0));
  }
  return e;
}

const forjar = recalculador(async () => {
  if (!imagen.lienzo || !completas()) return;
  const e = entrada(celdaReal());
  ultimo = { ...e, h: estado.h, desde: region() ? otra.pila.length : 0, ...(await pedir('forjar', { ...e, partes: partes() })), zBase: zBase() };
  mostrar();
  pintarPaletas();
});

let turno = 0; // si se elige otra cosa mientras busca colores, gana lo último
async function recomendar(opciones = {}) {
  if (!imagen.lienzo) return;
  const mio = ++turno;
  document.body.classList.add('ocupado');
  try {
    // Para elegir colores alcanza con una versión chica de la imagen
    const e = entrada(Math.max(estado.ancho, estado.alto) / 180);
    const r = await pedir('recomendar', {
      ...e, maxCapas: estado.maxCapas, n: estado.nColores, region: region(), tope: otra ? 4 : 8, candidatos: opciones.fijos ? null : candidatos(estado.soloMios), ...opciones,
    });
    if (mio !== turno) return;
    if (!r) { aviso('No queda ninguna parte visible de la imagen. Revisá “Quitar fondo” o el encuadre.', 'error'); return; }
    pila = r.pila;
    asentar();
    if (!opciones.fijos) { Object.assign(estado, { modo: 'color', paleta: 'auto' }); automatica = pila.map((f) => ({ ...f })); condicionales(); refrescar(); }
  } catch (err) { console.error(err); aviso('No se pudieron elegir los colores: ' + err.message, 'error'); return; } finally { document.body.classList.remove('ocupado'); }
  hasta = null;
  pintarPila();
  await forjar();
}

// ---------------------------------------------------------------- vista

function clasesVista(u) {
  const cols = coloresPila(u.pila, u.h).map(hexDeLineal), mat = columnasRelieve(u.pila, u.zBase, u.h);
  const tope = Math.min(hasta ?? Infinity, cols.length - 1);
  return cols.map((_, k) => {
    const v = Math.min(k, tope);
    return { z: redondear(u.zBase + v * u.h), hex: cols[v], tramos: mat[v].map((t) => ({ z0: t.z0, z1: t.z1, hex: u.pila[t.parte].hex })) };
  });
}

function mostrar() {
  const u = ultimo;
  pantalla.poner({ cls: u.cls, W: u.W, H: u.H, celda: u.celda, clases: clasesVista(u), original: imagen.encuadrar(u.W, u.H, estado), ancho: estado.ancho, alto: estado.alto });
  const n = u.pila.reduce((s, f) => s + f.capas, 0);
  const des = $('#capas');
  des.max = n; des.value = hasta ?? n;
  capasEscritas.ver();
  $('#capas-n').textContent = `de ${n}`;

  const cols = columnasRelieve(u.pila, u.zBase, u.h), g = gramos(u.cls, cols, u.pila.length, u.celda);
  // La lista muestra la última bobina arriba, como en la pieza
  const pesos = [...document.querySelectorAll('#pila .gramos')].reverse();
  pesos.forEach((p, i) => { if (g[u.desde + i] !== undefined) p.textContent = fmt(g[u.desde + i], 1) + ' g'; });
  let kMax = 0;
  for (const c of u.cls) if (c > kMax) kMax = c;
  $('#datos').replaceChildren(...[
    ['Tamaño', `${fmt(estado.ancho)} × ${fmt(estado.alto)} mm`],
    ['Espesor', `${fmt(u.zBase + kMax * u.h)} mm`],
    ['Cambios de color', String(u.pila.filter((f, i) => i && f.hex !== u.pila[i - 1].hex).length)],
    ['Filamento', fmt(g.reduce((a, b) => a + b, 0), 0) + ' g'],
    u.error !== null && ['Diferencia de color', fmt(u.error * 100, 1), 'Distancia media con la imagen. Menos es mejor; por debajo de 5 casi no se nota.'],
  ].filter(Boolean).map(([a, b, t]) => h('div', { title: t }, h('dt', {}, a), h('dd', {}, b))));

  const imp = IMPRESORAS[estado.impresora], al = [];
  if (estado.ancho > imp.ancho || estado.alto > imp.fondo) al.push(`No entra en la cama de la ${imp.nombre} (${imp.ancho} × ${imp.fondo} mm).`);
  if (!ubicar(imp, estado.ancho, estado.alto, 1, u.h).torre) al.push('No queda lugar para la torre de purga: el 3MF sale sin torre.');
  if (u.piezas > 1) al.push(`La silueta quedó en ${u.piezas} pedazos sueltos. Bajá la tolerancia o rellená el fondo.`);
  const bobinas = new Set(u.pila.map((f) => f.hex)).size;
  if (bobinas > 4) al.push(`Usa ${bobinas} bobinas: más de un AMS, o cambios a mano.`);
  $('#alertas').replaceChildren(...al.map((t) => h('p.alerta', {}, t)));
  habilitar('#exportar', '#exportar-stl', '#guardar');
  imagen.lista.then(anotar);
}

const verHasta = (v) => {
  if (!ultimo) return;
  hasta = v >= +$('#capas').max ? null : v;
  mostrar();
};
const capasEscritas = escribible($('#capas'), $('#capas-v'), { poner: verHasta });
$('#capas').oninput = (e) => verHasta(+e.target.value);

// ---------------------------------------------------------------- pila

function pintarPila() {
  const entera = completas() ? apilar(partes(), estado.h).pila : pila, arriba = region() === 1;
  const cols = entera.length ? coloresPila(entera, estado.h).map(hexDeLineal) : [];
  $('#testigo').replaceChildren(...cols.map((c, k) => h('i', { style: 'background:' + c, title: k ? `Capa de color ${k}: ${c}` : `Base: ${c}` })).reverse());
  $('#total-capas').textContent = entera.length ? `${entera.reduce((s, f) => s + f.capas, 0)} capas de color` : '';
  const cambiar = () => { turno++; estado.paleta = ''; hasta = null; pintarPila(); forjar(); };
  const filas = pila.map((f, i) => h('li', {},
    h('button.muestra', { type: 'button', style: 'background:' + f.hex, title: 'Cambiar filamento', 'aria-label': 'Cambiar ' + nombreFil(f), onclick: async () => {
      const n = await elegirFilamento({ actual: f });
      if (n) { pila[i] = { ...n, capas: f.capas }; cambiar(); }
    } }),
    h('div.quien', {}, h('b', {}, nombreFil(f)), h('small', {}, i ? `${i + 1}.ª bobina` : arriba ? 'Tapa el fondo' : 'Base', ' · ', h('span.gramos', {}, ''))),
    h('label.mini', { title: i || arriba ? 'Capas impresas con este filamento' : 'Capas extra de la base antes del segundo color' }, 'Capas',
      h('input', { type: 'number', min: i || arriba ? 1 : 0, max: 40, step: 1, value: f.capas, onchange: (e) => {
        f.capas = Math.max(i || arriba ? 1 : 0, Math.min(40, Math.round(+e.target.value) || 0)); cambiar();
      } })),
    h('label.mini', { title: 'Milímetros que necesita para tapar lo de abajo. Medilo con una impresión de prueba; se guarda para este filamento.' }, 'Cubre mm',
      h('input', { type: 'number', min: 0.04, max: 6, step: 0.02, value: f.cob, onchange: (e) => {
        f.cob = Math.max(0.04, Math.min(6, +e.target.value || f.cob)); guardarCobertura(f.id, f.cob); cambiar();
      } })),
    h('div.mover', {},
      h('button.icono', { type: 'button', disabled: i === pila.length - 1, title: 'Subir', 'aria-label': 'Subir ' + nombreFil(f), onclick: () => mover(i, i + 1) }, '↑'),
      h('button.icono', { type: 'button', disabled: i === 0, title: 'Bajar', 'aria-label': 'Bajar ' + nombreFil(f), onclick: () => mover(i, i - 1) }, '↓'),
      h('button.icono', { type: 'button', disabled: pila.length <= 2, title: 'Quitar', 'aria-label': 'Quitar ' + nombreFil(f), onclick: () => { pila.splice(i, 1); normalizar(); cambiar(); } }, '×')),
  ));
  function mover(a, b) { [pila[a], pila[b]] = [pila[b], pila[a]]; normalizar(); cambiar(); }
  $('#pila').replaceChildren(...filas.reverse());
  const sel = $('#marcoFil');
  sel.replaceChildren(...entera.map((f, i) => h('option', { value: i }, nombreFil(f))));
  estado.marcoFil = Math.min(estado.marcoFil, Math.max(0, entera.length - 1));
  sel.value = estado.marcoFil;
  for (const id of ['#ajustar', '#agregar']) $(id).disabled = !pila.length;
}
/** Todo filamento que no es la base necesita al menos una capa. */
function normalizar() { pila.forEach((f, i) => { if (i) f.capas = Math.max(1, f.capas); }); if (region()) asentar(); }
/** La base del fondo no necesita capas de más; la del frente tiene que tapar. */
function asentar() { if (pila.length) pila[0].capas = region() ? pila[0].capas || capasQueTapan(pila[0], estado.h) : 0; }

$('#recalcular').onclick = () => recomendar();
$('#ajustar').onclick = () => {
  if (estado.modo !== 'luz') return recomendar({ fijos: pila });
  turno++;
  pila = repartirCapas(pila, estado.h, estado.maxCapas); asentar(); hasta = null; pintarPila();
  return forjar();
};
$('#mis').onclick = () => elegirFilamento({ soloMarcar: true });
$('#agregar').onclick = async () => {
  if (pila.length >= 8) { aviso('El máximo es 8 filamentos.'); return; }
  const f = await elegirFilamento();
  if (f) { turno++; pila.push({ ...f, capas: 3 }); estado.paleta = ''; hasta = null; pintarPila(); forjar(); }
};

// ---------------------------------------------------------------- paletas

let automatica = null; // la última que eligió sola, para su miniatura
const propias = leerLocal('forge.paletas', []);
const guardarPropias = () => guardarLocal('forge.paletas', propias);

/** Todas las que se pueden armar ahora: [{id, nombre, pila, modo, propia}] */
function disponibles() {
  const cat = todos(), m = mios(), usar = estado.soloMios && m.length >= 2 ? m : null;
  return [
    ...propias.map((q) => ({ ...q, propia: true, pila: q.pila.map((f) => ({ ...f, ...(cat.find((x) => x.id === f.id) || {}) })) })),
    ...PALETAS.map((q) => {
      const fs = resolverPaleta(q, cat, usar);
      return fs && { id: q.id, nombre: q.nombre, modo: 'luz', pila: repartirCapas(fs, estado.h, estado.maxCapas) };
    }).filter(Boolean),
  ];
}

function aplicarPaleta(id) {
  if (id === 'auto') return recomendar();
  const q = disponibles().find((x) => x.id === id);
  if (!q) return recomendar();
  turno++;
  pila = q.pila.map((f, i) => ({ ...f, capas: i ? f.capas : 0 }));
  asentar();
  Object.assign(estado, { modo: q.modo, paleta: id });
  hasta = null;
  condicionales(); refrescar(); pintarPila();
  return forjar();
}

let pintando = false, otraVez = false;
async function pintarPaletas() {
  if (pintando) { otraVez = true; return; }
  pintando = true;
  try {
    do {
      otraVez = false;
      if (!completas()) return;
      const lista = [{ id: 'auto', nombre: 'Los de la imagen', modo: 'color', pila: automatica }, ...disponibles()];
      const e = entrada(Math.max(estado.ancho, estado.alto) / 150);
      const con = lista.filter((q) => q.pila);
      const px = await pedir('muestras', { ...e, partes: partes(), region: region(), pilas: con.map(({ pila: x, modo }) => ({ pila: x, modo })) });
      con.forEach((q, i) => { q.px = px[i]; });
      const foco = document.activeElement?.dataset?.paleta;
      $('#paletas').replaceChildren(...lista.map((q) => {
        const c = h('canvas', { width: e.W, height: e.H });
        // sin colores automáticos todavía (proyecto recién abierto) va la foto
        if (q.px) c.getContext('2d').putImageData(new ImageData(q.px, e.W, e.H), 0, 0);
        else c.getContext('2d').drawImage(imagen.encuadrar(e.W, e.H, estado), 0, 0);
        return h('li', {},
          h('button.paleta', { type: 'button', 'data-paleta': q.id, 'aria-pressed': String(estado.paleta === q.id), title: (q.pila || []).map(nombreFil).join(' · ') || 'Los colores más parecidos a la imagen', onclick: () => aplicarPaleta(q.id) },
            c, h('span', {}, q.nombre), h('span.puntos', { 'aria-hidden': 'true' }, (q.pila || []).map((f) => h('i', { style: 'background:' + f.hex })))),
          q.propia && h('button.icono.borrar', { type: 'button', title: 'Borrar esta paleta', 'aria-label': 'Borrar la paleta ' + q.nombre, onclick: () => {
            propias.splice(propias.findIndex((x) => x.id === q.id), 1); guardarPropias();
            if (estado.paleta === q.id) estado.paleta = '';
            pintarPaletas();
          } }, '×'));
      }));
      if (foco) $(`[data-paleta="${foco}"]`)?.focus({ preventScroll: true });
      const faltan = PALETAS.length - lista.filter((q) => q.id !== 'auto' && !q.propia).length;
      $('#nota-paletas').textContent = faltan ? `${faltan} paletas no se pueden armar con los filamentos que marcaste.` : '';
    } while (otraVez);
  } catch (err) { console.error(err); } finally { pintando = false; }
}

function verPestana(cual) {
  for (const b of $$('[data-pestana]')) b.setAttribute('aria-pressed', String(b.dataset.pestana === cual));
  $('#p-paletas').hidden = cual !== 'paletas';
  $('#p-propia').hidden = cual !== 'propia';
}
for (const b of $$('[data-pestana]')) b.onclick = () => verPestana(b.dataset.pestana);
verPestana('paletas');

$('#guardar-paleta').onsubmit = (e) => {
  e.preventDefault();
  const campo = $('#nombre-paleta'), nombre = campo.value.trim() || `Mi paleta ${propias.length + 1}`;
  const id = 'mia-' + Date.now().toString(36);
  propias.unshift({ id, nombre, modo: estado.modo, pila: pila.map((f) => ({ ...f })) });
  guardarPropias();
  estado.paleta = id;
  campo.value = '';
  aviso(`“${nombre}” quedó guardada en Paletas.`);
  pintarPaletas();
  anotar();
};

// ---------------------------------------------------------------- frente y fondo

function pintarPartes() {
  $('#separar').hidden = !!mascara;
  $('#partes').hidden = !mascara;
  for (const b of $$('[data-parte]')) b.setAttribute('aria-pressed', String(b.dataset.parte === activa));
}

/** Pasa a editar la otra parte. */
function cambiarParte() {
  const actual = parteActual();
  ({ pila, automatica } = otra);
  for (const k of DE_PARTE) estado[k] = otra[k];
  otra = actual;
  activa = activa === 'fondo' ? 'frente' : 'fondo';
}
function mostrarParte() { condicionales(); refrescar(); pintarPila(); pintarPartes(); }
for (const b of $$('[data-parte]')) b.onclick = () => {
  if (b.dataset.parte === activa || document.body.classList.contains('ocupado')) return;
  cambiarParte(); mostrarParte(); forjar();
};

async function editarSeparacion() {
  if (!imagen.lienzo) return;
  const lienzo = imagen.lienzo, m = await separar(lienzo, mascara);
  if (!m || imagen.lienzo !== lienzo) return;
  const nueva = !mascara;
  mascara = m;
  if (nueva) {
    // El fondo se queda con los colores que había; el frente arranca con los suyos
    otra = { pila: pila.map((f) => ({ ...f })), modo: estado.modo, invertir: false, paleta: estado.paleta, automatica: null };
    activa = 'fondo';
    if (estado.paleta === 'auto') await recomendar();
    cambiarParte(); mostrarParte();
    await recomendar();
  } else { pintarPartes(); await forjar(); }
}
$('#separar').onclick = $('#editar-separacion').onclick = editarSeparacion;
$('#unir').onclick = () => {
  if (activa === 'frente') cambiarParte();
  turno++; mascara = null; otra = null; hasta = null;
  mostrarParte();
  if (estado.paleta === 'auto') recomendar(); else forjar();
};

// ---------------------------------------------------------------- controles

const refrescar = enlazar($('#panel'), estado, (k) => {
  if (k === 'ancho' && estado.proporcion && imagen.lienzo) estado.alto = Math.round(estado.ancho / imagen.aspecto * 10) / 10;
  if (k === 'alto' && estado.proporcion && imagen.lienzo) estado.ancho = Math.round(estado.alto * imagen.aspecto * 10) / 10;
  if (k === 'proporcion' && estado.proporcion && imagen.lienzo) estado.alto = Math.round(estado.ancho / imagen.aspecto * 10) / 10;
  if (['ancho', 'alto', 'forma', 'proporcion'].includes(k) && (estado.forma === 'circulo' || estado.forma === 'hexagono')) {
    // Estas formas fijan la relación entre ancho y alto
    const f = estado.forma === 'circulo' ? 1 : 0.8660254;
    estado.proporcion = false;
    if (k === 'alto') estado.ancho = Math.round((estado.alto / f) * 10) / 10;
    else estado.alto = Math.round(estado.ancho * f * 10) / 10;
  }
  guardarLocal('forge.imageforge', Object.fromEntries(PREFERENCIAS.map((x) => [x, estado[x]])));
  condicionales();
  refrescar();
  if (k === 'nColores') { recomendar(); return; }
  if (k === 'soloMios' || k === 'maxCapas') { aplicarPaleta(estado.paleta || 'auto'); return; }
  // con otra altura de capa, una paleta necesita otra cantidad de capas
  if (k === 'h' && PALETAS.some((q) => q.id === estado.paleta)) { aplicarPaleta(estado.paleta); return; }
  if (k === 'h') pintarPila();
  forjar();
});
function condicionales() {
  $('#f-radio').hidden = estado.forma !== 'redondeado';
  $('#f-tolerancia').hidden = !estado.quitarFondo;
  $('#f-fondo').hidden = estado.transparente !== 'rellenar';
  $('#f-marco').hidden = !(estado.marco > 0);
  $('#f-invertir').hidden = estado.modo !== 'luz';
  $('#nota-mezcla').hidden = estado.mezcla === 'nitido';
  $('#nota-base').textContent = `Queda en ${fmt(zBase())} mm para calzar justo con las capas.`;
}
condicionales();

// ---------------------------------------------------------------- entrada

function estrenar() {
  Object.assign(estado, { zoom: 1, x: 50, y: 50, brillo: 0, contraste: 0, saturacion: 0, quitarFondo: false, proporcion: true, forma: 'rect', invertir: false });
  automatica = null; mascara = null; otra = null; activa = 'fondo'; pintarPartes();
  const a = imagen.aspecto, largo = Math.min(160, IMPRESORAS[estado.impresora].ancho - 10);
  estado.ancho = Math.round(a >= 1 ? largo : largo * a);
  estado.alto = Math.round((estado.ancho / a) * 10) / 10;
  condicionales(); refrescar();
  return recomendar();
}
async function recibir(blob, nombre) {
  try { await imagen.cargar(blob, nombre); } catch (e) { aviso('No se pudo abrir: ' + e.message, 'error'); return; }
  await estrenar();
}
entradaDeImagen($('#pantalla'), $('#archivo'), recibir);
$('#ejemplo').onclick = () => {
  imagen.desdeLienzo(1200, 900, paisaje, 'ejemplo');
  estrenar();
};

function paisaje(c, W, H) {
  const g = c.createLinearGradient(0, 0, 0, H * 0.75);
  [[0, '#1d2a5b'], [0.45, '#b5446e'], [0.75, '#ff8a3d'], [1, '#ffd98a']].forEach(([p, k]) => g.addColorStop(p, k));
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = '#fff3c9'; c.beginPath(); c.arc(W * 0.62, H * 0.5, H * 0.12, 0, 7); c.fill();
  [['#8c3a63', 0.6, 90, 0.004, 0], ['#4a2350', 0.72, 70, 0.007, 2], ['#1a1230', 0.86, 50, 0.011, 4]].forEach(([k, y, a, f, d]) => {
    c.fillStyle = k; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W; x += 6) c.lineTo(x, H * y - Math.abs(Math.sin(x * f + d)) * a - Math.sin(x * f * 2.7 + d) * a * 0.25);
    c.lineTo(W, H); c.fill();
  });
}

// ---------------------------------------------------------------- salida

function guia(u) {
  const l = [`ImageForge · ${imagen.nombre}`, '',
    `Tamaño: ${fmt(estado.ancho)} x ${fmt(estado.alto)} mm`, `Altura de capa: ${fmt(u.h)} mm (primera capa: ${fmt(PRIMERA_CAPA)} mm)`,
    'Relleno: 100 %', '', 'Filamentos y cambios:'];
  let z = u.zBase + u.pila[0].capas * u.h;
  l.push(`  Empezar con ${nombreFil(u.pila[0])} (${u.pila[0].hex})`);
  u.pila.slice(1).forEach((f, i) => {
    // el frente puede arrancar con el mismo color con el que terminó el fondo
    if (f.hex === u.pila[i].hex) { z += f.capas * u.h; l.push(`    y ${f.capas} capas más de ${nombreFil(f)}`); return; }
    const capa = Math.round((z - PRIMERA_CAPA) / u.h) + 2;
    l.push(`  Al empezar la capa ${capa} (después de ${fmt(z)} mm): cambiar a ${nombreFil(f)} (${f.hex}), ${f.capas} capas`);
    z += f.capas * u.h;
  });
  return l.join('\r\n') + '\r\n';
}

async function exportar(formato) {
  await forjar();
  const u = ultimo;
  const { partes, columnas } = unificar(u.pila.map((f) => ({ nombre: nombreFil(f), hex: f.hex })), columnasRelieve(u.pila, u.zBase, u.h));
  const { blob, triangulos } = await pedir('exportar', {
    formato, cls: u.cls, W: u.W, H: u.H, celda: u.celda, columnas, partes, titulo: imagen.nombre, archivo: imagen.archivo, h: u.h,
    impresora: IMPRESORAS[estado.impresora], ancho: estado.ancho, alto: estado.alto, guia: guia(u), miniatura: await pantalla.miniatura(),
  });
  descargar(blob, imagen.archivo + (formato === '3mf' ? '.3mf' : '_stl.zip'));
  aviso(`Listo: ${fmt(blob.size / 1048576, 2)} MB, ${fmt(triangulos, 0)} triángulos.`);
}
$('#exportar').onclick = (e) => conBoton(e.currentTarget, 'Armando el 3MF…', () => exportar('3mf'));
$('#exportar-stl').onclick = (e) => conBoton(e.currentTarget, 'Armando el STL…', () => exportar('stl-unico'));

$('#guardar').onclick = () => {
  const datos = { app: 'imageforge', version: 1, nombre: imagen.nombre, elegido: imagen.elegido, estado, pila, division: division(), imagen: imagen.lienzo.toDataURL('image/png') };
  descargar(new Blob([JSON.stringify(datos)], { type: 'application/json' }), imagen.archivo + '.forge.json');
};
async function abrir(d, blob) {
  await imagen.cargar(blob, d.nombre + '.');
  imagen.nombrar(d.elegido);
  for (const k of Object.keys(INICIAL)) if (typeof d.estado?.[k] === typeof INICIAL[k]) estado[k] = d.estado[k];
  pila = d.pila.map((x) => ({ ...(porId(x.id) || {}), ...x }));
  // los proyectos de antes de las paletas no traen cuál era
  if (!('paleta' in (d.estado || {}))) Object.assign(estado, { modo: 'color', invertir: false, paleta: '' });
  automatica = estado.paleta === 'auto' ? pila.map((f) => ({ ...f })) : null;
  mascara = null; otra = null; activa = 'fondo';
  if (d.division) {
    const im = new Image(); im.src = d.division.mascara; await im.decode();
    mascara = h('canvas', { width: im.width, height: im.height });
    mascara.getContext('2d').drawImage(im, 0, 0);
    ({ activa, otra } = d.division);
  }
  hasta = null;
  mostrarParte();
  await forjar();
}
$('#abrir').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const d = await leerProyecto(f, 'imageforge');
    await abrir(d, await (await fetch(d.imagen)).blob());
  } catch (err) { aviso('No se pudo abrir el proyecto: ' + err.message, 'error'); }
};
pintarPila();
retomar('imageforge', imagen, abrir);
