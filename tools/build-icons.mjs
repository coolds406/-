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

  // 전직 스킬
  wg1: ['winged-sword', '#ffe08a', '#4a3a10'], wg2: ['shouting', '#ffc860', '#4a2a08'], wg3: ['holy-symbol', '#fff0a0', '#4a4010'], wg4: ['sunbeams', '#fff0a0', '#5a4a10'],
  wgp1: ['shield-reflect', '#ffe08a', '#3a3008', 1], wgp2: ['holy-grail', '#fff0b0', '#3a3010', 1],
  wb1: ['decapitation', '#ff5a3a', '#4a0a06'], wb2: ['axe-swing', '#ff7a4a', '#4a1408'], wb3: ['enrage', '#ff3a2a', '#4a0404'], wb4: ['mighty-force', '#ff6a2a', '#4a1206'],
  wbp1: ['bleeding-heart', '#ff3a3a', '#4a0606', 1], wbp2: ['barbarian', '#ff7a5a', '#4a1a10', 1],
  wm1: ['sword-slice', '#bfe8ff', '#102a48'], wm2: ['energy-sword', '#9fd8ff', '#0e2848'], wm3: ['sword-array', '#d8f0ff', '#18304a'], wm4: ['spinning-blades', '#8fd0ff', '#0c2444'],
  wmp1: ['crossed-swords', '#bfe8ff', '#102a40', 1], wmp2: ['run', '#a8ffe0', '#0c3a2a', 1],
  ra1: ['stiletto', '#e0a0ff', '#2e0e4a'], ra2: ['cloak-dagger', '#a060ff', '#22104a'], ra3: ['spiky-explosion', '#a050ff', '#1e0840'], ra4: ['dagger-rose', '#d070ff', '#3a0e3a'],
  rap1: ['deadly-strike', '#ff80c0', '#3a0e2a', 1], rap2: ['assassin-pocket', '#c080ff', '#2a0e40', 1],
  rs1: ['shadow-follower', '#8a7aff', '#1a1448'], rs2: ['sword-spin', '#b0a0ff', '#22184a'], rs3: ['shuriken', '#9a8aff', '#1c1648'], rs4: ['body-swapping', '#7a6aff', '#14104a'],
  rsp1: ['ghost', '#b0a8ff', '#1e1a40', 1], rsp2: ['run', '#b0a0ff', '#1a1440', 1],
  rv1: ['snake-bite', '#8aff5a', '#143a0a'], rv2: ['dripping-goo', '#7aff4a', '#123a08'], rv3: ['vomiting', '#9aff6a', '#1a3a0e'], rv4: ['poison-cloud', '#6aff3a', '#103a06'],
  rvp1: ['poison-bottle', '#8aff6a', '#143a0e', 1], rvp2: ['drop', '#9affb0', '#0e3a1e', 1],
  am1: ['arrow-scope', '#fff0a0', '#3a3008'], am2: ['supersonic-arrow', '#ffe070', '#3a2a06'], am3: ['archery-target', '#ffd040', '#3a2406'], am4: ['arrow-cluster', '#fff0a0', '#3a3010'],
  amp1: ['crosshair-arrow', '#ff7060', '#3a1008', 1], amp2: ['eagle-emblem', '#ffe08a', '#3a2a08', 1],
  ah1: ['wolf-trap', '#d8b070', '#3a2a10'], ah2: ['unlit-bomb', '#ff8a30', '#4a1a06'], ah3: ['chemical-arrow', '#9ae36b', '#1c3410'], ah4: ['hunting-horn', '#d0e080', '#2a3a10'],
  ahp1: ['wolf-head', '#c8a060', '#3a2a10', 1], ahp2: ['fangs', '#e0d0a0', '#3a2a10', 1],
  ae1: ['charged-arrow', '#a8e8ff', '#0e2a4a'], ae2: ['flaming-arrow', '#ff7a30', '#4a1606'], ae3: ['frozen-orb', '#9fe8ff', '#0c2a40'], ae4: ['pentarrows-tornado', '#c8f0ff', '#102a48'],
  aep1: ['gem-pendant', '#8ad8ff', '#0c2840', 1], aep2: ['energy-arrow', '#c0e8ff', '#1a2a48', 1],
  me1: ['ice-spear', '#9fe8ff', '#0c2a40'], me2: ['flame-tunnel', '#ff6a1a', '#4a1004'], me3: ['lightning-storm', '#a8e0ff', '#102a5a'], me4: ['meteor-impact', '#ff5a1a', '#4a0c04'],
  mep1: ['crystal-wand', '#ffb0ff', '#3a0c3a', 1], mep2: ['portal', '#8ad8ff', '#0c2a40', 1],
  mh1: ['sun-radiations', '#ffe890', '#4a3a0a'], mh2: ['angel-wings', '#fff0b0', '#3a3418'], mh3: ['holy-water', '#fff0a0', '#3a3410'], mh4: ['sunbeams', '#fff6c0', '#4a4418'],
  mhp1: ['heart-wings', '#ffe0a0', '#3a2a10', 1], mhp2: ['church', '#fff0c0', '#3a3418', 1],
  // Lv.22~30 스킬
  w8: ['earth-crack', '#ff9a50', '#5a2010'], w9: ['tomahawk', '#ffc080', '#4a2a10'], w10: ['thunder-struck', '#bad8ff', '#1a2a5a'],
  wp5: ['regeneration', '#9ae08a', '#1a3a1a', 1], wp6: ['sands-of-time', '#e0c890', '#3a2a10', 1],
  r8: ['poison-gas', '#8aff5a', '#0e3a10'], r9: ['shadow-follower', '#c080ff', '#2a0c4a'], r10: ['backstab', '#e060ff', '#3a0a3a'],
  rp5: ['burning-dot', '#9aff6a', '#163a10', 1], rp6: ['cycle', '#b8a0ff', '#20143a', 1],
  a8: ['wolf-trap', '#e0c890', '#3a2a10'], a9: ['focused-lightning', '#a8e8ff', '#0e2a4a'], a10: ['arrow-cluster', '#fff0a0', '#3a3010'],
  ap5: ['dodging', '#c8f0a0', '#1e3a10', 1], ap6: ['spiral-arrow', '#e8f5c8', '#24341a', 1],
  m8: ['fire-ring', '#ff7a2a', '#4a1006'], m9: ['snowflake-2', '#a8e8ff', '#0e2a4a'], m10: ['evil-moon', '#b060ff', '#200a40'],
  mp5: ['crystal-ball', '#ffb0e0', '#3a1030', 1], mp6: ['hourglass', '#a8c8ff', '#141e3a', 1],
  mw1: ['bone-knife', '#e8e0d0', '#2a2428'], mw2: ['swamp', '#9a4aff', '#1e0c3a'], mw3: ['spectre', '#b06aff', '#2a0c4a'], mw4: ['death-zone', '#8a3aff', '#1a0840'],
  mwp1: ['sacrificial-dagger', '#c040ff', '#2a0c3a', 1], mwp2: ['cursed-star', '#9a5aff', '#1e0c3a', 1],
};
// 물약 · 포탈 그림 (UI용): [아이콘, 칸 크기 w, h, 회전(도), 색1, 색2]
const ITEMS = {
  i_potion: ['health-potion', 1, 1, 0, '#ff6a6a', '#7a1010'],
  i_portal: ['magic-portal', 1, 1, 0, '#8ad0ff', '#1a3a8a'],
};
// 장비 재질: [어두운 면, 중간, 밝은 면, 반사광, 바깥 빛(세트)]
const MATS = {
  iron: ['#2e3036', '#7a8088', '#c8ccd2', '#ffffff'], steel: ['#3a4250', '#a8b4c4', '#f4f8ff', '#ffffff'], gold: ['#5a3a08', '#d8a840', '#fff0b0', '#fff6d0'],
  dark: ['#141018', '#4a4054', '#9a88b0', '#e0d0ff'], leather: ['#2e1c10', '#8a5a36', '#d8a878', '#ffe0c0'], darkleather: ['#1a120c', '#5a3a26', '#9a7050', '#e8c8a8'],
  shadow: ['#0e0a18', '#3a2e5a', '#8a78c8', '#d8c8ff'], wood: ['#2e1a0a', '#7a4e28', '#c89868', '#ffe0b0'], darkwood: ['#1a0e06', '#5a361c', '#a87a50', '#f0d0a0'],
  forest: ['#14260e', '#4a7a32', '#a8d878', '#e8ffd0'], cloth: ['#24163e', '#6a4aaa', '#c0a8ff', '#ffffff'], arcane: ['#0e1a40', '#3a6ad0', '#a8d0ff', '#ffffff'],
  // 세트 재질
  ember: ['#2a0e06', '#8a3a1a', '#ffa050', '#ffe0a0', '#ff6a1a'], frost: ['#1a3448', '#7ab8d8', '#e8f8ff', '#ffffff', '#6ad0ff'],
  night: ['#120a24', '#4a2a8a', '#b08aff', '#f0e0ff', '#a060ff'], wild: ['#0e2a0a', '#3a8a2a', '#b8f080', '#f0ffd8', '#6ae03a'],
  storm: ['#0e2440', '#3a7ac8', '#c8ecff', '#ffffff', '#60c0ff'], star: ['#1a0e3a', '#6a3ac8', '#e0c8ff', '#ffffff', '#c080ff'],
  royal: ['#4a2a04', '#e0b040', '#fff8c8', '#ffffff', '#ffd040'],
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

// 장비 그림: 빛과 반사를 계산해 금속·가죽·천처럼 보이게 (feSpecularLighting / feDiffuseLighting)
function gearSvg(n, rot, mat) {
  const [c0, c1, c2, sp, aura] = MATS[mat];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="0 0 768 768">
  <defs>
    <linearGradient id="m" x1="0" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset="0.42" stop-color="${c1}"/><stop offset="0.58" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient>
    <filter id="emb" x="-10%" y="-10%" width="120%" height="120%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="5" result="b"/>
      <feSpecularLighting in="b" surfaceScale="6" specularConstant="1.1" specularExponent="22" lighting-color="${sp}" result="s"><feDistantLight azimuth="225" elevation="40"/></feSpecularLighting>
      <feComposite in="s" in2="SourceAlpha" operator="in" result="s2"/>
      <feDiffuseLighting in="b" surfaceScale="5" diffuseConstant="1.0" lighting-color="#ffffff" result="d"><feDistantLight azimuth="225" elevation="50"/></feDiffuseLighting>
      <feComposite in="d" in2="SourceAlpha" operator="in" result="d2"/>
      <feBlend in="SourceGraphic" in2="d2" mode="multiply" result="lit"/>
      <feComposite in="lit" in2="s2" operator="arithmetic" k1="0" k2="1" k3="0.9" k4="0"/>
    </filter>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>
    <filter id="ol"><feMorphology in="SourceAlpha" operator="dilate" radius="5"/></filter>
    ${aura ? '<filter id="au" x="-30%" y="-30%" width="160%" height="160%"><feMorphology in="SourceAlpha" operator="dilate" radius="6"/><feGaussianBlur stdDeviation="12"/></filter>' : ''}
  </defs>
  <g transform="translate(384 384) rotate(${rot}) translate(-256 -256)">
    ${aura ? `<g filter="url(#au)" opacity="0.95">${glyph(n, aura)}</g>` : `<g transform="translate(14 20)" opacity="0.75" filter="url(#sh)">${glyph(n, '#000')}</g>`}
    <g filter="url(#ol)">${glyph(n, '#000')}</g>
    <g filter="url(#emb)">${glyph(n, 'url(#m)')}</g>
  </g>
</svg>`;
}

// 칸 모양(w × h)에 가장 잘 맞는 각도를 골라 그린다
async function fitGear(n, mat, W, H) {
  let best = null;
  for (const rot of [0, -45, 45, 90]) {
    const buf = await sharp(Buffer.from(gearSvg(n, rot, mat))).trim().png().toBuffer();
    const m = await sharp(buf).metadata();
    const scale = Math.min(W / m.width, H / m.height);
    if (!best || scale > best.scale * 1.08) best = { buf, scale };
  }
  return best.buf;
}

if (!process.env.GEAR_ONLY) for (const [id, spec] of Object.entries(SKILLS)) await sharp(Buffer.from(skillSvg(id, spec))).webp({ quality: 88 }).toFile(`${OUT}/${id}.webp`);
for (const [id, spec] of Object.entries(ITEMS)) {
  const W = spec[1] * 128, H = spec[2] * 128, pad = 10;
  const trimmed = await sharp(Buffer.from(itemSvg(spec))).trim().png().toBuffer();
  await sharp(trimmed).resize(W - pad * 2, H - pad * 2, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 88 }).toFile(`${OUT}/${id}.webp`);
}
// 장비: src/core/loot.ts 의 목록을 esbuild로 묶어 읽는다
const { execSync } = await import('node:child_process');
execSync('npx esbuild src/core/loot.ts --bundle --format=esm --outfile=node_modules/.cache/loot.mjs --log-level=warning');
const { allItemIcons } = await import(new URL('../node_modules/.cache/loot.mjs', import.meta.url));
const gear = allItemIcons();
for (const g of gear) {
  const W = g.size[0] * 128, H = g.size[1] * 128, pad = g.size[0] * g.size[1] === 1 ? 8 : 12;
  const buf = await fitGear(g.icon, g.mat, W - pad * 2, H - pad * 2);
  await sharp(buf).resize(W - pad * 2, H - pad * 2, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 90 }).toFile(`${OUT}/${g.id}.webp`);
}
console.log('icons', Object.keys(SKILLS).length + Object.keys(ITEMS).length + gear.length);
