// Lo que comparten las herramientas de imagen: worker, catálogo, imagen, visor y
// enlace entre controles y estado.

import { coberturaEstimada } from './motor.js';
import { hexDeLineal, linealDeHex } from './color.js';
import { Visor } from './visor.js';
import { recuperar } from './guardado.js';
import { campoNombre, nombreLimpio } from '../nombre.js';
import { escribible } from '../valor.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const fmt = (v, d = 2) => Number(v).toLocaleString('es-AR', { maximumFractionDigits: d });

/** h('button.chico', {onclick}, 'texto', hijo...) */
export function h(sel, attrs = {}, ...hijos) {
  const [tag, ...cl] = sel.split('.');
  const e = document.createElement(tag);
  if (cl.length) e.className = cl.join(' ');
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v === undefined) continue;
    if (k.startsWith('on')) e[k] = v;
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.flat().filter((x) => x !== null && x !== false && x !== undefined));
  return e;
}

export function guardarLocal(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin espacio: no es grave */ } }
export function leerLocal(k, def) { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } }

export function aviso(texto, tipo = '') {
  const c = $('#avisos') || document.body.appendChild(h('div', { id: 'avisos', role: 'status' }));
  const a = h('div.aviso' + (tipo ? '.' + tipo : ''), {}, texto);
  c.append(a);
  setTimeout(() => a.remove(), tipo === 'error' ? 9000 : 4500);
}

export function descargar(blob, nombre) {
  const a = h('a', { href: URL.createObjectURL(blob), download: nombre });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// ---------------------------------------------------------------- worker

const obrero = new Worker(new URL('./trabajador.js', import.meta.url), { type: 'module' });
const esperas = new Map();
let serie = 0;
obrero.onmessage = ({ data }) => {
  const e = esperas.get(data.id);
  esperas.delete(data.id);
  if ('error' in data) e.no(new Error(data.error)); else e.si(data.ok);
};
obrero.onerror = (e) => {
  aviso('Falló el procesador de imágenes: ' + (e.message || 'recargá la página'), 'error');
  for (const x of esperas.values()) x.no(new Error('worker'));
  esperas.clear();
};
export const pedir = (tarea, datos) => new Promise((si, no) => {
  const id = ++serie;
  esperas.set(id, { si, no });
  obrero.postMessage({ id, tarea, datos });
});

/**
 * Encadena recálculos: si llegan varios pedidos mientras uno corre, sólo se
 * hace el último. La promesa se resuelve cuando ya no queda nada pendiente.
 */
export function recalculador(fn) {
  let corriendo = null, otra = false;
  return () => {
    if (corriendo) { otra = true; return corriendo; }
    corriendo = (async () => {
      document.body.classList.add('ocupado');
      try { do { otra = false; await fn(); } while (otra); }
      catch (e) { console.error(e); aviso('No se pudo procesar: ' + e.message, 'error'); }
      finally { corriendo = null; document.body.classList.remove('ocupado'); }
    })();
    return corriendo;
  };
}

// ---------------------------------------------------------------- filamentos

const [catalogo, perfiles] = await Promise.all(
  ['filamentos', 'perfiles'].map((n) => fetch(new URL(`../../datos/${n}.json`, import.meta.url)).then((r) => r.json())),
);
export const IMPRESORAS = perfiles.impresoras;
const propios = leerLocal('forge.propios', []);
const coberturas = leerLocal('forge.coberturas', {});
const tengo = new Set(leerLocal('forge.tengo', []));
export const nombreFil = (f) => (f.tipo === 'PLA Matte' ? f.nombre + ' mate' : f.nombre);

const completar = (f) => ({ ...f, cob: coberturas[f.id] ?? coberturaEstimada(f.hex) });
export const todos = () => [...propios, ...catalogo].map(completar);
export const mios = () => todos().filter((f) => tengo.has(f.id));
export const porId = (id) => todos().find((f) => f.id === id);
export function guardarCobertura(id, mm) { coberturas[id] = mm; guardarLocal('forge.coberturas', coberturas); }

/** Lista para elegir colores automáticamente; avisa si no alcanza. */
export function candidatos(soloMios) {
  if (!soloMios) return todos();
  const m = mios();
  if (m.length >= 2) return m;
  aviso('Marcá al menos dos filamentos en “Mis filamentos”. Por ahora uso todo el catálogo.');
  return todos();
}

/** Abre el catálogo. Resuelve con un filamento, o null si se cierra. */
export function elegirFilamento({ actual = null, soloMarcar = false } = {}) {
  return new Promise((listo) => {
    let salida = null;
    const buscar = h('input', { type: 'search', placeholder: 'Buscar por nombre o código', 'aria-label': 'Buscar filamento' });
    const ver = h('input', { type: 'checkbox' });
    const lista = h('div.catalogo');
    const color = h('input', { type: 'color', value: actual?.hex || '#808080', 'aria-label': 'Color' });
    const nombre = h('input', { type: 'text', placeholder: 'Nombre, p. ej. Grilon rojo', 'aria-label': 'Nombre del filamento' });
    const pintar = () => {
      const q = buscar.value.trim().toLowerCase();
      const fs = todos().filter((f) => (!ver.checked || tengo.has(f.id)) && `${f.nombre} ${f.en || ''} ${f.tipo} ${f.id}`.toLowerCase().includes(q));
      lista.replaceChildren(...fs.map((f) => h('div.fila-cat' + (f.id === actual?.id ? '.actual' : ''), {},
        h('button.elegir', { type: 'button', disabled: soloMarcar, onclick: () => { salida = f; dlg.close(); } },
          h('span.muestra', { style: 'background:' + f.hex }),
          h('span', {}, nombreFil(f), h('small', {}, f.propio ? 'Propio' : `${f.tipo} · ${f.id}`))),
        f.propio && h('button.icono', { type: 'button', title: 'Borrar este filamento propio', 'aria-label': 'Borrar ' + f.nombre, onclick: () => {
          propios.splice(propios.findIndex((x) => x.id === f.id), 1); tengo.delete(f.id);
          guardarLocal('forge.propios', propios); guardarLocal('forge.tengo', [...tengo]); pintar();
        } }, '×'),
        h('label.tengo', {}, h('input', { type: 'checkbox', checked: tengo.has(f.id), onchange: (e) => {
          if (e.target.checked) tengo.add(f.id); else tengo.delete(f.id);
          guardarLocal('forge.tengo', [...tengo]);
        } }), 'Lo tengo'))));
      if (!fs.length) lista.append(h('p.nota', {}, ver.checked && !q ? 'Todavía no marcaste ninguno con “Lo tengo”.' : 'Ningún filamento coincide.'));
    };
    buscar.oninput = ver.onchange = pintar;
    const dlg = h('dialog.dlg', { 'aria-label': 'Filamentos' },
      h('header', {}, h('h2', {}, soloMarcar ? 'Mis filamentos' : 'Elegir filamento'),
        h('button.icono', { type: 'button', 'aria-label': 'Cerrar', onclick: () => dlg.close() }, '×')),
      h('div.dlg-filtros', {}, buscar, h('label.tilde', {}, ver, 'Sólo los que tengo')),
      lista,
      h('form.propio', { onsubmit: (e) => {
        e.preventDefault();
        const f = { id: 'P' + Date.now().toString(36), tipo: 'PLA', nombre: nombre.value.trim() || color.value.toUpperCase(), hex: color.value.toUpperCase(), propio: true };
        propios.unshift(f); tengo.add(f.id);
        guardarLocal('forge.propios', propios); guardarLocal('forge.tengo', [...tengo]);
        if (soloMarcar) { nombre.value = ''; pintar(); } else { salida = completar(f); dlg.close(); }
      } }, h('span', {}, 'Otra marca'), color, nombre, h('button', {}, 'Agregar')));
    dlg.onclose = () => { dlg.remove(); listo(salida); };
    dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };
    document.body.append(dlg);
    pintar();
    dlg.showModal();
  });
}

// ---------------------------------------------------------------- controles

/** Une [data-p="clave"] con estado.clave. Devuelve una función que refresca. */
export function enlazar(raiz, estado, alCambiar) {
  const campos = $$('[data-p]', raiz), escritos = new Map();
  const mostrar = (el) => {
    const v = estado[el.dataset.p];
    if (el.type === 'checkbox') el.checked = !!v;
    else if (document.activeElement !== el || el.type !== 'number') el.value = v;
    escritos.get(el)?.ver();
  };
  for (const el of campos) {
    const texto = el.type === 'range' && el.parentElement.querySelector('output'), clave = el.dataset.p;
    if (texto) {
      escritos.set(el, escribible(el, texto, { u: el.dataset.u, leer: () => estado[clave], poner: (v) => {
        if (estado[clave] === v) return;
        estado[clave] = v;
        mostrar(el);
        alCambiar(clave);
      } }));
    }
    const leer = (final) => {
      const k = el.dataset.p;
      let v = el.type === 'checkbox' ? el.checked : el.value;
      if (el.type === 'number' || el.type === 'range' || el.dataset.num !== undefined) {
        v = parseFloat(v);
        const fuera = !Number.isFinite(v) || (el.min !== '' && v < +el.min) || (el.max !== '' && v > +el.max);
        // Mientras se escribe se ignora lo inválido; al salir se corrige
        if (el.type === 'number' && fuera) {
          if (!final) return;
          v = Number.isFinite(v) ? Math.min(+el.max, Math.max(+el.min, v)) : estado[k];
          el.value = v;
        }
      }
      if (estado[k] === v) return;
      estado[k] = v;
      mostrar(el);
      alCambiar(k);
    };
    el.addEventListener('input', () => leer(false));
    el.addEventListener('change', () => leer(true));
  }
  const refrescar = () => campos.forEach(mostrar);
  refrescar();
  return refrescar;
}

export function llenarImpresoras(sel) {
  sel.append(...Object.entries(IMPRESORAS).map(([id, i]) => h('option', { value: id }, `${i.nombre} · ${i.ancho} × ${i.fondo} mm`)));
}

/** Dos partes con el mismo color van en la misma bobina. */
export function unificar(partes, columnas) {
  const unicas = [], mapa = partes.map((p) => {
    let i = unicas.findIndex((u) => u.hex === p.hex);
    if (i < 0) i = unicas.push(p) - 1;
    return i;
  });
  return { partes: unicas, columnas: columnas.map((c) => c.map((t) => ({ ...t, parte: mapa[t.parte] }))) };
}

/** Gramos de PLA por parte, macizo. */
export function gramos(cls, columnas, nPartes, celda) {
  const cuenta = new Float64Array(columnas.length), g = new Float64Array(nPartes);
  for (const c of cls) if (c >= 0) cuenta[c]++;
  columnas.forEach((col, c) => { for (const t of col) g[t.parte] += cuenta[c] * celda * celda * (t.z1 - t.z0) * 0.00124; });
  return g;
}

// ---------------------------------------------------------------- imagen

export class Imagen {
  /** @param prefijo  de los archivos que se bajan, si no se les pone nombre */
  constructor(prefijo = '') { this.lienzo = null; this.nombre = 'imagen'; this.prefijo = prefijo; this.elegido = ''; }

  /** El campo para ponerle nombre al archivo. `anotar` lo guarda. */
  conNombre(anotar) {
    this.verNombre = campoNombre($('#panel footer'), {
      leer: () => this.elegido, sugerido: () => this.sugerido,
      escribir: (v) => { this.elegido = v; if (this.lienzo) anotar(); },
    });
  }
  nombrar(elegido) { this.elegido = typeof elegido === 'string' ? elegido : ''; this.verNombre?.(); }

  async cargar(blob, nombre) {
    let bmp;
    try { bmp = await createImageBitmap(blob); } catch { throw new Error('ese archivo no es una imagen que el navegador pueda leer (probá PNG, JPG o WebP)'); }
    const f = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    this.desdeLienzo(Math.round(bmp.width * f), Math.round(bmp.height * f), (c, a, b) => { c.imageSmoothingQuality = 'high'; c.drawImage(bmp, 0, 0, a, b); }, nombre);
    bmp.close();
  }

  desdeLienzo(a, b, dibujar, nombre) {
    if (this.lienzo) this.elegido = '';   // otra imagen, otro nombre
    this.lienzo = h('canvas', { width: a, height: b });
    dibujar(this.lienzo.getContext('2d'), a, b);
    this.blob = null;
    const este = this.lienzo;
    // Copia para el guardado automático
    this.lista = new Promise((si) => este.toBlob((x) => { if (this.lienzo === este) this.blob = x; si(); }, 'image/png'));
    this.nombre = (nombre || 'imagen').replace(/\.[^.]+$/, '');
    this.verNombre?.();
  }

  get aspecto() { return this.lienzo.width / this.lienzo.height; }
  get archivo() { return nombreLimpio(this.elegido) || this.sugerido; }
  get sugerido() { return this.prefijo + (this.nombre.normalize('NFD').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50) || 'imagen'); }

  /** Dibuja la imagen cubriendo W × H, según zoom y posición (0..100). */
  encuadrar(W, H, { zoom, x, y }, fuente = this.lienzo) {
    const c = h('canvas', { width: W, height: H }), ctx = c.getContext('2d', { willReadFrequently: true });
    const { width: a, height: b } = fuente;
    const f = Math.max(W / a, H / b) * zoom;
    ctx.imageSmoothingQuality = 'high';
    // Con zoom < 1 sobra lugar: se centra en vez de correr
    const dx = (W - a * f) * (x / 100), dy = (H - b * f) * (y / 100);
    ctx.drawImage(fuente, dx, dy, a * f, b * f);
    return c;
  }

  pixeles(W, H, encuadre) { return this.encuadrar(W, H, encuadre).getContext('2d').getImageData(0, 0, W, H).data; }
}

/** Arrastrar, pegar y botón de archivo. */
export function entradaDeImagen(zona, input, alRecibir) {
  const usar = (f) => { if (f) alRecibir(f, f.name); };
  input.onchange = () => { usar(input.files[0]); input.value = ''; };
  let n = 0;
  zona.addEventListener('dragenter', (e) => { e.preventDefault(); n++; zona.classList.add('soltar'); });
  zona.addEventListener('dragleave', () => { if (--n <= 0) { n = 0; zona.classList.remove('soltar'); } });
  zona.addEventListener('dragover', (e) => e.preventDefault());
  zona.addEventListener('drop', (e) => { e.preventDefault(); n = 0; zona.classList.remove('soltar'); usar(e.dataTransfer.files[0]); });
  window.addEventListener('paste', (e) => {
    const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'));
    if (f) alRecibir(f, 'pegada');
  });
}

// ---------------------------------------------------------------- pantalla

/** Visor con tres modos: original, simulación 2D y 3D. */
export class Pantalla {
  constructor(raiz) {
    this.raiz = raiz;
    this.modo = '2d';
    this.lienzo = $('#lienzo', raiz);
    this.visor = null;
    this.alPedir3d = null;
    for (const b of $$('[data-modo]', raiz)) b.onclick = () => this.cambiar(b.dataset.modo);
    const rango = $('#exagerar', raiz);
    this.exagerado = +rango.value;
    const poner = (v) => { this.exagerado = v; this.visor?.exagerar(v); };
    const escrito = escribible(rango, $('#exagerar-v', raiz), { u: '×', leer: () => this.exagerado, poner: (v) => { rango.value = v; poner(v); } });
    rango.oninput = () => { poner(+rango.value); escrito.ver(); };
    this.cambiar('2d');
  }

  // Cuadros cambia estas tres
  crearVisor(caja) { return new Visor(caja); }
  simular(d) { return simulacion(d); }
  async armar3d(d) {
    const clases = d.clases.map((c) => ({ z: c.z, color: linealDeHex(c.hex), tramos: c.tramos.map((t) => ({ ...t, color: linealDeHex(t.hex) })) }));
    return pedir('vista', { cls: d.cls, W: d.W, H: d.H, celda: d.celda, clases });
  }

  cambiar(modo) {
    this.modo = modo;
    this.raiz.dataset.modo = modo;
    for (const b of $$('[data-modo]', this.raiz)) b.setAttribute('aria-pressed', b.dataset.modo === modo);
    if (modo === '3d' && !this.visor) {
      try {
        this.visor = this.crearVisor($('#caja3d', this.raiz));
        this.visor.exagerar(this.exagerado);
      } catch (e) { console.error(e); aviso('Este navegador no pudo abrir la vista 3D (WebGL). La vista 2D y la exportación andan igual.', 'error'); }
    }
    this.pintar();
  }

  /** @param d {cls,W,H,celda,clases:[{z,hex,tramos:[{z0,z1,hex}]}],original:canvas,ancho,alto} */
  poner(d) { this.datos = d; this.raiz.classList.add('con-imagen'); return this.pintar(); }

  async pintar() {
    const d = this.datos;
    if (!d) return;
    if (this.modo === '3d') {
      if (!this.visor) return;
      const medida = d.ancho + 'x' + d.alto;
      if (this.medida !== medida) { this.medida = medida; this.visor.encuadrar(d.ancho, d.alto); }
      if (this.en3d === d) return;
      const m = await this.armar3d(d);
      if (this.datos === d) { this.en3d = d; this.visor.poner(m); }
      return;
    }
    const c = this.lienzo, ctx = c.getContext('2d');
    c.width = d.W; c.height = d.H;
    if (this.modo === 'original') ctx.drawImage(d.original, 0, 0);
    else ctx.putImageData(this.simular(d), 0, 0);
  }

  async miniatura() {
    const d = this.datos, a = h('canvas', { width: d.W, height: d.H }), b = h('canvas', { width: 512, height: 512 });
    a.getContext('2d').putImageData(this.simular(d), 0, 0);
    const f = 480 / Math.max(d.W, d.H), ctx = b.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(a, 256 - (d.W * f) / 2, 256 - (d.H * f) / 2, d.W * f, d.H * f);
    const blob = await new Promise((si) => b.toBlob(si, 'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  }
}

function simulacion({ cls, W, H, clases }) {
  const img = new ImageData(W, H), u = new Uint32Array(img.data.buffer);
  const t = clases.map((c) => { const n = parseInt(c.hex.slice(1), 16); return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; });
  for (let i = 0; i < cls.length; i++) u[i] = cls[i] < 0 ? 0 : t[cls[i]];
  return img;
}

export { hexDeLineal };

/** Habilita los botones de salida, salvo el que esté trabajando. */
export function habilitar(...sel) { for (const s of sel) if (!$(s).dataset.trabajando) $(s).disabled = false; }

export async function leerProyecto(archivo, app) {
  let d;
  try { d = JSON.parse(await archivo.text()); } catch { throw new Error('el archivo no es un proyecto guardado desde acá'); }
  if (d?.app !== app || !String(d.imagen).startsWith('data:image/')) throw new Error(`no es un proyecto de ${{ imageforge: 'ImageForge', posavasos: 'Posavasos', cuadros: 'Cuadros' }[app]}`);
  return d;
}

/**
 * Retoma el trabajo de la última vez. `abrir` recibe lo guardado; si algo
 * falla se empieza de cero sin molestar.
 */
export async function retomar(clave, imagen, abrir) {
  document.body.classList.add('restaurando');
  try {
    const d = await recuperar(clave);
    if (d?.blob && !imagen.lienzo) await abrir(d, d.blob);
  } catch (e) { console.warn('No se pudo retomar:', e); } finally { document.body.classList.remove('restaurando'); }
}

/** Exporta con el botón bloqueado mientras trabaja. */
export async function conBoton(boton, texto, fn) {
  boton.dataset.trabajando = '1';
  const antes = boton.textContent;
  boton.disabled = true; boton.textContent = texto;
  try { await fn(); } catch (e) { console.error(e); aviso('No se pudo exportar: ' + e.message, 'error'); }
  finally { delete boton.dataset.trabajando; boton.disabled = false; boton.textContent = antes; }
}
