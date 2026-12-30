// Bandas verticales: tiras rectas a lo alto del vaso, de otro color. Pueden ir
// impresas con el cuerpo o ser una pieza aparte que encastra en un calado.
//
// El fondo del calado es plano, no curvo: así la tira apoya entera en la cama.
// Arriba termina a 45° hacia afuera, y el cuerpo se imprime parado sin soportes.
// No usa three: se prueba con node.

import { alturaTotal, radioBase, radioVaso, relieveEn, tramoBanda } from "./params.js";

const BORDE = 3;       // lo que queda sin calar abajo y arriba
const GRABADO = 0.4;   // hondo de los números
const BISEL = 0.4;     // en el canto que va contra la cama, que siempre sale más ancho

const SEGMENTOS = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg" };

export const hayTiras = (P) => !!P.verticales && P.verticales.activas;
export const tirasAparte = (P) => hayTiras(P) && P.verticales.aparte;

const rad = (g) => (g * Math.PI) / 180;
/** De 0 a 360, con 0 en el asa. */
const vuelta = (g) => ((g % 360) + 360) % 360;

/** El ángulo y el ancho de cada una, según cómo se repartan. R es el radio donde se miden los anchos. */
export function repartir(v, R) {
  if (v.reparto === "mano") return v.lista.map((t) => ({ ang: vuelta(t.ang), ancho: t.ancho }));
  const uno = (ang) => ({ ang: vuelta(ang + v.giro), ancho: v.ancho });
  // medio paso de entrada: así con cantidad par ninguna cae en el asa
  if (v.reparto === "parejas") return Array.from({ length: v.cantidad }, (_, i) => uno(((i + 0.5) * 360) / v.cantidad));
  const paso = ((v.ancho + v.separacion) / R) * (180 / Math.PI);
  return Array.from({ length: v.grupos * v.porGrupo }, (_, k) => uno(((Math.floor(k / v.porGrupo) + 0.5) * 360) / v.grupos + ((k % v.porGrupo) - (v.porGrupo - 1) / 2) * paso));
}

/** Milímetros libres desde cada una hasta la que sigue, girando. Negativo si se pisan. */
export function aires(piezas, R) {
  const orden = piezas.map((_, i) => i).sort((a, b) => piezas[a].ang - piezas[b].ang), out = [];
  orden.forEach((i, k) => {
    const sig = orden[(k + 1) % orden.length], d = piezas[sig].ang - piezas[i].ang + (k + 1 === orden.length ? 360 : 0);
    out[i] = rad(d) * R - (piezas[i].ancho + piezas[sig].ancho) / 2;
  });
  return out;
}

/** Corre las de la lista para que quede el mismo aire entre todas, sin tocar la primera ni los anchos. */
export function emparejar(lista, R) {
  const orden = [...lista].sort((a, b) => vuelta(a.ang) - vuelta(b.ang)), k = orden.indexOf(lista[0]);
  const fila = [...orden.slice(k), ...orden.slice(0, k)], libre = (2 * Math.PI * R - lista.reduce((s, t) => s + t.ancho, 0)) / lista.length;
  let mm = 0;
  fila.forEach((t, i) => {
    if (i) mm += (fila[i - 1].ancho + t.ancho) / 2 + libre;
    t.ang = Math.round(vuelta(fila[0].ang + (mm / R) * (180 / Math.PI)) * 100) / 100;
  });
}

/** Radio a media altura de las bandas: ahí se miden los anchos y los aires. */
export function radioMedio(P) {
  const altura = alturaTotal(P), z = (Math.min(P.verticales.desde, P.verticales.hasta) + Math.max(P.verticales.desde, P.verticales.hasta)) / 2;
  return radioBase(P, z, altura);
}

/** Dónde va cada una y de qué medidas. x0 y x1 son la distancia del eje al fondo, abajo y arriba. */
export function planTiras(P) {
  if (!hayTiras(P)) return null;
  const v = P.verticales, altura = alturaTotal(P);
  const abajo = Math.max(BORDE, Math.min(v.desde, v.hasta)), arriba = Math.min(altura - BORDE, Math.max(v.desde, v.hasta));

  // lo que sobresalen las franjas que cruza: el fondo se cuenta desde la más hundida y la cara desde la más salida
  let menor = Infinity, mayor = -Infinity, arrugas = false;
  P.bandas.forEach((b, i) => {
    const t = tramoBanda(P, i);
    if (t.z1 <= abajo || t.z0 >= arriba) return;
    if (b.pliegues && P.pliegues.prof > 0) arrugas = true;
    for (const f of [0, 1]) { menor = Math.min(menor, relieveEn(b, f)); mayor = Math.max(mayor, relieveEn(b, f)); }
  });
  if (menor === Infinity) menor = mayor = 0;

  const radio = (z) => radioBase(P, 0, altura) + ((P.radioSup - P.radioInf) * z) / altura;
  const cara = (z) => radio(z) + mayor + v.sale;
  // con la tela encima cada una es distinta: van numeradas
  const siguen = (v.pliegues && arrugas) || v.textura, numeradas = siguen && v.aparte;
  const R = radioMedio(P), z0 = abajo, piezas = [];
  const brazos = P.asa ? [P.asaZSup, P.asaZInf].map((f) => f * altura) : [];
  const cruzaBrazo = brazos.some((z) => z + P.asaBrazo / 2 > z0 - 1 && z - P.asaBrazo / 2 < arriba + 1);
  let bajoAsa = 0, corta = arriba - abajo < 5, pared = Infinity;
  for (const [i, { ang, ancho }] of repartir(v, R).entries()) {
    const fondo = (z) => Math.sqrt(Math.max(1, (radio(z) + menor) ** 2 - (ancho * ancho) / 4)) - v.prof;
    const z1 = arriba - (cara(arriba) - fondo(arriba));   // el resto es la punta a 45°
    if (z1 - z0 < 5) { corta = true; continue; }
    if (cruzaBrazo && rad(Math.min(ang, 360 - ang)) * R < ancho / 2 + P.asaChapa / 2 + 1.5) { bajoAsa++; continue; }
    for (let z = z0; z <= arriba; z += 1) if (z > altura - P.vasoProf) pared = Math.min(pared, fondo(z) - radioVaso(P, z));
    piezas.push({ n: i + 1, ang, rad: rad(ang), ancho, z0, z1, x0: fondo(z0), x1: fondo(z1), arriba });
  }
  if (numeradas) pared -= GRABADO;
  return {
    piezas, siguen, numeradas, bajoAsa, corta, pared, z0, arriba, R, cara,
    iguales: !siguen && piezas.every((q) => q.ancho === piezas[0].ancho),
    // de un canto al otro, lo que mide la pieza en su parte más fina
    grueso: v.prof + v.sale + mayor - menor,
    aire: piezas.length > 1 ? Math.min(...aires(piezas, R)) : Infinity,
  };
}

/** El mismo chopp engrosado lo que sobresalen las tiras: su superficie es la cara de cada una. */
export function pielTiras(P) {
  const v = P.verticales;
  return {
    ...P, calado: { ...P.calado, motivo: "ninguno" },
    pliegues: { ...P.pliegues, prof: v.pliegues ? P.pliegues.prof : 0 },
    // en el relieve y no en el radio, que correría las arrugas de lugar
    bandas: P.bandas.map((b) => ({ ...b, relieve: b.relieve + v.sale, tejido: v.textura && b.tejido, canas: false, calado: false })),
  };
}

/** Lleva la tira `q` del plan de su lugar en el vaso a la cama: el fondo abajo y centrada. */
export function acostar(malla, q) {
  // los cantos traen vértices repetidos: el 3MF la necesita cerrada
  const { vertProperties: vert, triVerts: tri } = soldar(malla.vert, malla.tri);
  const l = Math.hypot(q.x1 - q.x0, q.z1 - q.z0), a = (q.x1 - q.x0) / l, b = (q.z1 - q.z0) / l;
  const cos = Math.cos(q.rad), sen = Math.sin(q.rad);
  const v = new Float32Array(vert.length), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vert.length; i += 3) {
    const x = vert[i] * cos + vert[i + 1] * sen - q.x0, y = vert[i + 1] * cos - vert[i] * sen, z = vert[i + 2] - q.z0;
    [x * a + z * b, -y, x * b - z * a].forEach((n, k) => { v[i + k] = n; min[k] = Math.min(min[k], n); max[k] = Math.max(max[k], n); });
  }
  const c = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, min[2]];
  for (let i = 0; i < v.length; i++) v[i] -= c[i % 3];
  return { vert: v, tri, ancho: max[0] - min[0], fondo: max[1] - min[1], alto: max[2] - min[2] };
}

/** El cuerpo repite los aros donde cambia de franja o de tapa: acá se juntan. */
export function soldar(vert, tri) {
  const vistos = new Map(), v = [], cual = new Uint32Array(vert.length / 3);
  for (let i = 0; i < cual.length; i++) {
    const [x, y, z] = [vert[3 * i] + 0, vert[3 * i + 1] + 0, vert[3 * i + 2] + 0], k = `${x},${y},${z}`;
    let n = vistos.get(k);
    if (n === undefined) { n = v.length / 3; vistos.set(k, n); v.push(x, y, z); }
    cual[i] = n;
  }
  const t = [];
  for (let i = 0; i < tri.length; i += 3) {
    const [a, b, c] = [cual[tri[i]], cual[tri[i + 1]], cual[tri[i + 2]]];
    if (a !== b && b !== c && a !== c) t.push(a, b, c);
  }
  return { vertProperties: Float32Array.from(v), triVerts: Uint32Array.from(t) };
}

export function crearTiras(wasm) {
  const { Manifold, Mesh } = wasm;
  const grados = (a) => (a * 180) / Math.PI;
  const lejos = (P) => Math.max(P.radioInf, P.radioSup) + 40;

  /** El prisma de la tira o de su hueco, que es `luz` más grande por lado. Sigue de largo para afuera. */
  function prisma(P, q, luz, bisel) {
    const m = q.ancho / 2 + luz, X = lejos(P), zb = q.z0 - luz, zt = q.z1 + luz * Math.SQRT2, techo = q.arriba + luz, pts = [];
    const fondo = (z) => q.x0 + ((q.x1 - q.x0) * (z - q.z0)) / (q.z1 - q.z0);   // el mismo plano, más largo
    const b = bisel;
    for (const s of [-1, 1]) {
      if (b) pts.push([fondo(zb), s * (m - b), zb], [fondo(zt), s * (m - b), zt]);
      pts.push([fondo(zb) + b, s * m, zb], [fondo(zt) + b, s * m, zt + b], [X, s * m, zb]);
      // a 45° hasta el alto pedido y de ahí derecho: si no, se come la franja de más arriba
      pts.push([fondo(zt) + techo - zt, s * m, techo], [X, s * m, techo]);
    }
    return Manifold.hull(pts);
  }

  /** El número de la banda, para grabar en el fondo del hueco y, espejado, en el dorso. */
  function numero(q, espejo) {
    const cifras = String(q.n), h = Math.min(8, (q.ancho - 2) / (0.75 * cifras.length)), w = 0.5 * h, g = 0.9;
    if (h < 4) return null;
    const barras = [];
    [...cifras].forEach((c, i) => {
      const y0 = (i - (cifras.length - 1) / 2) * 0.75 * h;
      for (const k of SEGMENTOS[c]) {
        const [y, z, dy, dz] = { a: [0, h / 2, w, 0], g: [0, 0, w, 0], d: [0, -h / 2, w, 0], f: [-w / 2, h / 4, 0, h / 2], b: [w / 2, h / 4, 0, h / 2], e: [-w / 2, -h / 4, 0, h / 2], c: [w / 2, -h / 4, 0, h / 2] }[k];
        barras.push(Manifold.cube([2 * GRABADO, dy + g, dz + g], true).translate([0, (espejo ? -1 : 1) * (y0 + y), z]));
      }
    });
    const todo = Manifold.union(barras);
    barras.forEach((b) => b.delete());
    return todo.rotate([0, grados(Math.atan2(q.x1 - q.x0, q.z1 - q.z0)), 0]).translate([(q.x0 + q.x1) / 2, 0, (q.z0 + q.z1) / 2]);
  }

  const aSolido = ({ vert, tri }) => new Manifold(new Mesh({ numProp: 3, ...soldar(vert, tri) }));

  /** La malla con sus normales, con los cantos marcados. */
  function aMalla(s) {
    const c = s.calculateNormals(0, 40), g = c.getMesh(), n = g.vertProperties.length / g.numProp;
    const r = { vert: new Float32Array(3 * n), normal: new Float32Array(3 * n), tri: Uint32Array.from(g.triVerts) };
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      r.vert[3 * i + k] = g.vertProperties[i * g.numProp + k];
      r.normal[3 * i + k] = g.vertProperties[i * g.numProp + 3 + k];
    }
    c.delete();
    return r;
  }

  return {
    /**
     * Las tiras, cada una en su ángulo.
     * @param tela malla del cuerpo ya engrosado (ver `pielTiras`), si siguen a la tela
     */
    tiras(P, plan, tela) {
      const vivos = [], u = (x) => { vivos.push(x); return x; };
      try {
        const za = plan.z0 - 2, zb = plan.arriba + 2;
        const piel = tela ? u(aSolido(tela)) : u(u(Manifold.cylinder(zb - za, plan.cara(za), plan.cara(zb), 720)).translate([0, 0, za]));
        return plan.piezas.map((q) => {
          const marca = plan.numeradas && numero(q, true);
          let base = u(prisma(P, q, 0, P.verticales.aparte ? BISEL : 0));
          if (marca) base = u(base.subtract(u(marca)));
          return aMalla(u(u(base.rotate([0, 0, q.ang])).intersect(piel)));
        });
      } finally { vivos.forEach((x) => x.delete()); }
    },

    /** Le abre los huecos a una malla cerrada. */
    calar(malla, P, plan) {
      const vivos = [], u = (x) => { vivos.push(x); return x; };
      try {
        const cuerpo = u(aSolido(malla)), luz = P.verticales.aparte ? P.verticales.luz : 0;
        const huecos = plan.piezas.flatMap((q) => {
          const marca = plan.numeradas && numero(q, false);
          return [prisma(P, q, luz, 0), ...(marca ? [marca] : [])].map((x) => u(u(x).rotate([0, 0, q.ang])));
        });
        return aMalla(u(cuerpo.subtract(u(Manifold.union(huecos)))));
      } finally { vivos.forEach((x) => x.delete()); }
    },
  };
}
