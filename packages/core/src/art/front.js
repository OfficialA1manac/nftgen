// Front-facing character illustration in a modern anime cel style.
//
// Authored in the coordinate space of the user's reference image (848 x 1272)
// and mapped onto a 1000 x 1500 canvas, so the proportions follow the photo:
// ~7.5 heads tall, long legs, long open coat, relaxed stance.
// Every form is a smooth curve with a heavier outer contour, lighter inner
// detail lines, gradient base shading and crisp cel-shadow shapes.

import { css, shade, tint, hsl } from '../util/color.js';

const INK = '#120e0c';
const r1 = (x) => Math.round(x * 100) / 100;

/** Map reference-image space onto the 1000 x 1500 canvas. */
export const FIG_TRANSFORM = 'translate(4.4 0) scale(1.18)';

const shape = (d, fill, w = 3) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const fillOnly = (d, fill, op = 1) => `<path d="${d}" fill="${fill}"${op < 1 ? ` fill-opacity="${op}"` : ''}/>`;
const ink = (d, w = 1.4, op = 0.7, col = INK) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="${op}"/>`;
const mx = (d, axis) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (m, x, y) => `${r1(axis - Number(x))} ${y}`);

/** A tapered, curved hair lock from root to tip. */
function lock([rx, ry], [tx, ty], w, bend) {
  const dx = tx - rx, dy = ty - ry, L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L;
  const mxp = (rx + tx) / 2 + nx * bend * L, myp = (ry + ty) / 2 + ny * bend * L;
  return `M${r1(rx + nx * w)} ${r1(ry + ny * w)}Q${r1(mxp + nx * w * 0.55)} ${r1(myp + ny * w * 0.55)} ${r1(tx)} ${r1(ty)}Q${r1(mxp - nx * w * 0.55)} ${r1(myp - ny * w * 0.55)} ${r1(rx - nx * w)} ${r1(ry - ny * w)}Z`;
}

function defs(st) {
  // Gradients run in figure space so adjoining shapes share one continuous shade.
  const g = (id, a, b, x1, y1, x2, y2) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const coat = st.coat ?? st.shirt;
  return g('fCoat', css(tint(coat, 1.75)), css(tint(coat, 1.1)), 214, 0, 620, 0)
    + g('fSleeve', css(tint(coat, 2.0)), css(tint(coat, 1.25)), 560, 0, 620, 0)
    + g('fShirt', css(tint(st.shirt, 1.04)), css(shade(st.shirt, 1.1)), 330, 0, 508, 0)
    + g('fPants', css(tint(st.pants, 1.5)), css(shade(st.pants, 1.2)), 314, 0, 552, 0)
    + g('fSkin', css(tint(st.color, 1.03)), css(shade(st.color, 1.05)), 0, 60, 0, 200)
    + g('fHair', css(tint(st.hair, 1.35)), css(st.hair), 0, 10, 0, 160)
    + g('fBoot', css(tint(st.boots, 1.9)), css(st.boots), 0, 1100, 0, 1250)
    + `<radialGradient id="fIris" cx=".5" cy=".62" r=".6"><stop offset="0" stop-color="${css(tint(st.eyeColor, 1.35))}"/><stop offset=".6" stop-color="${css(st.eyeColor)}"/><stop offset="1" stop-color="${css(shade(st.eyeColor, 2))}"/></radialGradient>
       <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>`;
}

function hairBack() {
  return shape('M362 118 C350 70 370 26 420 20 C470 16 494 54 482 112 L470 132 L366 132Z', 'url(#fHair)', 3.2);
}

function hairFront(st) {
  const fill = 'url(#fHair)', dark = css(shade(st.hair, 1.5)), hi = css(tint(st.hair, 4.2));
  const locks = [
    // crown spikes
    [[398, 46], [390, 22], 18, -0.14], [[416, 40], [414, 16], 19, -0.1], [[434, 40], [444, 18], 19, 0.1],
    [[452, 48], [468, 32], 16, 0.14], [[466, 64], [482, 58], 13, 0.14], [[472, 84], [486, 90], 11, 0.12],
    [[380, 58], [366, 44], 15, -0.14], [[368, 80], [354, 84], 12, -0.12],
    // fringe over the forehead
    [[378, 70], [374, 116], 9, -0.12], [[392, 66], [392, 108], 9, 0.1], [[404, 64], [404, 120], 9, -0.08],
    [[418, 62], [420, 104], 9, 0.08], [[430, 64], [434, 118], 9, -0.06], [[444, 66], [448, 106], 9, 0.1],
    [[456, 70], [462, 118], 9, -0.1], [[466, 76], [474, 104], 8, 0.08],
    // side locks over the ears
    [[372, 96], [364, 152], 8, 0.06], [[466, 96], [476, 150], 8, -0.06],
  ];
  const body = shape('M360 112 C352 66 374 30 420 26 C466 24 490 60 480 112 C470 84 446 70 420 70 C394 70 370 84 360 112Z', fill, 3);
  const strands = locks.map(([a, b, w, k]) => shape(lock(a, b, w, k), fill, 2.4)).join('');
  const shadow = [[[392, 66], [392, 108], 5, 0.1], [[418, 62], [420, 104], 5, 0.08], [[444, 66], [448, 106], 5, 0.1]]
    .map(([a, b, w, k]) => fillOnly(lock(a, b, w, k), dark, 0.75)).join('');
  const shine = ink('M388 40 Q404 32 420 34', 3.5, 0.55, hi) + ink('M432 34 Q448 36 458 44', 3, 0.45, hi) + ink('M400 48 Q410 44 418 45', 2, 0.4, hi);
  return body + strands + shadow + shine;
}

function face(st) {
  const skin = 'url(#fSkin)', skinSh = css(shade(st.color, 1.2)), line = css(shade(st.color, 2.2));
  const head = 'M372 92 C370 125 374 150 388 170 C398 184 410 192 420 193 C432 191 444 182 454 168 C466 150 468 124 466 92 C462 66 440 56 420 56 C398 56 376 66 372 92Z';
  const earL = 'M375 118 C366 112 361 124 363 136 C365 146 370 150 376 147';
  const out = [];
  out.push(shape(earL + 'Z', skin, 2.6), shape(mx(earL, 838) + 'Z', skin, 2.6));
  out.push(ink('M368 125 C366 132 367 138 370 141', 1, 0.6));
  out.push(shape(head, skin, 3));
  out.push(fillOnly('M454 100 C462 124 460 150 450 166 C444 176 436 184 428 190 C440 176 452 150 452 120Z', skinSh, 0.55));
  out.push(fillOnly('M374 96 L466 96 L466 108 C450 104 440 112 428 106 C414 114 400 104 388 112 C382 106 376 110 374 108Z', skinSh, 0.6));
  const eye = (cx, s) => {
    const X = (d) => cx + d * s;
    const almond = `M${X(-16)} 123 C${X(-8)} 115 ${X(6)} 114 ${X(15)} 119 C${X(8)} 129 ${X(-6)} 131 ${X(-16)} 123Z`;
    return fillOnly(almond, '#fbf7f2')
      + `<circle cx="${X(0)}" cy="124" r="7.4" fill="url(#fIris)"/>`
      + fillOnly(`M${X(-8)} 120 C${X(-3)} 116 ${X(4)} 116 ${X(8)} 120 L${X(8)} 123 L${X(-8)} 123Z`, css(shade(st.eyeColor, 2.4)), 0.85)
      + `<circle cx="${X(0)}" cy="125" r="3.2" fill="#160807"/><circle cx="${X(-2.6)}" cy="121.5" r="2.1" fill="#fff"/><circle cx="${X(2.8)}" cy="128" r="1" fill="#fff" fill-opacity=".85"/>`
      + `<path d="M${X(-18)} 124 C${X(-9)} 113 ${X(6)} 111 ${X(17)} 117 L${X(19)} 114 C${X(8)} 106 ${X(-10)} 107 ${X(-19)} 121Z" fill="${INK}"/>`
      + ink(`M${X(-12)} 130 C${X(-4)} 133 ${X(6)} 132 ${X(12)} 127`, 1, 0.55)
      + `<path d="M${X(-17)} 106 C${X(-8)} 102 ${X(4)} 101 ${X(15)} 104 L${X(15)} 107 C${X(4)} 105 ${X(-8)} 106 ${X(-17)} 109Z" fill="${INK}"/>`;
  };
  out.push(eye(398, 1), eye(440, -1));
  if (st.glowEyes) out.push(`<g filter="url(#soft)" opacity="${st.glowEyes * 0.6}"><circle cx="398" cy="124" r="9" fill="${css(st.eyeColor)}"/><circle cx="440" cy="124" r="9" fill="${css(st.eyeColor)}"/></g>`);
  out.push(ink('M422 138 C421 145 418 150 416 152 C419 153 422 153 424 152', 1.4, 0.7, line));
  out.push(fillOnly('M424 140 C428 146 428 151 424 153Z', skinSh, 0.6));
  out.push(ink('M409 170 C414 168 422 168 429 170', 1.8, 0.85));
  out.push(ink('M413 175 C418 176 422 176 426 175', 1, 0.35, line));
  if (st.scar) out.push(ink('M382 146 L392 156 M380 154 L388 162', 1.8, 0.8, css(hsl(4, 40, 52))));
  return out.join('');
}

/**
 * Full-body front view in 1000 x 1500 canvas space.
 * Style fields: color (skin), hair, eyeColor, glowEyes, coat, shirt, collar,
 * belt, buckle, pants, cuffs, boots, scar.
 */
export function drawFront(st) {
  const coat = st.coat ?? st.shirt;
  const coatSh = css(shade(coat, 1.6)), coatHi = css(tint(coat, 2.6)), lining = css(shade(coat, 2.2));
  const shirtSh = css(shade(st.shirt, 1.14)), pantsSh = css(shade(st.pants, 1.6)), pantsHi = css(tint(st.pants, 2.4));
  const bootHi = css(tint(st.boots, 3)), metal = css(st.buckle ?? hsl(0, 0, 58));
  const skin = 'url(#fSkin)', skinSh = css(shade(st.color, 1.2));
  const o = [];

  o.push(hairBack());
  o.push(fillOnly('M322 470 L514 470 L566 946 L276 946Z', lining));

  // Trousers.
  const legL = 'M322 476 C318 600 314 800 316 1040 L402 1040 C406 880 410 700 418 562 L420 476Z';
  const legR = 'M420 476 L424 562 C434 700 446 880 452 1040 L548 1040 C538 820 522 600 514 476Z';
  o.push(shape(legL, 'url(#fPants)', 3), shape(legR, 'url(#fPants)', 3));
  o.push(fillOnly('M396 600 C400 760 400 900 400 1040 L382 1040 C384 900 386 760 392 600Z', pantsSh, 0.6));
  o.push(fillOnly('M514 480 C522 600 538 820 548 1040 L524 1040 C516 820 504 640 500 520Z', pantsSh, 0.6));
  o.push(ink('M360 500 C358 700 357 880 358 1036', 1.2, 0.5, pantsHi), ink('M480 500 C486 700 494 880 500 1036', 1.2, 0.5, pantsHi));
  o.push(ink('M418 480 C419 510 420 535 421 556', 1.6, 0.7), ink('M402 486 C410 506 416 522 420 540', 1.2, 0.45));
  o.push(ink('M330 760 C344 770 360 772 374 766', 1.1, 0.4, pantsHi), ink('M462 770 C476 778 494 778 508 770', 1.1, 0.4, pantsHi));
  o.push(ink('M336 490 C346 506 352 520 356 540', 1.6, 0.75), ink('M502 490 C496 506 492 520 490 540', 1.6, 0.75));
  if (st.cuffs) {
    o.push(shape('M314 1034 L404 1034 C405 1046 405 1060 404 1072 L313 1072 C312 1060 313 1046 314 1034Z', 'url(#fPants)', 2.8));
    o.push(shape('M450 1034 L550 1034 C551 1046 552 1060 552 1072 L448 1072 C447 1060 448 1046 450 1034Z', 'url(#fPants)', 2.8));
    o.push(ink('M316 1044 L402 1044', 1.2, 0.5, pantsHi), ink('M452 1044 L550 1044', 1.2, 0.5, pantsHi));
  }
  o.push(shape('M330 1072 L394 1072 L392 1104 L332 1104Z', css(shade(st.pants, 1.15)), 2.4));
  o.push(shape('M460 1072 L528 1072 L526 1104 L462 1104Z', css(shade(st.pants, 1.15)), 2.4));

  // Boots.
  const bootL = 'M330 1098 L394 1098 C398 1140 404 1170 408 1205 C410 1228 404 1248 386 1250 L280 1250 C262 1250 256 1236 264 1220 C272 1206 300 1196 318 1182 C322 1160 326 1125 330 1098Z';
  const bootR = 'M526 1098 L462 1098 C458 1140 452 1170 448 1205 C446 1228 452 1248 470 1250 L576 1250 C594 1250 600 1236 592 1220 C584 1206 556 1196 538 1182 C534 1160 530 1125 526 1098Z';
  o.push(shape(bootL, 'url(#fBoot)', 3.2), shape(bootR, 'url(#fBoot)', 3.2));
  o.push(fillOnly('M262 1234 L408 1234 C408 1244 400 1250 386 1250 L280 1250 C266 1250 260 1244 262 1234Z', css(tint(st.boots, 2.2))));
  o.push(fillOnly('M448 1234 L594 1234 C596 1244 590 1250 576 1250 L470 1250 C456 1250 448 1244 448 1234Z', css(tint(st.boots, 2.2))));
  for (let i = 0; i < 6; i++) {
    const y = 1108 + i * 14;
    o.push(ink(`M350 ${y} L374 ${y + 9} M374 ${y} L350 ${y + 9}`, 1.4, 0.8, bootHi), ink(`M482 ${y} L506 ${y + 9} M506 ${y} L482 ${y + 9}`, 1.4, 0.8, bootHi));
  }
  o.push(`<ellipse cx="292" cy="1214" rx="14" ry="6" fill="${bootHi}" fill-opacity=".35"/><ellipse cx="564" cy="1214" rx="14" ry="6" fill="${bootHi}" fill-opacity=".35"/>`);
  o.push(ink('M300 1200 C318 1192 330 1180 336 1166', 1.2, 0.5, bootHi), ink('M556 1200 C538 1192 526 1180 520 1166', 1.2, 0.5, bootHi));

  // Shirt body.
  o.push(shape('M374 236 C356 244 342 250 338 266 C334 330 332 400 330 466 L508 466 C506 400 502 330 498 266 C494 250 480 244 464 236Z', 'url(#fShirt)', 2.8));
  o.push(fillOnly('M470 262 C480 330 486 400 488 466 L508 466 C506 400 502 330 498 262Z', shirtSh, 0.8));
  o.push(ink('M455 270 C456 340 457 400 458 462', 1.5, 0.65), ink('M378 262 C402 286 430 296 455 298', 1.3, 0.5));
  o.push(`<circle cx="450" cy="280" r="4.2" fill="${css(hsl(36, 35, 42))}" stroke="${INK}" stroke-width="1.4"/>`);
  o.push(ink('M350 440 C360 450 366 458 370 464', 1.2, 0.45), ink('M424 436 C432 446 436 456 438 464', 1.2, 0.45), ink('M352 330 C360 370 362 410 360 440', 1, 0.3));

  // Belt.
  if (st.belt) {
    o.push(shape('M326 456 C390 460 450 460 512 456 L512 480 C450 484 390 484 326 480Z', css(st.belt), 2.6));
    o.push(`<rect x="360" y="452" width="32" height="32" rx="3" fill="none" stroke="${metal}" stroke-width="4"/><rect x="360" y="452" width="32" height="32" rx="3" fill="none" stroke="${INK}" stroke-width="1.2"/>`);
    o.push(ink('M376 460 L376 476', 2.4, 1, metal));
    o.push(shape('M430 466 L444 466 L446 572 L432 572Z', css(st.belt), 2.2), `<rect x="430" y="556" width="16" height="18" rx="2" fill="${metal}" stroke="${INK}" stroke-width="1.2"/>`);
    o.push(ink('M344 458 L346 482', 1.4, 0.7, css(tint(st.belt, 2))), ink('M488 458 L486 482', 1.4, 0.7, css(tint(st.belt, 2))));
  }

  // Coat stand collar (behind the turtleneck).
  if (st.coat) {
    o.push(shape('M344 264 C336 244 330 226 328 204 C344 206 362 210 374 214 L378 264Z', 'url(#fCoat)', 2.8));
    o.push(shape('M492 264 C500 244 506 226 508 204 C492 206 474 210 462 214 L458 264Z', 'url(#fCoat)', 2.8));
  }

  // Neck + turtleneck.
  o.push(shape('M398 176 L398 214 L440 214 L440 176Z', skin, 2.4));
  if (st.collar) {
    // Turtleneck flows into the shirt: no outline along its base.
    o.push(fillOnly('M378 188 C378 204 376 220 372 270 L466 270 C462 220 460 204 460 188 C440 196 400 196 378 188Z', 'url(#fShirt)'));
    o.push(ink('M372 266 C376 220 378 204 378 188 C400 196 440 196 460 188 C460 204 462 220 466 266', 2.8, 1));
    o.push(fillOnly('M378 188 C400 196 440 196 460 188 L460 198 C440 205 400 205 378 198Z', shirtSh, 0.9));
    o.push(fillOnly('M440 200 C450 220 454 240 456 262 L466 262 C462 220 460 204 460 190Z', shirtSh, 0.8));
    o.push(ink('M378 214 C400 220 440 220 462 214', 1.1, 0.4), ink('M376 236 C400 242 440 242 464 236', 1.1, 0.4));
  }

  // Coat panels.
  if (st.coat) {
    const L = 'M376 232 L300 238 C268 242 246 252 236 268 C226 330 228 420 234 520 C240 640 250 800 268 948 C290 954 312 954 332 950 C334 820 336 700 338 600 C340 520 340 460 342 400 C348 330 360 280 376 232Z';
    const R = 'M462 232 L536 238 C570 242 592 252 602 268 C612 330 610 420 606 520 C604 640 608 800 618 948 C596 954 572 954 550 950 C520 820 505 700 500 600 C498 520 496 460 496 400 C490 330 478 280 462 232Z';
    o.push(shape(L, 'url(#fCoat)', 3.4), shape(R, 'url(#fCoat)', 3.4));
    o.push(fillOnly('M574 268 C590 330 592 440 590 520 C590 640 596 800 606 946 L618 948 C608 800 604 640 606 520 C610 420 612 330 602 268Z', coatSh, 0.9));
    o.push(fillOnly('M318 520 C320 640 326 800 332 950 L312 954 C306 800 300 640 298 520Z', coatSh, 0.55));
    o.push(shape('M372 240 C352 284 326 314 312 332 L342 404 C346 330 356 284 372 240Z', css(tint(coat, 1.6)), 2.4));
    o.push(shape('M466 240 C486 284 512 314 526 332 L496 404 C492 330 482 284 466 240Z', css(tint(coat, 1.35)), 2.4));
    o.push(ink('M282 600 C286 720 292 840 300 944', 1.2, 0.45, coatHi), ink('M560 620 C566 740 574 850 584 944', 1.2, 0.35, coatHi));
    o.push(ink('M306 700 C308 800 312 880 316 944', 1, 0.35, coatHi), ink('M528 720 C534 820 542 890 552 944', 1, 0.3, coatHi));
  }

  // Arms.
  const sleeve = st.coat ? 'url(#fCoat)' : 'url(#fShirt)';
  o.push(shape('M238 262 C222 290 214 340 214 400 C214 470 216 530 222 600 L272 604 C270 540 268 470 272 400 C276 340 282 300 300 270Z', sleeve, 3.2));
  o.push(fillOnly('M238 262 C222 290 214 340 214 400 C214 470 216 530 222 600 L236 601 C232 530 230 470 230 400 C230 340 236 300 250 268Z', coatSh, 0.45));
  o.push(ink('M224 430 C236 440 250 442 264 436', 1.2, 0.5, coatHi), ink('M226 452 C238 460 252 462 262 458', 1.1, 0.4, coatHi));
  o.push(shape('M218 572 L240 572 L240 588 L218 588Z', sleeve, 2), ink('M222 576 L236 576', 1, 0.6, coatHi));
  o.push(shape('M224 600 L270 604 L268 616 L226 614Z', 'url(#fShirt)', 2.2));
  o.push(shape('M230 612 C224 640 226 670 236 690 C242 702 252 708 260 700 C268 690 270 660 266 612Z', css(st.color), 2.6));
  o.push(ink('M242 668 C243 684 247 694 252 698 M253 666 C254 682 257 690 260 694', 1.1, 0.6, css(shade(st.color, 2))));
  o.push(fillOnly('M230 614 L266 614 L266 626 C254 630 240 628 230 626Z', skinSh, 0.7));
  const sleeveR = st.coat ? 'url(#fSleeve)' : sleeve;
  o.push(shape('M602 268 C616 320 620 390 614 452 C606 470 596 476 586 474 C580 420 578 360 566 300Z', sleeveR, 3.2));
  o.push(shape('M614 448 C596 490 560 520 522 552 L500 528 C530 500 560 470 586 440Z', sleeveR, 3.2));
  o.push(fillOnly('M602 268 C616 320 620 390 614 452 L604 456 C608 400 606 330 594 284Z', coatSh, 0.8));
  o.push(ink('M590 448 C598 456 604 462 610 462', 1.1, 0.5, coatHi), ink('M556 500 L542 486', 1.1, 0.4, coatHi));
  o.push(ink('M498 528 C506 536 514 546 522 554', 2.2, 0.9));

  o.push(face(st));
  o.push(hairFront(st));
  return `<defs>${defs(st)}</defs><g transform="${FIG_TRANSFORM}">${o.join('')}</g>`;
}

export const FRONT_DEFS = '';
