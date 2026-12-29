// Port a JavaScript del generador de Blender (BaseChopp_generador.py).
// Construye BufferGeometry en milímetros, con Z hacia arriba.

import * as THREE from "three";
import { PATRONES } from "./patrones.js";
import { ROLES, alturaTotal, radioBase, relieveEn, tramoBanda, radioVaso } from "./params.js";
import { planCalado, anilloCalado, aplicarCalado } from "./calado.js";
import { planPliegues, anilloPliegues } from "./pliegues.js";
import { recorridoAsa, arrugaAsa, contornoAsa, ASAS } from "./asas.js";

// ---------------------------------------------------------------- utilidades

function textura(P, patron, celda, prof) {
  const pat = PATRONES[patron];
  if (!pat || patron === "liso" || !(prof > 0)) return null;
  celda = Math.max(0.5, celda);
  return { patron, pat, celda, prof, cols: Math.max(6, Math.round((2 * Math.PI * P.radioInf) / celda)) };
}

export const texturaGeneral = (P) => textura(P, P.patron, P.celda, P.profundidad);

/** Lo que lleva una banda: nada, el patrón general o uno propio. */
export function texturaBanda(P, b) {
  if (!b.tejido) return null;
  return b.textura ? textura(P, b.textura.patron, b.textura.celda, b.textura.prof) : texturaGeneral(P);
}

/** Lo que lleva el asa a cada altura, y todas las que usa. */
export function texturasAsa(P) {
  if (P.asaPatron === "bandas") {
    const altura = alturaTotal(P), zIni = P.chaflanBase, span = altura - P.chaflanTope - zIni;
    let cum = 0;
    const tramos = P.bandas.map((b) => { cum += b.alto; return { z1: zIni + (cum / altura) * span, t: texturaBanda(P, b) }; });
    return { en: (z) => (tramos.find((q) => z < q.z1) || tramos[tramos.length - 1]).t, todas: tramos.map((q) => q.t).filter(Boolean) };
  }
  const t = PATRONES[P.asaPatron] ? textura(P, P.asaPatron, P.celda, P.profundidad > 0 ? P.profundidad : 0.35) : texturaGeneral(P);
  return { en: () => t, todas: t ? [t] : [] };
}

const altoTextura = (t, vuelta, cols, largo) =>
  t.prof * t.pat.f(t.pat.ku * Math.PI * cols * vuelta, (t.pat.kv * Math.PI * largo) / t.celda, cols);

const pasoTextura = (t, m) => (t && t.pat.kv > 0 ? t.celda / (m * t.pat.kv) : Infinity);

// los patrones con bordes marcados piden puntos cada poco, aunque la celda sea grande
const muestrasDe = (t, alExportar) => (t && t.pat.fino ? Math.ceil(t.celda / (alExportar ? 0.8 : t.pat.fino)) : 0);

export function resolucion(P, muestras) {
  let m = muestras || P.muestras;
  P.bandas.forEach((b) => { m = Math.max(m, muestrasDe(texturaBanda(P, b), muestras)); });
  const texturas = P.bandas.map((b) => texturaBanda(P, b));
  const columnas = new Set(texturas.filter((t) => t && t.pat.ku > 0).map((t) => t.cols * t.pat.ku));
  // con celdas distintas los puntos no caen justo en todas: hacen falta más
  if (columnas.size > 1) m = Math.max(m, 6);
  let segmentos = P.segmentosMin;
  for (const c of columnas) segmentos = Math.max(segmentos, m * c);
  return { m, texturas, segmentos: Math.min(1400, Math.round(segmentos)) };
}

// Radio de la superficie a una altura dada, contando el relieve de la banda.
// Lo usan las calcas para apoyarse sobre la pared.
export function radioEnZ(P, z) {
  const altura = alturaTotal(P);
  const zIni = P.chaflanBase;
  const zFin = altura - P.chaflanTope;
  const f = (z - zIni) / Math.max(0.001, zFin - zIni);
  let rel = P.bandas.length ? relieveEn(P.bandas[0], 0) : 0;
  let cum = 0;
  for (const b of P.bandas) {
    const f0 = cum / altura;
    const f1 = (cum + b.alto) / altura;
    if (f >= f0 && f < f1) { rel = relieveEn(b, (f - f0) / (f1 - f0)); break; }
    if (f >= f1) rel = relieveEn(b, 1);
    cum += b.alto;
  }
  return radioBase(P, z, altura) + rel;
}

/**
 * Cómo se apoya una calca: el radio en su centro y, si la banda es inclinada,
 * cuánto se corre cada punto para seguir la pendiente.
 */
export function apoyoCalca(P, c) {
  const i = P.bandas.findIndex((b, k) => { const t = tramoBanda(P, k); return c.z >= t.z0 && c.z < t.z1; });
  const radio = radioEnZ(P, c.z);
  if (i < 0 || !P.bandas[i].vuelo) return [radio, null];
  const { altura, z0, z1 } = tramoBanda(P, i);
  const r = (z) => { const q = Math.max(z0, Math.min(z1, z)); return radioBase(P, q, altura) + relieveEn(P.bandas[i], (q - z0) / (z1 - z0)); };
  return [radio, (z) => r(z) - r(c.z)];
}

// ---------------------------------------------------------------- perfil

export function perfil(P, muestras, plan) {
  const altura = alturaTotal(P);
  const zIni = P.chaflanBase;
  const zFin = altura - P.chaflanTope;
  const span = Math.max(0.001, zFin - zIni);
  const { m, texturas } = resolucion(P, muestras);

  const corte = [0];
  let cum = 0;
  for (const b of P.bandas) { cum += b.alto; corte.push(cum); }
  const zDe = (acc) => zIni + (acc / altura) * span;

  const anillos = [];
  const tiras = [];
  const n = P.bandas.length;
  // chaflán entre la banda i y la de arriba: si la de arriba sobresale mucho,
  // se agranda hasta los 45° para que se imprima sin soportes
  const chaflanEn = (i) => {
    const sale = relieveEn(P.bandas[i + 1], 0) - relieveEn(P.bandas[i], 1);
    return sale > 1.5 ? Math.max(P.chaflan, sale / 2) : P.chaflan;
  };

  for (let k = 0; k < n; k++) {
    const b = P.bandas[k];
    const z0 = zDe(corte[k]);
    const z1 = zDe(corte[k + 1]);
    const alto = z1 - z0;
    const rel = (z) => relieveEn(b, (z - z0) / alto);
    const rol = Math.max(0, ROLES.indexOf(b.rol));
    const ini = z0 + (k > 0 ? Math.min(chaflanEn(k - 1), 0.4 * alto) : 0);
    const fin = z1 - (k < n - 1 ? Math.min(chaflanEn(k), 0.4 * alto) : 0);

    if (anillos.length) {
      // tira de transición: el chaflán del escalón
      const prev = anillos[anillos.length - 1];
      const rolCh = rel(ini) >= prev.rel ? rol : tiras[tiras.length - 1];
      prev.corte = true;
      anillos.push({ z: ini, rel: rel(ini), tej: texturas[k], can: b.canas, ban: k, corte: true });
      tiras.push(rolCh);
    } else {
      anillos.push({ z: ini, rel: rel(ini), tej: texturas[k], can: b.canas, ban: k, corte: false });
    }

    let paso = pasoTextura(texturas[k], m);
    if (paso === Infinity) paso = P.resZ;
    if (plan && plan.bandas[k] && plan.bandas[k].centros.length) paso = Math.min(paso, plan.paso);
    const largo = Math.max(0, fin - ini);
    const pasos = Math.max(1, Math.ceil(largo / Math.max(0.05, paso)));
    for (let i = 1; i <= pasos; i++) {
      anillos.push({
        z: ini + (largo * i) / pasos,
        rel: rel(ini + (largo * i) / pasos), tej: texturas[k], can: b.canas, ban: k, corte: false,
      });
      tiras.push(rol);
    }
  }

  // chaflanes de borde inferior y superior
  const pri = anillos[0];
  const ult = anillos[anillos.length - 1];
  const rel0 = radioBase(P, pri.z, altura) + pri.rel - P.chaflanBase - radioBase(P, 0, altura);
  const rel1 = radioBase(P, ult.z, altura) + ult.rel - P.chaflanTope - radioBase(P, altura, altura);
  pri.corte = true;
  ult.corte = true;
  anillos.unshift({ z: 0, rel: rel0, tej: null, can: false, corte: false });
  tiras.unshift(tiras[0]);
  anillos.push({ z: altura, rel: rel1, tej: null, can: false, corte: false });
  tiras.push(tiras[tiras.length - 1]);

  return { anillos, tiras, altura, zIni, zFin };
}

// ---------------------------------------------------------------- cuerpo

// Contexto compartido entre el cuerpo entero y el cuerpo partido por banda.
function contexto(P, muestras) {
  const plan = planCalado(P, muestras || P.muestras);
  const perf = perfil(P, muestras, plan);
  const res = resolucion(P, muestras);
  let SEG = res.segmentos;
  if (plan && plan.total) {
    const vuelta = 2 * Math.PI * Math.max(P.radioInf, P.radioSup);
    SEG = Math.min(1400, Math.max(SEG, Math.ceil(vuelta / plan.paso)));
  }
  // un pliegue pide puntos cada milímetro, aunque la tela sea lisa
  const tela = planPliegues(P);
  if (tela) SEG = Math.min(1400, Math.max(SEG, Math.ceil(tela.vuelta)));
  const cosT = new Float64Array(SEG);
  const sinT = new Float64Array(SEG);
  for (let j = 0; j < SEG; j++) {
    const a = (2 * Math.PI * j) / SEG;
    cosT[j] = Math.cos(a);
    sinT[j] = Math.sin(a);
  }
  return Object.assign({}, perf, res, {
    SEG,
    plan,
    tela,
    cosT,
    sinT,
    ncan: Math.max(1, Math.min(P.canas, Math.floor(SEG / 4))),
    span: Math.max(0.001, perf.zFin - perf.zIni),
  });
}

function emitirAnillo(ctx, P, an, pos, uv) {
  const base = pos.length / 3;
  const rb = radioBase(P, an.z, ctx.altura) + an.rel;
  const v = Math.min(1, Math.max(0, (an.z - ctx.zIni) / ctx.span));
  const cal = an.ban === undefined ? null
    : anilloCalado(ctx.plan, an.ban, an.z, ctx.SEG, P.calado && P.calado.imagen);
  const tela = an.ban !== undefined && P.bandas[an.ban].pliegues
    ? anilloPliegues(ctx.tela, an.z, ctx.SEG) : null;
  for (let j = 0; j < ctx.SEG; j++) {
    const u = j / ctx.SEG;
    let r = rb;
    if (tela) r += tela[j];
    if (an.tej) r += altoTextura(an.tej, u, an.tej.cols, an.z);
    if (an.can && P.canasProf > 0) {
      r += P.canasProf * 0.5 * (1 - Math.cos(2 * Math.PI * ctx.ncan * u));
    }
    if (cal && cal[j] > 0) r = aplicarCalado(ctx.plan, r, cal[j], an.z);
    pos.push(r * ctx.cosT[j], r * ctx.sinT[j], an.z);
    uv.push(u, v);
  }
  return base;
}

// Cierra un tramo de anillos con una tapa en abanico.
function tapar(ctx, P, an, pos, uv, idx, haciaArriba) {
  const centro = pos.length / 3;
  pos.push(0, 0, an.z);
  uv.push(0.5, Math.min(1, Math.max(0, (an.z - ctx.zIni) / ctx.span)));
  const aro = emitirAnillo(ctx, P, an, pos, uv);
  for (let j = 0; j < ctx.SEG; j++) {
    const k = (j + 1) % ctx.SEG;
    if (haciaArriba) idx.push(centro, aro + j, aro + k);
    else idx.push(centro, aro + k, aro + j);
  }
}

export function construirCuerpo(P, muestras) {
  const ctx = contexto(P, muestras);
  const { anillos, SEG } = ctx;

  const pos = [];
  const uv = [];
  const idx = [];

  let reuso = -1;
  for (let s = 0; s < anillos.length - 1; s++) {
    const a = reuso >= 0 ? reuso : emitirAnillo(ctx, P, anillos[s], pos, uv);
    const b = emitirAnillo(ctx, P, anillos[s + 1], pos, uv);
    for (let j = 0; j < SEG; j++) {
      const k = (j + 1) % SEG;
      idx.push(a + j, a + k, b + k, a + j, b + k, b + j);
    }
    reuso = anillos[s + 1].corte ? -1 : b;
  }

  tapar(ctx, P, anillos[0], pos, uv, idx, false);
  tapar(ctx, P, anillos[anillos.length - 1], pos, uv, idx, true);

  return armar(pos, uv, idx);
}

// El cuerpo partido en un sólido cerrado por tramo de color, para impresión
// multimaterial. Apilados reconstruyen el vaso.
export function construirPorBanda(P, muestras) {
  const ctx = contexto(P, muestras);
  const { anillos, tiras, SEG } = ctx;
  const piezas = [];

  let i = 0;
  while (i < tiras.length) {
    const rol = tiras[i];
    let j = i;
    while (j < tiras.length && tiras[j] === rol) j++;

    const pos = [];
    const uv = [];
    const idx = [];

    let reuso = -1;
    for (let s = i; s < j; s++) {
      const a = reuso >= 0 ? reuso : emitirAnillo(ctx, P, anillos[s], pos, uv);
      const b = emitirAnillo(ctx, P, anillos[s + 1], pos, uv);
      for (let q = 0; q < SEG; q++) {
        const k = (q + 1) % SEG;
        idx.push(a + q, a + k, b + k, a + q, b + k, b + q);
      }
      reuso = anillos[s + 1].corte ? -1 : b;
    }

    tapar(ctx, P, anillos[i], pos, uv, idx, false);
    tapar(ctx, P, anillos[j], pos, uv, idx, true);

    piezas.push({
      rol: ROLES[rol] || ROLES[0],
      z0: anillos[i].z,
      z1: anillos[j].z,
      geo: armar(pos, uv, idx),
    });
    i = j;
  }

  return piezas;
}

// ---------------------------------------------------------------- asa

function seccionPerfil(n, hn, hy, e) {
  const pts = [];
  const p = 2 / Math.max(0.5, e);
  for (let i = 0; i < n; i++) {
    const t = (2 * Math.PI * i) / n;
    const c = Math.cos(t), s = Math.sin(t);
    pts.push([
      hn * Math.sign(c) * Math.pow(Math.abs(c), p),
      hy * Math.sign(s) * Math.pow(Math.abs(s), p),
    ]);
  }
  return pts;
}

export function construirAsa(P, muestras) {
  const altura = alturaTotal(P);
  const { en: texturaEn, todas } = texturasAsa(P);
  const m = Math.max(muestras || P.muestras, ...todas.map((t) => muestrasDe(t, muestras)));
  const zIni = P.chaflanBase;
  const zFin = altura - P.chaflanTope;
  const span = Math.max(0.001, zFin - zIni);

  // con arrugas o marcas de dedos hacen falta anillos más juntos
  const paso = P.asaTipo !== "recta" || P.asaPliegues > 0 ? 1.2 : 2.0;
  const guia = recorridoAsa(P, altura, (z) => radioBase(P, z, altura), Math.min(paso, ...todas.map((t) => pasoTextura(t, m))));
  if (!guia) return null;

  const perim = 1.8 * (P.asaBrazo + P.asaChapa);
  const colsAsa = (t) => Math.max(4, Math.round(perim / t.celda));
  const mapa = ASAS[P.asaTipo]?.mapa;
  const nsec = Math.max(mapa ? 2 * mapa.lados : P.asaSeccion, ...todas.map((t) => m * colsAsa(t)));
  const sec = seccionPerfil(nsec, 1, 1, P.asaPerfil);

  const pos = [];
  const uv = [];
  const idx = [];
  const anillos = [];

  for (const g of guia) {
    const base = pos.length / 3;
    const c = mapa && contornoAsa(P, g.t, nsec);
    // si hubo que afinarla para que no se cruce, se achica todo ese lado
    const kd = c && g.adentro / c[0][0], ka = c && -g.afuera / c[nsec >> 1][0];
    for (let q = 0; q < nsec; q++) {
      let pn = c ? c[q][0] * (c[q][0] > 0 ? kd : ka) : sec[q][0] * (sec[q][0] > 0 ? g.adentro : g.afuera);
      let py = c ? c[q][1] : sec[q][1] * g.ancho;
      const t = texturaEn(g.z + g.nz * pn);
      if (t) {
        const d = Math.hypot(pn, py) || 1;
        // donde apoyan los dedos va liso, como en el modelo
        const cos = Math.cos((2 * Math.PI * q) / nsec);
        const b = altoTextura(t, q / nsec, colsAsa(t), g.s) * (c ? Math.max(0, Math.min(1, (0.6 - cos) / 0.3)) : 1);
        pn += (b * pn) / d;
        py += (b * py) / d;
      }
      if (P.asaPliegues > 0 && g.tela > 0) {
        const d = Math.hypot(pn, py) || 1;
        const b = P.asaPliegues * g.tela * arrugaAsa(g.s, (2 * Math.PI * q) / nsec);
        pn += (b * pn) / d;
        py += (b * py) / d;
      }
      const z = g.z + g.nz * pn;
      pos.push(g.x + g.nx * pn, py, z);
      uv.push(q / nsec, Math.min(1, Math.max(0, (z - zIni) / span)));
    }
    anillos.push(base);
  }

  for (let i = 0; i < anillos.length - 1; i++) {
    const a = anillos[i], b = anillos[i + 1];
    for (let j = 0; j < nsec; j++) {
      const k = (j + 1) % nsec;
      idx.push(a + j, a + k, b + k, a + j, b + k, b + j);
    }
  }

  // tapas de los extremos (quedan dentro del cuerpo)
  const tapa = (base, invertir) => {
    for (let j = 1; j < nsec - 1; j++) {
      if (invertir) idx.push(base, base + j + 1, base + j);
      else idx.push(base, base + j, base + j + 1);
    }
  };
  tapa(anillos[0], true);
  tapa(anillos[anillos.length - 1], false);

  return armar(pos, uv, idx);
}

// ---------------------------------------------------------------- negativo

export function construirNegativo(P) {
  const altura = alturaTotal(P);
  const z0 = altura - P.vasoProf;
  const z1 = altura + 5;
  const r0 = radioVaso(P, z0), r1 = radioVaso(P, z1);
  const SEG = 128;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j < SEG; j++) {
    const a = (2 * Math.PI * j) / SEG;
    pos.push(r0 * Math.cos(a), r0 * Math.sin(a), z0);
    uv.push(j / SEG, 0);
  }
  for (let j = 0; j < SEG; j++) {
    const a = (2 * Math.PI * j) / SEG;
    pos.push(r1 * Math.cos(a), r1 * Math.sin(a), z1);
    uv.push(j / SEG, 1);
  }
  for (let j = 0; j < SEG; j++) {
    const k = (j + 1) % SEG;
    idx.push(j, k, SEG + k, j, SEG + k, SEG + j);
  }
  const cb = pos.length / 3; pos.push(0, 0, z0); uv.push(0.5, 0);
  const ca = pos.length / 3; pos.push(0, 0, z1); uv.push(0.5, 1);
  for (let j = 0; j < SEG; j++) {
    const k = (j + 1) % SEG;
    idx.push(cb, k, j);
    idx.push(ca, SEG + j, SEG + k);
  }
  return armar(pos, uv, idx);
}

// ---------------------------------------------------------------- común

// Volumen encerrado por una malla cerrada, en mm3.
export function volumen(geo) {
  const p = geo.attributes.position;
  const idx = geo.index;
  const n = idx ? idx.count : p.count;
  let v = 0;
  for (let i = 0; i < n; i += 3) {
    const a = idx ? idx.getX(i) : i;
    const b = idx ? idx.getX(i + 1) : i + 1;
    const c = idx ? idx.getX(i + 2) : i + 2;
    const ax = p.getX(a), ay = p.getY(a), az = p.getZ(a);
    const bx = p.getX(b), by = p.getY(b), bz = p.getZ(b);
    const cx = p.getX(c), cy = p.getY(c), cz = p.getZ(c);
    v += (ax * (by * cz - bz * cy)
        - ay * (bx * cz - bz * cx)
        + az * (bx * cy - by * cx)) / 6;
  }
  return Math.abs(v);
}

function armar(pos, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  const verts = pos.length / 3;
  g.setIndex(verts > 65535 ? new THREE.Uint32BufferAttribute(idx, 1)
                           : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeVertexNormals();
  g.computeBoundingBox();
  return g;
}

// Textura de bandas: una tira vertical con un color por banda.
// Las UV de todas las piezas usan v = (z - zIni) / (zFin - zIni), así que
// cambiar un color es redibujar este canvas, sin tocar la geometría.
export function texturaBandas(P, tex) {
  const H = 2048;
  let cv;
  if (tex && tex.image instanceof HTMLCanvasElement) {
    cv = tex.image;
  } else {
    cv = document.createElement("canvas");
    cv.width = 8;
    cv.height = H;
  }
  const g = cv.getContext("2d");
  const altura = alturaTotal(P) || 1;
  g.fillStyle = P.colores.principal || "#888888";
  g.fillRect(0, 0, 8, H);
  let cum = 0;
  for (const b of P.bandas) {
    const v0 = cum / altura;
    const v1 = (cum + b.alto) / altura;
    g.fillStyle = P.colores[b.rol] || "#888888";
    const y0 = Math.round((1 - v1) * H);
    const y1 = Math.round((1 - v0) * H);
    g.fillRect(0, y0, 8, Math.max(1, y1 - y0));
    cum += b.alto;
  }
  if (tex) {
    tex.needsUpdate = true;
    return tex;
  }
  const nueva = new THREE.CanvasTexture(cv);
  nueva.magFilter = THREE.NearestFilter;
  nueva.minFilter = THREE.LinearFilter;
  nueva.generateMipmaps = false;
  nueva.wrapS = THREE.ClampToEdgeWrapping;
  nueva.wrapT = THREE.ClampToEdgeWrapping;
  nueva.colorSpace = THREE.SRGBColorSpace;
  return nueva;
}
