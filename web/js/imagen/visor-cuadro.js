import * as THREE from 'three';
import { Visor } from './visor.js';

/** El cuadro colgado en una pared, con sombras de verdad entre las láminas. */
export class VisorCuadro extends Visor {
  constructor(caja) {
    super(caja, [0, 1, 0]);
    this.escena.remove(this.malla);
    this.render.shadowMap.enabled = true;
    this.render.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sol.castShadow = true;
    this.sol.intensity = 2.4;
    this.sol.shadow.mapSize.set(2048, 2048);
    this.escena.children.find((o) => o.isHemisphereLight).intensity = 1.5;
    this.grupo = new THREE.Group();
    this.escena.add(this.grupo);
    this.pared = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0x9fb0c2 }));
    this.pared.receiveShadow = true;
    this.escena.add(this.pared);
    // Se mira de frente: no tiene sentido pasar por detrás de la pared
    this.control.minAzimuthAngle = -1.2; this.control.maxAzimuthAngle = 1.2;
    this.control.minPolarAngle = 0.5; this.control.maxPolarAngle = 2.6;
    this.factor = 1;
  }

  /** @param piezas [{vert, tri, hex, z, alto}] boca abajo, como se imprimen */
  poner(piezas) {
    for (const m of this.grupo.children) { m.geometry.dispose(); m.material.dispose(); }
    this.grupo.clear();
    for (const p of piezas) {
      let g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p.vert, 3));
      g.setIndex(new THREE.BufferAttribute(p.tri, 1));
      // Caras planas; sin normales las sombras no se calculan
      g = g.toNonIndexed();
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: p.hex }));
      m.rotation.y = Math.PI; // se da vuelta: la cara queda adelante
      m.castShadow = m.receiveShadow = true;
      m.userData.z = p.z + p.alto;
      this.grupo.add(m);
    }
    this.exagerar(this.factor);
  }

  exagerar(f) {
    this.factor = f;
    const k = 1 + (f - 1) * 0.7;
    this.grupo?.children.forEach((m) => { m.position.z = m.userData.z * k; });
    this.dibujar();
  }

  encuadrar(ancho, alto) {
    if (!this.caja.clientWidth) { this.pendiente = [ancho, alto]; return; }
    this.pendiente = null;
    const R = Math.hypot(ancho, alto) / 2 + 60;
    this.pared.scale.set(R * 14, R * 14, 1);
    this.pared.position.z = -0.1;
    this.sol.position.set(-R * 0.7, R * 0.9, R * 1.8);
    Object.assign(this.sol.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: R * 5 });
    this.sol.shadow.camera.updateProjectionMatrix();
    this.sol.shadow.normalBias = 0.25;
    const t = Math.tan((this.camara.fov * Math.PI) / 360);
    const dist = (Math.max(alto, ancho / this.camara.aspect) / 2 / t) * 1.25;
    this.camara.position.set(dist * 0.3, dist * 0.12, dist * 0.94);
    this.control.target.set(0, 0, 5);
    this.control.update();
    this.dibujar();
  }
}
