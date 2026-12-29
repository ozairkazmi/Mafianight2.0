import * as THREE from 'three';

export interface ProceduralTextureBank {
  noirMarble: THREE.CanvasTexture;
  calacattaMarble: THREE.CanvasTexture;
  marbleBump: THREE.CanvasTexture;
  marbleNormal: THREE.CanvasTexture;
  walnutParquet: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  damaskWall: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  wallNormal: THREE.CanvasTexture;
  ceilingCoffer: THREE.CanvasTexture;
  nightWindow: THREE.CanvasTexture;
  conservatoryStone: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  stoneNormal: THREE.CanvasTexture;
  kitchenTile: THREE.CanvasTexture;
  vaultSteel: THREE.CanvasTexture;
  secretBrick: THREE.CanvasTexture;
  bookshelf: THREE.CanvasTexture;
  paintingA: THREE.CanvasTexture;
  paintingB: THREE.CanvasTexture;
  paintingC: THREE.CanvasTexture;
  opsScreen: THREE.CanvasTexture;
  circleEmblem: THREE.CanvasTexture;
  crimsonVelvetRug: THREE.CanvasTexture;
  persianRug: THREE.CanvasTexture;
  emeraldRug: THREE.CanvasTexture;
  slateSalonRug: THREE.CanvasTexture;
  woolSuitBump: THREE.CanvasTexture;
  skinShadeMap: THREE.CanvasTexture;
  gunMetalBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  poolMosaic: THREE.CanvasTexture;
  cinemaCarpet: THREE.CanvasTexture;
  cinemaScreen: THREE.CanvasTexture;
  garageEpoxy: THREE.CanvasTexture;
  bathOnyx: THREE.CanvasTexture;
  dustMote: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureBank {
  const list: THREE.Texture[] = [];
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);

  const regColor = (canvas: HTMLCanvasElement, rx = 1, ry = 1, clamp = false): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    list.push(tex);
    return tex;
  };

  const regData = (canvas: HTMLCanvasElement, rx = 1, ry = 1): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    list.push(tex);
    return tex;
  };

  /** Generate tangent-space normal map canvas via Sobel gradient from a grayscale height canvas */
  const makeNormalCanvas = (src: HTMLCanvasElement, strength = 2.0): HTMLCanvasElement => {
    const w = src.width;
    const h = src.height;
    const srcCtx = src.getContext('2d')!;
    const srcData = srcCtx.getImageData(0, 0, w, h).data;
    const [outC, outCtx] = makeCanvas(w, h);
    const outImg = outCtx.createImageData(w, h);
    const out = outImg.data;
    const sample = (x: number, y: number): number => {
      const wx = ((x % w) + w) % w;
      const wy = ((y % h) + h) % h;
      return srcData[(wy * w + wx) * 4] / 255;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tl = sample(x - 1, y - 1);
        const t = sample(x, y - 1);
        const tr = sample(x + 1, y - 1);
        const l = sample(x - 1, y);
        const r = sample(x + 1, y);
        const bl = sample(x - 1, y + 1);
        const b = sample(x, y + 1);
        const br = sample(x + 1, y + 1);
        const gx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
        const gy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
        const nx = -gx;
        const ny = -gy;
        const nz = 1.0;
        const inv = 1 / Math.hypot(nx, ny, nz);
        const idx = (y * w + x) * 4;
        out[idx] = Math.round((nx * inv * 0.5 + 0.5) * 255);
        out[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
        out[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
        out[idx + 3] = 255;
      }
    }
    outCtx.putImageData(outImg, 0, 0);
    return outC;
  };

  // 1. Dark Nero Marquina Marble + Vein Bump
  const [nmC, nm] = makeCanvas(512, 512);
  const [mbC, mb] = makeCanvas(512, 512);
  nm.fillStyle = '#15181f';
  nm.fillRect(0, 0, 512, 512);
  mb.fillStyle = '#808080';
  mb.fillRect(0, 0, 512, 512);
  const randNm = seededRandom(101);
  for (let i = 0; i < 45; i++) {
    const isGold = i % 4 === 0;
    nm.strokeStyle = isGold ? 'rgba(208, 168, 92, 0.28)' : 'rgba(218, 224, 236, 0.14)';
    nm.lineWidth = isGold ? 1.4 : 1.0 + randNm() * 2.0;
    mb.strokeStyle = 'rgba(210, 210, 210, 0.22)';
    mb.lineWidth = nm.lineWidth;
    let x = randNm() * 512;
    let y = randNm() * 512;
    nm.beginPath();
    mb.beginPath();
    nm.moveTo(x, y);
    mb.moveTo(x, y);
    for (let s = 0; s < 7; s++) {
      x += (randNm() - 0.35) * 90;
      y += (randNm() - 0.45) * 90;
      nm.lineTo(x, y);
      mb.lineTo(x, y);
    }
    nm.stroke();
    mb.stroke();
  }
  // Subtle large marble tile grout grid
  nm.strokeStyle = 'rgba(7, 8, 11, 0.65)';
  nm.lineWidth = 3;
  mb.strokeStyle = '#303030';
  mb.lineWidth = 3;
  for (const g of [0, 256]) {
    nm.strokeRect(g, 0, 256, 256);
    nm.strokeRect(g, 256, 256, 256);
    mb.strokeRect(g, 0, 256, 256);
    mb.strokeRect(g, 256, 256, 256);
  }
  const noirMarble = regColor(nmC, 4, 4);
  const marbleBump = regData(mbC, 4, 4);

  // 2. Warm Calacatta Ivory & Gold Marble (Grand Entrance & Columns)
  const [cmC, cm] = makeCanvas(512, 512);
  cm.fillStyle = '#ddd6c9';
  cm.fillRect(0, 0, 512, 512);
  const randCm = seededRandom(202);
  for (let i = 0; i < 38; i++) {
    cm.strokeStyle = i % 3 === 0 ? 'rgba(182, 146, 86, 0.28)' : 'rgba(118, 112, 104, 0.22)';
    cm.lineWidth = 1.2 + randCm() * 2.4;
    let x = randCm() * 512;
    let y = randCm() * 512;
    cm.beginPath();
    cm.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (randCm() - 0.3) * 84;
      y += (randCm() - 0.45) * 84;
      cm.lineTo(x, y);
    }
    cm.stroke();
  }
  cm.strokeStyle = 'rgba(120, 112, 98, 0.35)';
  cm.lineWidth = 2;
  cm.strokeRect(0, 0, 256, 256);
  cm.strokeRect(256, 0, 256, 256);
  cm.strokeRect(0, 256, 256, 256);
  cm.strokeRect(256, 256, 256, 256);
  const calacattaMarble = regColor(cmC, 3, 3);

  // 3. Herringbone Walnut Parquet + Wood Grain Bump
  const [wpC, wp] = makeCanvas(512, 512);
  const [wbC, wb] = makeCanvas(512, 512);
  wp.fillStyle = '#3c2416';
  wp.fillRect(0, 0, 512, 512);
  wb.fillStyle = '#787878';
  wb.fillRect(0, 0, 512, 512);
  const randW = seededRandom(303);
  const plankH = 32;
  const plankW = 128;
  for (let row = 0; row < 512 / plankH; row++) {
    const offset = (row % 2) * (plankW * 0.5);
    for (let col = -1; col < 512 / plankW + 1; col++) {
      const px = col * plankW + offset;
      const py = row * plankH;
      const tone = Math.floor((randW() - 0.5) * 18);
      wp.fillStyle = `rgb(${68 + tone}, ${41 + Math.floor(tone * 0.7)}, ${24 + Math.floor(tone * 0.5)})`;
      wp.fillRect(px + 1, py + 1, plankW - 2, plankH - 2);
      wb.fillStyle = `rgb(${128 + tone}, ${128 + tone}, ${128 + tone})`;
      wb.fillRect(px + 1, py + 1, plankW - 2, plankH - 2);
      // Grain lines
      wp.strokeStyle = 'rgba(28, 14, 7, 0.28)';
      wp.lineWidth = 1;
      for (let g = 0; g < 3; g++) {
        const gy = py + 5 + randW() * (plankH - 10);
        wp.beginPath();
        wp.moveTo(px + 2, gy);
        wp.lineTo(px + plankW - 2, gy + (randW() - 0.5) * 3);
        wp.stroke();
      }
    }
  }
  const walnutParquet = regColor(wpC, 3, 3);
  const woodBump = regData(wbC, 3, 3);

  // 4. Luxury Silk Damask Wall + Panel Bump
  const [dwC, dw] = makeCanvas(512, 512);
  const [dwBC, dwB] = makeCanvas(512, 512);
  dw.fillStyle = '#242126';
  dw.fillRect(0, 0, 512, 512);
  dwB.fillStyle = '#707070';
  dwB.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      const ox = (y / 64) % 2 === 0 ? 0 : 32;
      dw.fillStyle = 'rgba(201, 162, 85, 0.065)';
      dw.beginPath();
      dw.ellipse((x + ox) % 512, y + 32, 14, 22, 0, 0, Math.PI * 2);
      dw.fill();
      dwB.fillStyle = 'rgba(180, 180, 180, 0.22)';
      dwB.beginPath();
      dwB.ellipse((x + ox) % 512, y + 32, 14, 22, 0, 0, Math.PI * 2);
      dwB.fill();
    }
  }
  const damaskWall = regColor(dwC, 3, 1.5);
  const wallBump = regData(dwBC, 3, 1.5);

  // 5. Coffered Plaster & Gold Ceiling Texture
  const [ccC, cc] = makeCanvas(512, 512);
  cc.fillStyle = '#232024';
  cc.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      const x = c * 256;
      const y = r * 256;
      cc.fillStyle = '#2c282e';
      cc.fillRect(x + 18, y + 18, 220, 220);
      cc.strokeStyle = '#9c7b3e';
      cc.lineWidth = 4;
      cc.strokeRect(x + 26, y + 26, 204, 204);
      cc.fillStyle = '#1b181d';
      cc.fillRect(x + 42, y + 42, 172, 172);
    }
  }
  const ceilingCoffer = regColor(ccC, 3, 3);

  // 6. Enclosed Stormy Night Mullioned Window Glass
  const [nwC, nw] = makeCanvas(256, 512);
  const nwGrad = nw.createLinearGradient(0, 0, 0, 512);
  nwGrad.addColorStop(0, '#0a1426');
  nwGrad.addColorStop(0.55, '#132440');
  nwGrad.addColorStop(1, '#0b1524');
  nw.fillStyle = nwGrad;
  nw.fillRect(0, 0, 256, 512);
  // Subtle moon glow & rain streaks
  const moonGrad = nw.createRadialGradient(170, 110, 12, 170, 110, 130);
  moonGrad.addColorStop(0, 'rgba(180, 212, 255, 0.36)');
  moonGrad.addColorStop(1, 'rgba(180, 212, 255, 0)');
  nw.fillStyle = moonGrad;
  nw.fillRect(0, 0, 256, 512);
  nw.strokeStyle = 'rgba(200, 225, 255, 0.14)';
  nw.lineWidth = 1.5;
  const randRain = seededRandom(404);
  for (let i = 0; i < 45; i++) {
    const rx = randRain() * 256;
    const ry = randRain() * 480;
    nw.beginPath();
    nw.moveTo(rx, ry);
    nw.lineTo(rx - 4, ry + 26);
    nw.stroke();
  }
  // Muntin bars
  nw.fillStyle = '#18191e';
  nw.fillRect(122, 0, 12, 512);
  for (const my of [128, 256, 384]) {
    nw.fillRect(0, my - 5, 256, 10);
  }
  const nightWindow = regColor(nwC, 1, 1, true);

  // 7. Indoor Conservatory Travertine Stone Pavers + Bump
  const [csC, cs] = makeCanvas(512, 512);
  const [sbC, sb] = makeCanvas(512, 512);
  cs.fillStyle = '#24292e';
  cs.fillRect(0, 0, 512, 512);
  sb.fillStyle = '#787878';
  sb.fillRect(0, 0, 512, 512);
  const randSt = seededRandom(505);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const shade = 36 + Math.floor(randSt() * 14);
      cs.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 8})`;
      cs.fillRect(c * 128 + 3, r * 128 + 3, 122, 122);
      sb.fillStyle = `rgb(${120 + Math.floor(randSt() * 30)}, ${120 + Math.floor(randSt() * 30)}, ${120 + Math.floor(randSt() * 30)})`;
      sb.fillRect(c * 128 + 3, r * 128 + 3, 122, 122);
    }
  }
  const conservatoryStone = regColor(csC, 6, 3);
  const stoneBump = regData(sbC, 6, 3);

  // 8. Kitchen Checkerboard Marble Tile
  const [ktC, kt] = makeCanvas(256, 256);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      kt.fillStyle = (r + c) % 2 === 0 ? '#e3ddd2' : '#262b33';
      kt.fillRect(c * 64, r * 64, 64, 64);
      kt.strokeStyle = 'rgba(15, 18, 24, 0.25)';
      kt.lineWidth = 2;
      kt.strokeRect(c * 64 + 1, r * 64 + 1, 62, 62);
    }
  }
  const kitchenTile = regColor(ktC, 4, 4);

  // 9. Vault / Laboratory Brushed Steel Deck
  const [vsC, vs] = makeCanvas(256, 256);
  vs.fillStyle = '#1b2029';
  vs.fillRect(0, 0, 256, 256);
  vs.strokeStyle = 'rgba(120, 156, 198, 0.16)';
  vs.lineWidth = 2;
  vs.strokeRect(4, 4, 120, 120);
  vs.strokeRect(132, 4, 120, 120);
  vs.strokeRect(4, 132, 120, 120);
  vs.strokeRect(132, 132, 120, 120);
  const vaultSteel = regColor(vsC, 4, 4);

  // 10. Secret Passage Old Masonry Brick
  const [brC, br] = makeCanvas(256, 256);
  br.fillStyle = '#1c181a';
  br.fillRect(0, 0, 256, 256);
  const randBr = seededRandom(606);
  for (let r = 0; r < 8; r++) {
    const off = (r % 2) * 32;
    for (let c = -1; c < 5; c++) {
      const v = 30 + Math.floor(randBr() * 14);
      br.fillStyle = `rgb(${v + 4}, ${v}, ${v - 2})`;
      br.fillRect(c * 64 + off + 2, r * 32 + 2, 60, 28);
    }
  }
  const secretBrick = regColor(brC, 4, 2);

  // 11. Bookshelf Texture
  const [bkC, bk] = makeCanvas(512, 512);
  bk.fillStyle = '#29170f';
  bk.fillRect(0, 0, 512, 512);
  const randBk = seededRandom(707);
  const bookPalette = ['#5e1c24', '#1d3c34', '#23324c', '#6e4f28', '#3c261d', '#73552a', '#2b2434'];
  for (let shelf = 0; shelf < 4; shelf++) {
    const sy = shelf * 128;
    bk.fillStyle = '#3f2314';
    bk.fillRect(0, sy + 114, 512, 14);
    let x = 8;
    while (x < 498) {
      const bw = 12 + Math.floor(randBk() * 15);
      const bh = 74 + Math.floor(randBk() * 32);
      bk.fillStyle = bookPalette[Math.floor(randBk() * bookPalette.length)];
      bk.fillRect(x, sy + 114 - bh, bw, bh);
      bk.fillStyle = 'rgba(220, 185, 110, 0.45)';
      bk.fillRect(x + 2, sy + 114 - bh + 8, bw - 4, 3);
      x += bw + 2;
    }
  }
  const bookshelf = regColor(bkC, 1, 1, true);

  // 12. Oil Paintings A, B, C
  const makePainting = (bg1: string, bg2: string, accent: string, seed: number) => {
    const [pC, p] = makeCanvas(256, 192);
    const g = p.createLinearGradient(0, 0, 256, 192);
    g.addColorStop(0, bg1);
    g.addColorStop(1, bg2);
    p.fillStyle = g;
    p.fillRect(0, 0, 256, 192);
    const rnd = seededRandom(seed);
    for (let i = 0; i < 18; i++) {
      p.fillStyle = i % 3 === 0 ? accent : 'rgba(240, 224, 192, 0.14)';
      p.beginPath();
      p.arc(30 + rnd() * 196, 30 + rnd() * 132, 14 + rnd() * 36, 0, Math.PI * 2);
      p.fill();
    }
    p.strokeStyle = 'rgba(201, 162, 85, 0.65)';
    p.lineWidth = 6;
    p.strokeRect(4, 4, 248, 184);
    return regColor(pC, 1, 1, true);
  };
  const paintingA = makePainting('#2e1c16', '#0e0b0d', 'rgba(216, 164, 72, 0.36)', 801);
  const paintingB = makePainting('#14242b', '#0b0e14', 'rgba(130, 192, 225, 0.32)', 802);
  const paintingC = makePainting('#281621', '#110c12', 'rgba(196, 84, 102, 0.32)', 803);

  // 13. Security / Lab Monitor Screen
  const [osC, os] = makeCanvas(512, 256);
  os.fillStyle = '#091422';
  os.fillRect(0, 0, 512, 256);
  os.strokeStyle = 'rgba(72, 196, 255, 0.35)';
  os.lineWidth = 2;
  for (let gx = 0; gx < 512; gx += 64) {
    os.beginPath();
    os.moveTo(gx, 0);
    os.lineTo(gx, 256);
    os.stroke();
  }
  for (let gy = 0; gy < 256; gy += 64) {
    os.beginPath();
    os.moveTo(0, gy);
    os.lineTo(512, gy);
    os.stroke();
  }
  os.strokeStyle = '#3ef0c7';
  os.lineWidth = 3;
  os.beginPath();
  os.moveTo(24, 180);
  os.lineTo(120, 130);
  os.lineTo(220, 154);
  os.lineTo(310, 88);
  os.lineTo(410, 118);
  os.lineTo(488, 66);
  os.stroke();
  os.fillStyle = 'rgba(92, 225, 255, 0.25)';
  os.fillRect(28, 28, 120, 54);
  os.fillRect(360, 156, 124, 72);
  const opsScreen = regColor(osC, 1, 1, true);

  // 14. Inlaid Gold Compass Rose Medallion (Central Hall Floor)
  const [emC, em] = makeCanvas(512, 512);
  em.clearRect(0, 0, 512, 512);
  em.strokeStyle = '#d4aa58';
  em.lineWidth = 10;
  em.beginPath();
  em.arc(256, 256, 228, 0, Math.PI * 2);
  em.stroke();
  em.strokeStyle = 'rgba(218, 178, 96, 0.58)';
  em.lineWidth = 4;
  em.beginPath();
  em.arc(256, 256, 198, 0, Math.PI * 2);
  em.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const len = i % 2 === 0 ? 186 : 126;
    const halfW = i % 2 === 0 ? 0.17 : 0.11;
    em.fillStyle = i % 2 === 0 ? 'rgba(222, 184, 102, 0.88)' : 'rgba(164, 124, 58, 0.72)';
    em.beginPath();
    em.moveTo(256, 256);
    em.lineTo(256 + Math.cos(a + halfW) * 44, 256 + Math.sin(a + halfW) * 44);
    em.lineTo(256 + Math.cos(a) * len, 256 + Math.sin(a) * len);
    em.lineTo(256 + Math.cos(a - halfW) * 44, 256 + Math.sin(a - halfW) * 44);
    em.closePath();
    em.fill();
  }
  em.fillStyle = '#181a20';
  em.beginPath();
  em.arc(256, 256, 26, 0, Math.PI * 2);
  em.fill();
  em.strokeStyle = '#e8c474';
  em.lineWidth = 4;
  em.stroke();
  const circleEmblem = regColor(emC, 1, 1, true);

  // 15. Luxury Rugs
  const makeRug = (bg1: string, bg2: string, border: string, center: string) => {
    const [rC, r] = makeCanvas(512, 384);
    const g = r.createRadialGradient(256, 192, 30, 256, 192, 280);
    g.addColorStop(0, bg1);
    g.addColorStop(1, bg2);
    r.fillStyle = g;
    r.fillRect(0, 0, 512, 384);
    r.strokeStyle = border;
    r.lineWidth = 10;
    r.strokeRect(16, 16, 480, 352);
    r.strokeStyle = 'rgba(20, 16, 18, 0.6)';
    r.lineWidth = 14;
    r.strokeRect(32, 32, 448, 320);
    r.strokeStyle = border;
    r.lineWidth = 3;
    r.strokeRect(46, 46, 420, 292);
    r.fillStyle = center;
    r.beginPath();
    r.ellipse(256, 192, 86, 58, 0, 0, Math.PI * 2);
    r.fill();
    r.strokeStyle = border;
    r.lineWidth = 3;
    r.stroke();
    return regColor(rC, 1, 1, true);
  };
  const crimsonVelvetRug = makeRug('#741724', '#3b0910', '#d8ac58', 'rgba(42, 10, 14, 0.72)');
  const persianRug = makeRug('#66202b', '#33121a', '#caa054', 'rgba(46, 18, 22, 0.75)');
  const emeraldRug = makeRug('#1d4b3d', '#0f2920', '#d4a652', 'rgba(14, 38, 30, 0.75)');
  const slateSalonRug = makeRug('#2c323c', '#1c2028', '#caa256', 'rgba(26, 30, 38, 0.7)');

  // 16. Tailored Wool Twill Bump (for realistic human garments)
  const [wsC, ws] = makeCanvas(128, 128);
  ws.fillStyle = '#7e7e7e';
  ws.fillRect(0, 0, 128, 128);
  const randWs = seededRandom(909);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const weave = ((x + y) % 4 === 0 ? 18 : -14) + Math.floor((randWs() - 0.5) * 12);
      const v = Math.max(40, Math.min(220, 128 + weave));
      ws.fillStyle = `rgb(${v},${v},${v})`;
      ws.fillRect(x, y, 2, 2);
    }
  }
  const woolSuitBump = regData(wsC, 4, 4);

  // 17. Subtle Skin Subsurface Shading Map
  const [skC, sk] = makeCanvas(128, 128);
  const skGrad = sk.createRadialGradient(64, 52, 8, 64, 64, 72);
  skGrad.addColorStop(0, '#ffffff');
  skGrad.addColorStop(0.7, '#f1e5de');
  skGrad.addColorStop(1, '#dbc2b6');
  sk.fillStyle = skGrad;
  sk.fillRect(0, 0, 128, 128);
  const skinShadeMap = regColor(skC, 1, 1, true);

  // 18. Brushed Gunmetal Micro-Grain
  const [gmC, gm] = makeCanvas(128, 128);
  gm.fillStyle = '#808080';
  gm.fillRect(0, 0, 128, 128);
  const randGm = seededRandom(955);
  for (let y = 0; y < 128; y++) {
    const shade = 112 + Math.floor(randGm() * 34);
    gm.fillStyle = `rgb(${shade},${shade},${shade})`;
    gm.fillRect(0, y, 128, 1);
  }
  const gunMetalBump = regData(gmC, 2, 2);

  // 19. Soft Radial Contact Shadow Disc
  const [shC, sh] = makeCanvas(128, 128);
  const shGrad = sh.createRadialGradient(64, 64, 6, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  shGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sh.fillStyle = shGrad;
  sh.fillRect(0, 0, 128, 128);
  const contactShadow = regColor(shC, 1, 1, true);

  // 20. Indoor Pool Turquoise Mosaic Tile
  const [pmC, pm] = makeCanvas(256, 256);
  const randPm = seededRandom(421);
  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 256; x += 16) {
      const shade = randPm();
      pm.fillStyle = shade > 0.65 ? '#1c8ca8' : shade > 0.3 ? '#157491' : '#0f5c78';
      pm.fillRect(x + 1, y + 1, 14, 14);
      pm.fillStyle = '#093446';
      pm.fillRect(x, y, 16, 1);
      pm.fillRect(x, y, 1, 16);
    }
  }
  const poolMosaic = regColor(pmC, 4, 8);

  // 21. Cinema Crimson Herringbone Velvet Carpet
  const [cinC, cin] = makeCanvas(256, 256);
  cin.fillStyle = '#330b14';
  cin.fillRect(0, 0, 256, 256);
  cin.strokeStyle = 'rgba(224, 190, 118, 0.22)';
  cin.lineWidth = 2;
  for (let i = -256; i < 512; i += 32) {
    cin.beginPath();
    cin.moveTo(i, 0);
    cin.lineTo(i + 128, 256);
    cin.stroke();
    cin.beginPath();
    cin.moveTo(i + 128, 0);
    cin.lineTo(i, 256);
    cin.stroke();
  }
  const cinemaCarpet = regColor(cinC, 3, 4);

  // 22. Cinema Noir Film Screen Frame
  const [cscrC, cscr] = makeCanvas(512, 256);
  const csGrad = cscr.createLinearGradient(0, 0, 512, 256);
  csGrad.addColorStop(0, '#0a1426');
  csGrad.addColorStop(0.5, '#1b2b48');
  csGrad.addColorStop(1, '#3b1522');
  cscr.fillStyle = csGrad;
  cscr.fillRect(0, 0, 512, 256);
  cscr.fillStyle = 'rgba(240, 190, 98, 0.28)';
  cscr.beginPath();
  cscr.arc(256, 128, 86, 0, Math.PI * 2);
  cscr.fill();
  cscr.strokeStyle = '#e0be76';
  cscr.lineWidth = 3;
  cscr.strokeRect(18, 18, 476, 220);
  cscr.fillStyle = '#f6eedb';
  cscr.font = '700 28px Georgia, serif';
  cscr.textAlign = 'center';
  cscr.fillText('BLACKWOOD ARCHIVE · REEL IV', 256, 134);
  const cinemaScreen = regColor(cscrC, 1, 1, true);

  // 23. Basement Garage Epoxy Concrete & Safety Stripes
  const [geC, ge] = makeCanvas(512, 512);
  ge.fillStyle = '#1e222a';
  ge.fillRect(0, 0, 512, 512);
  const randGe = seededRandom(777);
  for (let i = 0; i < 600; i++) {
    const v = 26 + Math.floor(randGe() * 24);
    ge.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ge.fillRect(randGe() * 512, randGe() * 512, 3, 3);
  }
  ge.fillStyle = '#c9a255';
  ge.fillRect(0, 16, 512, 10);
  ge.fillRect(0, 486, 512, 10);
  const garageEpoxy = regColor(geC, 4, 4);

  // 24. Luxury Spa Bath Warm Veined Onyx
  const [boC, bo] = makeCanvas(512, 512);
  bo.fillStyle = '#e6ddd0';
  bo.fillRect(0, 0, 512, 512);
  const randBo = seededRandom(884);
  for (let i = 0; i < 36; i++) {
    bo.strokeStyle = i % 3 === 0 ? 'rgba(186, 146, 86, 0.34)' : 'rgba(130, 118, 104, 0.2)';
    bo.lineWidth = 1.2 + randBo() * 2.5;
    let x = randBo() * 512;
    let y = randBo() * 512;
    bo.beginPath();
    bo.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (randBo() - 0.4) * 95;
      y += (randBo() - 0.4) * 95;
      bo.lineTo(x, y);
    }
    bo.stroke();
  }
  const bathOnyx = regColor(boC, 4, 4);

  // 25. Soft Volumetric Dust Mote Sprite
  const [dmC, dm] = makeCanvas(64, 64);
  const dmGrad = dm.createRadialGradient(32, 32, 2, 32, 32, 30);
  dmGrad.addColorStop(0, 'rgba(255, 240, 204, 0.95)');
  dmGrad.addColorStop(0.45, 'rgba(255, 224, 166, 0.38)');
  dmGrad.addColorStop(1, 'rgba(255, 224, 166, 0)');
  dm.fillStyle = dmGrad;
  dm.fillRect(0, 0, 64, 64);
  const dustMote = regColor(dmC, 1, 1, true);

  const marbleNormal = regData(makeNormalCanvas(mbC, 1.8), 1, 1);
  const woodNormal = regData(makeNormalCanvas(wbC, 2.2), 1, 1);
  const wallNormal = regData(makeNormalCanvas(dwBC, 2.0), 1, 1);
  const stoneNormal = regData(makeNormalCanvas(sbC, 2.4), 1, 1);

  return {
    noirMarble,
    calacattaMarble,
    marbleBump,
    marbleNormal,
    walnutParquet,
    woodBump,
    woodNormal,
    damaskWall,
    wallBump,
    wallNormal,
    ceilingCoffer,
    nightWindow,
    conservatoryStone,
    stoneBump,
    stoneNormal,
    kitchenTile,
    vaultSteel,
    secretBrick,
    bookshelf,
    paintingA,
    paintingB,
    paintingC,
    opsScreen,
    circleEmblem,
    crimsonVelvetRug,
    persianRug,
    emeraldRug,
    slateSalonRug,
    woolSuitBump,
    skinShadeMap,
    gunMetalBump,
    contactShadow,
    poolMosaic,
    cinemaCarpet,
    cinemaScreen,
    garageEpoxy,
    bathOnyx,
    dustMote,
    dispose: () => {
      for (const t of list) t.dispose();
    },
  };
}
