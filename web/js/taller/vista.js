// ViewCube: el cubito de la esquina para orientar la vista, más el cambio
// entre perspectiva y ortográfica y el encuadre.
//
// Se dibuja en un segundo render sobre la misma tela, recortado a su esquina.
// El cubo no se mueve: lleva la rotación inversa de la cámara, así que lo que
// ves es la orientación del mundo desde donde estás mirando.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const CARAS = [
  { k: "der",    t: "DER",    dir: [1, 0, 0] },
  { k: "izq",    t: "IZQ",    dir: [-1, 0, 0] },
  { k: "arriba", t: "ARRIBA", dir: [0, 0, 1] },
  { k: "abajo",  t: "ABAJO",  dir: [0, 0, -1] },
  { k: "frente", t: "FRENTE", dir: [0, -1, 0] },
  { k: "atras",  t: "ATRÁS",  dir: [0, 1, 0] },
];

const LADO = 110;   // px del recuadro del cubo

function texturaCara(texto) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#333a47";
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = "#596273";
  g.lineWidth = 7;
  g.strokeRect(3.5, 3.5, 121, 121);
  g.fillStyle = "#e9ebef";
  g.font = "600 24px system-ui, -apple-system, Segoe UI, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(texto, 64, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function crearVista(opciones) {
  const { renderer, lienzo, objetivo, distancia, fov } = opciones;
  const foco = objetivo ? objetivo.clone() : new THREE.Vector3();
  const dist0 = distancia || 400;
  const campo = fov || 35;

  // --------------------------------------------------- cámaras
  const persp = new THREE.PerspectiveCamera(campo, 1, 1, 20000);
  persp.up.set(0, 0, 1);
  const orto = new THREE.OrthographicCamera(-1, 1, 1, -1, -20000, 20000);
  orto.up.set(0, 0, 1);

  let esOrto = false;
  const camara = () => (esOrto ? orto : persp);

  persp.position.copy(foco).add(new THREE.Vector3(0, -dist0, dist0 * 0.45));
  orto.position.copy(persp.position);

  const controles = new OrbitControls(persp, renderer.domElement);
  controles.enableDamping = true;
  controles.dampingFactor = 0.08;
  controles.target.copy(foco);

  function encuadreOrto() {
    const d = orto.position.distanceTo(controles.target) || dist0;
    const alto = 2 * Math.tan((campo * Math.PI) / 360) * d;
    const a = persp.aspect || 1;
    orto.top = alto / 2;
    orto.bottom = -alto / 2;
    orto.left = (-alto * a) / 2;
    orto.right = (alto * a) / 2;
    orto.updateProjectionMatrix();
  }

  function usarOrto(v) {
    if (v === esOrto) return;
    const otra = v ? orto : persp;
    const vieja = v ? persp : orto;
    otra.position.copy(vieja.position);
    otra.quaternion.copy(vieja.quaternion);
    esOrto = v;
    if (v) encuadreOrto();
    controles.object = otra;
    controles.update();
  }

  // --------------------------------------------------- el cubo
  const escenaCubo = new THREE.Scene();
  const camCubo = new THREE.OrthographicCamera(-1.35, 1.35, 1.35, -1.35, 0.1, 20);
  camCubo.position.set(0, 0, 5);

  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.rotateX(Math.PI / 2);   // para que el mundo sea Z arriba
  // tras rotar, el orden de materiales es: +X, -X, +Z, -Z, -Y, +Y
  const orden = ["der", "izq", "arriba", "abajo", "frente", "atras"];
  const mats = orden.map((k) => new THREE.MeshBasicMaterial({
    map: texturaCara(CARAS.find((c) => c.k === k).t),
  }));
  const cubo = new THREE.Mesh(geo, mats);
  escenaCubo.add(cubo);

  const aristas = new THREE.LineSegments(
    new THREE.EdgesGeometry(geo),
    new THREE.LineBasicMaterial({ color: 0x8e97a8 }),
  );
  cubo.add(aristas);

  // --------------------------------------------------- animación de cámara
  let viaje = null;

  function mirarDesde(dir) {
    const d = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
    // de frente al eje vertical lookAt se vuelve ambiguo: le damos un pelito
    if (Math.abs(d.z) > 0.999) d.y -= 0.001;
    d.normalize();
    const cam = camara();
    const r = cam.position.distanceTo(controles.target) || dist0;
    viaje = {
      desde: cam.position.clone(),
      hasta: controles.target.clone().add(d.multiplyScalar(r)),
      t0: performance.now(),
      ms: 420,
    };
  }

  function animar() {
    if (!viaje) return;
    const u = Math.min(1, (performance.now() - viaje.t0) / viaje.ms);
    const s = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    camara().position.lerpVectors(viaje.desde, viaje.hasta, s);
    if (u >= 1) viaje = null;
  }

  // --------------------------------------------------- clicks en el cubo
  const rayo = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function rectoCubo() {
    const r = renderer.domElement.getBoundingClientRect();
    return { x: r.right - LADO - 12, y: r.top + 12, lado: LADO, rect: r };
  }

  renderer.domElement.addEventListener("pointerdown", (ev) => {
    const c = rectoCubo();
    const dx = ev.clientX - c.x;
    const dy = ev.clientY - c.y;
    if (dx < 0 || dy < 0 || dx > c.lado || dy > c.lado) return;

    ev.stopPropagation();
    ev.preventDefault();

    ndc.x = (dx / c.lado) * 2 - 1;
    ndc.y = -(dy / c.lado) * 2 + 1;
    rayo.setFromCamera(ndc, camCubo);
    const toque = rayo.intersectObject(cubo, false)[0];
    if (!toque) return;

    // clasificamos por dónde pegó: una cara, una arista o una esquina
    const p = cubo.worldToLocal(toque.point.clone());
    const v = [p.x, p.y, p.z].map((c2) => (Math.abs(c2) > 0.31 ? Math.sign(c2) : 0));
    if (!v[0] && !v[1] && !v[2]) return;
    mirarDesde(v);
  }, true);

  // --------------------------------------------------- API
  function ajustar() {
    const w = lienzo.clientWidth;
    const h = lienzo.clientHeight;
    if (!w || !h) return;
    persp.aspect = w / h;
    persp.updateProjectionMatrix();
    encuadreOrto();
    renderer.setSize(w, h);
  }

  function encuadrar(objeto, holgura) {
    const caja = new THREE.Box3().setFromObject(objeto);
    if (caja.isEmpty()) return;
    const centro = caja.getCenter(new THREE.Vector3());
    const tam = caja.getSize(new THREE.Vector3());
    const radio = Math.max(tam.x, tam.y, tam.z) * 0.5 * (holgura || 1.35);
    const d = radio / Math.tan((campo * Math.PI) / 360);
    const cam = camara();
    const dir = cam.position.clone().sub(controles.target).normalize();
    if (dir.lengthSq() < 1e-6) dir.set(0, -1, 0.4).normalize();
    controles.target.copy(centro);
    cam.position.copy(centro).add(dir.multiplyScalar(d));
    if (esOrto) encuadreOrto();
    controles.update();
  }

  function dibujarCubo() {
    cubo.quaternion.copy(camara().quaternion).invert();
    const alto = renderer.domElement.clientHeight;
    const ancho = renderer.domElement.clientWidth;
    const x = ancho - LADO - 12;
    const y = alto - LADO - 12;   // el viewport de WebGL cuenta desde abajo
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.setScissorTest(true);
    renderer.setViewport(x, y, LADO, LADO);
    renderer.setScissor(x, y, LADO, LADO);
    renderer.render(escenaCubo, camCubo);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, ancho, alto);
    renderer.autoClear = true;
  }

  function dibujar(escena) {
    animar();
    controles.update();
    if (esOrto) encuadreOrto();
    renderer.render(escena, camara());
    dibujarCubo();
  }

  return {
    camara,
    controles,
    ajustar,
    dibujar,
    dibujarCubo,
    encuadrar,
    mirarDesde,
    usarOrto,
    esOrto: () => esOrto,
  };
}

/** Barra chica con los botones de vista, anclada al lienzo. */
export function barraDeVista(lienzo, vista, alCambiar) {
  const barra = document.createElement("div");
  barra.className = "barra-vista";

  const btnProy = document.createElement("button");
  const pintar = () => {
    btnProy.textContent = vista.esOrto() ? "Ortográfica" : "Perspectiva";
    btnProy.title = "Cambiar proyección";
  };
  btnProy.addEventListener("click", () => {
    vista.usarOrto(!vista.esOrto());
    pintar();
    if (alCambiar) alCambiar();
  });
  pintar();

  const btnFit = document.createElement("button");
  btnFit.textContent = "Encuadrar";
  btnFit.title = "Centrar el objeto en la vista";
  btnFit.addEventListener("click", () => { if (alCambiar) alCambiar("encuadrar"); });

  barra.append(btnProy, btnFit);
  lienzo.appendChild(barra);
  return { pintar };
}
