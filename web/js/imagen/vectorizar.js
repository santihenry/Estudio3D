import {
  $, $$, h, fmt, aviso, descargar, pedir, recalculador, enlazar, Imagen, entradaDeImagen, guardarLocal, leerLocal, conBoton, retomar, habilitar,
} from './comun.js';
import { autoguardado } from './guardado.js';
import { armarSVG, masCerca } from './vector.js';
import { armar3mf, miniatura, selectorImpresora } from './tresmf.js';

const INICIAL = {
  modo: 'colores', n: 0, corte: 50, invertir: false, fondo: true, huecos: false, recortar: true,
  ruido: 30, suave: 40, mota: 6, niveles: false, lado: 2000, ancho: 80, nitidez: 40,
  alto: 1, base: 2, borde: 2, baseHex: '#ffffff',
};
const PREFERENCIAS = ['lado', 'ancho', 'recortar', 'alto', 'base', 'borde', 'baseHex'];
const LADO_PNG = 4096;
const estado = { ...INICIAL, ...leerLocal('forge.vectorizar', {}) };
// Lo que se cambió a mano en los colores; se guarda por tono, no por posición
let manos = { juntar: [], quitar: [], pintar: [] };
let ultimo = null;

const imagen = new Imagen();
const anotar = autoguardado('vectorizar', () => ({ nombre: imagen.nombre, elegido: imagen.elegido, estado: { ...estado }, manos, blob: imagen.blob }));
imagen.conNombre(anotar);

const procesar = recalculador(async () => {
  if (!imagen.lienzo) return;
  const { width: W, height: H } = imagen.lienzo, lienzo = imagen.lienzo;
  const pix = lienzo.getContext('2d').getImageData(0, 0, W, H).data;
  const r = await pedir('vectorizar', { pix, W, H, lado: estado.lado, p: { ...estado, juntar: manos.juntar, quitar: manos.quitar } });
  if (lienzo !== imagen.lienzo) return;   // ya se cambió por otra: viene otro cálculo
  ultimo = r;
  const o = $('#ver-original');
  o.width = W; o.height = H;
  o.getContext('2d').drawImage(lienzo, 0, 0);
  const m = $('#ver-mejorada');
  m.width = r.W; m.height = r.H;
  m.getContext('2d').putImageData(new ImageData(r.pix, r.W, r.H), 0, 0);
  mostrar();
});

const conColor = () => ultimo.colores.map((c) => {
  const k = masCerca(manos.pintar.map((p) => p.lab), c.lab);
  return { ...c, hex: k < 0 ? c.hex : manos.pintar[k].hex };
});
const svgFinal = () => armarSVG({ caja: estado.recortar ? ultimo.caja : [0, 0, ultimo.W, ultimo.H], colores: conColor(), ancho: estado.ancho });

function mostrar() {
  if (!ultimo) return;
  const { W, H, factor, curvas } = ultimo, colores = conColor();
  // La costura tapa la línea finita que dibuja el navegador entre dos formas pegadas
  const v = $('#ver-vector'), viejo = v.src;
  v.src = URL.createObjectURL(new Blob([armarSVG({ caja: [0, 0, W, H], colores, ancho: 100, costura: true })], { type: 'image/svg+xml' }));
  if (viejo) URL.revokeObjectURL(viejo);

  pintarTonos(colores);
  const [, , cw, ch] = estado.recortar ? ultimo.caja : [0, 0, W, H];
  $('#datos').replaceChildren(...[
    ['Original', `${imagen.lienzo.width} × ${imagen.lienzo.height} px`],
    ['Mejorada', `${W} × ${H} px` + (factor > 1.01 ? `, ×${fmt(factor, 1)}` : '')],
    ['Medida del SVG', `${fmt(estado.ancho)} × ${fmt((estado.ancho * ch) / cw, 1)} mm`],
    ['Trazos', fmt(curvas, 0)],
    ['Peso del SVG', fmt(svgFinal().length / 1024, 0) + ' KB'],
  ].map(([k, x]) => h('div', {}, h('dt', {}, k), h('dd', {}, x))));

  const al = [];
  if (!colores.length) al.push(estado.modo === 'uno' ? 'No quedó nada dibujado. Mové “Cuánto toma como dibujo”.' : 'No quedó nada dibujado. Probá sin quitar el fondo.');
  else if (curvas > 9000) al.push('Tiene muchísimos detalles, como una foto: en 3D va a ser pesado. Bajá la cantidad de colores, subí “Borrar puntitos”, o usá ImageForge.');
  if (Math.max(imagen.lienzo.width, imagen.lienzo.height) < 150) al.push('La imagen es muy chica: revisá las letras y los detalles finos antes de imprimir.');
  $('#alertas').replaceChildren(...al.map((t) => h('p.alerta', {}, t)));
  $('#pantalla').classList.add('con-imagen');
  if (colores.length) habilitar('#svg', '#tresmf', '#png-vector', '#png-mejorada'); else $('#svg').disabled = $('#tresmf').disabled = $('#png-vector').disabled = true;
  const medida = imagen.lienzo.width + 'x' + imagen.lienzo.height;
  if (vista.medida !== medida) { vista.medida = medida; entera(); } else ubicar();
  imagen.lista.then(anotar);
}

// ---------------------------------------------------------------- colores

function pintarTonos(colores) {
  $('#cuantos').textContent = colores.length === 1 ? '1 color' : `${colores.length} colores`;
  $('#deshacer').hidden = !(manos.juntar.length || manos.quitar.length || manos.pintar.length);
  // Con el selector de color abierto no se rehace la lista: se cerraría
  if ($('#tonos').contains(document.activeElement) && document.activeElement.type === 'color' && $('#tonos').children.length === colores.length) return;
  $('#tonos').replaceChildren(...colores.map((c, i) => h('li', {},
    h('input', { type: 'color', value: c.hex, 'aria-label': `Cambiar el color ${c.hex}`, oninput: (e) => {
      const k = masCerca(manos.pintar.map((p) => p.lab), c.lab), hex = e.target.value.toUpperCase();
      if (k < 0) manos.pintar.push({ lab: c.lab, hex }); else manos.pintar[k].hex = hex;
      e.target.closest('li').querySelector('b').textContent = hex;
      mostrar();
    } }),
    h('div.quien', {}, h('b', {}, c.hex), h('small', {}, (c.parte < 0.01 ? 'menos de 1' : fmt(c.parte * 100, 0)) + ' %')),
    colores.length > 1 && h('select', { 'aria-label': `Qué hacer con ${c.hex}`, onchange: (e) => {
      if (e.target.value === 'quitar') manos.quitar.push(c.lab);
      else manos.juntar.push({ de: c.lab, a: colores[+e.target.value].lab });
      procesar();
    } }, h('option', { value: '' }, 'Dejar'), h('option', { value: 'quitar' }, 'Quitar'),
    colores.map((o, j) => j !== i && h('option', { value: j }, 'Juntar con ' + o.hex))))));
}
$('#deshacer').onclick = () => { manos = { juntar: [], quitar: [], pintar: [] }; procesar(); };

function segunModo() { for (const e of $$('[data-si]')) e.hidden = e.dataset.si !== estado.modo; }
const refrescar = enlazar($('#panel'), estado, (k) => {
  guardarLocal('forge.vectorizar', Object.fromEntries(PREFERENCIAS.map((x) => [x, estado[x]])));
  segunModo();
  if (PREFERENCIAS.includes(k) && k !== 'lado') mostrar(); else procesar();
});
segunModo();

// ---------------------------------------------------------------- vista

const vista = { z: 1, x: 0, y: 0, corte: 0.5, medida: '' };   // z: píxeles de pantalla por píxel original
const mesa = $('#mesa'), cortina = $('#cortina');

function ubicar() {
  if (!imagen.lienzo) return;
  const { width: a, height: b } = imagen.lienzo, s = $('#hoja').style, modo = $('#pantalla').dataset.modo;
  s.left = vista.x + 'px'; s.top = vista.y + 'px'; s.width = a * vista.z + 'px'; s.height = b * vista.z + 'px';
  $('#zoom-v').textContent = fmt(vista.z * 100, 0) + ' %';
  const c = vista.corte * mesa.clientWidth, enHoja = Math.max(0, Math.min(a * vista.z, c - vista.x)), comparando = modo === 'comparar';
  cortina.style.left = c + 'px';
  cortina.setAttribute('aria-valuenow', Math.round(vista.corte * 100));
  $('#ver-original').style.clipPath = comparando ? `inset(0 calc(100% - ${enHoja}px) 0 0)` : '';
  $('#ver-vector').style.clipPath = comparando ? `inset(0 0 0 ${enHoja}px)` : '';
  $('#ver-original').hidden = !comparando && modo !== 'original';
  $('#ver-mejorada').hidden = modo !== 'mejorada';
  $('#ver-vector').hidden = !comparando && modo !== 'vector';
}
function entera() {
  if (!imagen.lienzo) return;
  const { width: a, height: b } = imagen.lienzo, w = mesa.clientWidth, t = mesa.clientHeight;
  vista.z = Math.min((w - 40) / a, (t - 40) / b);
  vista.x = (w - a * vista.z) / 2; vista.y = (t - b * vista.z) / 2; vista.entera = true;
  ubicar();
}
function acercar(f, cx = mesa.clientWidth / 2, cy = mesa.clientHeight / 2) {
  if (!imagen.lienzo) return;
  const ajuste = Math.min(mesa.clientWidth / imagen.lienzo.width, mesa.clientHeight / imagen.lienzo.height);
  const z = Math.max(ajuste / 3, Math.min(Math.max(ajuste * 12, 8), vista.z * f)), k = z / vista.z;
  vista.x = cx - (cx - vista.x) * k; vista.y = cy - (cy - vista.y) * k; vista.z = z; vista.entera = false;
  ubicar();
}
for (const b of $$('.segmentos [data-modo]')) b.onclick = () => {
  $('#pantalla').dataset.modo = b.dataset.modo;
  for (const o of $$('.segmentos [data-modo]')) o.setAttribute('aria-pressed', o === b);
  ubicar();
};
$('.segmentos [data-modo="comparar"]').setAttribute('aria-pressed', true);
$('#menos').onclick = () => acercar(1 / 1.5);
$('#mas').onclick = () => acercar(1.5);
$('#entera').onclick = entera;
new ResizeObserver(() => (vista.entera ? entera() : ubicar())).observe(mesa);
mesa.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = mesa.getBoundingClientRect();
  acercar(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
}, { passive: false });

const dedos = new Map();
mesa.addEventListener('pointerdown', (e) => {
  if (e.target === cortina || e.button) return;
  dedos.set(e.pointerId, [e.clientX, e.clientY]);
  mesa.setPointerCapture(e.pointerId); mesa.classList.add('moviendo');
});
mesa.addEventListener('pointermove', (e) => {
  const antes = dedos.get(e.pointerId);
  if (!antes) return;
  const otro = [...dedos].find(([id]) => id !== e.pointerId)?.[1];
  if (otro) {   // pellizco
    const r = mesa.getBoundingClientRect(), d = (p) => Math.hypot(p[0] - otro[0], p[1] - otro[1]) || 1;
    acercar(d([e.clientX, e.clientY]) / d(antes), otro[0] - r.left, otro[1] - r.top);
  } else { vista.x += e.clientX - antes[0]; vista.y += e.clientY - antes[1]; vista.entera = false; ubicar(); }
  dedos.set(e.pointerId, [e.clientX, e.clientY]);
});
for (const t of ['pointerup', 'pointercancel']) mesa.addEventListener(t, (e) => { dedos.delete(e.pointerId); if (!dedos.size) mesa.classList.remove('moviendo'); });

const correr = (v) => { vista.corte = Math.max(0, Math.min(1, v)); ubicar(); };
cortina.addEventListener('pointerdown', (e) => cortina.setPointerCapture(e.pointerId));
cortina.addEventListener('pointermove', (e) => { if (cortina.hasPointerCapture(e.pointerId)) { const r = mesa.getBoundingClientRect(); correr((e.clientX - r.left) / r.width); } });
cortina.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.02, ArrowRight: 0.02 }[e.key]; if (d) { e.preventDefault(); correr(vista.corte + d); } });

// ---------------------------------------------------------------- entrada

function estrenar() {
  Object.assign(estado, INICIAL, Object.fromEntries(PREFERENCIAS.map((k) => [k, estado[k]])));
  manos = { juntar: [], quitar: [], pintar: [] };
  vista.medida = '';
  refrescar(); segunModo();
  return procesar();
}
entradaDeImagen($('#pantalla'), $('#archivo'), async (blob, nombre) => {
  try { await imagen.cargar(blob, nombre); } catch (e) { aviso('No se pudo abrir: ' + e.message, 'error'); return; }
  estrenar();
});

// Un escudo chiquito y muy comprimido, como los que llegan por WhatsApp
$('#ejemplo').onclick = async () => {
  const c = h('canvas', { width: 220, height: 240 }), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 220, 240);
  const escudo = (m, color) => { x.fillStyle = color; x.beginPath(); x.moveTo(20 + m, 20 + m); x.lineTo(200 - m, 20 + m); x.lineTo(200 - m, 120); x.bezierCurveTo(200 - m, 180, 150, 210 - m, 110, 228 - m * 1.2); x.bezierCurveTo(70, 210 - m, 20 + m, 180, 20 + m, 120); x.closePath(); x.fill(); };
  escudo(0, '#101820'); escudo(6, '#fec600'); escudo(13, '#0b6e3a');
  x.fillStyle = '#fff'; x.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 17 : 42, a = (i * Math.PI) / 5 - Math.PI / 2; x.lineTo(110 + r * Math.cos(a), 128 + r * Math.sin(a)); }
  x.fill();
  x.font = 'bold 30px Arial'; x.textAlign = 'center'; x.fillText('CLUB', 110, 70);
  const jpg = await new Promise((si) => c.toBlob(si, 'image/jpeg', 0.45));
  await imagen.cargar(jpg, 'ejemplo');
  estrenar();
};

// ---------------------------------------------------------------- salida

const aBlob = (c) => new Promise((si, no) => c.toBlob((b) => (b ? si(b) : no(new Error('la imagen es demasiado grande'))), 'image/png'));

$('#svg').onclick = (e) => conBoton(e.currentTarget, 'Armando el SVG…', async () => {
  await procesar();
  const s = svgFinal();
  descargar(new Blob([s], { type: 'image/svg+xml' }), imagen.archivo + '.svg');
  aviso(`Listo: SVG de ${fmt(s.length / 1024, 0)} KB con ${ultimo.colores.length === 1 ? 'un color' : ultimo.colores.length + ' colores'}.`);
});
/** El vector dibujado con el lado más largo en `lado` píxeles. */
function lienzoVector(lado) {
  const caja = estado.recortar ? ultimo.caja : [0, 0, ultimo.W, ultimo.H], f = lado / Math.max(caja[2], caja[3]);
  const c = h('canvas', { width: Math.max(1, Math.round(caja[2] * f)), height: Math.max(1, Math.round(caja[3] * f)) }), x = c.getContext('2d');
  x.scale(c.width / caja[2], c.height / caja[3]); x.translate(-caja[0], -caja[1]);
  x.lineWidth = 0.8;
  for (const o of conColor()) { const p = new Path2D(o.d); x.fillStyle = x.strokeStyle = o.hex; x.fill(p, 'evenodd'); x.stroke(p); }
  return c;
}

selectorImpresora($('#impresora'));
$('#tresmf').onclick = (e) => conBoton(e.currentTarget, 'Armando el 3MF…', async () => {
  await procesar();
  // Se cargan recién acá: el recorte trae una librería aparte
  const [THREE, { siluetasDeSVG }, { contornoDeFormas }] = await Promise.all([import('three'), import('../taller/recorte.js'), import('../taller/contorno.js')]);
  const { alto, base, borde } = estado, piezas = [];
  const formasDe = (s) => s.formas.map((f) => { const o = new THREE.Shape(f.borde); o.holes = f.huecos.map((x) => new THREE.Path(x)); return o; });
  const subir = (formas, z, depth) => new THREE.ExtrudeGeometry(formas, { depth, bevelEnabled: false }).translate(0, 0, z);
  const svg = svgFinal(), siluetas = siluetasDeSVG(svg, estado.ancho, true);
  if (!siluetas.length) throw new Error('no quedó ninguna forma');
  if (base > 0) {
    const silueta = siluetas.flatMap(formasDe);
    piezas.push({ nombre: 'Base', hex: estado.baseHex, geo: subir(contornoDeFormas(silueta, borde, { cierre: 0.4, suavizado: 0.1 }).formas, 0, base) });
  }
  for (const s of siluetas) piezas.push({ nombre: 'Dibujo ' + s.color, hex: s.color, geo: subir(formasDe(s), base, alto) });
  const r = await armar3mf({ titulo: imagen.nombre, piezas, impresora: $('#impresora').value, miniatura: await miniatura(lienzoVector(512)) });
  piezas.forEach((p) => p.geo.dispose());
  descargar(r.blob, imagen.archivo + '.3mf');
  aviso(`Listo: 3MF con ${r.bobinas === 1 ? 'una bobina' : r.bobinas + ' bobinas'}.` + (r.entra ? '' : ` Ojo: no entra en la cama de la ${r.impresora}.`));
});

$('#png-vector').onclick = (e) => conBoton(e.currentTarget, 'Armando…', async () => {
  await procesar();
  const c = lienzoVector(LADO_PNG);
  descargar(await aBlob(c), imagen.archivo + '_vector.png');
  aviso(`Listo: PNG de ${c.width} × ${c.height} px.`);
});
$('#png-mejorada').onclick = (e) => conBoton(e.currentTarget, 'Armando…', async () => {
  await procesar();
  const [a, b, w, t] = estado.recortar && estado.modo !== 'uno' ? ultimo.caja : [0, 0, ultimo.W, ultimo.H];
  const c = h('canvas', { width: w, height: t });
  c.getContext('2d').drawImage($('#ver-mejorada'), -a, -b);
  descargar(await aBlob(c), imagen.archivo + '_mejorada.png');
  aviso(`Listo: PNG de ${w} × ${t} px.`);
});

retomar('vectorizar', imagen, async (d, blob) => {
  await imagen.cargar(blob, d.nombre + '.');
  imagen.nombrar(d.elegido);
  for (const k of Object.keys(INICIAL)) if (typeof d.estado?.[k] === typeof INICIAL[k]) estado[k] = d.estado[k];
  manos = { juntar: [], quitar: [], pintar: [], ...d.manos };
  refrescar(); segunModo();
  await procesar();
});
