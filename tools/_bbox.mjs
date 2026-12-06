import { NodeIO } from '@gltf-transform/core';
import { getBounds } from '@gltf-transform/functions';
const io = new NodeIO();
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  const s = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  const b = getBounds(s);
  const r = (a) => a.map((v) => v.toFixed(2)).join(',');
  console.log(f.split('/').pop().replace(/\.gl(tf|b)$/, ''), 'min', r(b.min), 'max', r(b.max), 'mats', doc.getRoot().listMaterials().map(m=>m.getName()).join('|'));
}
