import * as THREE from 'three';

// All placement is in metres. Keep the UV rectangles from tools/blender/prints.py
// so the new paper shares the baked light and shadow of the original stickers.
const ivory = '#f4f2e9', ink = '#172634', green = '#007f53', red = '#be252b', gold = '#ffd646';
export function dressSaloon(prints, stations) {
  const c = document.createElement('canvas');
  c.width = c.height = 2048;
  const g = c.getContext('2d');
  g.drawImage(prints.image, 0, 0);
  const box = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h) };
  const dot = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill() };
  const label = (x, y, size, text, color, span, weight = 700, align = 'left') => {
    g.font = weight + ' ' + size + 'px Arial, sans-serif';
    g.fillStyle = color; g.textAlign = align; g.fillText(text, x, y, span);
  };
  const sheet = (x, y, w, h, color, draw) => {
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
    box(0, 0, w, h, color); draw();
    const gloss = g.createLinearGradient(0, 0, w, h * .3);
    gloss.addColorStop(0, '#140d0730'); gloss.addColorStop(.45, '#fcf3d30a'); gloss.addColorStop(.7, '#e2ecf41c'); gloss.addColorStop(1, '#1509002a');
    box(0, 0, w, h, gloss); g.restore();
  };
  const route = stations.map(([name]) => name.replace('Jurang Mangu', 'Jurangmangu')).reverse();
  const stop = (x, y, r) => { dot(x, y, r, green); dot(x, y, r * .60, ivory) };
  const mark = (x, y, r) => { dot(x, y, r, green); label(x, y + r * .46, r * 1.32, 'R', ivory, r * 1.5, 800, 'center') };
  // Replace only the type on the baked stickers. Leave the striped edges,
  // prohibition symbols and emergency release arrow in the original atlas.
  box(192, 823, 443, 174, '#111');
  label(205, 891, 57, 'Do not sit', '#fff', 416);
  label(205, 962, 57, 'on the floor', '#fff', 416);
  box(821, 802, 350, 125, '#f3d01c');
  label(830, 835, 32, 'Mind the gap', '#111', 331);
  label(830, 870, 24, 'Watch your step.', '#111', 331, 500);
  label(830, 904, 24, 'Do not lean on the doors.', '#111', 331, 500);
  box(821, 960, 338, 53, '#c5151c');
  label(990, 997, 26, 'EMERGENCY DOOR VALVE', '#fff', 322, 700, 'center');
  box(827, 1116, 326, 96, '#f4b219');
  label(990, 1141, 22, 'For emergencies only', '#7a0d10', 314, 800, 'center');
  label(990, 1169, 19, 'Lift the cover and turn the valve.', '#7a0d10', 314, 700, 'center');
  label(990, 1196, 18, 'Misuse carries a penalty.', '#7a0d10', 314, 500, 'center');
  box(183, 1049, 594, 130, '#c4151e');
  label(480, 1099, 45, 'PRIORITY SEATING', '#fff', 576, 700, 'center');
  label(480, 1136, 24, 'For seniors, pregnant passengers, people with', '#fff', 570, 500, 'center');
  label(480, 1165, 24, 'disabilities and adults with young children', '#fff', 570, 500, 'center');
  box(180, 1219, 240, 81, '#c4161c');
  label(300, 1252, 30, 'No eating', '#fff', 226, 700, 'center');
  label(300, 1286, 30, 'or drinking', '#fff', 226, 700, 'center');
  box(202, 1440, 196, 52, '#f4f1e9');
  label(300, 1475, 22, 'Thank you', '#333', 185, 500, 'center');
  // A permanent diagram stays trustworthy when the LED destination lies.
  sheet(0, 600, 2048, 176, ivory, () => {
    box(0, 0, 2048, 42, green);
    label(22, 31, 27, 'Commuter Line Rangkasbitung', '#fff', 490);
    label(2026, 31, 24, 'Tanah Abang   ↔   Rangkasbitung', '#fff', 500, 700, 'right');
    box(67, 104, 1914, 10, green);
    route.forEach((name, i) => {
      const x = 67 + 1914 * i / (route.length - 1);
      stop(x, 109, i === 0 || i === route.length - 1 ? 17 : 13);
      label(x, i % 2 ? 156 : 81, 22, name, ink, i === 0 || i === route.length - 1 ? 125 : 184, 700, 'center');
    });
  });
  sheet(450, 1240, 500, 720, ivory, () => {
    box(0, 0, 500, 116, green);
    label(31, 50, 25, 'COMMUTER LINE', ivory, 395);
    label(30, 96, 43, 'Rangkasbitung', '#fff', 434);
    box(54, 158, 10, 446, green);
    route.slice(0, 8).forEach((name, i) => {
      const y = 162 + 61 * i;
      stop(59, y, 16);
      label(101, y + 13, 33, name, ink, 353);
    });
    box(55, 602, 8, 26, green); box(55, 638, 8, 8, green); box(55, 654, 8, 8, green);
    label(101, 669, 26, 'Continues to Rangkasbitung', green, 355);
  });
  sheet(970, 1240, 500, 720, ivory, () => {
    box(0, 0, 500, 17, red);
    label(30, 65, 24, 'PASSENGER SERVICES', red, 425);
    label(28, 126, 49, 'Lost something?', ink, 441, 800);
    dot(249, 322, 154, '#ead8b2');
    // A red overnight bag and the very ordinary luggage tag on its handle.
    g.save(); g.translate(246, 340); g.rotate(-.13);
    g.lineWidth = 15; g.strokeStyle = ink;
    g.beginPath(); g.roundRect(-46, -119, 92, 61, 19); g.stroke();
    box(-95, 79, 28, 18, ink); box(63, 79, 28, 18, ink);
    g.fillStyle = red; g.beginPath(); g.roundRect(-123, -84, 246, 170, 23); g.fill();
    for (const x of [-79, 61]) box(x, -84, 19, 170, '#871722');
    g.rotate(.44); box(-5, -122, 5, 65, ink); box(-23, -66, 42, 61, ivory);
    dot(-3, -57, 4, ink); box(-16, -39, 30, 3, ink); box(-16, -30, 21, 3, ink);
    g.restore();
    label(250, 532, 40, 'Tell a staff member', ink, 453, 800, 'center');
    label(250, 575, 26, 'Describe the item, give your train', ink, 443, 500, 'center');
    label(250, 608, 26, 'number and say where you got off.', ink, 445, 500, 'center');
    box(0, 646, 500, 74, ink);
    label(250, 691, 25, 'Check your belongings before you leave', ivory, 452, 700, 'center');
  });
  sheet(1190, 950, 840, 176, '#174785', () => {
    // Priority seating pictogram on the window, visible over the aisle.
    box(0, 0, 143, 176, '#105098');
    dot(69, 40, 15, ivory);
    g.strokeStyle = ivory; g.lineWidth = 10; g.lineCap = 'round';
    g.beginPath(); g.arc(55, 111, 33, .17, Math.PI * 1.49); g.stroke();
    g.beginPath(); g.moveTo(66, 62); g.lineTo(60, 98); g.lineTo(97, 98);
    g.lineTo(109, 128); g.lineTo(124, 123); g.moveTo(65, 74); g.lineTo(95, 74); g.stroke();
    label(162, 55, 41, 'Please offer your seat', '#fff', 641);
    label(162, 103, 30, 'to seniors, pregnant passengers, people with', ivory, 648, 500);
    label(162, 142, 30, 'disabilities and adults with young children.', ivory, 648, 500);
  });
  // Above the racks: a mixture of public service strips and bare, older bays.
  sheet(8, 8, 1330, 476, ivory, () => {
    mark(107, 93, 56);
    label(198, 116, 78, 'Commuter Line Rangkasbitung', ink, 1085);
    box(102, 292, 1125, 21, green);
    route.slice(0, 6).forEach((name, i) => {
      const x = 102 + i * 225;
      stop(x, 303, 33);
      label(x, i % 2 ? 406 : 235, 47, name, ink, i === 0 || i === 5 ? 182 : 369, 700, 'center');
    });
  });
  sheet(1354, 8, 676, 240, '#173362', () => {
    box(0, 0, 19, 240, gold);
    label(48, 66, 37, 'Before you get off,', gold, 544);
    label(45, 126, 49, 'check your belongings.', ivory, 603);
    label(49, 187, 29, 'Check your seat and the overhead rack.', ivory, 591, 400);
  });
  sheet(1354, 264, 676, 240, red, () => {
    label(36, 64, 29, 'SAFETY FIRST', gold, 588);
    label(34, 133, 48, 'Let passengers off first', ivory, 604);
    label(37, 193, 32, 'Stand to the side of the doors.', ivory, 600, 500);
  });
  sheet(1496, 1248, 216, 324, '#bcbeb8', () => {
    box(6, 7, 203, 310, '#8c8e88'); box(7, 6, 199, 307, '#cdcec5');
    for (const x of [20, 194]) for (const y of [21, 301]) {
      dot(x, y, 6, '#83847c'); box(x - 4, y - 1, 8, 2, '#242722');
    }
    box(30, 19, 155, 46, red); label(108, 51, 22, 'EMERGENCY', ivory, 144, 700, 'center');
    for (let x = 48; x < 180; x += 10) for (let y = 88; y < 173; y += 10) dot(x, y, 3, '#30302f');
    dot(108, 221, 37, '#818479'); dot(108, 219, 31, '#611918'); dot(108, 215, 28, red);
    label(108, 282, 15, 'PRESS TO', ink, 147, 700, 'center');
    label(108, 300, 15, 'SPEAK', ink, 151, 700, 'center');
  });
  sheet(1728, 1248, 280, 74, red, () => label(140, 51, 36, 'APAR   ↓', ivory, 242, 700, 'center'));
  sheet(1728, 1340, 280, 74, gold, () => label(140, 50, 33, 'MIND THE GAP', ink, 250, 800, 'center'));
  sheet(1728, 1440, 280, 74, '#24282b', () => label(140, 50, 33, 'DO NOT LEAN', ivory, 246, 700, 'center'));
  box(1745, 1550, 40, 36, '#b7b9af');
  prints.image = c;
  prints.needsUpdate = true;
}

// One instanced batch for the fittings. Use the same texture as the original
// prints, with per-vertex shading to follow the curved ceiling and metal lips.
export function fittings(prints) {
  const position = [], uv = [], shade = [], index = [];
  function strip(x0, x1, rows, rect) {
    const [x, y, w, h] = rect;
    rows.forEach(([p, t, light], j) => {
      const id = position.length / 3;
      for (const end of [0, 1]) {
        position.push(...p(end ? x1 : x0));
        uv.push((x + end * w) / 2048, 1 - (y + h * (1 - t)) / 2048);
        shade.push(light, light, light * .98);
      }
      if (j) index.push(id - 2, id - 1, id, id - 1, id + 1, id);
    });
  }
  for (const side of [-1, 1]) {
    const panels = [[8, 8, 1330, 476], [1354, 8, 676, 240], [1354, 264, 676, 240]];
    const cove = [[1.368, 2.021, 0, .32], [1.325, 2.070, .13, .48], [1.228, 2.114, .36, .62],
      [1.047, 2.150, .75, .76], [.935, 2.163, 1, .91]];
    for (const i of [0, 2, 4, 5, 7, 9, 10]) {
      const z = 8.95 - 1.52 * i;
      strip(z - .67 - side * .664, z - .67 + side * .664,
        cove.map(([x, y, t, b]) => [v => [side * x, y, v], t, b]),
        panels[(i + (side > 0 ? 0 : 1)) % 3]);
    }
    const end = (x, y, w, h, depth, rect, b) => strip(x + side * w / 2, x - side * w / 2,
      [0, 1].map(t => [v => [v, y + (t - .5) * h, side * (9.75 - depth)], t, b * (.78 + .22 * t)]), rect);
    // Alternate existing small prohibition notices with a few route and lost-property posters.
    for (const [i, z] of (side > 0 ? [3.48, -1.34, -3.48] : [6.16, 1.34, -6.16]).entries()) {
      strip(z - side * .16, z + side * .16,
        [0, 1].map(t => [v => [side * 1.389, 1.16 + t * .46, v], t, .48 + .21 * t]),
        [(i === 1) === (side > 0) ? 450 : 970, 1240, 500, 720]);
    }
    // On the transparent partitions the warning is readable from the vestibule.
    for (const [z, s] of [[1.644, 1], [3.176, -1], [6.464, 1], [8.036, -1]]) {
      const face = s * side;
      strip(1.079 - .118 * face, 1.079 + .118 * face,
        [0, 1].map(t => [v => [v, 1.155 + .062 * t, z * side + face * .001], t, .55]),
        [1728, 1440, 280, 74]);
    }
    end(.554 * side, 1.411, .146, .219, .026, [1496, 1248, 216, 324], .66);
    for (const s of [-1, 1]) {
      const depth = [0, 1].map(t => side * (9.75 - .026 * t));
      strip(depth[s < 0 ? 0 : 1], depth[s < 0 ? 1 : 0],
        [0, 1].map(t => [v => [side * (.554 + .073 * s), 1.3015 + .219 * t, v], t, .30 + .09 * t]),
        [1750, 1555, 20, 20]);
    }
    if (side < 0) end(.926, .997, .24, .063, .006, [1728, 1248, 280, 74], .68);
    for (const sign of [-1, 1]) {
      end(.594 * sign, 1.859, .237, .0626, .004, [1728, 1340, 280, 74], .72);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  geometry.setIndex(index);
  const material = new THREE.MeshBasicMaterial({ map: prints, vertexColors: true });
  return { geometry, material };
}
