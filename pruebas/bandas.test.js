// node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { porDefecto, normalizar, diametrosBanda, ponerDiametro, relieveEn, radioVaso, MODELOS } from '../web/js/taller/params.js';

const cerca = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} != ${b}`);

test('cambiar un diámetro de la banda no mueve el otro', () => {
  const P = porDefecto(), antes = diametrosBanda(P, 0), otra = diametrosBanda(P, 1);
  ponerDiametro(P, 0, 'abajo', 104);
  cerca(diametrosBanda(P, 0).abajo, 104); cerca(diametrosBanda(P, 0).arriba, antes.arriba);
  ponerDiametro(P, 0, 'arriba', 92);
  cerca(diametrosBanda(P, 0).abajo, 104); cerca(diametrosBanda(P, 0).arriba, 92);
  assert.deepEqual(diametrosBanda(P, 1), otra);
  cerca(relieveEn(P.bandas[0], 0.5), P.bandas[0].relieve + P.bandas[0].vuelo / 2);
});

test('la inclinación se guarda, acompaña al cuerpo, y lo viejo queda recto', () => {
  const P = porDefecto();
  ponerDiametro(P, 0, 'abajo', 104);
  const Q = normalizar(JSON.parse(JSON.stringify(P)));
  cerca(diametrosBanda(Q, 0).abajo, 104);
  Q.radioInf += 5; Q.radioSup += 5;
  cerca(diametrosBanda(Q, 0).abajo, 114);
  assert.ok(normalizar({ bandas: [{ alto: 20, relieve: 1 }] }).bandas.every((b) => b.vuelo === 0));
  const d = diametrosBanda({ ...porDefecto(), ...MODELOS.tela.forma, bandas: MODELOS.tela.bandas }, 1);
  assert.ok(d.abajo > d.arriba + 4);
});

test('la cavidad es cónica entre sus dos diámetros, y la de antes sigue recta', () => {
  const P = { ...porDefecto(), vasoDiam: 86, vasoDiamInf: 60, vasoProf: 100, vasoHolgura: 0.2 };
  cerca(radioVaso(P, 185), 43.2); cerca(radioVaso(P, 85), 30.2); cerca(radioVaso(P, 135), 36.7);
  const { vasoDiamInf, ...viejo } = { ...porDefecto(), vasoDiam: 72 };
  const Q = normalizar(viejo);
  assert.equal(Q.vasoDiamInf, 72);
  cerca(radioVaso(Q, 60), radioVaso(Q, 180));
});
