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
