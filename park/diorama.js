/* ササノハランド ── ジオラマ（three.js）
   配置：奥の左右＝ガレージ（作業員の場所・作りかけの機体・クレーン・滑走路）／真ん中＝管制塔／手前の左＝遊ぶ・右＝鑑賞／いちばん手前＝入口の門
   works.json の鏡写し。正本はHTMLのガイドで、ここは「見て触れる模型」。
   黒くしない：空はCSSのグラデ（canvasは透過）、霧＝地平線の色、光は半球光＋平行光1灯、灯りは自発光。 */
import * as THREE from 'three';
import { lawnTex, pavingTex, strataTex, signTex, glowTex, guestTex, cv, tex, rr } from './dio-tex.js';
import { building, construction, gateHangar, parkGate, radioTower, tree, pixelSprite, mats, blob, applySeason, celebration, treeTops, treeTint } from './dio-build.js';

const D2R = Math.PI / 180;
const QUAD = { play: [-1, 1], view: [1, 1] }; // 手前左＝遊ぶ・手前右＝鑑賞（奥の2面はガレージ）
const SHOP_LAND = 'play'; // おみやげ屋は門の左どなり＝この区画のいちばん門寄りの1区画を取っておく
const STEP = 4.8, FIRST = 4.7;   // 区画の間隔と、広場からいちばん近い区画までの距離
/* 島は作品数に合わせて育つ：1区画に R×R 棟。いちばん多い区画が埋まったら R を1つ増やし、島を一回り広げる */
function layout(works) {
  const n = { [SHOP_LAND]: 1 }; for (const w of works) if (w.land in QUAD && w.kind !== 'tower') n[w.land] = (n[w.land] || 0) + 1;
  const R = Math.max(3, Math.ceil(Math.sqrt(Math.max(0, ...Object.values(n)))));
  const plots = [];
  for (let i = 0; i < R; i++) for (let j = 0; j < R; j++) plots.push([i, j]);
  // 見やすい順に並べる。1等地＝門からの道ぞいの2列で 奥の列より手前（画面の真ん中に大きく映り 前の建物にかくれない）
  // 2番手＝奥の列（広場のとなり）。3番手＝いちばん外の列（スマホだと画面のはしに寄る）
  const tier = ([i, j]) => (i < 2 && j >= 1) ? 0 : j === 0 ? 1 : 2;
  plots.sort((a, b) => tier(a) - tier(b) || (tier(a) === 1 ? a[0] - b[0] : (a[1] - b[1] || a[0] - b[0])));
  return { R, plots, HALF: FIRST + (R - 1) * STEP + 3.7 };
}

/* 時間帯ごとの色。sky は CSS のグラデ（上→地平線）、fog＝地平線 */
const PALETTES = {
  day:   { sky: ['#8fc4ee', '#dcecf6'], fog: '#d6e8f3', hs: '#eaf6ff', hg: '#7d9a5c', hi: 1.55, sun: '#fff1d6', si: 2.1, sp: [12, 22, 16], win: 0, glow: .18, exp: 1.05 },
  dusk:  { sky: ['#5b5a8f', '#f0a979'], fog: '#e6a07c', hs: '#ffd2b0', hg: '#5d4a66', hi: 1.25, sun: '#ffa060', si: 1.7, sp: [-16, 9, 10], win: .75, glow: .7, exp: 1.12 },
  // 夜も紺どまりで明るく（暗い画面は見にくい＝シロタ）。窓と誘導灯の光で夜らしさを出す
  night: { sky: ['#34488a', '#8ea3d6'], fog: '#7f94c8', hs: '#c4d2f4', hg: '#4a5e6c', hi: 1.6, sun: '#d2dcff', si: 1.15, sp: [-10, 18, 6], win: 1, glow: .9, exp: 1.22 },
};
export function phaseOf(d = new Date()) { const h = d.getHours() + d.getMinutes() / 60; return h >= 6.5 && h < 16.5 ? 'day' : (h >= 16.5 && h < 18.8) || (h >= 5 && h < 6.5) ? 'dusk' : 'night'; }

export async function createDiorama(canvas, opt) {
  const { data, onSelect = () => {}, onSlow = () => {}, reduced = false, pinsEl = null } = opt;
  const { R, plots: ALLPLOTS, HALF } = layout(data.works);
  const shopPlot = ALLPLOTS.find(p => p[0] === 0 && p[1] === R - 1);
  const plotsOf = land => land === SHOP_LAND ? ALLPLOTS.filter(p => p !== shopPlot) : ALLPLOTS;
  treeTops.length = 0; // 作り直したときに、前の模型の木を季節替えの対象に残さない
  const plotPos = (land, k) => { const [sx, sz] = QUAD[land], [i, j] = plotsOf(land)[k]; return [sx * (FIRST + i * STEP), sz * (FIRST + j * STEP)]; };
  const dprCap = Math.min(window.devicePixelRatio || 1, 1.5);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(dprCap);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(22, 1, 10, 1000);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 1.4); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2); scene.add(sun); scene.add(sun.target);
  scene.fog = new THREE.Fog(0xd6e8f3, 200, 600);

  /* ---------- 島（台座つきの模型） ---------- */
  const strata = new THREE.MeshStandardMaterial({ map: strataTex(), roughness: .95 });
  const lawn = new THREE.MeshStandardMaterial({ map: lawnTex(), roughness: .95 });
  const under = new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 1 });
  const island = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 3, HALF * 2), [strata, strata, lawn, under, strata, strata]);
  island.position.y = -1.5; scene.add(island);
  const paveMat = new THREE.MeshStandardMaterial({ map: pavingTex(), roughness: .9 });
  const flat = (w, d, mat, x, z, y = .015) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m); return m; };
  flat(2.8, HALF * 2, paveMat, 0, 0);                       // 南北の誘導路
  flat(HALF * 2, 2.8, paveMat, 0, 0, .016);                 // 東西の誘導路
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(4.3, 40), paveMat); plaza.rotation.x = -Math.PI / 2; plaza.position.y = .02; scene.add(plaza);
  // 誘導路の中心線（黄色の破線）
  const dash = new THREE.MeshBasicMaterial({ color: 0xf2c230, toneMapped: false });
  for (let t = -HALF + 1; t < HALF - 1; t += 1.6) { if (Math.abs(t) < 4.6) continue; flat(.12, .7, dash, 0, t, .03); flat(.7, .12, dash, t, 0, .031); }

  /* 奥のガレージ：コンクリートの作業場と、東へのびる滑走路 */
  const apron = new THREE.MeshStandardMaterial({ color: 0xcfc8b8, roughness: .95, transparent: true, opacity: .8, depthWrite: false });
  flat(HALF - 2.2, HALF - 2.4, apron, -(HALF / 2 + .5), -(HALF / 2 + .6), .011);
  flat(HALF - 2.2, HALF - 2.4, apron, HALF / 2 + .5, -(HALF / 2 + .6), .011);
  const RWZ = -6.2, RW0 = 2.4, runMat = new THREE.MeshStandardMaterial({ color: 0x5d6472, roughness: .9 });
  flat(HALF - RW0, 2.5, runMat, (HALF + RW0) / 2, RWZ, .02);
  const white = new THREE.MeshBasicMaterial({ color: 0xf4f1e8, toneMapped: false });
  for (let x = RW0 + 1.4; x < HALF - 1; x += 1.7) flat(.9, .14, white, x, RWZ, .032);
  for (const dz of [-.9, -.55, -.2, .2, .55, .9]) flat(.7, .16, white, RW0 + .6, RWZ + dz, .032);
  /* お店の前の小道（手前の2面）。お客さんは草でなく この道を歩いて入口へ行く */
  const walk = new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: .95 });
  const walkLen = FIRST + (R - 1) * STEP + 1.1; // いちばん外の建物（幅3.6）の外側まで
  for (const sx of [-1, 1]) for (let j = 0; j < R; j++) flat(walkLen, 1.25, walk, sx * (1.4 + walkLen / 2), FIRST + j * STEP + 1.75, .013);

  /* 区画：地面の色むら＋地面に描いた区画名（遠くからでも読める） */
  const landsOnMap = data.lands.filter(l => l.id in QUAD).concat({ id: 'base', name: 'ガレージ', en: 'GARAGE', color: '#8a8f99', back: true });
  for (const land of landsOnMap) {
    const [sx, sz] = land.back ? [-1, -1] : QUAD[land.id];
    const tint = new THREE.MeshBasicMaterial({ color: new THREE.Color(land.color), transparent: true, opacity: .1, depthWrite: false });
    if (!land.back) flat(HALF - 1.8, HALF - 1.8, tint, sx * (HALF / 2 + .7), sz * (HALF / 2 + .7), .012);
    const c = cv(512, 128), x = c.getContext('2d');
    x.fillStyle = 'rgba(255,255,255,.92)'; x.textBaseline = 'middle';
    x.font = '900 86px "Zen Kaku Gothic New", sans-serif'; x.fillText(land.name, 8, 66);
    const w = x.measureText(land.name).width; x.fillStyle = land.color; x.font = '900 54px "Big Shoulders Display", sans-serif'; x.fillText(land.en, w + 28, 72);
    const lab = flat(7, 1.75, new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false, toneMapped: false }), sx * 9.6, sz * (HALF - 1.4), .04);
  }

  /* 誘導灯（点の集まり＝描画1回）。夜に強く光る */
  const lightPts = [];
  for (let t = -HALF + .8; t <= HALF - .8; t += 1.2) { if (Math.abs(t) < 4.8) continue; lightPts.push(-1.55, .08, t, 1.55, .08, t, t, .08, -1.55, t, .08, 1.55); }
  for (let a = 0; a < 36; a++) lightPts.push(Math.cos(a / 36 * Math.PI * 2) * 4.45, .08, Math.sin(a / 36 * Math.PI * 2) * 4.45);
  const ptsGeo = new THREE.BufferGeometry(); ptsGeo.setAttribute('position', new THREE.Float32BufferAttribute(lightPts, 3));
  const ptsMat = new THREE.PointsMaterial({ map: glowTex('120,190,255'), size: .9, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, sizeAttenuation: true });
  scene.add(new THREE.Points(ptsGeo, ptsMat));

  /* ---------- 建物 ---------- */
  const now = opt.now || new Date();
  const byLand = {}; const items = [];
  // 力を入れているもの（works.json の push が大きいもの）から 見やすい区画へ。同じなら新しいものが先
  const sorted = [...data.works].filter(w => w.land in QUAD && w.kind !== 'tower').sort((a, b) => ((b.push || 0) - (a.push || 0)) || b.date.localeCompare(a.date));
  for (const w of sorted) {
    const k = (byLand[w.land] = (byLand[w.land] ?? -1) + 1);
    const [x, z] = plotPos(w.land, k);
    const fresh = w.fresh ?? (now - new Date(w.date + 'T00:00:00+09:00')) / 864e5 < 7;
    // 主力は1.15倍。広場のとなりの区画に建つときだけ 大きくした分を外側へずらす（広場に当てない）
    const [pi, pj] = plotsOf(w.land)[k];
    const S = w.flagship ? 1.15 : 1, push = w.flagship && pi === 0 && pj === 0 ? 1.05 : 0, [qx, qz] = QUAD[w.land];
    const g = building(w, fresh); g.position.set(x + qx * push, 0, z + qz * push * .7); g.scale.setScalar(S); g.userData.s = S; g.userData.h *= S; scene.add(g);
    items.push({ w, g, base: g.position.clone() });
  }
  const careRings = items.map(it => it.g.userData.care).filter(Boolean);
  const balloons = items.map(it => it.g.userData.balloon).filter(Boolean); // HOT・NEW のアドバルーン
  // 管制塔（X）＝園の真ん中。おみやげ屋＝門の左どなり。事務所（相談）＝奥の右のガレージ
  const towerW = data.works.find(w => w.kind === 'tower');
  let towerG = null;
  if (towerW) { const t = radioTower(towerW); towerG = t; t.position.set(0, 0, 0); scene.add(t); items.push({ w: towerW, g: t, base: t.position.clone() }); }
  const SPOTS = { shop: [-(FIRST + shopPlot[0] * STEP), FIRST + shopPlot[1] * STEP], office: [5.4, -(HALF - 5.6)] };
  for (const w of data.works) if (SPOTS[w.spot]) {
    const g = building(w, false); g.position.set(SPOTS[w.spot][0], 0, SPOTS[w.spot][1]); g.userData.s = 1; scene.add(g);
    items.push({ w, g, base: g.position.clone() });
  }
  const gate = parkGate(data.park.name, 'SASANOHA LAND ─ 入口'); gate.position.set(0, 0, HALF - 1.5); scene.add(gate);
  const garage = gateHangar('GARAGE', 'ガレージ ─ 整備中'); garage.scale.setScalar(1.45); garage.position.set(HALF - 6.2, 0, -(HALF - 5.2)); scene.add(garage);
  const nextNo = data.nextNo || 'F-' + String(data.works.filter(w => !w.facility).length + 1).padStart(2, '0');
  const SITE = [-(HALF - 8), -(HALF - 7.4)], CRANE = [-4, -7.2]; // 作りかけの機体は奥の左。クレーンは真ん中寄り
  const site = construction(data.construction, nextNo, [CRANE[0] - SITE[0], CRANE[1] - SITE[1]]); site.g.position.set(SITE[0], 0, SITE[1]); scene.add(site.g);

  /* 空いている区画と島の縁に木 */
  for (const land of Object.keys(QUAD)) for (let k = (byLand[land] ?? -1) + 1; k < plotsOf(land).length; k++) {
    const [x, z] = plotPos(land, k);
    for (let i = 0; i < 4; i++) tree(x + rr(-1.5, 1.5), z + rr(-1.2, .6), rr(.8, 1.25), scene);
  }
  // 園とガレージの境目の並木・建物のあいだ・ガレージのすみ
  for (const sx of [-1, 1]) for (let x = 5.2; x < HALF - 1.2; x += rr(1.5, 2.1)) tree(sx * x, -2.5 + rr(-.25, .25), rr(.85, 1.2), scene);
  const inFoot = (x, z) => items.some(({ g }) => { const f = g.userData.foot, k = g.userData.s || 1; return f && Math.abs(x - g.position.x) < f[0] * k / 2 + .6 && Math.abs(z - g.position.z) < f[1] * k / 2 + .6; }); // 建物（大きくした主力も）にめりこむ木は植えない
  for (const sx of [-1, 1]) for (let i = 0; i < R - 1; i++) for (let j = 0; j < R; j++) { const x = sx * (FIRST + i * STEP + STEP / 2), z = FIRST + j * STEP - .7 + rr(-.3, .3); if (!inFoot(x, z)) tree(x, z, rr(.7, 1), scene); }
  for (const [x, z] of [[-(HALF - 2), -(HALF - 2.2)], [-(HALF - 3.6), -(HALF - 1.8)], [-(HALF - 1.8), -(HALF - 4.4)], [HALF - 2, -(HALF - 1.8)], [-5, -(HALF - 2)], [-3.2, -(HALF - 2.6)], [3, -(HALF - 2)]]) tree(x, z, rr(.9, 1.3), scene);
  for (let t = -HALF + 1; t < HALF; t += rr(1.6, 2.6)) {
    if (Math.abs(t) > 2.5) { tree(t, -HALF + .8, rr(.7, 1.1), scene); tree(-HALF + .8, t, rr(.7, 1.1), scene); tree(HALF - .8, t, rr(.7, 1.1), scene); }
  }

  /* 季節と節目（日付から app.js が決めて渡す。定期作業なしで、毎日すこしずつ変わる） */
  const season = opt.season || { kind: 'green', p: 0 };
  applySeason(season.kind, season.p);
  let snow = null;

  /* ---------- 3Dの素材（木・クレーン・管制塔・作りかけの機体）。動き出してから読み、読めた物から積み木の形と入れ替える ---------- */
  let gone = false; const extra = []; // extra＝あとから足した形と絵（片付けるときに捨てる）
  const models = navigator.connection?.saveData ? Promise.resolve(null) : import('./dio-models.js').then(async K => {
    const keep = M => { extra.push(M.geo, M.mat, M.mat.map); return M; }, swap = (name, fn) => K.load(name).then(M => { if (gone) { M.geo.dispose(); M.mat.map?.dispose(); M.mat.dispose(); return; } fn(keep(M)); }).catch(e => console.warn('素材を読めなかったので 元の形のまま:', name, e));
    await Promise.all([
      swap('tree', M => { // 木：季節の色ごとにまとめて1回で描く
        const by = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s3 = new THREE.Vector3();
        for (const top of treeTops) { const k = treeTint(top) || ''; (by.get(k) || by.set(k, []).get(k)).push(top.parent); }
        for (const [k, arr] of by) {
          let mat = M.mat; if (k) { mat = K.tintLeaves(M.mat, k); extra.push(mat, mat.map); }
          const im = new THREE.InstancedMesh(M.geo, mat, arr.length);
          arr.forEach((g, i) => { const s = g.scale.x * 1.9, sy = s * (.9 + (i % 5) * .06); m4.compose(p.set(g.position.x, -M.box.min.y * sy, g.position.z), q.setFromAxisAngle(up, i * 2.4), s3.set(s, sy, s)).multiply(M.matrix); im.setMatrixAt(i, m4); g.visible = false; });
          im.instanceMatrix.needsUpdate = true; scene.add(im);
        }
      }),
      swap('crane', M => { // クレーン：柱を軸に ゆっくり回る。てっぺんの赤い灯りは残す
        const H = 10.5, sc = H / (M.box.max.y - M.box.min.y), [cx, cz] = K.footCenter(M), o = K.stand(M, sc, cx, cz);
        for (const c of site.crane.children) if (c !== site.jib) c.visible = false;
        for (const c of site.jib.children) if (c !== site.beam && c !== site.beacon) c.visible = false;
        o.position.y = -site.jib.position.y; site.jib.add(o);
        const ty = H - site.jib.position.y + .15; site.beacon.position.set(0, ty, 0); site.beam.position.set(0, ty + .05, 0);
      }),
      swap('plane-wip', M => { // 作りかけの機体：布をかぶった形と足場をしまって 台に載った機体を置く
        for (const c of site.wip) c.visible = false;
        const o = K.stand(M, 5.2 / (M.box.max.x - M.box.min.x)); site.g.add(o);
      }),
      towerG && swap('tower', M => {
        const H = 7, o = K.stand(M, H / (M.box.max.y - M.box.min.y)); for (const c of towerG.userData.proc) c.visible = false;
        for (const c of towerG.userData.lamp) c.position.y = H + .1;
        towerG.add(o); towerG.userData.h = H + .2;
      }),
    ]);
    return true;
  }).catch(e => { console.warn('3Dの素材の読みこみをやめた:', e); return null; });
  if (season.kind === 'winter') {
    const pos = []; for (let i = 0; i < 320; i++) pos.push(rr(-HALF, HALF), rr(0, 14), rr(-HALF, HALF));
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    snow = new THREE.Points(sg, new THREE.PointsMaterial({ map: glowTex('255,255,255'), size: .35, transparent: true, depthWrite: false, toneMapped: false }));
    scene.add(snow);
  }
  if (opt.celebrate) { const c = celebration(opt.celebrate, data.lands.map(l => l.color).concat('#ffc531')); c.position.set(0, 0, HALF - 5.6); scene.add(c); }

  /* ドット絵のキャスト（その場の2コマだけ。画面を横切らない） */
  const PX = (opt.base || '') + 'assets/px/';
  const cast = [];
  const put = (a, b, x, z, unit) => { const s = pixelSprite(PX + a, b && PX + b, unit); s.position.set(x, 0, z); scene.add(s); cast.push(s); return s; };
  // 作業員さんは奥のガレージで働く（園の中には出てこない）
  put('marshaller_green_A.png', 'marshaller_green_B.png', RW0 + .2, RWZ + 2.1);        // 滑走路の出発係
  put('marshaller_blue_A.png', 'marshaller_blue_B.png', HALF - 9.4, -(HALF - 8.6));     // 格納庫の前
  put('marshaller_red_A.png', 'marshaller_red_B.png', CRANE[0] + 1.3, CRANE[1] + 1.1);   // クレーンの合図係
  put('welder_a.png', 'welder_b.png', SITE[0] - 1.6, SITE[1] + 2.5);
  put('mech_a.png', 'mech_b.png', SITE[0] + 1.9, SITE[1] + 2.7);
  put('painter_a.png', 'painter_b.png', SITE[0] + .2, SITE[1] + 3.0);
  put('forklift_a.png', 'forklift_b.png', SITE[0] + 5.2, SITE[1] + 4.6, .034);
  put('crate_a.png', null, SITE[0] + 4.4, SITE[1] - 1.2, .034); put('barrel.png', null, SITE[0] + 4.9, SITE[1] - .4, .034); put('crate_b.png', null, SITE[0] - 4.4, SITE[1] + 3.2, .034);
  put('plane_short.png', null, HALF - 6.2, -(HALF - 9.6), .05);  // 格納庫の前で出番待ち
  const flyer = put('plane_long.png', null, RW0 + 2, RWZ, .05); // 滑走路から飛び立つ機体
  let flyT = Math.random() * 6; flyer.userData.tA.userData.ready.then(t => { flyer.userData.ok = !!t; });

  /* ---------- お客さん（来園者）：十字の道の端から入り、道を歩いて建物の入口へ入り、しばらくして出てくる ----------
     当たり判定には入れない（タップは建物だけが受ける）。経路は障害物の箱と当てて、通れる道だけを使う */
  const boxes = [[-1.7, -1.7, 1.7, 1.7], [-3.1, HALF - 2.1, -1.9, HALF - .9], [1.9, HALF - 2.1, 3.1, HALF - .9]]; // 管制塔・門の柱2本
  for (const { g, w } of items) if (g.userData.foot) {
    const [fw, fd] = g.userData.foot, s = g.userData.s || 1, p = g.position;
    boxes.push([p.x - fw * s / 2 - .3, p.z - fd * s / 2 - .3, p.x + fw * s / 2 + .3, p.z + fd * s / 2 + .1]);
    if (w.flagship) { const x = p.x + (-fw / 2 - .35) * s, z = p.z + (fd / 2 + .2) * s; boxes.push([x - .45, z - .45, x + .45, z + .45]); } // 主力の旗竿
  }
  for (const land of Object.keys(QUAD)) for (let k = (byLand[land] ?? -1) + 1; k < plotsOf(land).length; k++) { const [x, z] = plotPos(land, k); boxes.push([x - 2.2, z - 2, x + 2.2, z + 1]); } // 空き区画の木
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .25); for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; if (boxes.some(q => x > q[0] && x < q[2] && z > q[1] && z < q[3])) return false; } return true; };
  // お客さんは入口の門から入る（奥のガレージ側からは来ない）
  const ARMS = [{ s: [0, HALF - .6], ax: 'z' }];
  for (const A of ARMS) A.routes = [];
  for (const it of items) {
    const u = it.g.userData; if (!u.foot) continue;
    const p = it.g.position, front = p.z + u.foot[1] * (u.s || 1) / 2;
    for (const A of ARMS) for (const off of it.w.flagship ? [.4, .9] : [.4]) { // 主力の旗竿が道の側にあるときは、少し手前に立ってよける
      const door = [p.x, front + off], lane = A.ax === 'z' ? [Math.sign(door[0]) * .75, 0] : [0, Math.sign(door[1]) * .75];
      const st = [A.s[0] + lane[0], A.s[1] + lane[1]], turn = A.ax === 'z' ? [lane[0], door[1]] : [door[0], lane[1]];
      if (A.ax === 'z' ? Math.abs(turn[1]) > Math.abs(A.s[1]) : Math.abs(turn[0]) > Math.abs(A.s[0])) continue; // 道の端より外へは行かない
      if (A.ax === 'z' ? Math.sign(turn[1]) !== Math.sign(A.s[1]) : Math.sign(turn[0]) !== Math.sign(A.s[0])) continue; // 中央の工事現場は横切らない
      if (clear(st, turn) && clear(turn, door)) { A.routes.push({ it, st, turn, door, lane }); break; }
    }
  }
  const arms = ARMS.filter(A => A.routes.length);
  const SHIRT = ['#ff6b8a', '#4fa3ff', '#ffd04a', '#5fcf8a', '#b98cff', '#ff9a4a', '#f4f1ea', '#3fc7c7'], HAIR = ['#3a2a22', '#6b4a2e', '#1f1f2a', '#c98b4a', '#8a5a3a'], PANTS = ['#2f3a5a', '#4a4a55', '#6b5a8a', '#3d5a4a'];
  const pickOf = a => a[(Math.random() * a.length) | 0];
  const guests = [];
  const NG = arms.length ? ((canvas.clientWidth || innerWidth) / (canvas.clientHeight || innerHeight) < .8 ? 8 : 10) : 0; // 狭い画面は島が小さく見えるので少なめ
  for (let i = 0; i < NG; i++) {
    const pal = { hair: pickOf(HAIR), skin: pickOf(['#f6d3b3', '#e9bb93', '#c98f68']), shirt: SHIRT[i % SHIRT.length], pants: pickOf(PANTS), hat: i % 4 === 1 ? pickOf(['#ffffff', '#ffd04a', '#ff6b8a']) : null, balloon: i % 5 === 2 ? pickOf(['#ff4f5e', '#4fa3ff', '#ffd04a']) : null };
    const tx = [[guestTex(pal, 0, false), guestTex(pal, 1, false)], [guestTex(pal, 0, true), guestTex(pal, 1, true)]];
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx[0][0], transparent: true, alphaTest: .05, toneMapped: false, depthWrite: false }));
    s.center.set(.5, 0); s.scale.set(20 * .042, 36 * .042, 1); s.visible = false; scene.add(s);
    guests.push({ s, tx, path: [], k: 0, mode: 'off', t: Math.random() * 6, v: rr(.75, 1.05), j: (Math.random() - .5) * .4, f: 0, ft: 0, back: false });
  }
  const jit = (q, G, A) => A.ax === 'z' ? [q[0] + G.j, q[1]] : [q[0], q[1] + G.j];
  const visRoutes = A => A.routes.filter(r => r.it.g.visible);
  function plan(G, home = false) { // 次の行き先：入ったあとは同じ道の別の建物へ寄るか、道の端へ戻って帰る（home＝来た道を帰る）
    const A = G.arm, rs = visRoutes(A), next = G.r && !home ? rs.filter(x => x !== G.r && clear(G.r.turn, x.turn)) : [];
    if (next.length && Math.random() < .55) {
      const r = pickOf(next); G.path = [G.r.door, jit(G.r.turn, G, A), jit(r.turn, G, A), r.door]; G.r = r; G.mode = 'walk';
    } else if (G.r) { G.path = [G.r.door, jit(G.r.turn, G, A), jit(G.r.st, G, A), A.s]; G.r = null; G.mode = 'walk'; }
    else if (rs.length) { const r = pickOf(rs); G.path = [A.s, jit(r.st, G, A), jit(r.turn, G, A), r.door]; G.r = r; G.mode = 'walk'; }
    else { G.mode = 'off'; G.t = 2; G.s.visible = false; }
    G.k = 0;
  }
  function spawn(G) { G.arm = pickOf(arms); G.r = null; plan(G); if (G.mode === 'walk') { G.s.position.set(G.arm.s[0], 0, G.arm.s[1]); G.s.visible = true; G.fade = 0; } }
  const showTex = G => { G.s.material.map = G.tx[G.back ? 1 : 0][G.f]; };
  function stepGuest(G, dt, anim) {
    const s = G.s, m = s.material;
    if (G.mode === 'off') { if ((G.t -= dt) <= 0) spawn(G); return; }
    if (G.mode === 'inside') { if ((G.t -= dt) <= 0) { if (!G.r.it.g.visible) { G.r = null; G.mode = 'off'; G.t = rr(1, 4); return; } G.mode = 'out'; G.fade = 0; s.visible = true; G.back = false; showTex(G); } return; }
    if (G.mode === 'in' || G.mode === 'out') { // 入口の扉を抜ける（少し奥へ進みながら消える／出てくる）
      G.fade = Math.min(1, G.fade + dt * 2.2); const d = G.r.door, z = d[1] - .55 * (G.mode === 'in' ? G.fade : 1 - G.fade);
      s.position.set(d[0], 0, z); m.opacity = G.mode === 'in' ? 1 - G.fade : G.fade;
      if (G.fade >= 1) { if (G.mode === 'in') { G.mode = 'inside'; G.t = rr(3, 7); s.visible = false; } else { m.opacity = 1; plan(G); } }
      return;
    }
    // 歩く
    const p = s.position, q = G.path[G.k + 1];
    if (G.fade < 1) { G.fade = Math.min(1, G.fade + dt * 2.5); m.opacity = G.fade; }
    if (!q) return;
    const dx = q[0] - p.x, dz = q[1] - p.z, L = Math.hypot(dx, dz), st = G.v * dt;
    if (L <= st) {
      p.x = q[0]; p.z = q[1]; G.k++;
      if (G.k >= G.path.length - 1) {
        if (G.r && G.path[G.path.length - 1] === G.r.door) { if (G.r.it.g.visible) { G.mode = 'in'; G.fade = 0; G.back = true; showTex(G); } else plan(G, true); }
        else { G.mode = 'off'; G.t = rr(1, 4); s.visible = false; }
      }
    } else { p.x += dx / L * st; p.z += dz / L * st; }
    if (Math.abs(dz) > .02 || Math.abs(dx) > .02) G.back = dz < -Math.abs(dx) * .5;
    if (anim) { G.ft += dt; if (G.ft > .22) { G.ft = 0; G.f ^= 1; } p.y = G.f ? .03 : 0; }
    showTex(G);
  }
  // 最初から園に人がいるように、少しずつ時間を進めておく（動きを減らす設定では、入口の前に立っているだけ）
  const allR = arms.flatMap(visRoutes);
  if (reduced) guests.forEach((G, i) => { const r = allR[i % allR.length]; if (!r) return; G.r = r; G.mode = 'still'; G.s.position.set(r.door[0] + G.j, 0, r.door[1] + .3); G.s.visible = true; });
  else for (const G of guests) { const n = (Math.random() * 300) | 0; for (let i = 0; i < n; i++) stepGuest(G, .1, false); }
  let guestN = guests.length; // 重い端末では減らす（見張りが画質を下げたら半分、ガイドへ切り替えたら0）

  /* ---------- カメラ ---------- */
  // 縦長の画面（スマホ）は少し真上寄りから見て、島を縦にも大きく見せる
  let tall = (canvas.clientWidth || innerWidth) / (canvas.clientHeight || innerHeight) < .8;
  const home = { tx: 0, ty: 0, tz: tall ? 1.5 : .5, az: 0, el: tall ? 52 : 40, zoom: 1, sx: 0 };
  const cur = { ...home }, goal = { ...home };
  let fitDist = 200, W = 1, H = 1;
  function resize() {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight;
    renderer.setSize(W, H, false); camera.aspect = W / H;
    camera.fov = W / H < .8 ? 26 : 22; camera.updateProjectionMatrix();
    const hf = 2 * Math.atan(Math.tan(camera.fov * D2R / 2) * camera.aspect);
    const needW = (HALF + 1.5) / Math.tan(hf / 2);                 // 横が収まる距離
    const needH = (HALF * 1.25) / Math.tan(camera.fov * D2R / 2);  // 縦（奥行き＋高さ）が収まる距離
    fitDist = Math.max(needW, needH) * (W / H < .8 ? .92 : 1);
    camera.near = fitDist * .2; camera.far = fitDist * 3; camera.updateProjectionMatrix();
    scene.fog.near = fitDist * 1.05; scene.fog.far = fitDist * 1.9;
    // 回転・窓の大きさ変更：縦長かどうかが変わったら見下ろし方を付け替え、入口のずらしも合わせる
    const nt = W / H < .8;
    if (nt !== tall) { tall = nt; home.el = tall ? 52 : 40; home.tz = tall ? 1.5 : .5; if (!selId && goal.zoom === 1) Object.assign(goal, { el: home.el, tz: home.tz }); }
    heroShift();
  }
  function placeCamera() {
    const d = fitDist * cur.zoom, el = cur.el * D2R, az = cur.az * D2R;
    camera.position.set(cur.tx + d * Math.cos(el) * Math.sin(az), cur.ty + d * Math.sin(el), cur.tz + d * Math.cos(el) * Math.cos(az));
    camera.lookAt(cur.tx, cur.ty, cur.tz);
    // 横長の入口では案内カードが左下に乗るので、模型を右へずらして見せる
    if (Math.abs(cur.sx) > .002) camera.setViewOffset(W, H, -cur.sx * W, 0, W, H); else if (camera.view?.enabled) camera.clearViewOffset();
  }

  /* ---------- 時間帯 ---------- */
  let phase = '';
  function setPhase(p) {
    phase = p; const P = PALETTES[p];
    canvas.parentElement?.style.setProperty('--sky-top', P.sky[0]); canvas.parentElement?.style.setProperty('--sky-bot', P.sky[1]);
    scene.fog.color.set(P.fog); hemi.color.set(P.hs); hemi.groundColor.set(P.hg); hemi.intensity = P.hi;
    sun.color.set(P.sun); sun.intensity = P.si; sun.position.set(...P.sp);
    renderer.toneMappingExposure = P.exp;
    for (const m of mats.windows) m.emissiveIntensity = P.win * (m.userData.k ?? 1);
    for (const m of mats.glows) m.opacity = P.glow;
    ptsMat.opacity = .35 + P.glow * .65; ptsMat.size = .6 + P.glow * .5;
    site.beam.material.opacity = Math.max(.45, P.glow);
  }
  setPhase(opt.phase || phaseOf(now));

  /* ---------- 操作（タップ＝選ぶ／ドラッグ＝少し回す／2本指・ホイール＝寄る引く） ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hits = () => items.filter(it => it.g.visible).map(it => it.g.userData.hit);
  const ptrs = new Map(); let downAt = null, dragged = false, pinch0 = 0, zoom0 = 1;
  const clampZ = z => Math.min(1.15, Math.max(.28, z));
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 1) { downAt = { x: e.clientX, y: e.clientY, t: performance.now(), az: goal.az, el: goal.el }; dragged = false; }
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom0 = goal.zoom; dragged = true; }
  });
  canvas.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch0 > 0) goal.zoom = clampZ(zoom0 * pinch0 / d); return; }
    if (!downAt) return;
    const dx = e.clientX - downAt.x, dy = e.clientY - downAt.y;
    if (!dragged && Math.hypot(dx, dy) > 9) dragged = true;
    if (dragged) { goal.az = Math.max(-35, Math.min(35, downAt.az - dx * .18)); goal.el = Math.max(24, Math.min(62, downAt.el + dy * .12)); }
  });
  const up = e => {
    ptrs.delete(e.pointerId);
    if (ptrs.size === 0 && downAt && !dragged && performance.now() - downAt.t < 600) {
      const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera); const h = ray.intersectObjects(hits(), false)[0];
      onSelect(h ? h.object.userData.id : null, 'tap');
    }
    if (ptrs.size === 0) downAt = null;
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); goal.zoom = clampZ(goal.zoom * (e.deltaY > 0 ? 1.1 : .9)); }, { passive: false });

  /* 入口では模型をゆっくり左右に揺らす（動きを減らす設定では止めたまま） */
  let idle = false, heroOn = false;
  function heroShift() { goal.sx = heroOn && W / H > 1.2 ? .2 : 0; if (reduced) cur.sx = goal.sx; }
  function setIdle(on) { idle = on && !reduced; heroOn = on; if (!on) goal.az = 0; heroShift(); }
  /* 区画を選んだら、その区画の真ん中へ寄る */
  function focusLand(land) {
    if (land === 'base') { Object.assign(goal, { tx: 0, ty: 0, tz: -HALF * .42, zoom: .62, el: 40 }); if (reduced) Object.assign(cur, goal); return; }
    if (!land || !QUAD[land]) { Object.assign(goal, { tx: home.tx, ty: home.ty, tz: home.tz, zoom: 1, el: home.el }); return; }
    const [sx, sz] = QUAD[land];
    Object.assign(goal, { tx: sx * HALF * .48, ty: 0, tz: sz * HALF * .48 + 1, zoom: .55, el: 42 });
    if (reduced) Object.assign(cur, goal);
  }
  function select(id) {
    selId = id; for (const P of pins) { P.b.classList.toggle('on', P.b.dataset.id === id); P.w = 0; } // 選ぶと名前が出て幅が変わるので測り直す
    const it = items.find(i => i.w.id === id);
    if (!it) { Object.assign(goal, { tx: home.tx, ty: home.ty, tz: home.tz, zoom: 1, el: home.el }); return; }
    const p = it.g.position;
    Object.assign(goal, { tx: p.x, ty: it.g.userData.h * .35, tz: p.z + .6, zoom: .3, el: 30 });
    if (reduced) Object.assign(cur, goal);
  }

  /* ---------- 歴史：その日までに建っていた建物だけを見せる ---------- */
  const pops = new Map();
  function setDate(t) {
    for (const it of items) {
      const was = it.g.visible, on = new Date(it.w.date + 'T00:00:00+09:00') <= t;
      it.g.visible = on;
      if (on && !was && !reduced) { const S = it.g.userData.s || 1; it.g.scale.set(S, .01, S); pops.set(it.g, 0); }
    }
  }

  /* ---------- 名札（DOMのピン。aria-hidden。読み上げはガイドが受ける） ---------- */
  const pins = [];
  if (pinsEl) for (const it of items) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pin'; b.tabIndex = -1; b.setAttribute('aria-hidden', 'true');
    b.dataset.id = it.w.id; if (it.w.flagship) b.classList.add('star'); if (it.w.care) b.classList.add('care'); b.style.setProperty('--c', it.w.color);
    const mark = it.w.hot ? 'HOT' : it.w.isNew ? 'NEW' : ''; if (mark) b.classList.add(mark === 'HOT' ? 'hot' : 'new');
    b.innerHTML = `${mark ? `<em>${mark}</em>` : ''}<i>${it.w.icon || '●'}</i><span>${it.w.short || it.w.name}</span>`;
    b.addEventListener('click', () => onSelect(it.w.id, 'pin'));
    pinsEl.appendChild(b); pins.push({ b, it });
  }
  const v = new THREE.Vector3();
  let selId = null;
  function placePins() {
    const near = cur.zoom < .62, lite = !!pinsEl?.classList.contains('lite'); if (near !== placePins.near || lite !== placePins.lite) { placePins.near = near; placePins.lite = lite; for (const P of pins) P.w = 0; } // 寄ると文字が大きくなるので 名札の幅を測り直す
    pinsEl?.classList.toggle('near', near);
    // 名前はいつも出す。手前の建物から順に置き、名札どうしが重なったら奥のほうを上へよける
    const live = [];
    for (const P of pins) {
      const { b, it } = P;
      if (!it.g.visible) { b.style.display = 'none'; continue; }
      v.set(it.g.position.x, it.g.userData.h + .5, it.g.position.z).project(camera);
      if (v.z > 1) { b.style.display = 'none'; continue; }
      b.style.display = ''; P.x = (v.x * .5 + .5) * W; P.y = (-v.y * .5 + .5) * H;
      if (!P.w) { P.w = b.offsetWidth; P.h = b.offsetHeight; }
      const hw = P.w / 2 + 4; if (W > hw * 2) P.x = Math.min(W - hw, Math.max(hw, P.x)); // 名札が画面の左右にはみ出さないように
      live.push(P);
    }
    live.sort((a, c) => c.y - a.y);
    const placed = [];
    for (const P of live) {
      let y = P.y;
      for (let n = 0; n < 5; n++) {
        const hit = placed.find(q => Math.abs(q.x - P.x) < (q.w + P.w) / 2 + 2 && y > q.y - q.h - 2 && y - P.h < q.y + 2);
        if (!hit) break;
        y = hit.y - hit.h - 3;
      }
      placed.push({ x: P.x, y, w: P.w, h: P.h });
      P.b.style.transform = `translate(${P.x}px,${y}px) translate(-50%,-100%)`;
    }
  }

  /* ---------- 描画ループ（持ち主＝この関数。dispose で止める） ---------- */
  let raf = 0, last = performance.now(), running = true, frames = 0, acc = 0, stage = 0, t0 = last, castT = 0;
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  function frame(nowT) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (nowT - last) / 1000); last = nowT;
    if (!running) return;
    if (idle) goal.az = Math.sin(nowT / 9000) * 14;
    for (const k of ['tx', 'ty', 'tz', 'az', 'el', 'zoom', 'sx']) cur[k] = damp(cur[k], goal[k], idle ? 1.2 : 4.2, dt);
    placeCamera();
    if (!reduced) {
      site.jib.rotation.y += dt * .12;
      // 滑走路：走りだして 東の端で浮き 空へ消える。少し休んでまた次の便
      flyT += dt; const ft = flyT % 15, fm = flyer.material;
      if (ft < 9 && flyer.userData.ok) { const u = ft / 9, x = RW0 + 2 + (HALF + 9 - RW0) * u * u, up = Math.max(0, x - (HALF - 5)); flyer.position.set(x, up * up * .05, RWZ); fm.opacity = Math.min(1, ft * 2, Math.max(0, 1 - (x - HALF - 3) / 5)); flyer.visible = true; }
      else flyer.visible = false;
      site.beam.material.rotation += dt * 3;
      site.beaconMat.emissiveIntensity = 1.2 + Math.sin(nowT / 160) * .6;
      for (let n = 0; n < balloons.length; n++) { const b = balloons[n]; b.position.y = b.userData.y + Math.sin(nowT / 700 + n * 1.7) * .14; b.rotation.y = Math.sin(nowT / 1300 + n) * .25; }
      if (careRings.length) { const beat = 1 + Math.sin(nowT / 420) * .06; for (const c of careRings) c.scale.setScalar(beat); }
    }
    if (snow && !reduced) { const a = snow.geometry.attributes.position; for (let i = 1; i < a.array.length; i += 3) { a.array[i] -= dt * 1.1; if (a.array[i] < 0) a.array[i] = 14; } a.needsUpdate = true; }
    if (!reduced) for (let i = 0; i < guests.length; i++) { const G = guests[i]; if (i < guestN) stepGuest(G, dt, true); else G.s.visible = false; }
    else for (const G of guests) if (G.r) G.s.visible = G.r.it.g.visible;
    castT += dt; if (castT > .45) { castT = 0; for (const s of cast) { const u = s.userData; if (u.tB) { u.f ^= 1; s.material.map = u.f ? u.tB : u.tA; } } }
    for (const [g, p] of pops) { const q = Math.min(1, p + dt * 2.2); pops.set(g, q); g.scale.y = (.01 + (1 - Math.pow(1 - q, 3)) * .99) * (g.userData.s || 1); if (q >= 1) pops.delete(g); }
    renderer.render(scene, camera);
    placePins();
    // 性能の見張り：最初の2秒の平均が33msを超えたら倍率を下げ、それでも重ければガイドへ
    if (stage < 2) {
      frames++; acc += dt;
      if (nowT - t0 > 2000) {
        const avg = acc / frames * 1000;
        if (avg > 33 && stage === 0) { renderer.setPixelRatio(1); stage = 1; guestN = Math.ceil(guests.length / 2); } else if (avg > 40 && stage === 1) { stage = 2; slowFired = true; guestN = 0; onSlow(avg); } else stage = 2;
        frames = 0; acc = 0; t0 = nowT; lastAvg = avg;
      }
    }
  }
  let lastAvg = 0, paused = false, slowFired = false;
  const ro = new ResizeObserver(() => { resize(); });
  ro.observe(canvas);
  resize(); placeCamera();
  renderer.render(scene, camera);
  raf = requestAnimationFrame(frame);
  const vis = () => { running = !paused && !document.hidden; last = t0 = performance.now(); frames = 0; acc = 0; };
  document.addEventListener('visibilitychange', vis);

  return {
    select, setDate, setPhase, resize, setIdle, focusLand, get slow() { return slowFired; },
    pause() { paused = true; running = false; },
    resume() { paused = false; running = !document.hidden; last = t0 = performance.now(); frames = 0; acc = 0; },
    // 園に入るたびに見張り直す（入口で一度測っただけで終わらせない）
    models, // 3Dの素材を入れ替え終わったら決まる約束（点検用）
    watch() { if (stage === 2 && !slowFired) stage = renderer.getPixelRatio() < dprCap ? 1 : 0; frames = 0; acc = 0; t0 = performance.now(); },
    stats: () => ({ avgMs: lastAvg, dpr: renderer.getPixelRatio(), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, guests: guests.filter(G => G.s.visible).length, guestsMax: guestN, inside: guests.filter(G => G.mode === 'inside').length, routes: ARMS.map(A => A.routes.map(r => r.it.w.id)) }),
    sync() { Object.assign(cur, goal); placeCamera(); renderer.render(scene, camera); placePins(); },
    dispose() { for (const G of guests) { G.tx.flat().forEach(t => t.dispose()); G.s.material.dispose(); } gone = true; extra.forEach(x => x?.dispose?.()); cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', vis); renderer.dispose(); },
  };
}
