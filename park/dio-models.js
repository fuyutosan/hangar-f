// 3Dの素材（assets/models/*.glb）を読む係。園が動き出してから あとで読みこむ（読めなくても 元の積み木の形で動く）。
// 素材はどれも「1つの形＋1枚の絵」。圧縮（meshopt）してあるので ほどく部品をつけて読む。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const BASE = new URL('../assets/models/', import.meta.url);

// 形・材質・置き方（matrix）・大きさ（box。matrix をかけたあとの箱）を返す
export async function load(name) {
  const gltf = await loader.loadAsync(new URL(name + '.glb', BASE).href);
  let m = null; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(o => { if (o.isMesh && !m) m = o; });
  if (!m) throw new Error('形が入っていない: ' + name);
  m.geometry.computeBoundingBox();
  return { geo: m.geometry, mat: m.material, matrix: m.matrixWorld.clone(), box: m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld) };
}

// 地面に立つ1体を作る。scale 倍にして 底を高さ0に、(cx, cz)（素材の中の位置）を真ん中に合わせる
export function stand(M, scale, cx = 0, cz = 0) {
  const g = new THREE.Group(), me = new THREE.Mesh(M.geo, M.mat); me.applyMatrix4(M.matrix); g.add(me);
  g.scale.setScalar(scale); g.position.set(-cx * scale, -M.box.min.y * scale, -cz * scale);
  const o = new THREE.Group(); o.add(g); return o;
}

// 足もと（下から frac ぶん）の真ん中。クレーンの柱の位置を知るのに使う
export function footCenter(M, frac = .08) {
  const p = M.geo.attributes.position, v = new THREE.Vector3(), b = new THREE.Box3(), top = M.box.min.y + (M.box.max.y - M.box.min.y) * frac;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M.matrix); if (v.y <= top) b.expandByPoint(v); }
  return b.isEmpty() ? [0, 0] : [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2];
}

// 葉（緑がかった所）だけを別の色にした材質を作る。幹はそのまま。明るさの濃淡は元の絵のものを残す
export function tintLeaves(mat, hex) {
  const src = mat.map, S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src.image, 0, 0, S, S);
  const d = x.getImageData(0, 0, S, S), a = d.data, n = parseInt(hex.slice(1), 16), R = n >> 16, G = n >> 8 & 255, B = n & 255;
  const leaf = i => a[i + 1] > a[i] * 1.08 && a[i + 1] > a[i + 2] * 1.25, lum = i => a[i] * .3 + a[i + 1] * .6 + a[i + 2] * .1;
  let sum = 0, cnt = 0; for (let i = 0; i < a.length; i += 4) if (leaf(i)) { sum += lum(i); cnt++; }
  const ref = cnt ? sum / cnt : 180;
  for (let i = 0; i < a.length; i += 4) if (leaf(i)) { const l = lum(i) / ref; a[i] = Math.min(255, R * l); a[i + 1] = Math.min(255, G * l); a[i + 2] = Math.min(255, B * l); }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = src.flipY; t.wrapS = src.wrapS; t.wrapT = src.wrapT;
  const m2 = mat.clone(); m2.map = t; return m2;
}
