// Original Table Mines artwork: matte basalt slate tile, brushed brass bevel rim & precision mine fuse core.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function lerp(a, b, t) {
  return Math.round(a + (b - a) * Math.max(0, Math.min(1, t)));
}

function sdfRoundedRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.max(Math.abs(px - cx) - hw + r, 0);
  const dy = Math.max(Math.abs(py - cy) - hh + r, 0);
  return Math.hypot(dx, dy) - r;
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const raw = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    raw[y * (n * 3 + 1)] = 0;
    for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n;
      const v = (y + 0.5) / n;

      // Deep matte basalt background with subtle directional grain
      const diag = (u * 0.4 + v * 0.6);
      let r = lerp(22, 16, diag);
      let g = lerp(24, 18, diag);
      let b = lerp(29, 22, diag);

      // Subtle architectural 2x2 grid shadow behind the hero tile
      const gridEdge = Math.min(Math.abs(u - 0.5), Math.abs(v - 0.5));
      if (gridEdge < 0.008 && u > 0.08 && u < 0.92 && v > 0.08 && v < 0.92) {
        r = 10; g = 11; b = 14;
      }

      // Outer stone tile plate
      const dTile = sdfRoundedRect(u, v, 0.5, 0.5, 0.34, 0.34, 0.07);
      if (dTile < 0.015 && dTile >= 0) {
        // Drop shadow under tile
        if (v > 0.48) { r = 9; g = 10; b = 12; }
      }
      if (dTile < 0) {
        // Slate tile face with slight brushed metallic sheen
        const sheen = Math.max(0, 1 - Math.abs(u - v * 0.85 - 0.05) * 2.2) * 10;
        r = Math.min(255, Math.round(lerp(42, 30, v) + sheen));
        g = Math.min(255, Math.round(lerp(46, 33, v) + sheen));
        b = Math.min(255, Math.round(lerp(55, 40, v) + sheen));
      }

      // Brushed brass chamfered border frame
      if (dTile >= -0.022 && dTile <= 0.002) {
        const brassShade = lerp(224, 162, (u + v) * 0.5);
        r = brassShade;
        g = Math.round(brassShade * 0.80);
        b = Math.round(brassShade * 0.44);
      }

      // Inner precision ring & crosshair reticle
      const ex = u - 0.5;
      const ey = v - 0.5;
      const dist = Math.hypot(ex, ey);

      // Cardinal ticks (N, S, E, W)
      const onAxisX = Math.abs(ey) < 0.018 && Math.abs(ex) > 0.095 && Math.abs(ex) < 0.21;
      const onAxisY = Math.abs(ex) < 0.018 && Math.abs(ey) > 0.095 && Math.abs(ey) < 0.21;
      // Diagonal short pins (NE, NW, SE, SW)
      const rotX = (ex + ey) * Math.SQRT1_2;
      const rotY = (ex - ey) * Math.SQRT1_2;
      const onDiag = (Math.abs(rotY) < 0.014 && Math.abs(rotX) > 0.11 && Math.abs(rotX) < 0.175) ||
                     (Math.abs(rotX) < 0.014 && Math.abs(rotY) > 0.11 && Math.abs(rotY) < 0.175);

      if (onAxisX || onAxisY || onDiag) {
        const brassTick = lerp(218, 172, v);
        r = brassTick;
        g = Math.round(brassTick * 0.81);
        b = Math.round(brassTick * 0.47);
      }

      // Outer brass compass ring
      if (dist >= 0.125 && dist <= 0.15) {
        r = 200; g = 161; b = 90;
      }

      // Center mine sphere (charcoal dark) with vermilion ignition dot
      if (dist < 0.105) {
        r = 24; g = 26; b = 32;
      }
      if (dist >= 0.090 && dist <= 0.105) {
        r = 200; g = 161; b = 90;
      }
      if (dist < 0.046) {
        r = 217; g = 74; b = 56; // matte vermilion accent
      }
      // Tiny ivory specular highlight on center pin
      if (Math.hypot(ex + 0.016, ey + 0.016) < 0.013) {
        r = 242; g = 237; b = 228;
      }

      // Corner brass rivets on the tile
      for (const [rx, ry] of [[0.24, 0.24], [0.76, 0.24], [0.24, 0.76], [0.76, 0.76]]) {
        if (Math.hypot(u - rx, v - ry) < 0.016) {
          r = 186; g = 148; b = 82;
        }
      }

      const idx = y * (n * 3 + 1) + 1 + x * 3;
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated Table Mines icons (180, 192, 512)');
