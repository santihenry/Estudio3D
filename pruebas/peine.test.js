import test from 'node:test';
import assert from 'node:assert/strict';
import Module from '../web/lib/manifold/manifold.js';
import { crearTaller, medidas, tramos, acomodar, variantes, lengua, util } from '../web/js/peine/peine.js';
import { PATRONES } from '../web/js/peine/patrones.js';
import { normalizar } from '../web/js/peine/params.js';

const wasm = await Module();
wasm.setup();
const taller = crearTaller(wasm);

/** Cada arista la comparten exactamente dos triángulos, en sentidos opuestos. */
function cerrada({ tri }) {
  const a = new Map();
  for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) {
    const c = tri[i + k] + ',' + tri[i + (k + 1) % 3];
    if (a.has(c)) return false;
    a.set(c, 1);
  }
  return [...a.keys()].every((c) => a.has(c.split(',').reverse().join()));
}
const cerca = (x, y, e = 0.02) => assert.ok(Math.abs(x - y) <= e, `${x} no es ${y}`);

test('medidas del peine de arranque', () => {
  const p = normalizar({}), r = taller.pieza(p, p.largo);
  cerca(r.caja.max[0] - r.caja.min[0], 200);
  cerca(r.caja.max[1] - r.caja.min[1], 12.4);
  cerca(r.caja.max[2], 60); cerca(r.caja.min[2], -15);
  assert.equal(r.huecos, 21);
  assert.equal(r.sueltas, 0);
  assert.ok(cerrada(r));
});

for (const patron of Object.keys(PATRONES)) {
  for (const extra of [{}, { cortar: true, abierto: true }, { travesanos: 2, redondeo: 0 }, { montaje: 'plano', lado: 'frente', redondeo: 50 }, { montaje: 'ele', lado: 'frente', pestana: 10 }]) {
    test(`${patron} ${JSON.stringify(extra)}`, () => {
      const p = normalizar({ patron, hueco: PATRONES[patron].hueco, barra: PATRONES[patron].barra, redondeo: PATRONES[patron].redondeo, ...extra }), r = taller.pieza(p, p.largo);
      assert.ok(cerrada(r), 'malla abierta');
      assert.equal(r.sueltas, 0, 'quedaron pedazos sueltos');
      assert.ok(r.huecos > 5, 'casi no hay huecos: ' + r.huecos);
      const f = r.area / r.ventana;
      assert.ok(f > 0.12 && f < 0.8, 'paso raro: ' + f);
      cerca(r.caja.max[2], p.alto);
    });
  }
}

test('posición de la placa y patas distintas', () => {
  for (const lado of ['centro', 'frente', 'dorso']) {
    const p = normalizar({ lado, frente: 25, dorso: 10 }), r = taller.pieza(p, 120), m = medidas(p);
    assert.ok(cerrada(r)); assert.equal(r.sueltas, 0);
    cerca(r.caja.min[2], -25); cerca(m.prof, 12.4);
  }
});

test('la L: medidas, cuña y apoyo en la cama', () => {
  const base = { montaje: 'ele', pestana: 10, alto: 53, orientacion: 'acostado' };
  for (const lado of ['frente', 'dorso', 'centro']) {
    const p = normalizar({ ...base, lado }), r = taller.pieza(p, 180), a = acomodar(r, p);
    assert.ok(cerrada(r)); assert.equal(r.sueltas, 0);
    cerca(r.caja.min[2], 0); cerca(r.caja.max[2], 53); cerca(r.caja.max[1] - r.caja.min[1], 10);
    cerca(a.alto, 10);
    const sin = taller.pieza({ ...p, refuerzo: 0 }, 180), k = lado === 'centro' ? 2 : 1;
    cerca(r.volumen - sin.volumen, (k * 180 * 9) / 2, 1);
    let n = 0;
    for (let i = 0; i < a.vert.length; i += 3) if (a.vert[i + 2] < 1e-3) n++;
    if (lado !== 'centro') assert.ok(n > 100, 'la placa no apoya');
  }
});

test('los tramos suman el largo total', () => {
  const p = normalizar({ largo: 700 }), t = tramos(p, { ancho: 256 });
  assert.equal(t.n, 3);
  cerca(t.n * t.largo + (t.n - 1) * p.juego, 700, 1e-6);
});

test('las partes encastran sin pisarse y entran en la cama', () => {
  for (const extra of [{}, { montaje: 'plano', orientacion: 'acostado' }, { orientacion: 'acostado', juego: 0.5 }, { abierto: true }, { alto: 20 }, { montaje: 'ele', lado: 'dorso', pestana: 10, orientacion: 'acostado' }, { montaje: 'ele', lado: 'frente', pestana: 10 }, { patron: 'panal', cortar: true }]) {
    const p = normalizar({ largo: 900, ...extra }), imp = { ancho: 256 }, t = tramos(p, imp), g = lengua(p);
    assert.ok(t.enCama <= util(imp)); assert.ok(g.sale > 1.5);
    const vs = variantes(t.n);
    assert.equal(vs.reduce((s, v) => s + v.n, 0), t.n);
    const solidos = vs.map((v) => {
      const r = taller.pieza(p, t.largo, v);
      assert.ok(cerrada(r)); assert.equal(r.sueltas, 0);
      cerca(r.caja.max[0] - r.caja.min[0], t.largo + (v.der ? g.sale : 0));
      return new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: r.vert, triVerts: r.tri }));
    });
    const paso = t.largo + p.juego;
    const pisa = (a, b, d) => a.intersect(b.translate([d, 0, 0])).volume();
    assert.ok(pisa(solidos[0], solidos[1], paso) < 1e-3, 'se pisan');
    assert.equal(pisa(solidos[0], solidos[1], paso + 1.5) > 0.5, g.traba);
  }
});

test('acostado apoya la cara al ras en la cama', () => {
  for (const lado of ['frente', 'dorso']) {
    const p = normalizar({ lado, orientacion: 'acostado' }), r = taller.pieza(p, 100), a = acomodar(r, p);
    cerca(a.alto, 12.4); cerca(a.fondo, 75);
    let n = 0;   // sobre la cama tiene que haber placa, no sólo el canal
    for (let i = 0; i < a.vert.length; i += 3) if (a.vert[i + 2] < 1e-3) n++;
    assert.ok(n > 100, 'sólo ' + n);
  }
});

test('la prueba de calce tiene la luz pedida', () => {
  const p = normalizar({ vidrio: 8, holgura: 0.5 }), r = taller.prueba(p);
  assert.ok(cerrada(r));
  const ys = new Set(); for (let i = 1; i < r.vert.length; i += 3) ys.add(+r.vert[i].toFixed(3));
  assert.ok(ys.has(4.25) && ys.has(-4.25));
});
