// La página: panel de ajustes, vista 3D, descargas y diseños guardados.

import * as THREE from 'three';
import Module from '../../lib/manifold/manifold.js';
import { crearVista, barraDeVista } from '../taller/vista.js';
import { campoNombre, nombreLimpio } from '../nombre.js';
import { CAMPOS, aProyecto, acostada, deProyecto, normalizar, separada } from './params.js';
import { PATRONES } from './patrones.js';
import { acomodar, afinado, conCanal, crearTaller, lengua, medidas, nervios, partes, pideSoportes, sobreVidrio, tramos, util } from './peine.js';
import { armarPecera } from './pecera.js';
import { proyecto3mf, repartirEnCamas } from './exportar.js';
import { armarZip, stl } from '../imagen/exportar.js';

const CLAVE = 'ryhen.peine', CLAVE_LISTA = 'ryhen.peine.disenos', CLAVE_IMP = 'ryhen.impresora', CLAVE_AVISOS = 'ryhen.peine.avisos-plegados';
const MATERIALES = { petg: 'PETG', asa: 'ASA' };
const $ = (s) => document.querySelector(s);
const leer = (k, si) => { try { return JSON.parse(localStorage.getItem(k)) ?? si; } catch { return si; } };
const escribir = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const num = (v, d = 1) => v.toLocaleString('es-AR', { maximumFractionDigits: d });
const el = (tag, props = {}, ...hijos) => { const e = Object.assign(document.createElement(tag), props); e.append(...hijos); return e; };

let p = normalizar(leer(CLAVE, {}));
let modo = 'pecera', actual = null, error = null, impresoras, taller;

try {
  const [wasm, datos] = await Promise.all([Module(), fetch('datos/perfiles-peine.json').then((r) => { if (!r.ok) throw new Error('falta datos/perfiles-peine.json'); return r.json(); })]);
  wasm.setup();
  taller = crearTaller(wasm);
  impresoras = datos.impresoras;
} catch (e) {
  $('#cargando').textContent = 'No se pudo cargar: ' + e.message;
  throw e;
}
const imp = () => impresoras[p.impresora];
// la impresora elegida es la misma para todas las herramientas
let comun = null;
try { comun = localStorage.getItem(CLAVE_IMP); } catch { /* sin permiso */ }
if (impresoras[comun]) p.impresora = comun;

// ------------------------------------------------------------ vista 3D
const lienzo = $('#lienzo');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
lienzo.prepend(renderer.domElement);
const escena = new THREE.Scene();
escena.add(new THREE.HemisphereLight(0xffffff, 0x8296ad, 2.2));
const sol = new THREE.DirectionalLight(0xffffff, 2.4);
sol.position.set(-1.2, -2, 2.4);
escena.add(sol);
const cosas = new THREE.Group(), fondo = new THREE.Group();
escena.add(cosas, fondo);
const material = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.62 });
const matLinea = new THREE.LineBasicMaterial({ color: 0x0b1420, transparent: true, opacity: 0.55 });
const matVidrio = new THREE.MeshBasicMaterial({ color: 0x8fdcf5, transparent: true, opacity: 0.2, depthWrite: false });
const matBorde = new THREE.LineBasicMaterial({ color: 0xa9e6fa, transparent: true, opacity: 0.6 });

const vista = crearVista({ renderer, lienzo, distancia: 420 });
vista.camara().position.set(-190, -330, 200);
barraDeVista(lienzo, vista, (que) => { if (que === 'encuadrar') encuadrar(); });
/** La pecera completa se encuadra entera; en las otras vistas manda el peine. */
function encuadrar() { if (modo === 'completa') vista.encuadrar(fondo, 1.5); else vista.encuadrar(cosas, 1.25); }
new ResizeObserver(() => vista.ajustar()).observe(lienzo);
vista.ajustar();
renderer.setAnimationLoop(() => vista.dibujar(escena));

function vaciar(grupo) {
  grupo.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  grupo.clear();
}

function pintarVista() {
  vaciar(cosas); vaciar(fondo);
  if (!actual) return;
  const { tipos } = actual, cama = modo === 'cama', acomodadas = [];
  const formas = tipos.flatMap((v) => {
    const a = cama ? acomodar(v.r, p, v.parte) : v.r, { vert, tri } = a, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(vert, 3));
    g.setIndex(new THREE.BufferAttribute(tri, 1));
    acomodadas.push(...Array(v.n).fill(a));
    return Array(v.n).fill({ g, lineas: tri.length < 240000 ? new THREE.EdgesGeometry(g, 32) : null });
  });
  material.color.set(p.color);
  const lugares = cama ? repartirEnCamas(acomodadas, imp()) : tipos.flatMap((v) => v.xs.map((x) => ({ x, y: 0 })));
  for (const [i, l] of lugares.entries()) {
    const { g, lineas } = formas[i], o = new THREE.Mesh(g, material);
    if (lineas) o.add(new THREE.LineSegments(lineas, matLinea));
    o.position.set(l.x - (cama ? imp().ancho / 2 : 0), l.y - (cama ? imp().fondo / 2 : 0), 0);
    cosas.add(o);
  }
  if (cama) {
    const { ancho, fondo: f } = imp(), vistas = new Set();
    for (const l of lugares) {
      if (vistas.has(l.cama)) continue;
      vistas.add(l.cama);
      const cols = Math.ceil(Math.sqrt(lugares.at(-1).cama)), i = l.cama - 1, x = (i % cols) * ancho * 1.2, y = -Math.floor(i / cols) * f * 1.2;
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const a = (k / 10 - 0.5) * ancho, b = (k / 10 - 0.5) * f;
        pts.push(a + x, y - f / 2, -0.1, a + x, y + f / 2, -0.1, x - ancho / 2, b + y, -0.1, x + ancho / 2, b + y, -0.1);
      }
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      fondo.add(new THREE.LineSegments(q, new THREE.LineBasicMaterial({ color: 0x55708d })));
    }
  } else if (modo === 'completa') {
    fondo.add(armarPecera(p));
  } else if (sobreVidrio(p)) {
    const baja = (conCanal(p) ? Math.max(p.frente, p.dorso) : 0) + Math.max(25, p.alto * 0.5);
    const caja = new THREE.BoxGeometry(p.largo + 30, p.vidrio, baja);
    caja.translate(0, 0, -baja / 2);
    fondo.add(new THREE.Mesh(caja, matVidrio), new THREE.LineSegments(new THREE.EdgesGeometry(caja), matBorde));
  }
}

// ------------------------------------------------------------ cálculo
function avisos() {
  const l = [], mal = (t) => l.push([t, true]), ojo = (t) => l.push([t, false]);
  if (error) { mal(error); return l; }
  const { r, t } = actual, m = medidas(p), i = imp(), a = acomodar(r, p, actual.tipos[0].parte), parado = !acostada(p);
  if (r.sueltas) mal('Hay pedazos sueltos: bajá el tamaño del hueco o subí el material entre huecos.');
  if (!r.huecos) mal('No entra ningún hueco: achicalos o achicá el marco.');
  if (t.enCama > util(i) + 0.01) mal(`${t.n > 1 ? 'Cada parte' : 'El peine'} mide ${num(t.enCama)} mm y en la ${i.nombre} entran ${util(i)}. Dividilo en más partes.`);
  if (t.n > 1 && p.union !== 'tope' && !lengua(p).sale) {
    ojo(lengua(p).fina ? 'Para esta unión hace falta más espesor de placa, menos luz entre partes o más marco a los costados. Por ahora van a tope.' : 'No hay lugar para la unión: subí el marco de los costados a 3 mm o más. Por ahora van a tope.');
  }
  if (a.fondo > i.fondo - 10) mal(separada(p) ? 'La rejilla no entra acostada en la cama: bajá el alto o hacelo en una sola pieza, parado.' : 'Acostado no entra en la cama: ponelo parado.');
  if (a.alto > i.alto) mal(`Parado mide ${num(a.alto)} mm y la impresora llega a ${i.alto}.`);
  if (p.barra * afinado(p) < 1.2) ojo('Las barras quedan de menos de 1,2 mm: se quiebran fácil.');
  const v = p.alto - m.ventana.z - m.ventana.sup;
  if (['ranuras', 'inclinadas', 'ondas', 'zigzag', 'arcos'].includes(p.patron) && v / (p.travesanos + 1) > 80 && p.barra < 5) ojo('Las barras son largas y finas: sumá un travesaño de refuerzo.');
  const puente = p.patron === 'horizontales' ? (t.largo - 2 * p.marcoLat) / (p.travesanos + 1) : p.patron === 'ladrillos' ? p.largoHueco : p.patron === 'cuadros' ? p.hueco : 0;
  if (parado && puente > 25) ojo(`Parado, cada hueco es un puente de ${num(puente, 0)} mm: ${p.patron === 'horizontales' ? 'sumá travesaños' : 'acortalos'} o imprimilo acostado.`);
  if (p.nervios) {
    const hay = nervios(p, t.largo).length;
    if (!m.nervio.sale) ojo('No hay dónde apoyar los contrafuertes: centrá la placa, afinala o ensanchá lo que apoya en el vidrio.');
    else if (hay < p.nervios) ojo(`${hay ? `Entran sólo ${hay}` : 'No entran'} contrafuertes en cada parte: bajá la cantidad o el ancho.`);
    if (hay && m.nervio.sale < p.nervioSale - 0.01) ojo(`Los contrafuertes salen ${num(m.nervio.sale)} mm: es lo que da el apoyo.`);
  }
  if (pideSoportes(p, t.n)) {
    const g = lengua(p), porUnion = t.n > 1 && acostada(p) && g.aleta && g.sale, filo = p.union === 'machihembrada' ? 'el filo de la machihembrada' : 'la mitad de la solapada';
    ojo((porUnion ? `Con la rejilla acostada, ${filo} queda en el aire y lleva soportes. La unión «Con encastre» no los necesita en la rejilla.`
      : separada(p) ? 'El canal lleva soportes porque una pata baja más que la otra.' : 'En esta posición lleva soportes.')
      + ' El 3MF ya los trae activados; si girás el STL, depende de cómo lo pongas.');
  }
  return l;
}

// los avisos tapan parte de la vista: se pueden plegar y queda sólo el botón
const btnAvisos = el('button', { type: 'button', className: 'ver-avisos' });
let plegados = leer(CLAVE_AVISOS, false) === true;
btnAvisos.onclick = () => { plegados = !plegados; escribir(CLAVE_AVISOS, plegados); verAvisos(); };
function verAvisos() {
  const n = $('#avisos').querySelectorAll('div:not(.fijo)').length;
  $('#avisos').classList.toggle('plegado', plegados);
  btnAvisos.textContent = plegados ? `⚠ Ver ${n} ${n === 1 ? 'aviso' : 'avisos'}` : 'Ocultar avisos';
  btnAvisos.setAttribute('aria-expanded', !plegados);
}

function mostrarTexto() {
  const lista = avisos();
  $('#avisos').replaceChildren(...(lista.length ? [btnAvisos] : []), ...lista.map(([t, mal]) => el('div', { textContent: t, className: mal ? 'mal' : '' })));
  btnAvisos.classList.toggle('mal', lista.some(([, mal]) => mal));
  verAvisos();
  const ok = !error;
  for (const b of ['#btn-3mf', '#btn-stl']) $(b).disabled = !ok || !actual.r.huecos;
  $('#btn-prueba').hidden = !conCanal(p);
  $('#patron-nombre').textContent = PATRONES[p.patron].nombre;
  if (!ok) { $('#info').textContent = ''; return; }
  const { r, t } = actual, m = medidas(p), total = r.huecos * t.n, gramos = actual.tipos.reduce((s, v) => s + v.r.gramos * v.n, 0);
  $('#info').replaceChildren(
    el('b', { textContent: `${num(p.largo)} × ${num(m.prof)} × ${num(m.altoTotal)} mm` }), el('br'),
    separada(p) ? `Rejilla${t.n > 1 ? ` en ${t.n} partes` : ''} + canal${t.n > 1 ? ` en ${t.n + 1}` : ''} · ` : t.n > 1 ? `${t.n} partes de ${num(t.largo)} mm · ` : '', `${total} ${total === 1 ? 'hueco' : 'huecos'}`, el('br'),
    `Paso de agua ${num((r.area * t.n) / 100)} cm² (${num((100 * r.area) / r.ventana, 0)} % de la rejilla)`, el('br'),
    `Unos ${num(gramos, 0)} g de ${MATERIALES[p.material]}, macizo`,
    ...(modo === 'completa' ? [el('br'), 'La pecera es de ejemplo: a medida están el peine y su hueco.'] : []),
  );
  $('#btn-stl').textContent = actual.tipos.length > 1 ? 'STL de cada parte' : 'STL';
  $('#nota-pie').textContent = (actual.tipos.length > 1 ? `El 3MF trae las ${actual.tipos.reduce((s, v) => s + v.n, 0)} partes ya acomodadas. ` : '')
    + (conCanal(p) ? 'Imprimí primero la prueba de calce: son 15 mm de canal para ver si entra en tu vidrio' + (separada(p) ? ', y un pedazo de placa para probar la guía.' : '.') : '');
}

function calcular() {
  try {
    const t = tramos(p, imp());
    const tipos = partes(p, t).map((v) => ({ ...v, r: taller.pieza(p, v.largo, v) }));
    actual = { t, tipos, r: tipos[0].r }; error = null;
  } catch (e) { actual = null; error = e.message || String(e); }
  $('#cargando').classList.add('oculto');
  pintarVista(); mostrarTexto(); verNombre();
}

let espera = 0;
/** Junta los cambios seguidos de un deslizador en un solo cálculo por cuadro. */
function cambio() {
  escribir(CLAVE, p);
  mostrarCampos();
  clearTimeout(espera);
  espera = setTimeout(calcular, 30);
}

// ------------------------------------------------------------ panel
const refrescos = [];
function armarCampo(c) {
  const ayuda = c.ayuda ? el('small') : '';
  const alCambiar = (v) => {
    // la pestaña de la L acompaña al vidrio mientras midan lo mismo
    if (c.k === 'vidrio' && p.pestana === p.vidrio) p.pestana = Math.max(4, v);
    p[c.k] = v;
    // la placa plana y la L se imprimen acostadas sin soportes; el canal, parado
    if (c.k === 'montaje') {
      p.orientacion = v === 'canal' ? 'parado' : 'acostado';
      p.lado = v === 'ele' ? 'frente' : 'centro';
      if (v === 'ele') p.pestana = Math.max(4, p.vidrio);
    }
    cambio();
  };
  let caja, poner;
  if (c.tilde) {
    const i = el('input', { type: 'checkbox' });
    i.onchange = () => alCambiar(i.checked);
    caja = el('label', { className: 'campo-check' }, i, el('span', {}, c.t, ayuda));
    poner = () => { i.checked = p[c.k]; };
  } else if (c.opciones) {
    const s = el('select', {}, ...Object.entries(c.opciones).map(([v, t]) => new Option(t, v)));
    s.onchange = () => alCambiar(c.num ? +s.value : s.value);
    caja = el('label', { className: 'campo' }, el('span', { textContent: c.t }), s, ayuda);
    poner = () => { s.value = String(p[c.k]); };
  } else {
    const max = c.tope || c.max, id = 'c-' + c.k;
    const r = el('input', { type: 'range', min: c.min, max, step: c.paso, ariaLabel: c.t });
    const n = el('input', { type: 'number', min: c.min, max: c.max, step: 'any', id });
    r.oninput = () => alCambiar(+r.value);
    // mientras se escribe sólo se toma lo que ya es válido; al salir se corrige
    n.oninput = () => { const v = n.valueAsNumber; if (v >= c.min && v <= c.max) alCambiar(v); };
    n.onchange = () => { const v = n.valueAsNumber; alCambiar(Number.isNaN(v) ? p[c.k] : Math.max(c.min, Math.min(c.max, v))); n.value = p[c.k]; };
    caja = el('div', { className: 'campo' }, el('label', { htmlFor: id, textContent: c.t }),
      el('div', { className: 'par-num' }, r, el('div', { className: 'num' }, n, el('i', { textContent: c.u ?? 'mm' }))), ayuda);
    poner = () => { r.value = p[c.k]; if (document.activeElement !== n) n.value = p[c.k]; };
  }
  refrescos.push(() => {
    caja.hidden = !!c.si && !c.si(p, tramos(p, imp()).n);
    poner();
    if (ayuda) { ayuda.textContent = c.ayuda(p); ayuda.hidden = !ayuda.textContent; }
  });
  return caja;
}
for (const d of document.querySelectorAll('[data-campos]')) d.append(...CAMPOS[d.dataset.campos].map(armarCampo));

function elegirPatron(k) {
  // las medidas sugeridas cambian con el patrón, salvo que las hayas tocado
  const viejo = PATRONES[p.patron], nuevo = PATRONES[k];
  for (const c of ['hueco', 'barra', 'redondeo']) if (p[c] === viejo[c]) p[c] = nuevo[c];
  p.patron = k;
  cambio();
}

for (const [k, pat] of Object.entries(PATRONES)) {
  const cv = el('canvas', { width: 160, height: 120 }), b = el('button', { type: 'button' }, cv, pat.nombre);
  const x = cv.getContext('2d'), W = 48, H = 36, f = 160 / W;
  x.fillStyle = '#8fb3cf'; x.fillRect(0, 0, 160, 120);
  x.fillStyle = '#101c2a'; x.beginPath();
  const demo = normalizar({ patron: k, hueco: pat.hueco, barra: Math.min(3, pat.barra), redondeo: pat.redondeo, largoHueco: 12, onda: 18, amplitud: 4, cortar: true });
  for (const q of taller.calado(demo, W - 6, H - 6).polis) {
    q.forEach(([a, c], i) => (i ? x.lineTo((a + 3) * f, (H - 3 - c) * f) : x.moveTo((a + 3) * f, (H - 3 - c) * f)));
    x.closePath();
  }
  x.fill();
  b.onclick = () => elegirPatron(k);
  refrescos.push(() => b.setAttribute('aria-pressed', p.patron === k));
  $('#patrones').append(b);
}

const selImp = $('#impresora'), selMat = $('#material'), color = $('#color');
selImp.append(...Object.entries(impresoras).map(([id, i]) => new Option(`${i.nombre} · ${i.ancho} × ${i.fondo} mm`, id)));
selImp.onchange = () => { p.impresora = selImp.value; try { localStorage.setItem(CLAVE_IMP, p.impresora); } catch { /* no es grave */ } cambio(); };
selMat.onchange = () => { p.material = selMat.value; cambio(); };
color.oninput = () => { p.color = color.value; material.color.set(p.color); escribir(CLAVE, p); };

function mostrarCampos() {
  if (!impresoras[p.impresora]) p.impresora = Object.keys(impresoras)[0];
  // la A1 mini no trae perfil de ASA
  const hay = Object.keys(MATERIALES).filter((m) => imp().config[m]);
  if (!hay.includes(p.material)) p.material = hay[0];
  selMat.replaceChildren(...hay.map((m) => new Option(MATERIALES[m], m)));
  selImp.value = p.impresora; selMat.value = p.material; color.value = p.color;
  for (const f of refrescos) f();
}

for (const b of document.querySelectorAll('[data-modo]')) {
  b.onclick = () => { modo = b.dataset.modo; verModo(); pintarVista(); mostrarTexto(); encuadrar(); };
}
const verModo = () => document.querySelectorAll('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.modo === modo));

// ------------------------------------------------------------ descargas
const sugerido = () => `peine-${p.patron}-${num(p.largo).replace(/\./g, '')}x${num(p.alto)}` + (sobreVidrio(p) ? `-vidrio-${num(p.vidrio)}` : '');
const verNombre = campoNombre($('#panel footer'), { leer: () => p.nombre, escribir: (v) => { p.nombre = v; escribir(CLAVE, p); }, sugerido });
const nombre = () => nombreLimpio(p.nombre) || sugerido();

function bajar(datos, archivo) {
  const a = el('a', { href: URL.createObjectURL(datos instanceof Blob ? datos : new Blob([datos])), download: archivo });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

const aBlob = (cv) => new Promise((si) => cv.toBlob(si, 'image/png'));
/** Foto de la vista sin el cubo de orientación. */
function foto() {
  renderer.render(escena, vista.camara());
  const o = renderer.domElement, c = el('canvas', { width: o.width, height: o.height }), x = c.getContext('2d');
  x.fillStyle = getComputedStyle(lienzo).backgroundColor; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(o, 0, 0);
  return c;
}
async function miniatura() {
  const f = foto(), lado = Math.min(f.width, f.height), c = el('canvas', { width: 512, height: 512 });
  c.getContext('2d').drawImage(f, (f.width - lado) / 2, (f.height - lado) / 2, lado, lado, 0, 0, 512, 512);
  return new Uint8Array(await (await aBlob(c)).arrayBuffer());
}

/** Por si se aprieta el botón antes de que termine el último cálculo. */
const alDia = () => { clearTimeout(espera); calcular(); return !error; };
const conErrores = (f) => async () => { try { await f(); } catch (e) { $('#avisos').prepend(el('div', { className: 'mal fijo', textContent: 'No se pudo exportar: ' + e.message })); } };

$('#btn-3mf').onclick = conErrores(async () => {
  if (!alDia()) return;
  bajar(await proyecto3mf({
    titulo: nombre(), mallas: actual.tipos.flatMap((v) => Array(v.n).fill({ ...acomodar(v.r, p, v.parte), nombre: separada(p) ? v.nombre : '' })), impresora: imp(), material: p.material, hex: p.color,
    soportes: pideSoportes(p, actual.t.n), borde: !acostada(p) || separada(p), miniatura: await miniatura(),
  }), nombre() + '.3mf');
});
$('#btn-stl').onclick = conErrores(async () => {
  if (!alDia()) return;
  const { tipos } = actual, n = nombre();
  if (tipos.length === 1) return bajar(stl([acomodar(tipos[0].r, p)]), n + '.stl');
  bajar(await armarZip(tipos.map((v) => ({ nombre: `${n}-${v.nombre}${v.n > 1 ? `-x${v.n}` : ''}.stl`, trozos: [stl([acomodar(v.r, p, v.parte)])] }))), n + '.zip');
});
$('#btn-prueba').onclick = conErrores(async () => bajar(stl([acomodar(taller.prueba(p), p, 'canal')]), `prueba-calce-vidrio-${num(p.vidrio)}-holgura-${num(p.holgura, 2)}.stl`));
$('#btn-png').onclick = conErrores(async () => bajar(await aBlob(foto()), nombre() + '.png'));
$('#guardar').onclick = () => bajar(new Blob([aProyecto(p)], { type: 'application/json' }), nombre() + '.peine.json');
$('#abrir').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';   // para poder abrir dos veces el mismo
  if (!f) return;
  try {
    const nuevo = deProyecto(await f.text());
    // la impresora ya elegida en este navegador manda sobre la del archivo
    let elegida = null;
    try { elegida = localStorage.getItem(CLAVE_IMP); } catch { /* sin permiso */ }
    if (impresoras[elegida]) nuevo.impresora = elegida;
    p = nuevo;
    cambio(); encuadrarLuego();
  } catch (err) {
    mostrarTexto();
    $('#avisos').prepend(el('div', { className: 'mal fijo', textContent: 'No se pudo abrir: ' + err.message }));
  }
};
$('#btn-reset').onclick = () => {
  if (!confirm('¿Volver a las medidas de arranque? Los diseños guardados no se tocan.')) return;
  p = normalizar({ impresora: p.impresora, color: p.color });
  cambio(); encuadrarLuego();
};

// ------------------------------------------------------------ diseños guardados
function verLista() {
  const lista = leer(CLAVE_LISTA, []);
  $('#cuantos').textContent = lista.length || '';
  $('#biblioteca').replaceChildren(...(lista.length ? lista.map((d, i) => {
    const abrir = el('button', { type: 'button', className: 'nombre', textContent: d.nombre, title: 'Abrir' });
    abrir.onclick = () => { p = normalizar({ ...d.p, impresora: p.impresora }); $('#diseno-nombre').value = d.nombre; cambio(); encuadrarLuego(); };
    const borrar = el('button', { type: 'button', className: 'chico', textContent: 'Borrar', ariaLabel: 'Borrar ' + d.nombre });
    borrar.onclick = () => { if (confirm(`¿Borrar «${d.nombre}»?`)) { lista.splice(i, 1); escribir(CLAVE_LISTA, lista); verLista(); } };
    return el('div', { className: 'diseno' }, abrir, borrar);
  }) : [el('p', { className: 'ayuda', textContent: 'Todavía no guardaste ninguno. Quedan en este navegador.' })]));
}
$('#btn-guardar').onclick = () => {
  const n = $('#diseno-nombre').value.trim() || sugerido(), lista = leer(CLAVE_LISTA, []), i = lista.findIndex((d) => d.nombre === n);
  if (i >= 0 && !confirm(`Ya hay un diseño «${n}». ¿Lo reemplazo?`)) return;
  const d = { nombre: n, p: { ...p } };
  if (i >= 0) lista[i] = d; else lista.unshift(d);
  if (!escribir(CLAVE_LISTA, lista)) alert('El navegador no dejó guardar el diseño.');
  verLista();
};

const encuadrarLuego = () => setTimeout(encuadrar, 60);

verModo(); verLista(); mostrarCampos(); calcular();
encuadrar();
