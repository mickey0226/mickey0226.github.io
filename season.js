// 季節の飾り。見る人の日付に合わせて、写真の枠に飾りを一つだけ付ける。行事のない時期は何も足さない
// ・飾りは、枠に載っている・掛かっている・結んであるもの。普段は止まっていて、写真を押すと、そのものらしく動く
// ・このページの空は雲の上なので、空に足すのは雲と飛ぶものだけ。花びらや葉は、飾りの枝や葉から落ちる
// ほかの時期の様子は、アドレスの後ろに ?season=sakura のように付けると見られる(名前は下の themes)。飾りの絵(img/season)は、立体の模型を作って描いたもの
'use strict'; {
const icon = document.querySelector('.icon'), scene = document.querySelector('.scene'), still = matchMedia('(prefers-reduced-motion:reduce)');
const pic = name => `img/season/${name}.webp`, rand = (a, b) => a + Math.random() * (b - a), one = list => list[Math.random() * list.length | 0];

// ---- いつ、どの飾りか -------------------------------------------------------
const calendar = [[101, 107, 'newyear'], [201, 203, 'setsubun'], [210, 214, 'valentine'], [320, 412, 'sakura'], [425, 505, 'koi'], [606, 630, 'tsuyu'], [701, 707, 'tanabata'], [708, 831, 'summer'],
  [1010, 1024, 'autumn'], [1025, 1031, 'halloween'], [1101, 1130, 'autumn'], [1201, 1225, 'xmas'], [1226, 1231, 'winter'], [108, 229, 'winter']];   // 始まりと終わり(月日)。重なる日は先に書いたもの
const seasonOf = day => {
  const lunar = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric' });   // 中秋の名月 = 旧暦8月15日。その7日前から翌日まで
  const full = k => { const p = Object.fromEntries(lunar.formatToParts(new Date(day.getFullYear(), day.getMonth(), day.getDate() + k)).map(q => [q.type, q.value])); return p.month === '8' && p.day === '15'; };
  if (Array.from({ length: 9 }, (_, i) => i - 1).some(full)) return 'tsukimi';
  const md = (day.getMonth() + 1) * 100 + day.getDate(); return calendar.find(([a, z]) => a <= md && md <= z)?.[2] ?? 'none';
};
const sheep = new Date(Date.now() + 2e9).getFullYear() % 12 === 11;   // ひつじ雲は未年(2027年など)の正月だけ

// ---- 飾りの中身 -------------------------------------------------------------
// 絵の置き場所。写真の左上から測った [左, 上, 幅] を、写真の幅に対する%で書く
const place = { newyear: [-7, -19.2, 114.2], winter: [-1.7, -18.9, 103.6], setsubun: [17.6, -18.9, 64.4], valentine: [60.4, -5.2, 45.4], sakura: [33.6, -18.5, 78.8], snail: [53.6, -15.4, 34.1], teru: [-10, 21.7, 26.1], tanabata: [-30.8, -32.9, 68.8], summer: [-12.6, -12.8, 125.2], dango: [22.2, -22.6, 33.5], rabbit: [50.6, -24.9, 28.8], autumn: [20.7, -9.4, 63.6], tombo: [68, 22, 34.8], halloween: [5.5, -39.7, 69.9], xmas: [5.2, -40.4, 78.4], xsnow: [-3.2, 0.4, 105.9], pole: [6.7, -41.2, 3.6], strip0: [15, -10.1, 6.1], strip1: [5.2, -14.9, 6.1], strip2: [-5.8, -14.8, 6.2], strip3: [-16.4, -9.2, 6.1], shide0: [-4.4, 20.4, 18], shide1: [10.2, 6.3, 16.7], shide2: [77.6, 6.1, 15], shide3: [90.8, 20, 13.3], mejiro: [23.3, -12.2, 23.3], koi: [8.6, -43.1, 66.5], wheel: [-0.5, -52, 18], ghost: [45, 1, 50] };
// front: 写真の前、back: 後ろ。[絵, 動き方, 支えている点(左から%, 上から%), 動きの大きさ…]
//   swing: 糸や紙が揺れる(長さcm, 振れ幅°)  twig: 枝がしなる(°)  hop: 跳ねる(高さcm, 回数)  spin: 風で回る  crawl: 4分かけて進む  peek: 後ろから顔を出す  fly: 飛び立って戻る
// cloud: 空の小さな雲の形。press: 押したときに出るもの。idle: ときどき1枚だけ落ちるもの
const themes = {
  newyear: { front: [['newyear'], ['shide0', 'swing', 5.7, 21.2, 8, 13], ['shide1', 'swing', 19.1, 7.2, 8, 13], ['shide2', 'swing', 80.6, 7.0, 8, 13], ['shide3', 'swing', 94.1, 20.9, 8, 13]], cloud: sheep && 'sheep' },
  winter: { front: [['winter']], cloud: 'snowman', press: () => powder([4, 16], [86, 98]) },
  setsubun: { front: [['setsubun']], press: () => beans(7) },
  valentine: { front: [['valentine', 'twig', 84, 17, 1.2]], cloud: 'heart' },
  sakura: { front: [['sakura', 'twig', 92, 20, 1.6], ['mejiro', 'hop', 35, 0, 2.2, 2]], press: () => shed('petal', 6), idle: 'petal' },
  koi: { front: [['pole'], ['koi'], ['wheel', 'spin', 8.5, -43]] },
  tsuyu: { front: [['snail', 'crawl', 58, 42], ['teru', 'swing', 3.8, 23.5, 7, 17]] },
  tanabata: { front: [['tanabata', 'twig', 24, 2, 1.4], ['strip0', 'swing', 18.1, -9.1, 7, 15], ['strip1', 'swing', 8.3, -13.9, 7, 15], ['strip2', 'swing', -2.7, -13.7, 7, 15], ['strip3', 'swing', -13.3, -8.2, 7, 15]] },
  summer: { front: [['summer']], cloud: 'whale', float: true, press: () => puffs(6) },
  tsukimi: { front: [['dango'], ['rabbit', 'hop', 65, 0, 4.2, 2]] },
  autumn: { front: [['autumn'], ['tombo', 'fly']], press: () => shed('leaf', 3), idle: 'leaf' },
  halloween: { back: [['ghost', 'peek']], front: [['halloween', 'hop', 38, 2, 2.2, 1]], cloud: 'ghost' },
  xmas: { front: [['xsnow'], ['xmas', 'hop', 37, 2, 2.2, 1]], press: () => { powder([2, 12], [88, 100]); sleigh(); } },
  none: { press: () => planes(3) },
};

// ---- 着せ替え ---------------------------------------------------------------
let worn = [], now, back, front;
const put = (cls, box, first) => { const el = document.createElement('span'); el.className = cls; el.setAttribute('aria-hidden', 'true'); box[first ? 'prepend' : 'append'](el); worn.push(el); return el; };
const image = (file, box) => { const el = new Image(); el.alt = ''; el.src = pic(file); el.decode().then(() => el.classList.add('on'), () => el.remove()); box.append(el); return el; };
const hang = ([file, move = '', x = 50, y = 50, ...size], box) => {
  const el = document.createElement('span'), [left, top, width] = place[file]; el.className = move; el.size = size; el.style.transformOrigin = `${x}% ${y}%`; box.append(el);
  image(file === 'koi' && still.matches ? 'koi-still' : file, el).style.cssText = `left:${left}%;top:${top}%;width:${width}%`;
};
const dress = wish => {
  worn.forEach(el => el.remove()); worn = []; const name = Object.hasOwn(themes, wish) ? wish : 'none'; now = themes[name]; document.documentElement.dataset.season = name;
  back = put('deco back', icon, true); front = put('deco', icon); now.back?.forEach(l => hang(l, back)); now.front?.forEach(l => hang(l, front)); if (now.cloud) image('cloud-' + now.cloud, put('shape', scene));
};

// ---- 動き方。写真の枠を幅40cmとみなし、時間は鳥と同じく実際の1/3の速さで進める -------------
const g = 980 / 9, wind = 9, cm = () => icon.clientWidth / 40;                                                               // 重力(cm/秒²)と、右へ吹く風(cm/秒)。空の雲も右へ流れる
const up = 'cubic-bezier(.333,.667,.667,1)', down = 'cubic-bezier(.333,0,.667,.333)', sine = 'cubic-bezier(.37,0,.63,1)';     // 投げ上げ、落下、振り子
const settle = (el, turn, period, calm, make) => {                                                                           // 揺れて、だんだん止まる。turn: 最初の振れ、period: 周期(秒)、calm: 振れが1/3になるまでの秒数
  const n = Math.ceil(5.2 * calm / period) + 1, end = n - .5, frames = [{ ...make(0), offset: 0, easing: 'ease-out' }];
  for (let i = 1; i < n; i++) frames.push({ ...make((i % 2 ? 1 : -1) * turn * Math.exp(-(i - .5) * period / 2 / calm)), offset: (i - .5) / end, easing: sine });
  el.animate([...frames, { ...make(0), offset: 1 }], { duration: end * period * 500 });
};
const hop = (el, h, times, tilt = 0, wait = 0) => {                                                                           // 高さhまで跳んで、重力で戻る
  const half = Math.sqrt(2 * h / g), px = h * cm();
  for (let i = 0; i < times; i++) el.animate([{ translate: '0 0', rotate: '0deg', easing: up }, { translate: `0 ${-px * (1 - .45 * i)}px`, rotate: `${tilt}deg`, easing: down }, { translate: '0 0', rotate: '0deg' }], { duration: 2000 * half * Math.sqrt(1 - .45 * i), delay: wait + i * (2000 * half + 90) });
};
const stir = k => {                                                                                                          // 風や振動で揺れるもの
  for (const el of icon.querySelectorAll('.swing')) { const [L, A] = el.size; settle(el, one([-1, 1]) * A * k * rand(.8, 1.1), 2 * Math.PI * Math.sqrt(L / 1.5 / g), 1.5, a => ({ rotate: a.toFixed(2) + 'deg' })); }
  for (const el of icon.querySelectorAll('.twig')) settle(el, el.size[0] * k, .46, .45, a => ({ rotate: a.toFixed(2) + 'deg' }));
};
const press = () => {
  if (now.float) settle(icon, 1, 1.35, 1.2, a => ({ translate: `0 ${(a * cm()).toFixed(1)}px`, rotate: (a * 1.3).toFixed(2) + 'deg' })); else settle(icon, .5, .42, .28, a => ({ translate: `0 ${(a * cm()).toFixed(1)}px` }));
  stir(1); icon.querySelectorAll('.hop').forEach(el => hop(el, ...el.size, el.size[1] > 1 ? 0 : -3, 60));
  icon.querySelectorAll('.peek').forEach(el => el.animate([{ translate: '0 0', easing: 'cubic-bezier(.3,1.4,.5,1)' }, { translate: '13% -37%', offset: .2, easing: sine }, { translate: '13% -35%', offset: .75, easing: 'ease-in' }, { translate: '0 0' }], { duration: 2600 }));
  icon.querySelectorAll('.fly').forEach(el => el.animate([[0, 0], [4, -5], [22, -30], [18, -33], [-34, -52], [-37, -49], [14, -24], [12, -20], [1, -2], [0, 0]].map(([x, y], i) => ({ translate: `${x}% ${y}%`, offset: [0, .04, .15, .30, .42, .58, .72, .84, .95, 1][i], easing: sine })), { duration: 4600 }));
  icon.querySelectorAll('.spin img').forEach(el => { const a = el.getAnimations().find(q => q.animationName); a?.updatePlaybackRate(6); clearTimeout(el.calm); el.calm = setTimeout(() => a?.updatePlaybackRate(1), 1300); });
  now.press?.();
};

// ---- 落ちるもの・飛ぶもの ---------------------------------------------------
const piece = (file, cell, cells, w, x, y, box = front) => {                                                                  // 絵の中のcell番目を、写真の(x%, y%)に幅wで置く
  const el = document.createElement('i'), s = icon.clientWidth; el.style.cssText = `width:${w}px;left:${x * s / 100 - w / 2}px;top:${y * s / 100 - w / 2}px;background-image:url(${pic(file)});background-size:${cells * 100}% 100%;background-position:${cell * 100 / (cells - 1)}% 0`; box.append(el); return el;
};
const play = (el, frames, ms, delay = 0) => el.animate(frames, { duration: ms, delay, fill: 'both' }).finished.finally(() => el.remove());
const kinds = { petal: { I: 2.7, size: 2, pace: 20, from: [[82, 6], [92, 14], [99, 24], [104, 33], [75, 1]] }, leaf: { I: 1, size: 5.4, pace: 14, from: [[79, 6], [70, 1], [60, -2]] } };   // 慣性の大きさ、幅(cm)、落ちる速さ(cm/秒)、落ち始める場所
const shed = (kind, count) => {                                                                                               // 花びら・葉: 落ちる紙の運動方程式(Andersen, Pesavento, Wang 2005, J. Fluid Mech. 541)を解いて、ひらめき方を決める
  const { I, size, pace, from } = kinds[kind], c = cm();
  const rate = ([u, v, w, , , q]) => { const V = Math.hypot(u, v) + 1e-9, G = 2 / Math.PI * (Math.PI * w - 1.2 * u * v / V), D = (1.4 - (u * u - v * v) / V / V) * V / Math.PI; return [((I + 1) * w * v - G * v - Math.sin(q) - D * u) / I, (G * u - I * w * u - Math.cos(q) - D * v) / (I + 1), (-u * v - .2 * (1 + Math.abs(w)) * w) * 4 / (I + .5), u * Math.cos(q) - v * Math.sin(q), u * Math.sin(q) + v * Math.cos(q), w]; };
  const add = (s, d, h) => s.map((x, i) => x + d[i] * h), h = .05;
  for (let i = 0; i < count; i++) {
    const w = size * rand(.8, 1.1) * c, half = w / 2, far = 42 * c * rand(.85, 1.1), plane = rand(35, 65) * one([-1, 1]), spin = rand(0, 360) | 0, path = []; let s = [0, 0, rand(-.4, .4), 0, 0, rand(-1.2, 1.2)];
    for (let k = 0; k < 9000 && -s[4] * half < far; k++) { if (k % 6 === 0) path.push(s); const a = rate(s), b = rate(add(s, a, h / 2)), d = rate(add(s, b, h / 2)), e = rate(add(s, d, h)); s = s.map((x, j) => x + h / 6 * (a[j] + 2 * b[j] + 2 * d[j] + e[j])); }
    const time = far / (pace * c), n = path.length - 1, [x, y] = one(from), across = Math.cos(plane * Math.PI / 180);
    play(piece('bits-' + kind, i % 3, 3, w, x + rand(-3, 3), y + rand(-2, 2)), path.map(([, , , px, py, q], k) => ({ transform: `translate(${(px * half * across + wind * c * time * k / n * Math.min(1, k / n * 3)).toFixed(1)}px,${(-py * half).toFixed(1)}px) rotateY(${plane.toFixed(0)}deg) rotateZ(${(-q * 180 / Math.PI).toFixed(1)}deg) rotateX(90deg) rotateZ(${spin}deg)`, opacity: Math.min(1, (1 - k / n) * 4) })), time * 1000, count > 1 ? rand(0, 420) : 0);
  }
};
const powder = (...sides) => {                                                                                                // 枠の肩から、粉雪が少しこぼれる
  for (let i = 0; i < 18; i++) { const [a, b] = sides[i % 2], x = rand(a, b), y = 50 - Math.sqrt(Math.max(0, 42 ** 2 - (Math.abs(x - 50) - 8) ** 2)) - 8, r = rand(.35, 1.1) * cm(), v = rand(24, 36) * cm(), T = rand(.9, 1.3), el = document.createElement('b'); el.style.cssText = `width:${r}px;left:${x}%;top:${y}%`; front.append(el);
    play(el, Array.from({ length: 9 }, (_, k) => { const t = T * k / 8, u = v / cm() / g; return { transform: `translate(${((x < 50 ? -5 : 5) * (1 - Math.exp(-t * 4)) + wind * .5 * t) * cm()}px,${v * (t - u * (1 - Math.exp(-t / u)))}px)`, opacity: Math.min(1, (8 - k) / 4) }; }), T * 1000, rand(0, 260)); }
};
const beans = count => {                                                                                                      // 鬼は外。左下から投げた豆が、枠に当たって跳ね返る
  const s = 40, c = cm();
  for (let i = 0; i < count; i++) {
    const a = rand(178, 232) * Math.PI / 180, nx = Math.cos(a), ny = Math.sin(a), P = [s / 2 + nx * 20.4, s / 2 + ny * 20.4], S = [rand(-24, -15), rand(24, 32)], t1 = rand(.34, .42), v = [(P[0] - S[0]) / t1, (P[1] - S[1]) / t1 - g * t1 / 2], hit = [v[0], v[1] + g * t1], dot = hit[0] * nx + hit[1] * ny, w = [(hit[0] - 1.5 * dot * nx) * .7, (hit[1] - 1.5 * dot * ny) * .7], t2 = rand(.62, .8), T = t1 + t2, turn = rand(-500, 500), frames = [];
    for (let k = 0; k <= 7; k++) { const t = t1 * k / 7; frames.push([t, S[0] + v[0] * t, S[1] + v[1] * t + g * t * t / 2]); } for (let k = 1; k <= 9; k++) { const t = t2 * k / 9; frames.push([t1 + t, P[0] + w[0] * t, P[1] + w[1] * t + g * t * t / 2]); }
    play(piece('bits-bean', i % 4, 4, rand(1.5, 1.8) * c, 0, 0), frames.map(([t, x, y], k) => ({ offset: t / T, transform: `translate(${(x * c).toFixed(1)}px,${(y * c).toFixed(1)}px) rotate(${(turn * t).toFixed(0)}deg)`, opacity: k ? Math.min(1, (16 - k) / 4) : 0 })), T * 1000, i * 75);
  }
};
const puffs = count => {                                                                                                      // 浮き輪が揺れて、まわりの雲が少し舞い上がる
  for (let i = 0; i < count; i++) { const a = (i % 2 ? Math.PI : 0) + rand(-.30, .55) * (i % 2 ? -1 : 1), c = cm(), out = rand(3, 6); play(piece('bits-puff', i % 3, 3, rand(6, 9) * c, 50 + 55 * Math.cos(a), 50 + 55 * Math.sin(a), back), [{ transform: 'scale(.5)', opacity: 0, easing: 'ease-out' }, { transform: `translate(${out * Math.cos(a) * c}px,${-out * .7 * c}px) scale(1)`, opacity: .95, offset: .3, easing: 'linear' }, { transform: `translate(${(out * 1.5 * Math.cos(a) + 2) * c}px,${-out * .9 * c}px) scale(1.25)`, opacity: 0 }], rand(1500, 2100), i * 40); }
};
const planes = count => {                                                                                                     // 論文で折った紙飛行機が、空の奥へ飛んでいく
  for (let i = 0; i < count; i++) {
    const c = cm(), a = -(118 + 26 * i / count + rand(0, 8)) * Math.PI / 180, far = rand(58, 72), wave = rand(0, 6), frames = [];
    for (let k = 0; k <= 24; k++) { const t = k / 24, d = far * (1 - (1 - t) ** 1.7), lift = 2.2 * Math.sin(t * 7 + wave) * (1 - t * .6), x = d * Math.cos(a), y = d * Math.sin(a) + lift, dx = Math.cos(a), dy = Math.sin(a) + .22 * Math.cos(t * 7 + wave); frames.push({ transform: `translate(${(x * c).toFixed(1)}px,${(y * c).toFixed(1)}px) rotate(${(Math.atan2(dy, dx) * 180 / Math.PI + 180).toFixed(1)}deg) scale(${(1.05 - .8 * t ** .8).toFixed(3)})`, opacity: k > 18 ? (24 - k) / 6 : 1 }); }
    play(piece('bits-plane', i % 3, 3, rand(7, 8.4) * c, 26 + 12 * i, 16 - 5 * i, back), frames, rand(2900, 3400), i * 160);
  }
};
const sleigh = () => {                                                                                                        // 遠くのそりが、雲の海から出て空へ昇っていく
  if (scene.querySelector('.sleigh')) return; const box = put('sleigh', scene); image('sleigh', box); const W = scene.clientWidth, H = scene.clientHeight, at = t => [W * (.08 + .98 * t), H * (.96 - .88 * t ** .8)];
  play(box, Array.from({ length: 13 }, (_, k) => { const t = .18 + .82 * k / 12, [x, y] = at(t), [x1, y1] = at(t + .02); return { transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${(Math.atan2(y1 - y, x1 - x) * 180 / Math.PI + 12).toFixed(1)}deg)` }; }), Math.max(5500, W * 5));
};

// ---- きっかけ ---------------------------------------------------------------
let seen = false, last = 0;
new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(icon);
const breeze = () => { if (still.matches || !seen || performance.now() - last < 1500) return; last = performance.now(); stir(.35); };
const wait = () => setTimeout(() => { if (now.idle && seen && !still.matches && !document.hidden) shed(now.idle, 1); wait(); }, rand(9e3, 17e3));   // 花びら・葉は、十数秒に1枚だけ
icon.addEventListener('click', () => { if (still.matches) return; last = performance.now(); press(); });
icon.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') breeze(); });
document.addEventListener('season', e => { dress(e.detail ?? seasonOf(new Date())); setTimeout(breeze, 900); });
dress(new URLSearchParams(location.search).get('season') ?? seasonOf(new Date())); setTimeout(breeze, 2200); wait();
}
