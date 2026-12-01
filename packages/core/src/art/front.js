// Front-facing, detailed character illustration (anime cel style).
//
// Canvas 1000 x 1500, figure centred on x=500, feet on y~1455. Line art with
// a dark outline, flat base colours and cel-shadow shapes, so the same
// figure reads at 4K and as a wallet thumbnail.

import { css, shade, tint, hsl } from '../util/color.js';

const LINE = '#16120f';
const n = (x) => Math.round(x * 10) / 10;
const pts = (a) => a.map(([x, y]) => `${n(x)},${n(y)}`).join(' ');
const poly = (a, fill, extra = '') => `<polygon points="${pts(a)}" fill="${fill}" stroke="${LINE}" stroke-width="3.5" stroke-linejoin="round" ${extra}/>`;
const shadowPoly = (a, fill, op = 1) => `<polygon points="${pts(a)}" fill="${fill}" opacity="${op}"/>`;
const line = (d, w = 2.5, col = LINE, op = 1) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"/>`;
const pathF = (d, fill, sw = 3.5) => `<path d="${d}" fill="${fill}" stroke="${LINE}" stroke-width="${sw}" stroke-linejoin="round"/>`;

/** Mirror a polygon about x=500. */
const mir = (a) => a.map(([x, y]) => [1000 - x, y]);

function hair(st) {
  const col = css(st.hair), dark = css(shade(st.hair, 1.6)), hi = css(tint(st.hair, 2.2));
  // Back mass: spiky outline around the skull.
  const back = [];
  const N = 15;
  for (let i = 0; i <= N; i++) {
    const a = Math.PI * (0.92 + (i / N) * 1.16);
    const r = i % 2 ? 106 : 128 + ((i * 29) % 13);
    back.push([500 + Math.cos(a) * r * 0.98, 196 + Math.sin(a) * r * 0.92]);
  }
  back.push([590, 250], [578, 236], [422, 236], [410, 250]);
  // Fringe: locks hanging over the forehead.
  const fringe = [[412, 168], [424, 214], [436, 176], [448, 222], [462, 180], [478, 214], [490, 176], [506, 210], [520, 174], [536, 214], [548, 178], [562, 218], [574, 172], [588, 206], [590, 150], [500, 118], [410, 150]];
  // Side locks in front of the ears.
  const sideL = [[414, 170], [404, 238], [420, 262], [426, 200]];
  const sideR = mir(sideL);
  return {
    back: poly(back, col),
    front: pathF('M412 196 Q404 98 500 92 Q596 98 588 196 L574 168 Q560 132 500 128 Q440 132 426 168Z', col) + poly(fringe, col) + poly(sideL, col) + poly(sideR, col)
      + line('M452 132 Q480 122 506 128', 5, hi, 0.55) + line('M522 132 Q546 140 560 152', 4, hi, 0.45)
      + shadowPoly([[430, 186], [448, 222], [462, 180]], dark, 0.6) + shadowPoly([[536, 214], [548, 178], [562, 218]], dark, 0.6),
  };
}

function face(st) {
  const skin = css(st.color), skinSh = css(shade(st.color, 1.18)), blush = css(hsl(st.color.h, Math.min(60, st.color.s + 20), st.color.l - 8));
  const eye = css(st.eyeColor), eyeDark = css(shade(st.eyeColor, 1.8));
  const head = `M420 176 Q418 268 452 300 Q476 320 500 322 Q524 320 548 300 Q582 268 580 176 Q578 108 500 106 Q422 108 420 176Z`;
  const ears = `<ellipse cx="418" cy="232" rx="12" ry="25" fill="${skin}" stroke="${LINE}" stroke-width="3"/><ellipse cx="582" cy="232" rx="12" ry="25" fill="${skin}" stroke="${LINE}" stroke-width="3"/>`;
  const one = (cx, flip) => {
    const s = flip ? -1 : 1, X = (dx) => cx + dx * s;
    return `<path d="M${X(-24)} ${226} Q${X(-4)} ${210} ${X(22)} ${218} Q${X(4)} ${238} ${X(-24)} ${226}Z" fill="#fbf8f4"/>
      <circle cx="${X(0)}" cy="225" r="11.5" fill="${eye}"/><path d="M${X(-11)} 222 A11.5 11.5 0 0 1 ${X(11)} 222Z" fill="${eyeDark}"/>
      <circle cx="${X(0)}" cy="226" r="4.6" fill="#120c0a"/><circle cx="${X(-4)}" cy="221" r="3" fill="#fff"/><circle cx="${X(4)}" cy="230" r="1.5" fill="#fff" opacity=".8"/>
      ${line(`M${X(-27)} 228 Q${X(-6)} 207 ${X(25)} 215`, 5.5)}${line(`M${X(-18)} 235 Q${X(0)} 240 ${X(16)} 233`, 1.8, LINE, 0.7)}
      ${line(`M${X(-25)} 207 L${X(21)} 201`, 5)}`;
  };
  const glow = st.glowEyes ? `<g opacity="${st.glowEyes * 0.5}"><circle cx="466" cy="225" r="20" fill="${eye}" filter="url(#soft)"/><circle cx="534" cy="225" r="20" fill="${eye}" filter="url(#soft)"/></g>` : '';
  const scar = st.scar ? line('M552 258 L566 268 M548 266 L560 276', 2.2, css(shade(st.color, 1.5)), 0.9) : '';
  return {
    neck: pathF('M470 296 L470 346 L530 346 L530 296Z', skin, 3) + shadowPoly([[470, 300], [530, 300], [530, 322], [500, 330], [470, 322]], skinSh),
    head: ears + pathF(head, skin) + shadowPoly([[422, 176], [578, 176], [576, 196], [500, 190], [424, 196]], skinSh, 0.9)
      + one(466, false) + one(534, true) + glow
      + line('M502 246 L497 262 L505 263', 2.2, css(shade(st.color, 1.4))) + line('M486 290 Q500 287 514 291', 2.6)
      + `<ellipse cx="452" cy="268" rx="13" ry="5" fill="${blush}" opacity=".18"/><ellipse cx="548" cy="268" rx="13" ry="5" fill="${blush}" opacity=".18"/>` + scar,
  };
}

/**
 * Full-body front view. `st` uses the cast style fields
 * (color, hair, eyeColor, coat, coatLong, shirt, collar, belt, buckle, pants, cuffs, boots, scar).
 */
export function drawFront(st) {
  const coat = css(st.coat ?? st.shirt), coatSh = css(shade(st.coat ?? st.shirt, 1.5)), coatHi = css(tint(st.coat ?? st.shirt, 1.9));
  const lining = css(shade(st.coat ?? st.shirt, 1.9));
  const shirt = css(st.shirt), shirtSh = css(shade(st.shirt, 1.16));
  const pants = css(st.pants), pantsSh = css(shade(st.pants, 1.5)), pantsHi = css(tint(st.pants, 1.8));
  const boot = css(st.boots), bootHi = css(tint(st.boots, 2.4));
  const skin = css(st.color), skinSh = css(shade(st.color, 1.18));
  const metal = css(st.buckle ?? hsl(0, 0, 55));
  const hemY = st.coatLong ? 1110 : 760;
  const H = hair(st), F = face(st);
  const out = [];

  // Coat lining behind the legs.
  if (st.coat) out.push(shadowPoly([[402, 700], [598, 700], [616, hemY - 6], [384, hemY - 6]], lining));

  // Trousers.
  const legL = [[404, 700], [500, 700], [498, 802], [492, 1292], [418, 1292], [406, 820]];
  const legR = mir(legL);
  out.push(poly(legL, pants), poly(legR, pants));
  out.push(shadowPoly([[404, 700], [430, 700], [440, 1292], [418, 1292], [406, 820]], pantsSh, 0.7));
  out.push(shadowPoly([[560, 700], [596, 700], [594, 820], [582, 1292], [554, 1292]], pantsSh, 0.7));
  out.push(line('M456 760 L456 1290', 2, pantsHi, 0.6), line('M544 760 L544 1290', 2, pantsHi, 0.6));
  out.push(line('M498 708 L498 800', 2.2), line('M478 712 Q492 736 498 760', 2, LINE, 0.6));
  // Pocket slits.
  out.push(line('M412 712 L432 780', 2.4), line('M588 712 L568 780', 2.4));
  if (st.cuffs) {
    out.push(poly([[414, 1286], [496, 1286], [497, 1336], [413, 1336]], pants), poly(mir([[414, 1286], [496, 1286], [497, 1336], [413, 1336]]), pants));
    out.push(line('M414 1306 L496 1306', 2, pantsHi, 0.7), line('M504 1306 L586 1306', 2, pantsHi, 0.7));
  }
  // Socks.
  out.push(poly([[424, 1336], [488, 1336], [486, 1372], [426, 1372]], css(shade(st.pants, 1.2))), poly(mir([[424, 1336], [488, 1336], [486, 1372], [426, 1372]]), css(shade(st.pants, 1.2))));
  // Boots.
  const bootL = 'M416 1368 L492 1368 L496 1418 Q500 1452 470 1454 L404 1454 Q388 1452 396 1424 L410 1404Z';
  const bootR = 'M584 1368 L508 1368 L504 1418 Q500 1452 530 1454 L596 1454 Q612 1452 604 1424 L590 1404Z';
  out.push(pathF(bootL, boot), pathF(bootR, boot));
  out.push(line('M398 1440 L496 1440', 3, bootHi, 0.6), line('M602 1440 L504 1440', 3, bootHi, 0.6));
  for (let i = 0; i < 4; i++) {
    const y = 1376 + i * 12;
    out.push(line(`M440 ${y} L472 ${y + 7} M472 ${y} L440 ${y + 7}`, 1.8, bootHi, 0.8), line(`M528 ${y} L560 ${y + 7} M560 ${y} L528 ${y + 7}`, 1.8, bootHi, 0.8));
  }
  out.push(`<ellipse cx="420" cy="1414" rx="10" ry="5" fill="${bootHi}" opacity=".35"/><ellipse cx="580" cy="1414" rx="10" ry="5" fill="${bootHi}" opacity=".35"/>`);

  // Shirt torso.
  out.push(poly([[436, 352], [564, 352], [586, 420], [590, 700], [410, 700], [414, 420]], shirt));
  out.push(shadowPoly([[436, 352], [564, 352], [570, 380], [430, 380]], shirtSh));
  out.push(line('M556 388 L560 690', 2.2, LINE, 0.7), line('M448 404 Q500 452 556 420', 1.8, LINE, 0.45), line('M440 560 Q470 600 470 690', 1.6, LINE, 0.35));
  out.push(`<circle cx="550" cy="396" r="6" fill="${css(hsl(36, 40, 40))}" stroke="${LINE}" stroke-width="2"/>`);
  // Belt.
  if (st.belt) {
    out.push(poly([[408, 686], [592, 686], [592, 718], [408, 718]], css(st.belt)));
    out.push(`<rect x="458" y="682" width="42" height="40" rx="4" fill="none" stroke="${metal}" stroke-width="5"/><rect x="458" y="682" width="42" height="40" rx="4" fill="none" stroke="${LINE}" stroke-width="1.5"/>`);
    out.push(poly([[504, 700], [524, 700], [524, 800], [504, 800]], css(st.belt)), `<rect x="507" y="776" width="14" height="22" fill="none" stroke="${metal}" stroke-width="3"/>`);
  }

  // Coat.
  if (st.coat) {
    const panelL = [[430, 360], [330, 384], [318, 440], [312, 700], [300, hemY], [400, hemY - 6], [416, 720], [426, 482], [412, 420]];
    out.push(poly(panelL, coat), poly(mir(panelL), coat));
    out.push(shadowPoly([[330, 384], [318, 440], [312, 700], [300, hemY], [336, hemY - 2], [344, 700], [348, 440]], coatSh, 0.75));
    out.push(shadowPoly(mir([[330, 384], [318, 440], [312, 700], [300, hemY], [336, hemY - 2], [344, 700], [348, 440]]), coatSh, 0.75));
    out.push(line(`M372 520 Q368 ${hemY * 0.55 + 300} 358 ${hemY - 30}`, 2, coatHi, 0.35), line(`M628 520 Q632 ${hemY * 0.55 + 300} 642 ${hemY - 30}`, 2, coatHi, 0.35));
    if (st.lapels) {
      out.push(poly([[430, 362], [394, 404], [426, 482]], coat), poly(mir([[430, 362], [394, 404], [426, 482]]), coat));
      out.push(line('M398 406 L426 474', 1.6, coatHi, 0.5), line('M602 406 L574 474', 1.6, coatHi, 0.5));
    }
    // Standing collar behind the neck.
    out.push(poly([[438, 376], [422, 322], [446, 330], [458, 372]], coat), poly(mir([[438, 376], [422, 322], [446, 330], [458, 372]]), coat));
  }

  // Arms. Viewer-left arm hangs; viewer-right hand in trouser pocket.
  const sleeve = st.coat ? coat : shirt, sleeveSh = st.coat ? coatSh : shirtSh;
  out.push(poly([[332, 392], [268, 424], [252, 640], [256, 858], [318, 858], [324, 640], [344, 446]], sleeve));
  out.push(shadowPoly([[268, 424], [252, 640], [256, 858], [276, 858], [276, 640], [288, 430]], sleeveSh, 0.8));
  out.push(line('M258 818 L318 818', 2.4), line('M262 830 L282 826', 2, coatHi, 0.6));
  out.push(poly([[262, 858], [314, 858], [312, 874], [264, 874]], shirt));
  out.push(pathF('M266 872 Q260 920 274 950 Q286 966 300 958 Q312 944 312 910 L310 872Z', skin, 3));
  out.push(line('M280 930 Q284 950 290 956 M292 928 Q296 946 300 952', 1.6, css(shade(st.color, 1.4)), 0.8));
  out.push(shadowPoly([[266, 874], [312, 874], [312, 886], [266, 888]], skinSh));
  out.push(poly([[668, 392], [732, 424], [752, 636], [704, 660], [664, 446]], sleeve));
  out.push(poly([[704, 640], [752, 640], [664, 780], [628, 752]], sleeve));
  out.push(shadowPoly([[732, 424], [752, 636], [730, 648], [712, 436]], sleeveSh, 0.8));
  out.push(line('M660 752 L690 772', 2.4), line('M630 750 L612 780', 3));

  // Neck, hair back, head, hair front.
  const HS = 'transform="translate(500 330) scale(0.86) translate(-500 -330)"';
  out.splice(0, 0, `<g ${HS}>${H.back}</g>`);
  out.push(`<g ${HS}>${F.neck}</g>`);
  if (st.collar) {
    out.push(poly([[444, 300], [556, 300], [564, 374], [436, 374]], shirt));
    out.push(shadowPoly([[444, 300], [556, 300], [555, 314], [445, 314]], shirtSh));
    out.push(line('M442 326 Q500 334 558 326', 1.8, LINE, 0.45), line('M440 352 Q500 360 560 352', 1.8, LINE, 0.45));
  }
  out.push(`<g ${HS}>${F.head}${H.front}</g>`);
  return out.join('\n');
}

export const FRONT_DEFS = `<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>`;
