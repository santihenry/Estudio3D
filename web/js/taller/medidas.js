// Lo que da idea del tamaño en la vista: la cama cuadriculada, una regla al
// costado del vaso, sus medidas y una lata de gaseosa para comparar.
//
// La regla y la lata giran con la cámara, así siempre quedan al costado y nunca
// tapan el vaso. Nada de esto se exporta.

import * as THREE from "three";

const CAMA = 256;
const LATA = { alto: 122, radio: 33, cuello: 27 };   // 354 ml
const CLARO = "#dbe6f2";

function lineas(pts, color, opacidad) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({
    color, transparent: true, opacity: opacidad,
  }));
}

function cartel(txt, alto, fuerte) {
  const c = document.createElement("canvas");
  const g = c.getContext("2d");
  const fuente = `${fuerte ? 700 : 500} 48px system-ui, -apple-system, Segoe UI, sans-serif`;
  g.font = fuente;
  c.width = Math.ceil(g.measureText(txt).width) + 28;
  c.height = 68;
  g.font = fuente;
  if (fuerte) {
    g.fillStyle = "#14233ad9";
    g.beginPath();
    g.roundRect(0, 0, c.width, c.height, 14);
    g.fill();
  }
  g.fillStyle = CLARO;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(txt, c.width / 2, c.height / 2 + 2);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: !fuerte }));
  s.scale.set((alto * c.width) / c.height, alto, 1);
  if (fuerte) s.renderOrder = 5;
  return s;
}

function vaciar(grupo) {
  grupo.traverse((o) => {
    if (o.geometry && !o.isSprite) o.geometry.dispose();
    if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
  });
  grupo.clear();
}

function hacerLata() {
  const { alto, radio, cuello } = LATA;
  const perfil = [[0, 0], [cuello, 0], [radio, 7], [radio, alto - 11], [cuello, alto], [cuello - 2, alto - 2], [0, alto - 2]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(perfil, 48);
  g.rotateX(Math.PI / 2);
  const lata = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
    color: 0x7f92a8, roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide,
  }));
  const grupo = new THREE.Group();
  const t = cartel("Lata · 12,2 cm", 9, true);
  t.position.set(0, 0, alto * 0.55);
  grupo.add(lata, t);
  return grupo;
}

export function crearMedidas(escena) {
  const todo = new THREE.Group();
  escena.add(todo);

  // ---- la cama, con un cuadro por centímetro
  const m = CAMA / 2;
  const finas = [];
  const gruesas = [];
  for (let k = -120; k <= 120; k += 10) {
    (k % 50 ? finas : gruesas).push(k, -m, 0, k, m, 0, -m, k, 0, m, k, 0);
  }
  const marco = [-m, -m, 0, m, -m, 0, m, -m, 0, m, m, 0, m, m, 0, -m, m, 0, -m, m, 0, -m, -m, 0];
  const cama = new THREE.Group();
  cama.position.z = -0.3;
  const rotulo = cartel("Cama 256 × 256 mm · cada cuadro es 1 cm", 8, false);
  rotulo.position.set(0, -m - 8, 1);
  cama.add(lineas(finas, 0x8fa9c4, 0.22), lineas(gruesas, 0x8fa9c4, 0.5), lineas(marco, 0xb9cde2, 0.9), rotulo);

  const regla = new THREE.Group();    // de frente a la cámara, a la izquierda
  const tapa = new THREE.Group();     // diámetro de arriba
  const fijo = new THREE.Group();     // ancho con asa, sobre el piso
  const cotas = new THREE.Group();
  cotas.add(cama, regla, tapa, fijo);
  const lata = hacerLata();
  todo.add(cotas, lata);

  let radio = 50;
  let asaX = 0;

  /** @param d {altura, radio, radioTapa, asaX: hasta dónde llega el asa, o 0} */
  function actualizar(d) {
    radio = d.radio;
    asaX = d.asaX;
    [regla, tapa, fijo].forEach(vaciar);

    const p = [0, 0, 0, 0, 0, d.altura, -9, 0, d.altura, 4, 0, d.altura, -9, 0, 0, 4, 0, 0];
    for (let z = 10; z < d.altura - 1; z += 10) {
      p.push(z % 50 ? -3.5 : -7, 0, z, 0, 0, z);
      if (z % 50 === 0 && d.altura - z > 9) {
        const t = cartel(`${z / 10}`, 8, false);
        t.position.set(-13, 0, z);
        regla.add(t);
      }
    }
    regla.add(lineas(p, CLARO, 0.95));
    const alto = cartel(`${cm(d.altura)} cm`, 11, true);
    alto.position.set(-24, 0, d.altura);
    regla.add(alto);

    const r = d.radioTapa;
    const z = d.altura + 9;
    tapa.add(lineas([-r, 0, z, r, 0, z, -r, 0, z - 4, -r, 0, z + 4, r, 0, z - 4, r, 0, z + 4], CLARO, 0.95));
    const ancho = cartel(`Ø ${cm(r * 2)} cm`, 11, true);
    ancho.position.set(0, 0, z + 9);
    tapa.add(ancho);

    if (d.asaX) {
      const y = -radio - 14;
      fijo.add(lineas([-radio, y, 0, d.asaX, y, 0, -radio, y - 4, 0, -radio, y + 4, 0,
        d.asaX, y - 4, 0, d.asaX, y + 4, 0], CLARO, 0.95));
      const t = cartel(`${cm(d.asaX + radio)} cm con asa`, 10, true);
      t.position.set((d.asaX - radio) / 2, y - 8, 2);
      fijo.add(t);
    }
  }

  function orientar(camara, foco) {
    const dx = camara.position.x - foco.x;
    const dy = camara.position.y - foco.y;
    if (Math.hypot(dx, dy) < 0.5) return;
    const a = Math.atan2(dy, dx) + Math.PI / 2;   // 0 mirando de frente
    // hacia el lado del asa hay que correrse más
    const izq = Math.max(radio, -asaX * Math.cos(a)) + 14;
    const der = Math.max(radio, asaX * Math.cos(a)) + LATA.radio + 16;
    regla.position.set(-izq * Math.cos(a), -izq * Math.sin(a), 0);
    lata.position.set(der * Math.cos(a), der * Math.sin(a), 0);
    regla.rotation.z = tapa.rotation.z = a;
  }

  return {
    actualizar,
    orientar,
    verCotas: (v) => { cotas.visible = v; },
    verLata: (v) => { lata.visible = v; },
    /** Para las capturas: devuelve cómo volver a mostrarlo. */
    esconder() {
      const antes = todo.visible;
      todo.visible = false;
      return () => { todo.visible = antes; };
    },
  };
}

export const cm = (v) => (v / 10).toFixed(1).replace(".", ",");
