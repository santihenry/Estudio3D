import test from 'node:test';
import assert from 'node:assert/strict';
import Module from '../web/lib/manifold/manifold.js';
import { crearTaller, medidas, tramos, acomodar, variantes, partes, pideSoportes, lengua, nervios, util } from '../web/js/peine/peine.js';
import { PATRONES } from '../web/js/peine/patrones.js';
import { aProyecto, deProyecto, normalizar } from '../web/js/peine/params.js';
import { repartirEnCamas } from '../web/js/peine/exportar.js';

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

test('en todos los patrones pasa lo que dice el hueco y queda la barra pedida', () => {
  const { CrossSection } = wasm;
  for (const [patron, { hueco, barra, redondeo }] of Object.entries(PATRONES)) for (const f of [1, 1.6]) for (const r of [redondeo, 100]) {
    const p = normalizar({ patron, hueco: hueco * f, barra, redondeo: r, amplitud: 1 }), { polis } = taller.calado(p, 170, 60);
    const s = new CrossSection(polis), n = s.decompose().length, donde = `${patron} ${p.hueco} ${r}`;
    assert.ok(n > 3, donde);
    assert.equal(s.offset(-(p.hueco / 2) * 1.02, 'Round').decompose().length, 0, 'pasa algo más grande: ' + donde);
    // el triángulo se mide por la altura: pasa menos
    if (patron !== 'triangulos') assert.ok(!s.offset(-(p.hueco / 2) * 0.88, 'Round').isEmpty(), 'pasa bastante menos: ' + donde);
    // en ondas y zigzag la barra se afina en las pendientes, y se avisa aparte
    if (!['ondas', 'zigzag'].includes(patron)) assert.equal(s.offset(p.barra * 0.48, 'Round').decompose().length, n, 'barra fina: ' + donde);
  }
});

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

for (const patron of Object.keys(PATRONES)) {
  for (const extra of [{}, { abierto: true, cortar: true }, { montaje: 'plano' }, { montaje: 'ele', lado: 'dorso', pestana: 10 }, { lado: 'dorso' }, { lado: 'frente', nervios: 3 }]) {
    test(`contrafuertes en ${patron} ${JSON.stringify(extra)}`, () => {
      const base = normalizar({ patron, hueco: PATRONES[patron].hueco, barra: PATRONES[patron].barra, redondeo: PATRONES[patron].redondeo, vidrio: 10, ...extra, nervios: 0 });
      const p = { ...base, nervios: extra.nervios || 2 }, L = 180, m = medidas(p), sin = taller.pieza(base, L), r = taller.pieza(p, L);
      assert.ok(cerrada(r), 'malla abierta'); assert.equal(r.sueltas, 0);
      assert.equal(nervios(p, L).length, p.nervios);
      assert.ok(r.area < sin.area && r.area > sin.area * 0.5, 'tapa demasiado');
      cerca(r.caja.max[2], p.alto); cerca(r.caja.min[2], sin.caja.min[2]);
      cerca(r.caja.max[1] - r.caja.min[1], m.prof);
      // sobre el vidrio no agrandan la pieza
      if (m.base) cerca(m.prof, medidas(base).prof);
      // en el medio de cada columna, a media altura, no queda ningún hueco
      const s = new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: r.vert, triVerts: r.tri }));
      for (const x of nervios(p, L)) {
        const caja = wasm.Manifold.cube([p.nervioAncho - 0.1, p.espesor - 0.1, p.alto / 2]).translate([x - L / 2 - p.nervioAncho / 2 + 0.05, m.y0 + 0.05, p.alto / 4]);
        cerca(caja.subtract(s).volume(), 0, 0.01);
      }
    });
  }
}

test('contrafuertes: sin lugar no van, y sin pedirlos no cambia nada', () => {
  const justo = normalizar({ nervios: 2, espesor: 12 });
  assert.equal(nervios(justo, 200).length, 0);
  assert.ok(cerrada(taller.pieza(justo, 200)));
  assert.equal(nervios(normalizar({ nervios: 12, nervioAncho: 20 }), 100).length, 2);
  assert.equal(normalizar({}).nervios, 0);
});

test('los tramos suman el largo total', () => {
  const p = normalizar({ largo: 700 }), t = tramos(p, { ancho: 256 });
  assert.equal(t.n, 3);
  cerca(t.n * t.largo + (t.n - 1) * p.juego, 700, 1e-6);
});

test('las partes encastran sin pisarse y entran en la cama', () => {
  for (const extra of [{}, { montaje: 'plano', orientacion: 'acostado' }, { orientacion: 'acostado', juego: 0.5 }, { abierto: true }, { alto: 20 }, { montaje: 'ele', lado: 'dorso', pestana: 10, orientacion: 'acostado' }, { montaje: 'ele', lado: 'frente', pestana: 10 }, { patron: 'panal', cortar: true }, { patron: 'panal', nervios: 2, vidrio: 10 },
    ...['machihembrada', 'solapada'].flatMap((union) => [{ union }, { union, espesor: 5, marcoLat: 10, juego: 0.5 }, { union, abierto: true }, { union, montaje: 'plano', orientacion: 'acostado' }, { union, montaje: 'ele', lado: 'dorso', pestana: 10 }, { union, lado: 'frente', patron: 'panal', cortar: true, marcoInf: 0, marcoLat: 4, vidrio: 10, holgura: 1 }])]) {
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

test('la machihembrada y la solapada frenan que una parte se corra de la otra', () => {
  const pisa = (union, dy) => {
    const p = normalizar({ largo: 360, vidrio: 10, espesor: 5, union }), L = tramos(p, { ancho: 256 }).largo;
    const [a, b] = [{ der: true }, { izq: true }].map((l) => { const r = taller.pieza(p, L, l); return new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: r.vert, triVerts: r.tri })); });
    return a.intersect(b.translate([L + p.juego, dy, 0])).volume() > 1;
  };
  assert.deepEqual([pisa('machihembrada', 1), pisa('machihembrada', -1)], [true, true]);
  assert.ok(pisa('solapada', 1) || pisa('solapada', -1));
  assert.deepEqual([pisa('encastre', 1), pisa('encastre', -1)], [false, false]);
});

test('una unión que no entra va a tope', () => {
  for (const x of [{ union: 'machihembrada', espesor: 3 }, { union: 'solapada', espesor: 2 }, { union: 'machihembrada', marcoLat: 2 }, { union: 'solapada', marcoLat: 1 }, { union: 'machihembrada', espesor: 5, juego: 3 }, { union: 'solapada', juego: 3 }]) {
    const p = normalizar({ largo: 360, ...x });
    assert.equal(lengua(p).sale, 0);
    cerca(taller.pieza(p, 180, { der: true }).caja.max[0], 90);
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

test('canal y rejilla por separado: encajan con la luz pedida y arman el mismo peine', () => {
  const solido = (r) => new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: r.vert, triVerts: r.tri }));
  for (const lado of ['centro', 'frente', 'dorso']) for (const x of [{}, { largo: 200 }, { largo: 900 }, { nervios: 2 }, { espesor: 12, vidrio: 4 }, { chaflan: 0, guia: 12, marcoInf: 3 }, { patron: 'panal', cortar: true, marcoInf: 0 }, { abierto: true }]) {
    const p = normalizar({ largo: 360, vidrio: 10, espesor: 5, cuerpo: 'separado', lado, ...x }), m = medidas(p), t = tramos(p, { ancho: 256 }), l = partes(p, t);
    const puestas = l.flatMap((v) => {
      const r = taller.pieza(p, v.largo, v), a = acomodar(r, p, v.parte);
      assert.ok(cerrada(r)); assert.equal(r.sueltas, 0); assert.equal(v.xs.length, v.n);
      assert.ok(a.ancho <= util({ ancho: 256 }) + 0.01);
      if (v.parte === 'rejilla') {
        // acostada apoya la cara lisa: la que no lleva contrafuertes
        cerca(a.alto, p.espesor + m.nervio.sale); cerca(r.caja.min[2], p.techo); cerca(r.caja.max[2], p.alto);
        let n = 0;
        for (let i = 0; i < a.vert.length; i += 3) if (a.vert[i + 2] < 1e-3) n++;
        assert.ok(n > 100, 'la placa no apoya');
      } else cerca(r.caja.max[2], p.techo + p.guia);
      return v.xs.map((x0) => ({ parte: v.parte, s: solido(r).translate([x0, 0, 0]) }));
    });
    for (let i = 0; i < puestas.length; i++) for (let j = 0; j < i; j++) assert.ok(puestas[i].s.intersect(puestas[j].s).volume() < 1e-2, `se pisan ${i} y ${j}`);
    const todo = wasm.Manifold.union(puestas.map((q) => q.s)).boundingBox();
    cerca(todo.max[0] - todo.min[0], p.largo); cerca(todo.min[2], -15); cerca(todo.max[1] - todo.min[1], m.prof);
    // entra de arriba, y corrida más que la luz choca con los labios
    const junta = (parte) => wasm.Manifold.union(puestas.filter((q) => q.parte === parte).map((q) => q.s)), canal = junta('canal'), rejilla = junta('rejilla');
    assert.ok(rejilla.translate([0, 0, 4]).intersect(canal).volume() < 1e-2, 'no entra de arriba');
    for (const dy of [-1, 1]) assert.ok(rejilla.translate([0, dy * (p.luzGuia / 2 + 0.2), 0]).intersect(canal).volume() > 1, 'no la frena');
    // la guía no tapa huecos
    assert.ok(m.ventana.z >= p.techo + p.guia);
    assert.equal(pideSoportes(p, t.n), false);
  }
  const so = (x) => pideSoportes(normalizar({ espesor: 5, ...x }), 2);
  assert.deepEqual([so({ union: 'machihembrada' }), so({ union: 'machihembrada', cuerpo: 'separado' }), so({ cuerpo: 'separado' }), so({ cuerpo: 'separado', dorso: 10 })], [false, true, false, true]);
  assert.equal(partes(normalizar({ montaje: 'plano', cuerpo: 'separado' }), { n: 1, largo: 200 })[0].parte, 'todo');
  assert.ok(cerrada(taller.prueba(normalizar({ cuerpo: 'separado' }))));
});

test('las piezas de distinto tamaño entran en las camas sin pisarse', () => {
  const imp = { ancho: 180, fondo: 180 }, fondos = [80, 80, 80, 13, 13, 13, 13], l = repartirEnCamas(fondos.map((fondo) => ({ fondo })), imp);
  l.forEach((a, i) => l.slice(0, i).forEach((b, j) => { if (a.cama === b.cama) assert.ok(Math.abs(a.y - b.y) >= (fondos[i] + fondos[j]) / 2 + 11.9); }));
  l.forEach((a, i) => { const y = ((a.y % 216) + 216) % 216; assert.ok(y - fondos[i] / 2 >= 4.9 && y + fondos[i] / 2 <= 175.1, `${i} se sale`); });
});

test('la prueba de calce tiene la luz pedida', () => {
  const p = normalizar({ vidrio: 8, holgura: 0.5 }), r = taller.prueba(p);
  assert.ok(cerrada(r));
  const ys = new Set(); for (let i = 1; i < r.vert.length; i += 3) ys.add(+r.vert[i].toFixed(3));
  assert.ok(ys.has(4.25) && ys.has(-4.25));
});

test('un proyecto guardado se abre igual, y lo que no es de Peines se rechaza', () => {
  const p = normalizar({ largo: 359, patron: 'panal', montaje: 'ele', pestana: 10, nombre: 'Cliente ñandú' });
  assert.deepEqual(deProyecto(aProyecto(p)), p);
  assert.equal(deProyecto('{"app":"peines","ajustes":{"largo":99999}}').largo, 1500);
  for (const malo of ['hola', '{}', 'null', '{"app":"posavasos","imagen":"x"}', '{"app":"peines"}']) assert.throws(() => deProyecto(malo));
});
