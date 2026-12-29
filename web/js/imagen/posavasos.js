import {
  $, h, fmt, aviso, descargar, pedir, recalculador, candidatos, elegirFilamento, nombreFil, enlazar, llenarImpresoras,
  unificar, gramos, Imagen, entradaDeImagen, Pantalla, IMPRESORAS, guardarLocal, leerLocal, conBoton, retomar, habilitar, leerProyecto,
} from './comun.js';
import { ubicar } from './exportar.js';
import { autoguardado } from './guardado.js';
import { ajustarAltura, redondear } from './motor.js';
import { masParecido } from './color.js';

const NEGRO = { id: '10101', tipo: 'PLA Basic', nombre: 'Negro', hex: '#000000' };
const BLANCO = { id: '10100', tipo: 'PLA Basic', nombre: 'Blanco jade', hex: '#FFFFFF' };
const INICIAL = {
  n: 6, soloMios: false, aro: 6, aroAlto: 0.4, textoArriba: '', textoAbajo: '', fuente: 'Arial', textoAlto: 4,
  zoom: 1, x: 50, y: 50, brillo: 0, contraste: 0, saturacion: 0, fondoHex: '#FFFFFF',
  diametro: 95, grosor: 3, arte: 0.6, h: 0.2, impresora: 'p2s', celda: 0.15, detalle: 0.4,
};
const PREFERENCIAS = ['diametro', 'grosor', 'arte', 'h', 'impresora', 'celda', 'detalle', 'aro', 'aroAlto', 'fuente', 'textoAlto', 'soloMios'];
const estado = { ...INICIAL, ...leerLocal('forge.posavasos', {}) };
const fijos = { base: NEGRO, aro: NEGRO, texto: BLANCO };
let colores = []; // [{lab, hex, parte, fil, manual, relieve}]
let ultimo = null;

const imagen = new Imagen('posavasos_');
const pantalla = new Pantalla($('#pantalla'));
llenarImpresoras($('#impresora'));
const anotar = autoguardado('posavasos', () => ({ nombre: imagen.nombre, elegido: imagen.elegido, estado: { ...estado }, fijos, colores, blob: imagen.blob }));
imagen.conNombre(anotar);

/** Máscara con los dos textos en arco sobre el aro. */
function mascaraTexto(W, celda) {
  if (!estado.aro || !(estado.textoArriba.trim() || estado.textoAbajo.trim())) return null;
  const c = h('canvas', { width: W, height: W }), ctx = c.getContext('2d', { willReadFrequently: true });
  const px = estado.textoAlto / celda, r = (estado.diametro / 2 - estado.aro / 2) / celda;
  ctx.font = `bold ${px}px "${estado.fuente}"`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#fff';
  const alto = ctx.measureText('H').actualBoundingBoxAscent;
  const arco = (texto, arriba) => {
    const letras = [...texto.trim()], aire = px * 0.08, R = arriba ? r - alto / 2 : r + alto / 2;
    const anchos = letras.map((l) => ctx.measureText(l).width + aire), largo = anchos.reduce((a, b) => a + b, 0);
    let s = -largo / 2;
    letras.forEach((l, i) => {
      const a = ((s + anchos[i] / 2) / r) * (arriba ? 1 : -1);
      ctx.save(); ctx.translate(W / 2, W / 2); ctx.rotate(a); ctx.fillText(l, 0, arriba ? -R : R); ctx.restore();
      s += anchos[i];
    });
    return largo / r;
  };
  let angulo = 0;
  if (estado.textoArriba.trim()) angulo += arco(estado.textoArriba, true);
  if (estado.textoAbajo.trim()) angulo += arco(estado.textoAbajo, false);
  const d = ctx.getImageData(0, 0, W, W).data, m = new Uint8Array(W * W);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3];
  m.angulo = angulo;
  return m;
}

const segmentar = recalculador(async () => {
  if (!imagen.lienzo) return;
  const celda = estado.celda, W = Math.round(estado.diametro / celda);
  const texto = mascaraTexto(W, celda);
  const e = { pix: imagen.pixeles(W, W, estado), W, H: W, celda, n: estado.n, p: { ...estado, rellenar: true, texto } };
  const r = await pedir('segmentar', e);
  const lista = candidatos(estado.soloMios), antes = colores;
  colores = r.colores.map((c) => {
    // Si el usuario ya había elegido un filamento para este color, se respeta
    const v = antes.find((a) => Math.hypot(a.lab[0] - c.lab[0], a.lab[1] - c.lab[1], a.lab[2] - c.lab[2]) < 0.04);
    return { ...c, fil: v?.manual ? v.fil : masParecido(c.lab, lista), manual: !!v?.manual, relieve: v?.relieve || 0 };
  });
  ultimo = { cls: r.cls, W, celda, angulo: texto?.angulo || 0, medidas: { ...estado } };
  pintarColores();
  mostrar();
});

/** Partes y columnas de material para la grilla actual. */
function armar() {
  const { h: capa, grosor, arte, aroAlto } = ultimo.medidas;
  const tope = ajustarAltura(grosor, capa);
  const piso = Math.min(ajustarAltura(grosor - arte, capa), redondear(tope - capa));
  const sube = (mm) => redondear(tope + Math.round(mm / capa) * capa);
  const dibujo = [...colores.map((c) => ({ fil: c.fil, z: sube(c.relieve) })), { fil: fijos.aro, z: sube(aroAlto) }, { fil: fijos.texto, z: sube(aroAlto) }];
  const partes = [fijos.base, ...dibujo.map((d) => d.fil)].map((f) => ({ nombre: nombreFil(f), hex: f.hex }));
  const columnas = dibujo.map((d, i) => [{ z0: 0, z1: piso, parte: 0 }, { z0: piso, z1: d.z, parte: i + 1 }]);
  return { dibujo, ...unificar(partes, columnas) };
}

function mostrar() {
  if (!ultimo) return;
  const { cls, W, celda, medidas } = ultimo, a = armar();
  const clases = a.dibujo.map((d, i) => ({ z: d.z, hex: d.fil.hex, tramos: a.columnas[i].map((t) => ({ z0: t.z0, z1: t.z1, hex: a.partes[t.parte].hex })) }));
  pantalla.poner({ cls, W, H: W, celda, clases, original: imagen.encuadrar(W, W, medidas), ancho: medidas.diametro, alto: medidas.diametro });

  const g = gramos(cls, a.columnas, a.partes.length, celda), usadas = g.filter((v) => v > 0).length;
  const hay = new Set(cls);
  const alto = Math.max(...a.dibujo.filter((_, i) => hay.has(i)).map((d) => d.z));
  $('#bobinas').textContent = `${usadas} bobinas`;
  $('#datos').replaceChildren(...[
    ['Diámetro', fmt(medidas.diametro) + ' mm'], ['Alto total', fmt(alto) + ' mm'], ['Bobinas', String(usadas)],
    ['Filamento', fmt(g.reduce((x, y) => x + y, 0), 1) + ' g, sin purga'],
  ].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));

  const imp = IMPRESORAS[medidas.impresora], al = [];
  if (medidas.diametro > Math.min(imp.ancho, imp.fondo)) al.push(`No entra en la cama de la ${imp.nombre}.`);
  if (!ubicar(imp, medidas.diametro, medidas.diametro, usadas, medidas.h).torre) al.push('No queda lugar para la torre de purga: el 3MF sale sin torre. Probá con menos colores o capa más alta.');
  if (usadas > 4) al.push(`Usa ${usadas} bobinas: hace falta más de un AMS. Repetí filamentos para bajar.`);
  if (ultimo.angulo > Math.PI * 1.9) al.push('El texto no entra en el aro. Achicá la letra o acortalo.');
  if ((medidas.textoArriba || medidas.textoAbajo) && medidas.textoAlto * 0.72 > medidas.aro - 0.6) al.push('La letra es más alta que el aro y se corta.');
  $('#alertas').replaceChildren(...al.map((t) => h('p.alerta', {}, t)));
  habilitar('#exportar', '#exportar-stl', '#guardar');
  imagen.lista.then(anotar);
}

// ---------------------------------------------------------------- panel

function pintarColores() {
  $('#colores').replaceChildren(...colores.map((c) => h('li', {},
    h('button.muestra', { type: 'button', style: 'background:' + c.fil.hex, title: 'Cambiar filamento', 'aria-label': 'Cambiar ' + nombreFil(c.fil), onclick: async () => {
      const f = await elegirFilamento({ actual: c.fil });
      if (f) { c.fil = f; c.manual = true; pintarColores(); mostrar(); }
    } }),
    h('div.quien', {}, h('b', {}, nombreFil(c.fil)), h('small', {}, h('i', { style: 'background:' + c.hex, title: 'Color en la imagen' }), fmt(c.parte * 100, 0) + ' % del dibujo')),
    h('label.mini', {}, 'Relieve mm', h('input', { type: 'number', min: 0, max: 3, step: 0.2, value: c.relieve, onchange: (e) => {
      c.relieve = Math.max(0, Math.min(3, +e.target.value || 0)); e.target.value = c.relieve; mostrar();
    } })))));
}
function pintarFijos() {
  $('#fijos').replaceChildren(...[['aro', 'Color del aro'], ['texto', 'Color del texto'], ['base', 'Color de la base']].map(([k, t]) => h('div', {}, t,
    h('button.fil-boton', { type: 'button', 'aria-label': `${t}: ${nombreFil(fijos[k])}`, onclick: async () => {
      const f = await elegirFilamento({ actual: fijos[k] });
      if (f) { fijos[k] = f; pintarFijos(); mostrar(); }
    } }, h('span.muestra', { style: 'background:' + fijos[k].hex }), nombreFil(fijos[k])))));
}

const refrescar = enlazar($('#panel'), estado, (k) => {
  guardarLocal('forge.posavasos', Object.fromEntries(PREFERENCIAS.map((x) => [x, estado[x]])));
  // Lo que no cambia la grilla se actualiza sin volver a procesar la imagen
  if (['grosor', 'arte', 'aroAlto', 'h', 'impresora'].includes(k)) { if (ultimo) { ultimo.medidas = { ...ultimo.medidas, [k]: estado[k] }; mostrar(); } } else segmentar();
});
$('#mis').onclick = async () => { await elegirFilamento({ soloMarcar: true }); if (estado.soloMios) segmentar(); };

// ---------------------------------------------------------------- entrada

function estrenar() {
  Object.assign(estado, { zoom: 1, x: 50, y: 50, brillo: 0, contraste: 0, saturacion: 0 });
  colores = [];
  refrescar();
  return segmentar();
}
entradaDeImagen($('#pantalla'), $('#archivo'), async (blob, nombre) => {
  try { await imagen.cargar(blob, nombre); } catch (e) { aviso('No se pudo abrir: ' + e.message, 'error'); return; }
  estrenar();
});
$('#ejemplo').onclick = () => {
  imagen.desdeLienzo(1000, 1000, zorro, 'ejemplo');
  Object.assign(estado, { textoArriba: 'ZORRO DEL MONTE', textoAbajo: 'RYHEN 3D' });
  estrenar();
};

function zorro(c, W) {
  const s = W / 100, p = (k, ...v) => { c.fillStyle = k; c.beginPath(); for (let i = 0; i < v.length; i += 2) c.lineTo(v[i] * s, v[i + 1] * s); c.closePath(); c.fill(); c.stroke(); };
  const o = (k, x, y, a, b) => { c.fillStyle = k; c.beginPath(); c.ellipse(x * s, y * s, a * s, b * s, 0, 0, 7); c.fill(); c.stroke(); };
  c.lineWidth = 1.5 * s; c.lineJoin = 'round'; c.strokeStyle = '#101010';
  c.fillStyle = '#56b7e6'; c.fillRect(0, 0, W, W);
  o('#fec600', 74, 27, 9, 9);
  p('#3f8e43', -5, 72, 18, 50, 36, 70, 58, 54, 84, 72, 105, 58, 105, 105, -5, 105);
  p('#ff6a13', 25, 20, 44, 36, 56, 36, 75, 20, 78, 56, 50, 84, 22, 56);
  p('#ffffff', 22, 56, 42, 58, 50, 72, 58, 58, 78, 56, 50, 84);
  p('#101010', 29, 27, 39, 36, 30, 43); p('#101010', 71, 27, 61, 36, 70, 43);
  o('#101010', 38, 51, 2.6, 3.4); o('#101010', 62, 51, 2.6, 3.4); o('#101010', 50, 81, 4.2, 3);
}

// ---------------------------------------------------------------- salida

async function exportar(formato) {
  await segmentar();
  const { cls, W, celda, medidas } = ultimo, { partes, columnas } = armar();
  const guia = [`Posavasos · ${imagen.nombre}`, '', `Diámetro: ${fmt(medidas.diametro)} mm`, `Altura de capa: ${fmt(medidas.h)} mm (primera capa: 0,2 mm)`, '',
    'Importá todos los STL juntos y aceptá cargarlos como un solo objeto con varias partes.', 'El número del archivo es el orden, y el código es el color:', '',
    ...partes.map((p) => `  ${p.hex}  ${p.nombre}`)].join('\r\n') + '\r\n';
  const { blob, triangulos } = await pedir('exportar', {
    formato, cls, W, H: W, celda, columnas, partes, titulo: 'Posavasos ' + imagen.nombre, archivo: imagen.archivo, h: medidas.h,
    impresora: IMPRESORAS[medidas.impresora], ancho: medidas.diametro, alto: medidas.diametro, guia, miniatura: await pantalla.miniatura(),
  });
  descargar(blob, imagen.archivo + (formato === '3mf' ? '.3mf' : '_stl.zip'));
  aviso(`Listo: ${fmt(blob.size / 1048576, 2)} MB, ${fmt(triangulos, 0)} triángulos.`);
}
$('#exportar').onclick = (e) => conBoton(e.currentTarget, 'Armando el 3MF…', () => exportar('3mf'));
$('#exportar-stl').onclick = (e) => conBoton(e.currentTarget, 'Armando los STL…', () => exportar('stl-partes'));

$('#guardar').onclick = () => {
  const datos = { app: 'posavasos', version: 1, nombre: imagen.nombre, elegido: imagen.elegido, estado, fijos, colores, imagen: imagen.lienzo.toDataURL('image/png') };
  descargar(new Blob([JSON.stringify(datos)], { type: 'application/json' }), imagen.archivo + '.forge.json');
};
async function abrir(d, blob) {
  await imagen.cargar(blob, d.nombre + '.');
  imagen.nombrar(d.elegido);
  for (const k of Object.keys(INICIAL)) if (typeof d.estado?.[k] === typeof INICIAL[k]) estado[k] = d.estado[k];
  Object.assign(fijos, d.fijos);
  colores = d.colores;
  refrescar(); pintarFijos();
  await segmentar();
}
$('#abrir').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const d = await leerProyecto(f, 'posavasos');
    await abrir(d, await (await fetch(d.imagen)).blob());
  } catch (err) { aviso('No se pudo abrir el proyecto: ' + err.message, 'error'); }
};
pintarFijos();
retomar('posavasos', imagen, abrir);
