// node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASAS, aplicarAsa, recorridoAsa, contornoAsa } from '../web/js/taller/asas.js';
import { MODELOS, aplicarModelo, porDefecto, normalizar } from '../web/js/taller/params.js';

test('ningún asa se pliega sobre sí misma ni asoma del cuerpo', () => {
  for (const asaTipo of Object.keys(ASAS)) for (const alto of [150, 185, 230]) for (const hueco of [24, 34, 45]) {
    const P = { ...porDefecto(), asaTipo };
    aplicarAsa(P);
    P.asaHueco = hueco;
    const r = recorridoAsa(P, alto, () => 46, 1.2);
    for (let i = 1; i < r.length; i++) {
      const a = r[i - 1], b = r[i];
      for (const [s, m] of [[1, 'adentro'], [-1, 'afuera']]) {
        const dx = b.x + s * b.nx * b[m] - a.x - s * a.nx * a[m];
        const dz = b.z + s * b.nz * b[m] - a.z - s * a.nz * a[m];
        assert.ok(dx * (b.x - a.x) + dz * (b.z - a.z) > -1e-6, `${asaTipo} alto ${alto} hueco ${hueco} en ${i}: se cruza`);
        const z = b.z + s * b.nz * b[m];
        assert.ok(z > 0 && z < alto, `${asaTipo} alto ${alto}: asoma en z=${z}`);
      }
    }
  }
});

test('el modelo de tela trae su asa y al salir vuelve la recta, salvo una elegida', () => {
  const P = porDefecto();
  aplicarModelo(P, MODELOS.tela);
  assert.equal(P.asaTipo, 'anatomica');
  aplicarModelo(P, MODELOS.plano);
  assert.equal(P.asaTipo, 'recta');
  assert.equal(P.asaBrazo, 21);
  P.asaTipo = 'curva'; aplicarAsa(P);
  aplicarModelo(P, MODELOS.rugby);
  assert.equal(P.asaTipo, 'curva');
});

test('un diseño viejo, sin tipo de asa, sigue siendo recto y con sus medidas', () => {
  const { asaTipo, asaDedos, asaPliegues, ...viejo } = porDefecto();
  const P = normalizar({ ...viejo, asaBrazo: 27 });
  assert.equal(P.asaTipo, 'recta');
  assert.equal(P.asaBrazo, 27);
});

test('cada banda guarda su patrón, y aplicar un modelo no lo ensucia', () => {
  const P = porDefecto();
  P.bandas[1].tejido = true;
  P.bandas[1].textura = { patron: 'panal', celda: 5, prof: 0.4 };
  const Q = normalizar(JSON.parse(JSON.stringify(P)));
  assert.deepEqual(Q.bandas[1].textura, { patron: 'panal', celda: 5, prof: 0.4 });
  assert.equal(Q.bandas[0].textura, null);
  aplicarModelo(Q, MODELOS.plano);
  Q.bandas[0].textura = { patron: 'malla', celda: 4, prof: 0.3 };
  assert.equal(MODELOS.plano.bandas[0].textura, undefined);
});

test('la ergonómica sale con las medidas del modelo del que se copió', () => {
  const P = { ...porDefecto(), asaTipo: 'ergonomica' };
  aplicarAsa(P);
  const r = recorridoAsa(P, 185, () => 50, 1);
  const x = Math.max(...r.map((q) => q.x - q.nx * q.afuera));
  assert.ok(Math.abs(x - 50 - 51) < 2, `sale ${x - 50} mm`);
  assert.ok(Math.max(...r.map((q) => Math.abs(q.ancho))) < 14);
  // cuatro lomos entre los dedos
  const g = r.filter((q) => q.t > 0.35 && q.t < 0.8).map((q) => q.adentro);
  const lomos = g.filter((v, i) => i > 2 && i < g.length - 3 && v === Math.max(...g.slice(i - 3, i + 4))).length;
  assert.ok(lomos >= 3, `${lomos} lomos`);
  const c = contornoAsa({ ...P, asaPliegues: 0 }, 0.5, 144);
  c.forEach(([a, b], i) => { const s = c[(144 - i) % 144]; assert.ok(Math.abs(a - s[0]) < 0.6 && Math.abs(b + s[1]) < 0.6); });
});
