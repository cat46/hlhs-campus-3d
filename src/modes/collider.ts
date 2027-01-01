import * as THREE from 'three';
import { CENTER, MeshBVH } from 'three-mesh-bvh';

/** 樹葉、校門柵欄機的橫桿等可以穿過的材質 */
const SOFT = /^(leaf|leafA|leafB|line|blue|yellow|arm|armRed)$/;
export const RADIUS = 0.3;
/** 一步最多能跨上的高度，以及不會往下踏的落差 */
export const CLIMB = 0.45, DROP = 0.8;

/** 直接用畫面上的牆、欄杆、階梯做碰撞；走近時才建立索引，不拖慢開場 */
export class Collider {
  private sources: { root: THREE.Object3D; box: THREE.Box3; bvh?: MeshBVH }[];
  private segment = new THREE.Line3();
  private bounds = new THREE.Box3();
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));

  constructor(roots: THREE.Object3D[]) {
    this.sources = roots.map((root) => { root.updateWorldMatrix(true, true); return { root, box: new THREE.Box3().setFromObject(root) }; });
  }

  /** 建立附近物件的索引；once 為真時一次只建一個，避免卡頓 */
  prepare(x: number, z: number, reach: number, once = false) {
    for (const s of this.sources) {
      if (s.bvh || x < s.box.min.x - reach || x > s.box.max.x + reach || z < s.box.min.z - reach || z > s.box.max.z + reach) continue;
      s.bvh = index(s.root);
      if (once) return;
    }
  }

  private near(x: number, z: number) { return this.sources.filter((s) => s.bvh && x > s.box.min.x - 1 && x < s.box.max.x + 1 && z > s.box.min.z - 1 && z < s.box.max.z + 1); }

  /** 從 from 往下找地面，找不到時為 null */
  private drop(x: number, z: number, from: number, deep: number) {
    let best: number | null = null;
    this.ray.origin.set(x, from, z);
    for (const s of this.near(x, z)) {
      const hit = s.bvh!.raycastFirst(this.ray, THREE.DoubleSide, 0, deep);
      if (hit && (best === null || hit.point.y > best)) best = hit.point.y;
    }
    return best;
  }

  ground(x: number, z: number, from: number, deep: number): number | null {
    const mid = this.drop(x, z, from, deep);
    if (mid !== null && mid > from - CLIMB - 0.4) return mid;
    // 棧板縫或接縫：看看腳邊有沒有踏得到的地方
    const side = [[0.14, 0], [-0.14, 0], [0, 0.14], [0, -0.14]].map(([dx, dz]) => this.drop(x + dx!, z + dz!, from, deep)).filter((v) => v !== null);
    return side.length || mid !== null ? Math.max(mid ?? -Infinity, ...side) : null;
  }

  /** 從 a 看向 b，視線多遠會被擋住 */
  sight(a: THREE.Vector3, b: THREE.Vector3) {
    const ray = new THREE.Ray(a.clone(), b.clone().sub(a).normalize()), most = a.distanceTo(b);
    return Math.min(most, ...this.sources.map((s) => s.bvh?.raycastFirst(ray, THREE.DoubleSide, 0, most)?.distance ?? Infinity));
  }

  /** 線段 a 到 b 第一個碰到的點 */
  hit(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3 | null {
    const long = a.distanceTo(b), ray = new THREE.Ray(a.clone(), b.clone().sub(a).normalize());
    let best: THREE.Vector3 | null = null, d = long;
    for (const s of this.sources) { const h = s.bvh?.raycastFirst(ray, THREE.DoubleSide, 0, long); if (h && h.distance <= d) { d = h.distance; best = h.point.clone(); } }
    return best;
  }

  /** 把站在 p（腳底）的人推出牆外，只在水平方向移動；回傳推了多遠 */
  push(p: THREE.Vector3) {
    let total = 0;
    const seg = this.segment, a = this.a, b = this.b;
    for (let pass = 0; pass < 4; pass++) {
      let moved = 0;
      seg.start.set(p.x, p.y + CLIMB + 0.05 + RADIUS, p.z);
      seg.end.set(p.x, p.y + 1.5, p.z);
      for (const s of this.near(p.x, p.z)) s.bvh!.shapecast({
        intersectsBounds: (box) => { this.bounds.setFromPoints([seg.start, seg.end]).expandByScalar(RADIUS); return box.intersectsBox(this.bounds); },
        intersectsTriangle: (t) => {
          const d = t.closestPointToSegment(seg, a, b);
          if (d >= RADIUS) return false;
          b.sub(a).setY(0);
          const flat = b.length();
          // 正中央壓在面上時沒有方向可推，改用面的法線
          if (flat < 1e-5) t.getNormal(b).setY(0);
          if (b.lengthSq() < 1e-8) return false;
          b.setLength(RADIUS - d + 1e-4);
          seg.start.add(b); seg.end.add(b); p.add(b);
          moved += b.length();
          return false;
        },
      });
      total += moved;
      if (moved < 1e-3) break;
    }
    return total;
  }
}

/** 把一整組物件的三角形攤平成場景座標，建立空間索引 */
function index(root: THREE.Object3D) {
  const meshes: { m: THREE.Mesh; n: number }[] = [];
  let size = 0;
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || SOFT.test(o.userData.mat ?? '')) return;
    const g = o.geometry as THREE.BufferGeometry, n = (g.index?.count ?? g.getAttribute('position').count) * (o instanceof THREE.InstancedMesh ? o.count : 1);
    meshes.push({ m: o, n });
    size += n;
  });
  const out = new Float32Array(size * 3), v = new THREE.Vector3(), at = new THREE.Matrix4();
  let i = 0;
  for (const { m } of meshes) {
    const g = m.geometry as THREE.BufferGeometry, p = g.getAttribute('position'), ix = g.index, n = ix?.count ?? p.count;
    for (let c = 0; c < (m instanceof THREE.InstancedMesh ? m.count : 1); c++) {
      if (m instanceof THREE.InstancedMesh) { m.getMatrixAt(c, at); at.premultiply(m.matrixWorld); } else at.copy(m.matrixWorld);
      for (let j = 0; j < n; j++) { v.fromBufferAttribute(p, ix ? ix.getX(j) : j).applyMatrix4(at); out[i++] = v.x; out[i++] = v.y; out[i++] = v.z; }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  return new MeshBVH(g, { strategy: CENTER });
}
