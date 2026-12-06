// 스킬·아이템 아이콘 만들기: game-icons.net 그림(CC BY 3.0)에 어두운 판타지 스타일
// (그라데이션 배경, 빛 번짐, 금속 테두리)을 입혀 public/icons/*.webp 로 저장한다.
// 사용법: node tools/build-icons.mjs <game-icons 폴더>
import fs from 'node:fs';
import sharp from 'sharp';
const SRC = process.argv[2];
const OUT = 'public/icons';
fs.mkdirSync(OUT, { recursive: true });

const find = (n) => { for (const d of fs.readdirSync(SRC)) { const f = `${SRC}/${d}/${n}.svg`; if (fs.existsSync(f)) return f; } throw new Error(n); };
const paths = (n) => {
  const s = fs.readFileSync(find(n), 'utf8');
  return [...s.matchAll(/<path[^>]*d="([^"]+)"/g)].map((m) => m[1]).filter((d) => !/^M0 0h512v512H0z$/.test(d));
};

// [아이콘 이름, 빛 색, 배경 색, 패시브?]
const SKILLS = {
  w0: ['broadsword', '#ffd2a0', '#5a2a18'], w1: ['shield-bash', '#ffb070', '#5a2210'], w2: ['spinning-sword', '#ff9a50', '#602010'],
  w3: ['shield-impact', '#ffd070', '#5a3a10'], w4: ['sonic-shout', '#8cc4ff', '#14305a'], w5: ['earth-crack', '#ff7a30', '#4a1a08'],
  w6: ['knight-banner', '#ff5040', '#5a0c0c'], w7: ['whirlwind', '#ff8a4c', '#5a1a0a'],
  wp1: ['muscle-up', '#ff7a6a', '#4a1010', 1], wp2: ['sword-smithing', '#ffd27a', '#4a3010', 1], wp3: ['breastplate', '#a8c8ff', '#1a2a44', 1], wp4: ['bloody-sword', '#ff3a3a', '#4a0606', 1],
  r0: ['plain-dagger', '#d6c8ff', '#2a1e4a'], r1: ['dripping-knife', '#8aff6a', '#163a12'], r2: ['crossed-slashes', '#c0a0ff', '#2e1a5a'],
  r3: ['backstab', '#a08cff', '#24185a'], r4: ['hidden', '#8a7acc', '#18143a'], r5: ['thrown-daggers', '#e0d8ff', '#2a2050'],
  r6: ['poison-gas', '#b0a0c8', '#2a2438'], r7: ['death-skull', '#c070ff', '#2a0c4a'],
  rp1: ['targeted', '#ff80c0', '#3a0e2a', 1], rp2: ['sprint', '#b0ffd0', '#0e3a2a', 1], rp3: ['sword-wound', '#ffd040', '#4a2a06', 1], rp4: ['dodging', '#b09cff', '#201a4a', 1],
  a0: ['plain-arrow', '#e8f5c8', '#2a3a18'], a1: ['heavy-arrow', '#f0ffd0', '#2e4018'], a2: ['striking-arrows', '#c8f07a', '#243a10'],
  a3: ['jump-across', '#dfffb0', '#20381a'], a4: ['arrow-dunk', '#9be36b', '#1c3410'], a5: ['flaming-arrow', '#ff8a30', '#4a1a06'],
  a6: ['frozen-arrow', '#9ee8ff', '#0e2e44'], a7: ['multiple-targets', '#e0ff8a', '#2a3a0c'],
  ap1: ['hunter-eyes', '#ffd860', '#3a2a06', 1], ap2: ['bullseye', '#ff7060', '#3a1008', 1], ap3: ['leather-boot', '#b8ff9a', '#183a14', 1], ap4: ['barbed-arrow', '#c0ff70', '#24380a', 1],
  m0: ['crystal-shine', '#9fd0ff', '#142a5a'], m1: ['fireball', '#ff7a2e', '#4a1606'], m2: ['healing', '#fff1a8', '#4a3a10'],
  m3: ['lightning-branches', '#a8e0ff', '#102a5a'], m4: ['vampire-dracula', '#b06aff', '#2a0c4a'], m5: ['ice-spell-cast', '#a8f0ff', '#0c2e48'],
  m6: ['magic-shield', '#7ab8ff', '#0c2050'], m7: ['burning-meteor', '#ff6a1a', '#4a1004'],
  mp1: ['heart-bottle', '#6aa8ff', '#0c1e4a', 1], mp2: ['triorb', '#ffb0ff', '#3a0c3a', 1], mp3: ['meditation', '#8ad8ff', '#0c2a40', 1], mp4: ['spiked-halo', '#ffe680', '#3a3008', 1],
};
// 아이템: [아이콘, 칸 크기 w, h, 회전(도), 색1, 색2]
const ITEMS = {
  i_sword: ['broadsword', 1, 3, -45, '#e8eef8', '#6a7890'], i_dagger: ['plain-dagger', 1, 2, 45, '#e8e4ff', '#6a6090'],
  i_bow: ['pocket-bow', 2, 3, -45, '#e0b070', '#6a3a18'], i_staff: ['lunar-wand', 1, 3, -45, '#9fd0ff', '#5a3a20'],
  i_plate: ['breastplate', 2, 3, 0, '#e0e8f4', '#5a6880'], i_leather: ['leather-vest', 2, 3, 0, '#9a8070', '#3a2a24'],
  i_hunter: ['armor-vest', 2, 3, 0, '#a8c080', '#3a4a24'], i_robe: ['robe', 2, 3, 0, '#c0a0ff', '#3a2060'],
  i_ring: ['diamond-ring', 1, 1, 0, '#ffe08a', '#8a5a10'], i_potion: ['health-potion', 1, 1, 0, '#ff6a6a', '#7a1010'],
  i_portal: ['magic-portal', 1, 1, 0, '#8ad0ff', '#1a3a8a'],
};

const glyph = (n, fill) => paths(n).map((d) => `<path d="${d}" fill="${fill}"/>`).join('');

function skillSvg(id, [n, glow, bg, passive]) {
  const S = 128;
  const frame = passive ? '#6a7a96' : '#b08a4a', frame2 = passive ? '#2a3448' : '#3a2810';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
  <defs>
    <radialGradient id="bg" cx="50%" cy="42%" r="70%"><stop offset="0" stop-color="${bg}"/><stop offset="0.65" stop-color="#0d0a0c"/><stop offset="1" stop-color="#000"/></radialGradient>
    <linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="0.45" stop-color="${glow}"/><stop offset="1" stop-color="${bg}"/></linearGradient>
    <filter id="tex"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${id.length * 7}"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.35 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="sh"><feGaussianBlur stdDeviation="1.5"/></filter>
  </defs>
  <rect width="${S}" height="${S}" fill="url(#bg)"/>
  <rect width="${S}" height="${S}" fill="#fff" filter="url(#tex)"/>
  <g transform="translate(14 14) scale(${100 / 512})">
    <g opacity="0.85" filter="url(#glow)">${glyph(n, glow)}</g>
    <g transform="translate(10 14)" opacity="0.8" filter="url(#sh)">${glyph(n, '#000')}</g>
    ${glyph(n, 'url(#gl)')}
  </g>
  <rect x="2" y="2" width="${S - 4}" height="${S - 4}" fill="none" stroke="${frame2}" stroke-width="4"/>
  <rect x="5" y="5" width="${S - 10}" height="${S - 10}" fill="none" stroke="${frame}" stroke-width="2.5"/>
  <rect x="8" y="8" width="${S - 16}" height="${S - 16}" fill="none" stroke="#000" stroke-opacity="0.6" stroke-width="2"/>
  ${passive ? `<circle cx="${S / 2}" cy="${S / 2}" r="${S / 2 - 6}" fill="none" stroke="${frame}" stroke-opacity="0.45" stroke-width="1.5"/>` : ''}
</svg>`;
}

function itemSvg([n, , , rot, c1, c2]) {
  // 큰 정사각형에 그린 뒤 빈 곳을 잘라 칸 크기에 맞춘다
  return `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="0 0 768 768">
  <defs>
    <linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="0.35" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
    <filter id="sh"><feGaussianBlur stdDeviation="4"/></filter>
  </defs>
  <g transform="translate(384 384) rotate(${rot}) translate(-256 -256)">
    <g transform="translate(12 16)" opacity="0.7" filter="url(#sh)">${glyph(n, '#000')}</g>
    ${glyph(n, 'url(#m)')}
  </g>
</svg>`;
}

for (const [id, spec] of Object.entries(SKILLS)) await sharp(Buffer.from(skillSvg(id, spec))).webp({ quality: 88 }).toFile(`${OUT}/${id}.webp`);
for (const [id, spec] of Object.entries(ITEMS)) {
  const W = spec[1] * 128, H = spec[2] * 128, pad = 10;
  const trimmed = await sharp(Buffer.from(itemSvg(spec))).trim().png().toBuffer();
  await sharp(trimmed).resize(W - pad * 2, H - pad * 2, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 88 }).toFile(`${OUT}/${id}.webp`);
}
fs.writeFileSync(`${OUT}/ITEM_SIZES.json`, JSON.stringify(Object.fromEntries(Object.entries(ITEMS).map(([k, v]) => [k, [v[1], v[2]]]))));
console.log('icons', Object.keys(SKILLS).length + Object.keys(ITEMS).length);
