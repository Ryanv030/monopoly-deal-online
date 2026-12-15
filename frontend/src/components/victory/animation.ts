// A single clock drives the two canvas layers and the actual React cards between them.
// All artwork uses logical pixels with (0, 0) at the centre of the viewport.
type Paint = string | CanvasGradient;
export function animateVictory(root: HTMLDialogElement, opponent: string | null, finish: () => void) {
  const [back, front] = root.querySelectorAll('canvas');
  const bg = back.getContext('2d')!,
    fg = front.getContext('2d')!;
  const cast = root.querySelector<HTMLElement>('.victory-cast')!;
  const portrait = root.querySelector<HTMLElement>('.victory-portrait')!;
  const stacks = Array.from(root.querySelectorAll<HTMLElement>('.victory-set'), (set) => ({
    set,
    cards: Array.from(set.querySelectorAll<HTMLElement>('.victory-card')),
  }));
  let c = bg;
  const pi = Math.PI,
    tau = 2 * pi,
    { sin, cos, abs } = Math;
  let seed = 7253;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    range = (a: number, b: number) => a + (b - a) * rand();
  const clamp = (x: number) => Math.max(0, Math.min(x, 1)),
    out = (x: number) => 1 - (1 - clamp(x)) ** 3,
    smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x)),
    pop = (x: number) => 1 + 2.5 * (clamp(x) - 1) ** 3 + 1.5 * (clamp(x) - 1) ** 2;
  function grad(g: CanvasGradient, colors: string[]) {
    colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s));
    return g;
  }
  function vert(y: number, h: number, ...cols: string[]) {
    return grad(c.createLinearGradient(0, y, 0, h), cols);
  }
  function glow(x: number, y: number, r: number, color: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    rect(x - r, y - r, 2 * r, 2 * r, g);
  }
  function rect(x: number, y: number, w: number, h: number, f: Paint) {
    c.fillStyle = f;
    c.fillRect(x, y, w, h);
  }
  function path(p: string | Path2D, f: Paint | null, s?: Paint, w = 1) {
    if (typeof p === 'string') p = new Path2D(p);
    if (s) {
      c.strokeStyle = s;
      c.lineWidth = w;
      c.stroke(p);
    }
    if (f) {
      c.fillStyle = f;
      c.fill(p);
    }
  }
  function box(x: number, y: number, w: number, h: number, r: number, f: Paint | null, s?: Paint, l?: number) {
    const p = new Path2D();
    p.roundRect(x, y, w, h, r);
    path(p, f, s, l);
  }
  function circle(x: number, y: number, r: number, f: Paint | null, s?: Paint, l?: number) {
    const p = new Path2D();
    p.arc(x, y, r, 0, tau);
    path(p, f, s, l);
  }
  function at(x: number, y: number, a = 0, k = 1) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(k, k);
  }
  const end = () => c.restore();
  function star(x: number, y: number, r: number, color: string, a = 0) {
    at(x, y, a, r);
    path('M0 -1 Q.08 -.1 .76 0 Q.08 .1 0 1 Q-.08 .1 -.76 0 Q-.08 -.1 0 -1', color);
    end();
  }
  const ink = '#062020',
    cream = '#fff8dc',
    gold = '#ffce55';

  let W: number, H: number;
  function resize() {
    const w = root.clientWidth,
      h = root.clientHeight;
    const scale = Math.min(w / 1070, h / 790);
    const ratio = Math.min(2, devicePixelRatio, 2000 / Math.max(w, h));
    W = w / scale;
    H = h / scale;
    cast.style.transform = 'scale(' + scale + ')';
    for (const ctx of [bg, fg]) {
      const canvas = ctx.canvas;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      ctx.setTransform(scale * ratio, 0, 0, scale * ratio, canvas.width / 2, canvas.height / 2);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
    }
  }
  const stars = Array.from({ length: 154 }, () => [range(-980, 980), range(-630, 230), range(1, 5), rand() * tau]);
  const blocks = Array.from({ length: 3 }, (_, layer) => {
    const b = [];
    for (let x = -1500; x < 1500;) {
      const w = range(32, 88) + layer * 14,
        h = range(70, 265) + 85 * sin(x * 0.004) ** 2;
      const lights = [];
      for (let i = 7; i < w - 7; i += 10)
        for (let j = 12; j < h - 8; j += 15) if (rand() < 0.41) lights.push([i, j, rand()]);
      b.push({ x, w, h, lights, type: rand() });
      x += w + range(0, 7);
    }
    return b;
  });
  function skyline(t: number, q: number) {
    blocks.forEach((layer, i) => {
      at(0, 225 + i * 92 + 290 * (1 - out((t - 1.53 - i * 0.094) / 1.05)), 0, 1 + (1 - q) * 0.45);
      for (const { x, w, h, lights, type } of layer) {
        if (abs(x) > W / 2 + 145) continue;
        const f = ['#116461', '#073e40', '#04272a'][i],
          edge = ['#2ba18a', '#16716a', '#0c4746'][i];
        if (type > 0.57) {
          rect(x + w * 0.15, -h - 19, w * 0.7, 20, f);
          rect(x + w * 0.3, -h - 34, w * 0.4, 18, f);
          rect(x + w * 0.5, -h - 72, 2, 40, f);
          circle(x + w * 0.5, -h - 72, 2.3, gold);
        } else if (type > 0.38) rect(x + 6, -h - 16, w * 0.4, 19, f);
        rect(x, -h, w, h + H, f);
        rect(x, -h, w, 2, edge);
        rect(x + (x > 0 ? 0 : w - 4), -h, 4, h, edge);
        for (const [u, v, b] of lights)
          rect(x + u, v - h, 4, 7, b > 0.84 ? '#ffda80' : b > 0.56 ? '#f3b85286' : edge);
      }
      end();
    });
    rect(-W / 2, 170, W, H / 2, vert(170, Math.max(410, H * 0.39), '#03202000', '#011611ee'));
  }
  function backdrop(t: number, q: number) {
    rect(-W / 2, -H / 2, W, H, vert(-380, 380, '#020e1c', '#04312f', '#066355', '#02261f'));
    glow(0, 0, 540, '#18c68a85');
    at(0, 0);
    c.globalAlpha = 1 - q;
    for (const r of [291, 302, 458, 463]) circle(0, 0, r, null, '#ffda823d', 2);
    end();
    at(0, 25, t * 0.042);
    c.globalAlpha = 0.19 * q;
    for (let i = 0; i < 32; i++) {
      c.rotate(tau / 32);
      path('M0 0L-61 -880H61Z', vert(0, -650, '#ffeb96', '#8afbc000'));
    }
    end();
    for (const [x, y, r, a] of stars) star(x, y * Math.max(1, H / 1150), r * (1 + 0.55 * sin(t * 3 + a)), r > 3 ? '#fff0b0' : '#aaffdd');
    for (const i of [-1, 1])
      for (const j of [0, 1]) {
        at(i * (490 + j * 105), 250, i * (-0.55 + 0.38 * sin(t * 0.86 + j * 2.1)));
        c.globalAlpha = q * 0.21;
        path('M0 0L-114 -990H114Z', vert(0, -960, '#ffeb9c', '#b2ffef00'));
        end();
      }
    skyline(t, q);
  }

  // Each set flips in as a stack. Leave the property names exposed before
  // pulling the stacks together behind the crowned portrait.
  function positionCards(time: number, t: number, bob: number) {
    const fan = pop((t - 1.35) / 0.6);
    stacks.forEach(({ set, cards }, i) => {
      const side = i - 1;
      const age = time - [0.12, 0.84, 0.48][i];
      const arrival = out(age / 0.46);
      const x = side * (326 - 116 * fan) + (1 - arrival) * (side || -0.23) * 420;
      const y = side * side * 21 - 85 * fan + (1 - arrival) * 760 + bob;
      const angle = side * (0.07 + 0.34 * fan) + (arrival - 1) * 1.3;
      const gap = Math.min(101, 340 / Math.max(1, cards.length - 1)) * (1 - 0.79 * fan);
      const fit = Math.min(1.46, (H - 100) / (201 + gap * (cards.length - 1)));
      const scale = fit + (1.13 - fit) * fan + 0.18 * (1 - arrival);
      const flip = 0.12 + 0.88 * abs(cos((1 - arrival) * pi * 1.43));
      set.style.visibility = age > 0 ? 'visible' : 'hidden';
      set.style.transform = `translate(${x}px,${y}px) rotate(${angle}rad) scale(${scale}) scaleX(${flip})`;
      cards.forEach((card, j) => {
        const offset = j - (cards.length - 1) / 2;
        const spread = out((age - j * 0.055) / 0.35);
        const dx = offset * gap * 0.13;
        const dy = offset * gap + 170 * (1 - spread);
        card.style.transform = `translate(${dx}px,${dy}px) rotate(${offset * 0.042}rad)`;
      });
    });
    portrait.style.transform = `translateY(${-117 + bob}px) scale(${pop((t - 1.26) / 0.45)})`;
  }
  function crown() {
    const metal = vert(-94, 66, '#fffce0', '#ffdb50', '#ec8210', '#ffec83', '#bc5910');
    const p = 'M-113 -49L-63 -12L-49 -68L-23 -25L0 -100L28 -27L58 -71L65 -12L113 -49L86 50Q0 30 -86 50Z';
    path(p, metal, ink, 15);
    path(p, metal, '#fff4ae', 5);
    path('M-105 -39L-55 1L-32 24L-81 30ZM105 -40L81 30L35 23Z', '#b94d0b');
    path('M-55 23L0 -89L-11 12ZM0 -89L17 12L55 23Z', '#fff396');
    path('M-80 0L-60 8L-58 23L-77 16ZM80 0L60 8L58 23L77 16Z', '#ffed83');
    for (const [x, y, r] of [
      [-113, -49, 12],
      [-49, -68, 8],
      [0, -100, 14],
      [58, -71, 8],
      [113, -49, 12],
    ]) {
      circle(x, y, r, vert(y - r, y + r, '#fffed7', '#ffc327', '#d36308'), ink, 5);
      circle(x - 3, y - 4, r * 0.28, 'white');
    }
    path('M-94 38Q0 15 94 38L91 65Q0 45 -91 65Z', metal, ink, 6);
    path('M-89 40Q0 19 89 40', null, cream, 4);
    path('M0 -13L26 13L0 42L-26 13Z', '#00775a', '#843702', 9);
    path('M0 -13L26 13L0 42L-26 13Z', '#00bb89', cream, 4);
    path('M0 -10L1 13L-22 13Z', '#91ffda');
    path('M0 38L1 13L22 13Z', '#004840');
    for (const x of [-65, -40, 40, 65]) circle(x, 42 + abs(x) * 0.08, 5, cream);
  }

  const alphabet: Record<string, [number, string]> = {
    Y: [96, 'M0 0H35L49 37L64 0H97L65 66V108H32V66Z'],
    O: [
      96,
      'M47 -2Q94 -2 94 45V62Q94 110 47 110Q0 110 0 62V45Q0 -2 47 -2ZM47 25Q33 25 33 46V62Q33 83 47 83Q61 83 61 62V46Q61 25 47 25Z',
    ],
    U: [95, 'M0 0H33V66Q33 82 47 82Q60 82 60 66V0H93V66Q93 110 47 110Q0 110 0 66Z'],
    W: [136, 'M0 0H34L44 63L54 0H84L94 63L104 0H136L114 108H78L68 57L58 108H22Z'],
    I: [35, 'M0 0H33V108H0Z'],
    N: [96, 'M0 0H32L63 54V0H94V108H62L31 56V108H0Z'],
    '!': [39, 'M0 0H39L34 70H5ZM19 76A17 17 0 1 1 18.9 76Z'],
  };
  const title = new Path2D();
  let pen = 0;
  for (const ch of 'YOU WIN!') {
    if (ch === ' ') {
      pen += 40;
      continue;
    }
    const [w, d] = alphabet[ch];
    title.addPath(new Path2D(d), new DOMMatrix().translate(pen, 0));
    pen += w + 6;
  }
  function lettering(t: number) {
    at(0, 96, -0.074, 1.18);
    if (opponent !== null) {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = 'italic 900 120px Inter, system-ui, sans-serif';
      const label = opponent + ' wins!';
      c.strokeStyle = ink;
      c.lineWidth = 18;
      c.strokeText(label, 0, 10, 745);
      c.fillStyle = '#b0490a';
      c.fillText(label, 0, 10, 745);
      c.fillStyle = vert(-50, 50, cream, '#ffdf60', '#ffac23');
      c.fillText(label, 0, 0, 745);
      end();
      return;
    }
    c.transform(1, 0, -0.135, 1.28, 0, 0);
    c.translate(-pen / 2 + 10, -54);
    function layer(y: number, f: Paint, s: string, w: number) {
      at(0, y);
      path(title, f, s, w);
      end();
    }
    layer(16, ink, ink, 25);
    layer(10, ink, '#ffcb52', 21);
    layer(5, ink, ink, 19);
    for (let i = 14; i > 0; i -= 2) layer(i, i > 8 ? '#ac4610' : '#f18a11', '#713000', 3);
    layer(0, vert(0, 110, '#ffffed', '#fff0a0', '#ffcc3d', '#ffe683'), '#fffbc6', 3);
    c.clip(title);
    path('M-50 76Q225 19 760 60V-10H-50Z', '#fffef97a');
    const x = ((t - 2.14) % 4.2) * 1030 - 160;
    c.transform(1, 0, -0.5, 1, 0, 0);
    rect(x, -10, 62, 130, '#ffffffbd');
    rect(x + 74, -10, 13, 130, '#ffffff99');
    end();
  }
  function ribbon() {
    for (const s of [-1, 1]) {
      at(0, 0);
      c.scale(s, 1);
      path('M192 -14H315L292 14L315 44H194Z', '#075044', ink, 7);
      path('M194 44L240 26V-14H194Z', '#022721');
      path('M246 -7H300M244 36H300', null, '#ddad4b', 2);
      end();
    }
    box(-245, -31, 490, 62, 6, '#05211f', ink, 10);
    box(-245, -31, 490, 62, 6, vert(-31, 31, '#137661', '#024635'), gold, 4);
    c.font = '900 25px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = cream;
    c.letterSpacing = '2px';
    c.fillText('THREE COMPLETE SETS', 0, 2, 367);
    for (const s of [-1, 1]) star(213 * s, 0, 16, gold);
  }
  const coins = Array.from({ length: 24 }, (_, j) => ({
    v: range(220, 800) * (j % 2 ? 1 : -1),
    up: range(440, 1050),
    r: range(12, 49),
    t: range(1.73, 2.48),
    a: range(0, tau),
  }));
  function coin(x: number, y: number, r: number, a: number, b: number) {
    at(x, y, b, r / 40);
    const sx = cos(a),
      dx = sin(a) * 12;
    c.scale(Math.max(0.056, abs(sx)), 1);
    for (let i = 10; i >= 1; i--)
      circle((dx * i) / 10 / Math.max(0.056, abs(sx)), 0, 40, i % 2 ? '#c2710e' : '#f39914');
    circle(0, 0, 40, vert(-40, 40, '#fffdd9', '#ffcf31', '#e98210', '#fff586'), '#ffde69', 2);
    circle(0, 0, 32, vert(-32, 32, '#e67f10', '#ffce24', '#fff180'), '#a74c08', 3);
    c.font = '900 54px Arial';
    c.textAlign = 'center';
    c.fillStyle = '#a85306';
    c.fillText('$', 0, 20);
    c.fillStyle = '#fff4a1';
    c.fillText('$', 0, 17);
    end();
  }
  const colors = ['#fff8a5', '#ffbd28', '#12ffbf', '#ff5361', '#76caff', '#ffefce'];
  const confetti = Array.from({ length: 288 }, (_, j) => ({
    x: (j % 2 ? 1 : -1) * range(410, 760),
    speed: range(0.3, 1.6),
    vy: range(650, 1130),
    t: range(1.79, 2.46),
    r: range(4, 13),
    a: rand() * tau,
    color: colors[j % 6],
  }));
  function shower(t: number, front: boolean) {
    for (const [j, p] of confetti.entries()) {
      if ((j % 5 === 0) !== front) continue;
      const u = t - p.t;
      if (u < 0 || u > 6) continue;
      const x = p.x * (1 - p.speed * (1 - Math.exp(-u * 1.4))) + sin(4 * u + p.a) * 36;
      const y = 370 - (p.vy + 240) * (1 - Math.exp(-u * 1.3)) + u * 260 + sin(8 * u + p.a) * 15;
      if (y > H / 2 + 20) continue;
      at(x, y, p.a + u * 4);
      c.scale(sin(p.a + u * 7), 1);
      if (j % 9 === 0) {
        c.strokeStyle = p.color;
        c.lineWidth = 4;
        c.beginPath();
        for (let v = 0; v < 48; v++) c.lineTo(7 * cos(0.3 * v + u * 4), v);
        c.stroke();
      } else rect(-p.r * 0.3, -p.r * 0.6, p.r * 0.6, p.r * 1.35, p.color);
      end();
    }
    for (const p of coins) {
      if (p.r > 37 !== front) continue;
      const u = t - p.t;
      if (u < 0 || u > 3.5) continue;
      const x = p.v * u,
        y = 115 - p.up * u + 385 * u * u;
      if (front && abs(x) < 430) continue;
      coin(x, y, p.r * (front ? smooth((abs(x) - 430) / 90) : 1), p.a + u * 7, p.a + u * 3);
    }
  }
  const fireworks = Array.from({ length: 8 }, (_, i) => ({
    x: (i % 2 ? -1 : 1) * range(302, 505),
    y: range(-291, -115),
    color: colors[(i * 5 + 1) % 6],
    sparks: Array.from({ length: 65 }, (_, n) => [(tau * n) / 65, range(65, 194), range(0.55, 1.26)]),
  }));
  function fireworksAt(t: number) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    fireworks.forEach(({ x, y, color, sparks }, i) => {
      let u = (t - 1.86 - i * 0.57) % 6.25;
      if (u < 0 || u > 1.8) return;
      if (u < 0.25) {
        const dy = (0.25 - u) * 1600;
        rect(x, y + dy, 3, 96, vert(y + dy, y + dy + 96, color, color + '00'));
        return;
      }
      u -= 0.25;
      glow(
        x,
        y,
        145,
        color +
          Math.floor(99 * (1 - clamp(u * 2)))
            .toString(16)
            .padStart(2, '0'),
      );
      c.strokeStyle = color;
      for (const [a, r, d] of sparks) {
        if (u > d) continue;
        c.globalAlpha = clamp((d - u) * 1.65);
        c.lineWidth = 2.7 * (1 - u / d) + 0.6;
        const f = r * (1 - Math.exp(-u * 3.6)),
          h = Math.max(0, f - r * 0.15 * (1 - u / d));
        c.beginPath();
        c.moveTo(x + h * cos(a), y + h * sin(a) + 45 * u * u);
        c.lineTo(x + f * cos(a), y + f * sin(a) + 56 * u * u);
        c.stroke();
      }
    });
    c.restore();
  }
  function draw(time: number) {
    // Hold the last stack for a beat before the crown drops.
    const t = time - Math.min(0.72, Math.max(0, time - 1.26));
    c = bg;

    const q = out((t - 1.52) / 0.64);
    backdrop(t, q);
    fireworksAt(t);
    for (const s of [-1, 1])
      for (let j = 0; j < 3; j++) {
        const x = [480, 566, 388][j] * s,
          y = [-113, 139, 253][j],
          u = t + s + j;
        at(x + sin(u) * 19, y + cos(u * 1.6) * 23, u * 0.32, clamp((t - 2.27) * 1.7));
        coin(0, 0, [36, 53, 27][j], sin(u * 1.6) * 1.15 + 0.33, 0.4);
        end();
      }
    shower(t, false);
    const hit = t - 1.79,
      shake = hit < 0 ? 0 : Math.exp(-hit * 10) * 15;
    c = fg;
    c.clearRect(-W / 2 - 1, -H / 2 - 1, W + 2, H + 2);
    const bob = shake * cos(66 * t) + q * 5 * sin(t * 2);
    positionCards(time, t, bob);
    at(shake * sin(82 * t), bob);
    if (t > 1.27) {
      const v = clamp((t - 1.27) / 0.46),
        bounce = Math.max(0, t - 1.73);
      at(
        0,
        -235 - 550 * (1 - v * v) - abs(sin(bounce * 12)) * Math.exp(-bounce * 6) * 82,
        -0.11 + 0.035 * sin(t * 2) + 0.58 * (1 - v),
        0.99,
      );
      crown();
      star(-108, -53, 20 + 12 * sin(t * 5), cream);
      star(63, 34, 15 + 10 * cos(t * 4), cream);
      end();
    }
    if (hit > 0) {
      const k = 1 + Math.exp(-hit * 9) * (0.95 * cos(hit * 16));
      at(0, 0, 0, k);
      c.globalAlpha = clamp(hit * 12);
      lettering(t);
      end();
      at(0, 254 + 55 * (1 - out((hit - 0.24) / 0.4)), -0.052);
      c.scale(Math.max(0.001, pop((hit - 0.24) / 0.5)), 1);
      c.globalAlpha = clamp((hit - 0.24) * 8);
      ribbon();
      end();
      for (const [x, y, a] of [
        [-392, 32, 0],
        [272, -25, 1.3],
        [376, 103, 2],
        [-215, 197, 4],
        [-282, -180, 3],
        [277, -211, 5],
      ])
        star(x, y, Math.max(0, cos(t * 3 + a)) ** 6 * 33, '#fffef0', 0.18);
    }
    end();
    shower(t, true);
    if (hit >= 0 && hit < 0.28)
      rect(-W / 2, -H / 2, W, H, 'rgba(255,248,193,' + 0.86 * (1 - out(hit / 0.28)) + ')');
  }

  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  const started = performance.now();
  let frameId: number;
  function frame(now: number) {
    const elapsed = Math.max(0, (now - started) / 1000);
    draw(elapsed);
    cast.style.visibility = 'visible';
    if (elapsed >= 5.6) finish();
    else frameId = requestAnimationFrame(frame);
  }
  frameId = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(frameId);
    observer.disconnect();
  };
}
