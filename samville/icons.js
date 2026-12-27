// One icon set for the whole HUD: bold white glyphs on 40×40, with soft dark details, so buttons,
// the weapon wheel, the action bubble and notifications all look like one designed game instead of emoji.
const D = 'fill="#2b2140" fill-opacity=".28"', S = (w = 4) => `fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
export const IC = {
  bow: `<path d="M10 4c14 4 20 14 20 32" ${S(4)}/><path d="M10 4L30 36" stroke="#fff" stroke-width="1.6"/><path d="M4 30L28 10" ${S(3)}/><path d="M28 10l-7 1 6 6z"/>`,
  magnet: `<path d="M8 6h8v14a4 4 0 0 0 8 0V6h8v14a12 12 0 0 1-24 0z"/><rect x="8" y="6" width="8" height="6" ${D}/><rect x="24" y="6" width="8" height="6" ${D}/>`,
  // ---- paint toys ----
  splat: `<path d="M6 17h18l4-4h6v12h-6l-4-4H6z"/><rect x="9" y="21" width="6" height="11" rx="2"/><circle cx="36" cy="10" r="3"/><circle cx="37" cy="29" r="2.5"/><circle cx="34" cy="19" r="2"/>`,
  roller: `<rect x="4" y="5" width="30" height="12" rx="6"/><path d="M34 11h3v10H20v6" ${S(3.5)}/><rect x="17" y="26" width="6" height="11" rx="2"/>`,
  bomb: `<path d="M20 9c7 0 13 6 13 14s-6 13-13 13S7 31 7 23 13 9 20 9z"/><path d="M20 9V4M16 4h8" ${S(3.5)}/><circle cx="15" cy="20" r="3" ${D}/>`,
  charger: `<path d="M3 23h24l4-3h6v6h-6l-4-3" /><rect x="3" y="17" width="26" height="6" rx="2"/><rect x="9" y="23" width="5" height="10" rx="2"/><path d="M29 12l3-4M33 14l4-3" ${S(3)}/>`,
  // ---- map ----
  pin: `<path d="M20 38S7 24 7 15a13 13 0 0 1 26 0c0 9-13 23-13 23z"/><circle cx="20" cy="15" r="5" ${D}/>`,
  bolt: `<path d="M23 2L7 23h11l-3 15 18-22H21z"/>`,
  mountain: `<path d="M2 34L15 10l7 11 4-6 12 19z"/><path d="M15 10l-4 7 4-2 3 3z" ${D}/>`,
  tree: `<path d="M20 2L7 20h7L6 30h28l-8-10h7z"/><rect x="17" y="29" width="6" height="9" rx="1"/>`,
  sun: `<circle cx="20" cy="20" r="8"/><path d="M20 3v5M20 32v5M3 20h5M32 20h5M8 8l3.5 3.5M28.5 28.5L32 32M8 32l3.5-3.5M28.5 11.5L32 8" ${S(3.5)}/>`,
  home: `<path d="M4 20L20 5l16 15h-5v15H9V20z"/><rect x="16" y="24" width="8" height="11" ${D}/>`,
  plus: `<path d="M20 7v26M7 20h26" ${S(6)}/>`,
  minus: `<path d="M7 20h26" ${S(6)}/>`,
  me: `<circle cx="20" cy="20" r="6"/><circle cx="20" cy="20" r="13" ${S(3.5)}/><path d="M20 2v6M20 32v6M2 20h6M32 20h6" ${S(3.5)}/>`,
  close: `<path d="M9 9l22 22M31 9L9 31" ${S(6)}/>`,
  map: `<path d="M3 8l11-4 12 4 11-4v28l-11 4-12-4-11 4z"/><path d="M14 4v28M26 8v28" stroke="#2b2140" stroke-opacity=".3" stroke-width="2.5"/>`,
  // ---- toys / weapons ----
  grab: `<path d="M9 8h7v13a4 4 0 0 0 8 0V8h7v13a11 11 0 0 1-22 0z"/><rect x="9" y="6" width="7" height="6" rx="1.5" fill="#ff5b7a"/><rect x="24" y="6" width="7" height="6" rx="1.5" fill="#ff5b7a"/><path d="M3 30l4-2M37 30l-4-2M20 38v-4" ${S(2.5)}/>`,
  balls: `<circle cx="13" cy="24" r="8"/><circle cx="27" cy="27" r="6.5"/><circle cx="25" cy="11" r="6"/><circle cx="10.5" cy="21.5" r="2.5" fill="#fff" fill-opacity=".9"/><path d="M8 30a8 8 0 0 0 11-1" ${S(2)} stroke="#2b2140" stroke-opacity=".25"/>`,
  bubble: `<circle cx="22" cy="18" r="11" fill-opacity=".35"/><circle cx="22" cy="18" r="11" ${S(2.5)}/><circle cx="10" cy="31" r="4.5" ${S(2)}/><circle cx="31" cy="33" r="3" ${S(2)}/><ellipse cx="18" cy="13" rx="3" ry="2" ${D}/>`,
  balloon: `<ellipse cx="20" cy="15" rx="10" ry="12"/><path d="M18 27h4l-2 3z"/><path d="M20 30c-3 3 3 5 0 9" ${S(2.5)}/><ellipse cx="16" cy="10" rx="2.5" ry="4" ${D}/>`,
  rope: `<path d="M8 8h13a6 6 0 0 1 0 12H8z"/><rect x="18" y="12" width="15" height="4" rx="2"/><path d="M33 14c4 0 4 7 0 9s-6 9-14 9-9 5-9 5" ${S(3)}/>`,
  pad: `<ellipse cx="20" cy="15" rx="15" ry="6"/><ellipse cx="20" cy="15" rx="10" ry="3" ${D}/><path d="M9 19l-3 13M31 19l3 13M16 21l-1 9M24 21l1 9" ${S(3)}/><path d="M20 3v5M15 5l2 3M25 5l-2 3" ${S(2.5)}/>`,
  rocket: `<path d="M20 3c6 5 8 12 8 20H12c0-8 2-15 8-20z"/><circle cx="20" cy="14" r="3.5" fill="#3fb8ff"/><path d="M12 18l-5 8h5zM28 18l5 8h-5z"/><path d="M16 25h8l-2 6h-4z" fill="#ffd23f"/><path d="M18 31l2 7 2-7z" fill="#ff8a3d"/>`,
  air: `<path d="M4 13h21a5 5 0 1 0-5-5M4 21h29a5 5 0 1 1-5 5M4 29h15" ${S(4)}/>`,
  tornado: `<path d="M5 7h30M9 14h22M13 21h15M16 28h9M18 35h4" ${S(4.5)}/><path d="M9 7c6 3 16 3 22 0" ${S(2)} stroke="#2b2140" stroke-opacity=".25"/>`,
  // ---- actions ----
  door: `<rect x="10" y="4" width="20" height="33" rx="3"/><rect x="13" y="8" width="14" height="10" rx="1.5" ${D}/><circle cx="25" cy="23" r="2" fill="#2b2140" fill-opacity=".5"/>`,
  exit: `<path d="M6 5h15v30H6z"/><path d="M20 20h15M29 13l7 7-7 7" ${S(4)}/><circle cx="17" cy="21" r="1.8" fill="#2b2140" fill-opacity=".5"/>`,
  car: `<path d="M3 25v-5c0-2 1-3 3-3l5-6c1-1 2-2 4-2h10c2 0 3 1 4 2l4 6c3 0 4 1 4 3v5z"/><path d="M13 17l3-4h4v4zM23 17v-4h3l3 4z" fill="#3fb8ff"/><circle cx="11" cy="27" r="5"/><circle cx="29" cy="27" r="5"/><circle cx="11" cy="27" r="2" ${D}/><circle cx="29" cy="27" r="2" ${D}/>`,
  moto: `<circle cx="9" cy="27" r="6" ${S(3.5)}/><circle cx="31" cy="27" r="6" ${S(3.5)}/><path d="M9 27l7-9h10l5 9M24 18l3-7h5" ${S(3.5)}/><path d="M14 16h12l-2 5h-9z"/>`,
  bike: `<circle cx="9" cy="26" r="7" ${S(3)}/><circle cx="31" cy="26" r="7" ${S(3)}/><path d="M9 26l7-12h11M16 14l5 12h-12M27 14l4 12M14 10h5M25 9l2 5" ${S(3)}/>`,
  truck: `<path d="M2 8h22v19H2z"/><path d="M24 14h8l6 7v6H24z"/><path d="M27 16h4l3 4h-7z" fill="#3fb8ff"/><circle cx="10" cy="29" r="4.5"/><circle cx="31" cy="29" r="4.5"/>`,
  wave: `<path d="M13 22V9a2.5 2.5 0 0 1 5 0v10V6a2.5 2.5 0 0 1 5 0v13V8a2.5 2.5 0 0 1 5 0v14 0-8a2.5 2.5 0 0 1 5 0v11c0 8-5 13-12 13-5 0-8-3-11-7l-5-7a2.5 2.5 0 0 1 4-3z"/><path d="M4 9c1-3 3-5 6-6M3 15c-1-2 0-4 1-5" ${S(2.5)}/>`,
  paw: `<ellipse cx="20" cy="27" rx="9" ry="7.5"/><ellipse cx="9" cy="17" rx="3.5" ry="4.5"/><ellipse cx="16" cy="10" rx="3.5" ry="4.5"/><ellipse cx="24" cy="10" rx="3.5" ry="4.5"/><ellipse cx="31" cy="17" rx="3.5" ry="4.5"/>`,
  dance: `<path d="M15 31V9l17-4v21" ${S(4)}/><circle cx="11" cy="31" r="5"/><circle cx="28" cy="27" r="5"/><path d="M15 15l17-4" ${S(4)}/>`,
  tennis: `<ellipse cx="17" cy="15" rx="10" ry="12" transform="rotate(-35 17 15)" ${S(3.5)}/><path d="M11 10l12 10M9 17l9 8M16 7l9 8" ${S(1.6)}/><path d="M24 25l9 10" ${S(5)}/><circle cx="32" cy="9" r="5" fill="#d8ff3a"/>`,
  icecream: `<path d="M12 18h16l-8 20z" fill="#f5c46e"/><circle cx="15" cy="14" r="6"/><circle cx="25" cy="14" r="6" fill="#ff9fc6"/><circle cx="20" cy="8" r="6" fill="#fff0a8"/>`,
  talk: `<path d="M6 7h28a3 3 0 0 1 3 3v15a3 3 0 0 1-3 3H17l-8 7v-7H6a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3z"/><circle cx="13" cy="17.5" r="2.3" ${D}/><circle cx="20" cy="17.5" r="2.3" ${D}/><circle cx="27" cy="17.5" r="2.3" ${D}/>`,
  gift: `<rect x="5" y="15" width="30" height="21" rx="2"/><rect x="3" y="11" width="34" height="7" rx="2"/><rect x="18" y="11" width="4" height="25" fill="#ff5b7a"/><path d="M20 11c-4-7-11-6-9-1 1 2 5 2 9 1zM20 11c4-7 11-6 9-1-1 2-5 2-9 1z" fill="#ff5b7a"/>`,
  flag: `<path d="M8 5v32" ${S(4)}/><path d="M10 6h24l-5 7 5 7H10z"/><path d="M14 6h5v4h-5zM24 6h5v4h-5zM19 10h5v4h-5zM14 14h5v4h-5zM24 14h5v4h-5z" ${D}/>`,
  heart: `<path d="M20 35S5 26 5 15a8 8 0 0 1 15-4 8 8 0 0 1 15 4c0 11-15 20-15 20z"/>`,
  star: `<path d="M20 3l5 11 12 1-9 8 3 12-11-7-11 7 3-12-9-8 12-1z"/>`,
  hand: `<path d="M10 21V12a3 3 0 0 1 6 0v6V8a3 3 0 0 1 6 0v10V10a3 3 0 0 1 6 0v11 0-4a3 3 0 0 1 6 0v7c0 8-5 13-12 13-6 0-9-4-12-8z"/>`,
  photo: `<path d="M4 12h8l3-4h10l3 4h8v21H4z"/><circle cx="20" cy="22" r="7" fill="#3fb8ff"/><circle cx="20" cy="22" r="3" fill="#fff"/>`,
  shop: `<path d="M8 13h24l2 23H6z"/><path d="M14 16V11a6 6 0 0 1 12 0v5" ${S(3)}/>`,
  pizza: `<path d="M20 37L4 8c10-5 22-5 32 0z" fill="#ffd27a"/><path d="M6 10c9-4 19-4 28 0" ${S(4)} stroke="#e8a04a"/><circle cx="16" cy="16" r="3" fill="#ff5b5b"/><circle cx="24" cy="17" r="3" fill="#ff5b5b"/><circle cx="20" cy="25" r="2.6" fill="#ff5b5b"/>`,
  fire: `<path d="M20 3c2 7 11 11 11 21a11 11 0 0 1-22 0c0-6 3-9 5-11 0 4 2 6 4 6-2-6 0-12 2-16z"/><path d="M20 22c2 3 5 4 5 8a5 5 0 0 1-10 0c0-3 3-5 5-8z" fill="#ffd23f"/>`,
  dog: `<path d="M8 12c0-4 3-6 5-6l3 6h8l3-6c2 0 5 2 5 6l-2 6c1 2 2 4 2 7 0 7-5 11-12 11S8 32 8 25c0-3 1-5 2-7z"/><circle cx="15" cy="21" r="2" fill="#2b2140"/><circle cx="25" cy="21" r="2" fill="#2b2140"/><ellipse cx="20" cy="27" rx="3" ry="2.2" fill="#2b2140"/>`,
  taxi: `<rect x="15" y="4" width="10" height="5" rx="1.5" fill="#ffd23f"/><path d="M3 27v-5c0-2 1-3 3-3l5-6c1-1 2-2 4-2h10c2 0 3 1 4 2l4 6c3 0 4 1 4 3v5z"/><circle cx="11" cy="29" r="4.5"/><circle cx="29" cy="29" r="4.5"/>`,
  prank: `<path d="M6 16h20v7H12v8H6z"/><path d="M26 17h10v4H26z" fill="#3fb8ff"/><circle cx="34" cy="12" r="2" fill="#3fb8ff"/><circle cx="37" cy="7" r="1.5" fill="#3fb8ff"/>`,
  party: `<path d="M6 35l7-22 15 15z"/><path d="M11 22l8 8M9 28l4 4" ${S(2.5)} stroke="#ff5b7a"/><circle cx="26" cy="8" r="2.6"/><circle cx="33" cy="15" r="2.6"/><circle cx="21" cy="4" r="2"/><path d="M27 22c4-3 7-3 9-1M19 12c-1-4 0-6 3-8" ${S(2.5)}/>`,
  message: `<rect x="3" y="8" width="34" height="24" rx="4"/><path d="M5 11l15 11 15-11" ${S(3)} stroke="#2b2140" stroke-opacity=".3"/>`,
  heli: `<ellipse cx="17" cy="23" rx="11" ry="8"/><path d="M27 21h11v4H27z"/><path d="M36 17v12" ${S(3)}/><path d="M3 12h30M18 12v6" ${S(3)}/><path d="M11 21a6 5 0 0 1 9-3v8h-9z" fill="#3fb8ff"/><path d="M10 33h16M13 31v2M23 31v2" ${S(2.5)}/>`,
  plane: `<path d="M20 3c2 0 3 2 3 5v8l13 7v4l-13-3v8l4 3v3l-7-2-7 2v-3l4-3v-8l-13 3v-4l13-7V8c0-3 1-5 3-5z"/><path d="M18 9h4v4h-4z" fill="#3fb8ff"/>`,
  drone: `<rect x="14" y="16" width="12" height="9" rx="3"/><path d="M14 18L7 11M26 18l7-7M14 23l-7 7M26 23l7 7" ${S(3)}/><ellipse cx="7" cy="11" rx="6" ry="2" /><ellipse cx="33" cy="11" rx="6" ry="2"/><ellipse cx="7" cy="30" rx="6" ry="2"/><ellipse cx="33" cy="30" rx="6" ry="2"/><circle cx="20" cy="22" r="2.4" fill="#3fb8ff"/>`,
  fish: `<path d="M4 20c7-9 18-11 26-4l6-6v20l-6-6c-8 7-19 5-26-4z"/><circle cx="12" cy="18" r="2.4" fill="#2b2140"/><path d="M20 13c2 4 2 10 0 14" ${S(2.5)} stroke="#2b2140" stroke-opacity=".3"/>`,
  buoy: `<circle cx="20" cy="20" r="15"/><circle cx="20" cy="20" r="7" fill="#2b2140" fill-opacity=".25"/><path d="M9 9l6 6M31 9l-6 6M9 31l6-6M31 31l-6-6" ${S(5)} stroke="#ff3b4d"/>`,
  down: `<path d="M20 6v24M10 21l10 10 10-10" ${S(5)}/>`,
  // ---- tennis shots ----
  topspin: `<path d="M8 28C8 14 18 8 30 10" ${S(4.5)}/><path d="M27 4l6 6-7 5" ${S(4.5)}/><circle cx="12" cy="32" r="5" fill="#d8ff3a"/>`,
  slice: `<path d="M6 12c10-4 22 0 26 12" ${S(4.5)}/><path d="M26 25l6 0 1-7" ${S(4.5)}/><circle cx="9" cy="9" r="5" fill="#d8ff3a"/>`,
  lob: `<path d="M4 34C8 6 32 6 36 34" ${S(4.5)}/><circle cx="20" cy="9" r="5" fill="#d8ff3a"/>`,
  // ---- faces for the honour meter ----
  angel: `<circle cx="20" cy="22" r="14"/><ellipse cx="20" cy="5" rx="9" ry="2.6" fill="none" stroke="#ffd23f" stroke-width="2.5"/><circle cx="15" cy="20" r="2" fill="#2b2140"/><circle cx="25" cy="20" r="2" fill="#2b2140"/><path d="M14 26c3 4 9 4 12 0" ${S(2.5)} stroke="#2b2140"/>`,
  smile: `<circle cx="20" cy="20" r="15"/><circle cx="15" cy="17" r="2.2" fill="#2b2140"/><circle cx="25" cy="17" r="2.2" fill="#2b2140"/><path d="M13 24c3 4 11 4 14 0" ${S(2.5)} stroke="#2b2140"/>`,
  imp: `<circle cx="20" cy="22" r="14"/><path d="M8 13L6 3l9 6M32 13l2-10-9 6"/><path d="M13 17l5 2M27 17l-5 2" ${S(2.5)} stroke="#2b2140"/><path d="M13 27c4-2 10-2 14 0" ${S(2.5)} stroke="#2b2140"/>`,
};
// the game still names icons with emoji in many places; this turns them into drawn icons
const EMO = {
  '🚪': 'door', '🚗': 'car', '🏍️': 'moto', '🚲': 'bike', '🚚': 'truck', '👋': 'wave', '🐾': 'paw', '💃': 'dance', '🎾': 'tennis', '🍦': 'icecream', '💬': 'talk',
  '🎁': 'gift', '🏁': 'flag', '❤️': 'heart', '⭐': 'star', '🍕': 'pizza', '🔥': 'fire', '🐶': 'dog', '🚕': 'taxi', '😈': 'prank', '🎉': 'party', '📷': 'photo', '🛍️': 'shop',
  '🎣': 'fish', '🛟': 'buoy', '🚁': 'heli', '✈️': 'plane', '🛸': 'drone', '🧲': 'grab', '🔴': 'balls', '🎈': 'balloon', '🫧': 'bubble', '🪢': 'rope', '🟣': 'pad', '🎆': 'rocket', '💨': 'air', '🌪️': 'tornado', '✋': 'hand', '📍': 'pin',
};
export const iconId = k => IC[k] ? k : EMO[k] || null;
export function iconSvg(k, color = '#fff') { const id = iconId(k); if (!id) return null; return `<svg viewBox="0 0 40 40" fill="${color}" aria-hidden="true">${IC[id]}</svg>`; }
// a drawn icon as an image (for canvas sprites), cached
const imgs = new Map();
export function iconImage(k, color = '#fff', onload) {
  const id = iconId(k); if (!id) return null; const key = id + color;
  let im = imgs.get(key);
  if (!im) {
    // go through the HTML parser first: it forgives repeated attributes that would break a strict SVG image
    const d = document.createElement('div'); d.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="160" height="160" fill="${color}">${IC[id]}</svg>`;
    im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(d.firstChild)); imgs.set(key, im);
  }
  if (!im.complete && onload) im.addEventListener('load', onload, { once: true });
  return im;
}
