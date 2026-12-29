// node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { nombreLimpio } from '../web/js/nombre.js';

test('el nombre elegido se respeta, sin lo que Windows no acepta', () => {
  assert.equal(nombreLimpio(' Chopp Peñarol v2 '), 'Chopp Peñarol v2');
  assert.equal(nombreLimpio('retiro.3mf'), 'retiro');
  assert.equal(nombreLimpio('retiro v1.5'), 'retiro v1.5');
  assert.equal(nombreLimpio('a/b:c*?'), 'a-b-c-');
  assert.equal(nombreLimpio('con'), '_con');
  assert.equal(nombreLimpio('...'), '');
  assert.equal(nombreLimpio(undefined), '');
});
