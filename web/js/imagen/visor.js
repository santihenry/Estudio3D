import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export class Visor {
  constructor(caja, arriba = [0, 0, 1]) {
    this.caja = caja;
    this.render = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.render.setPixelRatio(Math.min(devicePixelRatio, 2));
    caja.append(this.render.domElement);
    this.escena = new THREE.Scene();
    this.camara = new THREE.PerspectiveCamera(32, 1, 1, 5000);
    this.camara.up.set(...arriba);
    this.escena.add(new THREE.HemisphereLight(0xffffff, 0xb8c4d4, 2.1));
    const sol = this.sol = new THREE.DirectionalLight(0xffffff, 1.5);
    sol.position.set(-1.2, 1, 2.2);
    this.escena.add(sol);
    this.malla = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    this.escena.add(this.malla);
    this.control = new OrbitControls(this.camara, this.render.domElement);
    this.control.addEventListener('change', () => this.dibujar());
    new ResizeObserver(() => this.medir()).observe(caja);
  }

  medir() {
    const { clientWidth: a, clientHeight: h } = this.caja;
    if (!a || !h) return;
    this.render.setSize(a, h);
    this.camara.aspect = a / h;
    this.camara.updateProjectionMatrix();
    if (this.pendiente) this.encuadrar(...this.pendiente);
    this.dibujar();
  }

  poner({ pos, col, nor }) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    this.malla.geometry.dispose();
    this.malla.geometry = g;
    this.dibujar();
  }

  exagerar(z) { this.malla.scale.z = z; this.dibujar(); }

  encuadrar(ancho, alto) {
    if (!this.caja.clientWidth) { this.pendiente = [ancho, alto]; return; }
    this.pendiente = null;
    if (this.cama) { this.escena.remove(this.cama); this.cama.geometry.dispose(); }
    const lado = Math.ceil((Math.max(ancho, alto) + 40) / 20) * 20;
    this.cama = new THREE.GridHelper(lado, lado / 10, 0x5f7a97, 0x3b526c);
    this.cama.rotation.x = Math.PI / 2;
    this.cama.position.z = -0.05;
    this.escena.add(this.cama);
    const t = Math.tan((this.camara.fov * Math.PI) / 360);
    const dist = (Math.max(alto, ancho / this.camara.aspect) / 2 / t) * 1.2;
    this.camara.position.set(0, -dist * 0.55, dist * 0.84);
    this.control.target.set(0, 0, 0);
    this.control.update();
    this.dibujar();
  }

  dibujar() { this.render.render(this.escena, this.camara); }
}
