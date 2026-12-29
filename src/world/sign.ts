import * as THREE from 'three';

const FAMILY = '"LXGW WenKai TC", "Noto Serif TC", serif';
export const signFont = (px: number) => `700 ${px}px ${FAMILY}`;

/** 字牌貼圖。網頁字型分批下載，先畫一次，字型到齊後重畫並通知畫面更新，避免同一塊字牌混用兩種字型。 */
export function signTexture(width: number, height: number, text: string, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d')!, map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  draw(g);
  document.fonts.load(signFont(100), text).then(() => {
    draw(g);
    map.needsUpdate = true;
    dispatchEvent(new Event('signs'));
  }, () => { /* 字型下載失敗時沿用第一次畫的內容 */ });
  return map;
}

/** 直接固定在牆上的金字，底色與牆同色；down 為直式 */
export function letters(text: string, size: number, step: number, down: boolean, color: string, ground: string) {
  const n = text.length, px = 128, gap = Math.round((px * step) / size), long = gap * (n - 1) + px;
  const map = signTexture(down ? px : long, down ? long : px, text, (g) => {
    g.fillStyle = ground;
    g.fillRect(0, 0, long, long);
    g.fillStyle = color;
    g.font = signFont(112);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    [...text].forEach((t, i) => g.fillText(t, px / 2 + (down ? 0 : i * gap), px / 2 + 6 + (down ? i * gap : 0)));
  });
  const run = size + step * (n - 1);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(down ? size : run, down ? run : size), new THREE.MeshStandardMaterial({ map, roughness: 0.93 }));
  m.receiveShadow = true;
  return m;
}
