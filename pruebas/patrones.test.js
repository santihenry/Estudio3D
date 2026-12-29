// node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { PATRONES } from '../web/js/taller/patrones.js';

test('todos los patrones van de 0 a 1 y cierran la vuelta sin costura', () => {
  for (const [k, p] of Object.entries(PATRONES)) for (const cols of [9, 74]) {
    const f = (x, y) => p.f(p.ku * Math.PI * x, p.kv * Math.PI * y, cols);
    let a = 1, b = 0;
    for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) {
      const x = i / 23 + 0.003, y = j / 19 + 0.007, v = f(x, y);
      assert.ok(v >= -1e-9 && v <= 1 + 1e-9, `${k}: ${v}`);
      a = Math.min(a, v); b = Math.max(b, v);
      assert.ok(Math.abs(v - f(x + cols, y)) < 1e-6, `${k} con ${cols} no cierra`);
    }
    if (k !== 'liso') assert.ok(b - a > 0.7, `${k} casi no tiene relieve: ${a} a ${b}`);
  }
});
