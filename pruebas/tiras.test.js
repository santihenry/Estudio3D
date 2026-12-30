// node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from '../web/lib/manifold/manifold.js';
import { porDefecto, normalizar, alturaTotal, aplicarModelo, marcarVerticales, MODELOS } from '../web/js/taller/params.js';
import { acostar, aires, crearTiras, emparejar, pielTiras, planTiras, repartir, soldar } from '../web/js/taller/tiras.js';
import { enFilas, objeto3mf } from '../web/js/imagen/exportar.js';

const wasm = await Module();
wasm.setup();
const tiras = crearTiras(wasm);
const cerca = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) <= e, `${a} no es ${b}`);
const con = (v = {}, resto = {}) => normalizar({ ...porDefecto(), ...resto, verticales: { activas: true, reparto: 'parejas', ...v } });

/** Un vaso liso con los aros repetidos en el medio, como los arma geometria.js. */
function vaso(P) {
  const N = 300, H = alturaTotal(P), vert = [], tri = [], aro = (z) => {
    const b = vert.length / 3, r = P.radioInf + ((P.radioSup - P.radioInf) * z) / H;
    for (let j = 0; j < N; j++) vert.push(r * Math.cos((2 * Math.PI * j) / N), r * Math.sin((2 * Math.PI * j) / N), z);
    return b;
  };
  for (const [z0, z1] of [[0, H / 2], [H / 2, H]]) {
    const a = aro(z0), b = aro(z1);
    for (let j = 0; j < N; j++) { const k = (j + 1) % N; tri.push(a + j, a + k, b + k, a + j, b + k, b + j); }
  }
  for (const [z, arriba] of [[0, false], [H, true]]) {
    const c = vert.length / 3; vert.push(0, 0, z);
    const a = aro(z);
    for (let j = 0; j < N; j++) { const k = (j + 1) % N; tri.push(c, ...(arriba ? [a + j, a + k] : [a + k, a + j])); }
  }
  return { vert: Float32Array.from(vert), tri: Uint32Array.from(tri) };
}
function solido({ vert, tri }) {
  const s = new wasm.Manifold(new wasm.Mesh({ numProp: 3, ...soldar(vert, tri) }));
  assert.equal(s.status(), 'NoError');
  return s;
}

test('apagadas de entrada, y un diseño viejo no las trae', () => {
  assert.equal(planTiras(porDefecto()), null);
  const { verticales, ...viejo } = porDefecto();
  assert.equal(planTiras(normalizar(viejo)), null);
});

/** Lo mismo que hace main.js con construirCuerpo: ondas que salen distinto en cada ángulo. */
function tela(P, engrosar) {
  const H = alturaTotal(P), N = 300, F = 60, vert = [], tri = [];
  for (let i = 0; i <= F; i++) for (let j = 0; j < N; j++) {
    const z = (H * i) / F, a = (2 * Math.PI * j) / N, onda = i && i < F ? 1.5 * (1 + Math.sin(5 * a + z / 9)) : 0;
    const r = P.radioInf + ((P.radioSup - P.radioInf) * z) / H + onda + engrosar;
    vert.push(r * Math.cos(a), r * Math.sin(a), z);
  }
  for (let i = 0; i < F; i++) for (let j = 0; j < N; j++) { const k = (j + 1) % N, a = i * N, b = a + N; tri.push(a + j, a + k, b + k, a + j, b + k, b + j); }
  const c = vert.length / 3; vert.push(0, 0, 0, 0, 0, H);
  for (let j = 0; j < N; j++) { const k = (j + 1) % N; tri.push(c, k, j, c + 1, F * N + j, F * N + k); }
  return { vert: Float32Array.from(vert), tri: Uint32Array.from(tri) };
}
const conTela = (v = {}) => { const P = con(v); P.pliegues.prof = 3; P.bandas.forEach((b) => { b.pliegues = true; }); return P; };
const enSitio = (P, q, piel) => tiras.tiras(P, q, piel).map(solido);

test('cada banda entra en su hueco con la luz pedida y no choca al ponerla', () => {
  for (const x of [{}, { ancho: 30, cantidad: 3 }, { ancho: 2, prof: 0.6, sale: 0 }, { luz: 0 }, { reparto: 'grupos', grupos: 5, porGrupo: 3, ancho: 6, prof: 3 },
    { reparto: 'mano', lista: [{ ang: 90, ancho: 12 }, { ang: 133.3, ancho: 25.5 }, { ang: 250, ancho: 7 }] }]) {
    const P = con(x), q = planTiras(P), v = P.verticales, calado = solido(tiras.calar(vaso(P), P, q)), t = enSitio(P, q);
    assert.ok(q.piezas.length === t.length && t.length);
    t.forEach((una, i) => {
      const a = q.piezas[i].rad, choque = (d) => una.translate([d * Math.cos(a), d * Math.sin(a), 0]).intersect(calado).volume();
      for (const d of [0, 1, 2, 4]) assert.ok(choque(d) < 0.05, `choca al correrla ${d}: ${choque(d)}`);
      assert.ok(choque(-0.2) > 0.5, 'no apoya en el fondo');
      const lado = (d) => una.translate([-d * Math.sin(a), d * Math.cos(a), 0]).intersect(calado).volume();
      if (v.luz) { assert.ok(lado(v.luz - 0.03) < 0.05); assert.ok(lado(v.luz + 0.1) > 0.3); }
      const derecha = una.rotate([0, 0, -q.piezas[i].ang]).boundingBox();
      cerca(derecha.max[1] - derecha.min[1], q.piezas[i].ancho);
      assert.ok(derecha.min[2] >= v.desde - 0.01 && derecha.max[2] <= v.hasta + 0.01);
    });
  }
});

test('con pliegues la cara copia la tela y sobresale parejo; el número no choca', () => {
  const P = conTela({ ancho: 18 }), q = planTiras(P), piel = tela(P, P.verticales.sale), cuerpo = solido(tela(P, 0));
  assert.ok(q.siguen && q.numeradas && !q.iguales);
  const calado = solido(tiras.calar(tela(P, 0), P, q)), t = enSitio(P, q, piel), gorda = solido(piel);
  assert.ok(new Set(t.map((x) => Math.round(x.volume()))).size > 1, 'tienen que ser distintas');
  for (const una of t) {
    assert.ok(una.intersect(calado).volume() < 0.05);
    assert.ok(una.subtract(gorda).volume() < 0.05);
    // lo que asoma de la tela es una capa de 0,8 mm en toda la cara
    cerca(una.subtract(cuerpo).volume() / (18 * (P.verticales.hasta - P.verticales.desde)), 0.8, 0.08);
  }
  // apagado, la cara es lisa y son todas iguales
  assert.ok(planTiras(conTela({ pliegues: false })).iguales);
});

test('el cuerpo engrosado sale parejo y no corre las arrugas', () => {
  const P = conTela({ sale: 1.2 }), g = pielTiras(P);
  P.bandas.forEach((b, i) => cerca(g.bandas[i].relieve - b.relieve, 1.2));
  assert.equal(g.radioInf, P.radioInf);
  assert.deepEqual(g.pliegues, P.pliegues);
  assert.equal(P.bandas[0].relieve, porDefecto().bandas[0].relieve);
});

test('impresas con el vaso llenan justo el hueco', () => {
  const P = conTela({ aparte: false, sale: 0 }), q = planTiras(P), calado = solido(tiras.calar(tela(P, 0), P, q));
  const puestas = wasm.Manifold.union(enSitio(P, q, tela(P, 0)));
  assert.equal(q.numeradas, false);
  assert.ok(puestas.intersect(calado).volume() < 0.05);
  assert.ok(solido(tela(P, 0)).subtract(calado.add(puestas)).volume() < 0.5);
});

test('el hueco no toca la franja que está arriba', () => {
  const P = con(), q = planTiras(P), ancho = solido({ ...vaso({ ...P, radioInf: 55, radioSup: 55 }) });
  const m = tiras.calar(vaso({ ...P, radioInf: 55, radioSup: 55 }), P, q), falta = ancho.subtract(solido(m)).boundingBox();
  assert.ok(falta.max[2] <= P.verticales.hasta + P.verticales.luz + 0.01);
});

test('acostada apoya el fondo entero y nada cuelga a más de 45°', () => {
  for (const P of [con({ ancho: 12 }), conTela({ ancho: 12 })]) {
    const q = planTiras(P), t = tiras.tiras(P, q, q.siguen ? tela(P, 0.8) : null);
    for (const [i, m] of t.entries()) {
      const a = acostar(m, q.piezas[i]);
      solido(a);
      // cerrada tal cual sale, sin que nadie la suelde: así va al 3MF
      assert.equal(new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: a.vert, triVerts: a.tri })).status(), 'NoError');
      let apoyo = 0;
      for (let k = 0; k < a.tri.length; k += 3) {
        const [p, r, s] = [0, 1, 2].map((c) => [0, 1, 2].map((d) => a.vert[3 * a.tri[k + c] + d]));
        const u = r.map((n, d) => n - p[d]), w = s.map((n, d) => n - p[d]);
        const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
        if (l < 1e-4) continue;
        if (Math.max(p[2], r[2], s[2]) < 2e-3) apoyo += l / 2;
        else if (Math.max(p[2], r[2], s[2]) > 0.41) assert.ok(n[2] / l > -0.72, 'cuelga: ' + n[2] / l);
      }
      assert.ok(apoyo > 0.88 * 12 * (q.piezas[i].z1 - q.z0), 'apoya poco: ' + apoyo);
      assert.ok(Math.abs(a.fondo - 12) < 0.02);
    }
  }
});

test('el reparto: parejas, en grupos o una por una', () => {
  const R = 46, v = con({ cantidad: 7, ancho: 20 }).verticales;
  const l = aires(repartir(v, R), R);
  l.forEach((x) => cerca(x, (2 * Math.PI * R - 140) / 7, 1e-6));
  // en grupos: la separación pedida adentro, y el resto entre grupos
  const g = aires(repartir({ ...v, reparto: 'grupos', grupos: 4, porGrupo: 2, separacion: 5.5 }, R), R);
  assert.equal(g.filter((x) => Math.abs(x - 5.5) < 1e-6).length, 4);
  // lo de la captura: 15 de 20,5 mm no entran
  assert.ok(planTiras(con({ reparto: 'grupos', grupos: 5, porGrupo: 3, ancho: 20.5 })).aire < 0);
  const mano = [{ ang: 30, ancho: 10 }, { ang: 200, ancho: 30 }, { ang: 40, ancho: 22.5 }];
  emparejar(mano, R);
  assert.equal(mano[0].ang, 30);
  assert.deepEqual(mano.map((t) => t.ancho), [10, 30, 22.5]);
  aires(mano, R).forEach((x) => cerca(x, (2 * Math.PI * R - 62.5) / 3, 0.02));
});

test('esquiva el asa sin cambiar los números, mide la pared y avisa si no entra', () => {
  const q = planTiras(con({ reparto: 'mano', lista: [{ ang: 90, ancho: 10 }, { ang: 0, ancho: 10 }, { ang: 270, ancho: 10 }] }));
  assert.equal(q.bajoAsa, 1);
  assert.deepEqual(q.piezas.map((p) => p.n), [1, 3]);
  assert.equal(planTiras(con({ desde: 100, hasta: 102 })).corta, true);
  assert.ok(planTiras(con({ prof: 4 })).pared < 1.2 && planTiras(con({ prof: 1 })).pared > 2);
});

test('al prenderlas se acomodan a la tela y entran todas; lo ya elegido no se toca', () => {
  for (const m of Object.values(MODELOS)) {
    const P = normalizar(porDefecto());
    aplicarModelo(P, m);
    P.verticales.activas = true;
    marcarVerticales(P);
    const q = planTiras(P);
    assert.equal(q.piezas.length, 8, m.nombre);
    assert.ok(!q.corta && q.aire > 3 && q.pared > 1.2, `${m.nombre} ${q.aire} ${q.pared}`);
  }
  const P = con({ ancho: 11 });
  marcarVerticales(P);
  assert.equal(P.verticales.desde, 30);
});

test('las de la primera versión, que iban en grupos, se abren igual', () => {
  const viejo = { ...porDefecto(), verticales: { activas: true, aparte: true, grupos: 5, porGrupo: 3, ancho: 20.5, separacion: 4, giro: 0, desde: 39, hasta: 156, prof: 3.9, sale: 0, luz: 0.15, rol: 'franja' } };
  const n = normalizar(viejo).verticales;
  assert.equal(n.reparto, 'grupos'); assert.equal(n.grupos, 5); assert.equal(n.pliegues, true);
  assert.deepEqual(normalizar({ ...viejo, verticales: { ...viejo.verticales, activas: false } }).verticales, porDefecto().verticales);
});

test('las sueltas van en otra cama, sin pisarse, y el resto del 3MF no cambia', async () => {
  const imp = { ancho: 256, fondo: 256 }, l = enFilas(Array(50).fill({ ancho: 120, fondo: 6 }), imp);
  assert.ok(l.every((q) => q.cama > 1));
  l.forEach((a, i) => l.slice(0, i).forEach((b) => assert.ok(a.cama !== b.cama || Math.abs(a.x - b.x) >= 125.9 || Math.abs(a.y - b.y) >= 11.9)));
  assert.deepEqual(enFilas([], imp), []);
  const { impresoras } = JSON.parse((await import('node:fs')).readFileSync(new URL('../web/datos/perfiles.json', import.meta.url), 'utf8'));
  const caja = { nombre: 'c', hex: '#ff0000', vert: Float32Array.from([0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10]), tri: Uint32Array.from([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]) };
  const op = { titulo: 't', h: 0.2, impresora: impresoras.p2s, miniatura: new Uint8Array(4), piezas: [caja] };
  const xml = async (sueltas) => { const r = await objeto3mf({ ...op, sueltas }); return [r, new TextDecoder().decode(await r.blob.arrayBuffer())]; };
  const [r1] = await xml([]), [r2] = await xml([{ ...caja, hex: '#00ff00', ancho: 10, fondo: 10 }, { ...caja, hex: '#00ff00', ancho: 10, fondo: 10 }]);
  assert.equal(r1.bobinas, 1); assert.equal(r2.bobinas, 2); assert.equal(r2.torre, false); assert.ok(r2.entranSueltas);
});
