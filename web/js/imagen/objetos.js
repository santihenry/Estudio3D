// Worker: tocás un punto y devuelve el recorte de ese objeto. Usa SlimSAM, que
// se baja una sola vez (13 MB) y corre acá: la imagen no sale de la compu.

const CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
const MODELO = 'Xenova/slimsam-77-uniform';

let listo = null, imagen = null;

const traer = () => (listo ||= (async () => {
  const T = await import(CDN);
  T.env.allowLocalModels = false;
  const bajado = new Map();
  const progress_callback = (p) => {
    if (p.status !== 'progress' || !p.total) return;
    bajado.set(p.file, [p.loaded, p.total]);
    const [a, b] = [...bajado.values()].reduce((s, v) => [s[0] + v[0], s[1] + v[1]], [0, 0]);
    self.postMessage({ progreso: a / b });
  };
  const [modelo, procesador] = await Promise.all([
    T.SamModel.from_pretrained(MODELO, { dtype: 'q8', device: 'wasm', progress_callback }),
    T.AutoProcessor.from_pretrained(MODELO),
  ]);
  return { T, modelo, procesador };
})().catch((e) => { listo = null; throw e; }));

const tareas = {
  async cargar({ px, W, H }) {
    imagen = null;
    const { T, modelo, procesador } = await traer();
    const entradas = await procesador(new T.RawImage(px, W, H, 4).rgb());
    imagen = { entradas, W, H, huella: await modelo.get_image_embeddings(entradas) };
  },
  /** Los tres recortes posibles de ese punto, del más al menos probable. */
  async tocar({ x, y }) {
    const { T, modelo, procesador } = await traer(), { entradas, W, H, huella } = imagen;
    const [alto, ancho] = entradas.reshaped_input_sizes[0];
    const sal = await modelo({
      ...huella,
      input_points: new T.Tensor('float32', [(x / W) * Number(ancho), (y / H) * Number(alto)], [1, 1, 1, 2]),
      input_labels: new T.Tensor('int64', [1n], [1, 1, 1]),
    });
    const [m] = await procesador.post_process_masks(sal.pred_masks, entradas.original_sizes, entradas.reshaped_input_sizes);
    const notas = [...sal.iou_scores.data];
    return notas.map((nota, k) => ({ nota, m: Uint8Array.from(m.data.subarray(k * W * H, (k + 1) * W * H)) })).sort((a, b) => b.nota - a.nota).map((q) => q.m);
  },
};

let cola = Promise.resolve();
self.onmessage = ({ data: { id, tarea, datos } }) => {
  cola = cola.then(async () => {
    try { self.postMessage({ id, ok: await tareas[tarea](datos) }); } catch (e) { self.postMessage({ id, error: e.message || String(e) }); }
  });
};
