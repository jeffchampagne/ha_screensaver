// Original geometric stand-ins. Not photographs, and not copied from anywhere.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/photos");
fs.mkdirSync(out, { recursive: true });

function svg(width, height, body) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
${body}
</svg>
`;
}

const files = {
  "cabin.svg": svg(900, 1600, `
  <defs>
    <linearGradient id="cabin-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#14233f"/>
      <stop offset="48%" stop-color="#3d4f73"/>
      <stop offset="78%" stop-color="#d08a62"/>
      <stop offset="100%" stop-color="#f0c39a"/>
    </linearGradient>
  </defs>
  <rect width="900" height="1600" fill="url(#cabin-sky)"/>
  <circle cx="640" cy="280" r="54" fill="#f3e6cf"/>
  <path fill="#243044" d="M0 980 L180 760 L340 980 L520 700 L760 1040 L900 860 L900 1600 L0 1600 Z"/>
  <path fill="#1a2433" d="M0 1120 L140 980 L300 1160 L480 900 L700 1220 L900 1040 L900 1600 L0 1600 Z"/>
  <path fill="#2a211c" d="M300 1240 L470 1080 L640 1240 L640 1420 L300 1420 Z"/>
  <rect x="430" y="1288" width="70" height="132" fill="#14110f"/>
  <rect x="348" y="1280" width="36" height="28" fill="#e6c27a"/>
  <rect x="520" y="1280" width="36" height="28" fill="#e6c27a"/>
  <rect x="0" y="1420" width="900" height="180" fill="#1c1816"/>
`),
  "orchard.svg": svg(1180, 1000, `
  <defs>
    <linearGradient id="orchard-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f2d7a2"/>
      <stop offset="55%" stop-color="#e7a56a"/>
      <stop offset="100%" stop-color="#8c4e3a"/>
    </linearGradient>
  </defs>
  <rect width="1180" height="1000" fill="url(#orchard-sky)"/>
  <circle cx="790" cy="250" r="64" fill="#fff1d2"/>
  <g fill="#6e8f4e">
    <ellipse cx="160" cy="430" rx="70" ry="46"/>
    <ellipse cx="300" cy="470" rx="80" ry="50"/>
    <ellipse cx="450" cy="440" rx="74" ry="48"/>
    <ellipse cx="610" cy="480" rx="86" ry="52"/>
    <ellipse cx="780" cy="450" rx="78" ry="48"/>
    <ellipse cx="960" cy="490" rx="90" ry="54"/>
    <ellipse cx="220" cy="620" rx="100" ry="58"/>
    <ellipse cx="460" cy="650" rx="110" ry="62"/>
    <ellipse cx="720" cy="630" rx="108" ry="60"/>
    <ellipse cx="980" cy="670" rx="120" ry="66"/>
  </g>
  <g fill="#3f5a32">
    <rect x="150" y="470" width="14" height="90"/>
    <rect x="292" y="510" width="16" height="100"/>
    <rect x="442" y="480" width="14" height="90"/>
    <rect x="600" y="520" width="16" height="110"/>
    <rect x="772" y="490" width="14" height="100"/>
    <rect x="952" y="530" width="16" height="120"/>
  </g>
  <path fill="#6a3b2c" d="M0 760 C200 700 400 820 600 760 C820 690 1000 820 1180 740 L1180 1000 L0 1000 Z"/>
`),
  "harbor.svg": svg(1180, 1000, `
  <defs>
    <linearGradient id="harbor-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#6e8eae"/>
      <stop offset="42%" stop-color="#e7b48a"/>
      <stop offset="70%" stop-color="#1d3a52"/>
      <stop offset="100%" stop-color="#102433"/>
    </linearGradient>
  </defs>
  <rect width="1180" height="1000" fill="url(#harbor-sky)"/>
  <circle cx="860" cy="210" r="64" fill="#f6e2c4"/>
  <path fill="#163044" d="M0 560 C180 520 260 600 420 560 C620 510 760 600 980 540 C1080 512 1140 530 1180 520 L1180 1000 L0 1000 Z"/>
  <g fill="#0e1c28">
    <rect x="180" y="500" width="18" height="220"/>
    <rect x="360" y="530" width="16" height="200"/>
    <rect x="540" y="490" width="18" height="240"/>
    <rect x="760" y="520" width="16" height="210"/>
  </g>
  <path fill="#c9844a" d="M640 640 L860 600 L900 680 L680 710 Z"/>
  <rect x="820" y="560" width="8" height="90" fill="#1b1b1b"/>
  <path fill="#d7e4ee" d="M80 700 C200 680 280 730 400 700 C560 660 700 740 900 690 C1020 660 1100 700 1180 680 L1180 760 C1000 790 860 730 700 770 C520 820 360 740 180 780 C100 796 40 770 0 760 Z" opacity="0.35"/>
`),
  "meadow.svg": svg(1920, 1080, `
  <defs>
    <linearGradient id="meadow-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1d3f78"/>
      <stop offset="46%" stop-color="#87a0c4"/>
      <stop offset="72%" stop-color="#f0b27a"/>
      <stop offset="100%" stop-color="#f6d7b0"/>
    </linearGradient>
  </defs>
  <rect width="1920" height="1080" fill="url(#meadow-sky)"/>
  <circle cx="420" cy="250" r="78" fill="#f7efd8"/>
  <path fill="#2c3a4a" d="M0 700 C240 640 360 760 560 700 C820 620 980 760 1280 680 C1500 630 1700 720 1920 660 L1920 1080 L0 1080 Z"/>
  <path fill="#1c2833" d="M0 820 C300 760 480 880 760 820 C1100 740 1400 900 1920 800 L1920 1080 L0 1080 Z"/>
  <rect x="1180" y="760" width="18" height="70" fill="#142018"/>
  <path fill="#142018" d="M1100 830 L1189 700 L1278 830 Z"/>
`),
  "door.svg": svg(900, 1200, `
  <rect width="900" height="1200" fill="#c4894e"/>
  <rect x="70" y="40" width="760" height="1040" fill="#e7b56a"/>
  <rect x="110" y="80" width="310" height="400" fill="#f3d7a2"/>
  <rect x="470" y="80" width="310" height="400" fill="#f6e2c0"/>
  <rect x="110" y="530" width="310" height="400" fill="#d9a15c"/>
  <rect x="470" y="530" width="310" height="400" fill="#e0b074"/>
  <rect x="430" y="860" width="28" height="90" fill="#6a5030"/>
  <rect x="0" y="1080" width="900" height="120" fill="#241c18"/>
`),
  "lane.svg": svg(900, 1200, `
  <defs>
    <linearGradient id="lane-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#10182a"/>
      <stop offset="100%" stop-color="#24344a"/>
    </linearGradient>
  </defs>
  <rect width="900" height="1200" fill="url(#lane-sky)"/>
  <rect x="40" y="180" width="200" height="620" fill="#1a2433"/>
  <rect x="250" y="80" width="160" height="720" fill="#152033"/>
  <rect x="430" y="240" width="180" height="560" fill="#1c2838"/>
  <rect x="630" y="140" width="230" height="660" fill="#121a28"/>
  <g fill="#e6c98a">
    <rect x="80" y="240" width="28" height="22"/>
    <rect x="140" y="300" width="28" height="22"/>
    <rect x="80" y="380" width="28" height="22"/>
    <rect x="280" y="160" width="26" height="20"/>
    <rect x="330" y="240" width="26" height="20"/>
    <rect x="280" y="340" width="26" height="20"/>
    <rect x="470" y="300" width="30" height="22"/>
    <rect x="530" y="400" width="30" height="22"/>
    <rect x="680" y="220" width="28" height="22"/>
    <rect x="750" y="320" width="28" height="22"/>
    <rect x="680" y="420" width="28" height="22"/>
  </g>
  <circle cx="210" cy="860" r="16" fill="#f2e2b6"/>
  <circle cx="690" cy="840" r="16" fill="#f2e2b6"/>
  <rect x="202" y="860" width="16" height="180" fill="#2a241c"/>
  <rect x="682" y="840" width="16" height="200" fill="#2a241c"/>
  <path fill="#121820" d="M0 980 L450 860 L900 1000 L900 1200 L0 1200 Z"/>
  <path fill="#d9d3c4" d="M430 1000 L470 1000 L520 1180 L380 1180 Z" opacity="0.35"/>
`),
  "dunes.svg": svg(2400, 1200, `
  <defs>
    <linearGradient id="dune-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f4d7b0"/>
      <stop offset="100%" stop-color="#e7a37a"/>
    </linearGradient>
  </defs>
  <rect width="2400" height="1200" fill="url(#dune-sky)"/>
  <circle cx="1880" cy="260" r="70" fill="#fff6e8"/>
  <path fill="#e0b07a" d="M0 620 C300 520 520 760 860 640 C1200 520 1400 760 1760 620 C2000 530 2200 680 2400 600 L2400 1200 L0 1200 Z"/>
  <path fill="#c4845a" d="M0 820 C360 700 640 940 1040 800 C1460 650 1700 920 2100 780 C2260 730 2360 800 2400 770 L2400 1200 L0 1200 Z"/>
  <path fill="#a8643e" d="M0 980 C400 900 700 1080 1200 960 C1700 840 2000 1040 2400 940 L2400 1200 L0 1200 Z"/>
`),
  "ridge.svg": svg(1920, 1080, `
  <defs>
    <linearGradient id="ridge-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#16324f"/>
      <stop offset="55%" stop-color="#4e6d86"/>
      <stop offset="100%" stop-color="#d7c2a4"/>
    </linearGradient>
  </defs>
  <rect width="1920" height="1080" fill="url(#ridge-sky)"/>
  <circle cx="300" cy="180" r="46" fill="#f4edd8"/>
  <path fill="#243848" d="M0 560 L260 340 L520 560 L860 280 L1280 620 L1600 400 L1920 560 L1920 700 L0 700 Z"/>
  <rect x="0" y="700" width="1920" height="380" fill="#1d4a55"/>
  <path fill="#163f49" d="M0 700 L260 860 L520 700 L860 900 L1280 700 L1600 820 L1920 700 L1920 780 L1600 900 L1280 780 L860 980 L520 780 L260 940 L0 780 Z" opacity="0.55"/>
`),
};

for (const [name, contents] of Object.entries(files)) {
  fs.writeFileSync(path.join(out, name), contents);
  console.log(name);
}
