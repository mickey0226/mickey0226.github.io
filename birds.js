// 空を飛ぶ鳥(かもめ・つばめ)。形、羽ばたき、光の当たり方を計算し、WebGLで立体として描く。
// 数・大きさ・速さ・通り道は、下のほうの flocks の表で変えられる。WebGL2が使えない環境では鳥を出さない
{
const canvas = document.querySelector('.birds'), gl = canvas?.getContext('webgl2', { antialias: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
if (gl) {
// ---- 鳥の模型 -------------------------------------------------------------
// 座標は 右向きの鳥で x=前, y=左の翼, z=上。片翼の長さ(体の中心から翼の先まで)を1とする
const curve = pts => t => {                                   // 点 [t, 値] を滑らかにつなぐ
  let i = 0; while (i < pts.length - 2 && t > pts[i + 1][0]) i++;
  const [a, b] = [pts[i], pts[i + 1]], h = b[0] - a[0], u = (t - a[0]) / h, g = k => k <= 0 ? (pts[1][1] - pts[0][1]) / (pts[1][0] - pts[0][0]) : k >= pts.length - 1 ? (pts[k][1] - pts[k - 1][1]) / (pts[k][0] - pts[k - 1][0]) : (pts[k + 1][1] - pts[k - 1][1]) / (pts[k + 1][0] - pts[k - 1][0]);
  const u2 = u * u, u3 = u2 * u;
  return a[1] * (2 * u3 - 3 * u2 + 1) + g(i) * h * (u3 - 2 * u2 + u) + b[1] * (3 * u2 - 2 * u3) + g(i + 1) * h * (u3 - u2);
};
const zip = (t, v) => curve(t.map((x, i) => [x, v[i]]));
const shape = {
  gull: {
    wrist: .42, wx: .06, feathers: 25, notch: .016,
    span: [0, .12, .25, .40, .55, .70, .84, .94, 1],
    lead: [.110, .128, .165, .205, .172, .070, -.068, -.180, -.268],
    trail: [-.150, -.134, -.102, -.070, -.070, -.104, -.172, -.232, -.274],
    thick: .13, camber: .075,
    // 体の輪切り [x, 横の半径, 縦の半径, 高さ]
    body: [[.415, .004, .004, -.012], [.405, .010, .013, -.008], [.370, .013, .017, .000], [.335, .018, .022, .004], [.322, .036, .040, .008], [.300, .054, .058, .013], [.265, .064, .068, .015], [.225, .064, .069, .010], [.180, .070, .076, .000], [.110, .092, .098, -.008], [.020, .108, .112, -.012], [-.080, .102, .102, -.010], [-.170, .080, .078, -.002], [-.250, .054, .050, .006], [-.320, .034, .026, .010], [-.360, .018, .010, .012]],
    tail: { from: -.27, inner: [[0, -.27, 0], [.5, -.40, 0], [1, -.475, 0]], outer: [[0, -.27, .035], [.5, -.38, .080], [1, -.462, .118]] }
  },
  swallow: {
    wrist: .31, wx: .05, feathers: 21, notch: .013,
    span: [0, .14, .30, .45, .60, .75, .90, 1],
    lead: [.110, .150, .172, .128, .030, -.112, -.300, -.450],
    trail: [-.120, -.104, -.088, -.100, -.150, -.236, -.362, -.456],
    thick: .12, camber: .07,
    body: [[.392, .003, .003, -.004], [.380, .012, .009, -.003], [.352, .026, .020, .000], [.330, .044, .040, .004], [.295, .060, .060, .006], [.250, .066, .068, .004], [.200, .072, .074, -.002], [.120, .088, .088, -.010], [.020, .092, .092, -.012], [-.080, .078, .076, -.006], [-.170, .054, .050, .002], [-.250, .032, .027, .008], [-.310, .016, .011, .010]],
    tail: { from: -.24, inner: [[0, -.24, 0], [.35, -.40, .012], [.6, -.475, .062], [1, -.735, .172]], outer: [[0, -.24, .030], [.35, -.37, .074], [.6, -.485, .104], [1, -.740, .176]] }
  }
};
const PART = { body: 0, wing: 1, tail: 2 };
const build = kind => {
  const S = shape[kind], V = [], I = [], lead = zip(S.span, S.lead), trail = zip(S.span, S.trail);
  // 格子 nu×nv の面を足す。f(u,v) は [x,y,z], info(u,v) は [部位, s, c, 面]
  const sheet = (nu, nv, f, info, flip) => {
    const base = V.length / 10, e = 1e-3;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, p = f(u, v), a = f(Math.min(1, u + e), v), b = f(Math.max(0, u - e), v), c = f(u, Math.min(1, v + e)), d = f(u, Math.max(0, v - e));
      const du = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dv = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      let n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]]; const l = (flip ? 1 : -1) * Math.hypot(...n) || 1; n = n.map(x => x / l);
      V.push(...p, ...n, ...info(u, v));
      if (i < nu && j < nv) { const q = base + i * (nv + 1) + j; I.push(q, q + 1, q + nv + 1, q + 1, q + nv + 2, q + nv + 1); }
    }
  };
  // 体(くちばし・頭・胴)
  const xs = S.body.map(b => b[0]), at = k => curve(S.body.map((b, i) => [i / (S.body.length - 1), b[k]])), bx = at(0), ry = at(1), rz = at(2), zc = at(3);
  sheet(44, 20, (u, v) => { const a = v * 2 * Math.PI; return [bx(u), Math.max(0, ry(u)) * Math.sin(a), zc(u) + Math.max(0, rz(u)) * Math.cos(a)]; }, (u, v) => [PART.body, bx(u), Math.cos(v * 2 * Math.PI), 0], false);
  // 翼(左右, 上面と下面)。後ろの縁は羽の先が1枚ずつ並ぶので、羽の枚数(feathers)に合わせて波打つ
  const y0 = .045, tips = s => { const u = s * S.feathers % 1; return (1 - Math.pow(Math.abs(2 * u - 1), 2.4)) * (s > .5 ? S.notch * (1 + 1.6 * (s - .5)) : S.notch * .55) * Math.min(1, (1 - s) * 14); };
  for (const side of [1, -1]) for (const top of [1, -1]) sheet(S.feathers * 6, 10, (s, c) => {
    const l = lead(s), t = trail(s) - tips(s) + S.notch * .5, ch = Math.max(.004, l - t), h = S.thick * (1 - .72 * s) * ch, k = Math.sqrt(c) * (1 - c) * 1.9 * (1 - .35 * c);
    return [l - ch * c, side * (y0 + (1 - y0) * s), S.camber * ch * 4 * c * (1 - c) * (1.1 - c * .5) + top * h * .5 * k + .02 * (1 - s)];
  }, (s, c) => [PART.wing, s, c, top], side * top > 0);
  // 尾
  const T = S.tail, cx = k => zip(T[k].map(p => p[0]), T[k].map(p => p[1])), cy = k => zip(T[k].map(p => p[0]), T[k].map(p => p[2])), ix = cx('inner'), iy = cy('inner'), ox = cx('outer'), oy = cy('outer');
  for (const side of [1, -1]) for (const top of [1, -1]) sheet(16, 4, (l, a) => {
    const x = ix(l) + (ox(l) - ix(l)) * a, y = iy(l) + (oy(l) - iy(l)) * a; return [x, side * y, .010 + top * .004 * (1 - l) - .10 * y * y];
  }, (l, a) => [PART.tail, l, a, top], side * top < 0);
  return { V: new Float32Array(V), I: new Uint16Array(I), wrist: S.wrist, wx: S.wx };
};

// ---- 描き方 ---------------------------------------------------------------
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aI; // aI=(部位, s, c, 面)
uniform mat3 uR; uniform vec4 uAt; uniform vec4 uWing; uniform vec2 uWrist; uniform float uDeep; // uAt=(中心x,中心y,大きさ,-) クリップ座標, uWing=(肩, 手首, たたみ, 上下)
out vec3 vN; out vec4 vI; out vec3 vP; out float vY;
void turn(inout vec2 p, float a){ float c=cos(a), s=sin(a); p=vec2(c*p.x-s*p.y, s*p.x+c*p.y); }
void main(){
  vec3 p=aP, n=aN; float side=p.y<0.?-1.:1.; vY=abs(p.y);
  if(aI.x==1.){
    p.y*=side; n.y*=side;
    float w=uWrist.x, k=smoothstep(w-.14,w+.16,p.y), r=smoothstep(.03,.12,p.y);
    // 手首から先を後ろへたたむ
    vec2 q=vec2(p.x-uWrist.y, p.y-w); turn(q, uWing.z*k); p.xy=q+vec2(uWrist.y,w); vec2 m=n.xy; turn(m,uWing.z*k); n.xy=m;
    // 手首で曲げ、肩で羽ばたく
    q=vec2(p.y-w,p.z); turn(q,uWing.y*k); p.yz=vec2(q.x+w,q.y); m=n.yz; turn(m,uWing.y*k); n.yz=m;
    q=vec2(p.y-.05,p.z); turn(q,uWing.x*r); p.yz=vec2(q.x+.05,q.y); m=n.yz; turn(m,uWing.x*r); n.yz=m;
    p.y*=side; n.y*=side;
  }
  p.z+=uWing.w; vP=aP; vI=aI; vN=uR*n; vec3 e=uR*p;
  gl_Position=vec4(uAt.xy+e.xy*uAt.zw, -e.z*.03-uDeep, 1.);
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vN; in vec4 vI; in vec3 vP; in float vY; out vec4 o;
uniform float uKind, uAlpha; uniform vec4 uHaze; uniform vec3 uSun;
float hash(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
float grain(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec3 n=normalize(vN), a; float gloss=0., thin=0., s=vI.y, c=vI.z; bool top=vI.w>0.;
  float feather=0., vane=0.;
  if(vI.x==1.){
    // 羽の重なり: 隣の羽との境は細い影、羽の中は先へ向かって少し明るい。小さく映るときは消える
    float N=uKind<.5?25.:21., x=s*N, fw=fwidth(x), q=fract(x), clear=smoothstep(.75,.22,fw); float open=smoothstep(.30,.52,c);
    feather=(smoothstep(.20+fw,.0,q)+smoothstep(1.-.10-fw,1.,q))*open*clear; vane=(q-.5)*open*clear;
    // 前のほうを覆う短い羽(雨おおい羽)の並び
    float cov=smoothstep(.06,.0,abs(c-.33-.03*sin(x*3.1416)))*(1.-open*.3)*clear; feather+=cov*.55;
    if(uKind<.5){ // かもめ
      vec3 grey=vec3(.60,.645,.70), dark=vec3(.085,.09,.105), white=vec3(.97);
      float tip=smoothstep(.80,.86,s+c*.05), band=max(smoothstep(.80,.88,c)*(1.-smoothstep(.62,.8,s)), smoothstep(.10,.04,c)*(1.-smoothstep(.45,.8,s)));
      a=top?mix(grey,white,band):mix(white,vec3(.86,.90,.95),smoothstep(.35,.7,c)*smoothstep(.35,.6,s));
      a=mix(a,top?dark:vec3(.20,.21,.235),tip); a=mix(a,white,smoothstep(.985,.995,s)*.6);
      a*=1.-feather*.12+vane*.08; thin=smoothstep(.25,.55,c)*(1.-tip*.85)*(1.-feather*.45);
    } else { // つばめ
      vec3 blue=vec3(.040,.065,.125), brown=vec3(.085,.085,.095);
      a=top?mix(blue,brown,smoothstep(.30,.5,c)*.85):mix(vec3(.62,.55,.48),vec3(.155,.155,.17),smoothstep(.20,.40,c+s*.16));
      a*=1.-feather*.26+vane*.14; gloss=top?(1.-smoothstep(.3,.6,c)*.7)*.45:0.; thin=smoothstep(.3,.6,c)*.32*(1.-feather*.4);
    }
  } else if(vI.x==2.){
    float fw=fwidth(c*6.), ln=smoothstep(.22+fw,.0,abs(fract(c*6.)-.5))*smoothstep(.9,.3,fw)*smoothstep(.15,.5,s);
    if(uKind<.5){ a=vec3(.97)*(1.-ln*.12); thin=.75*(1.-ln*.4); }
    else { a=vec3(.05,.065,.11); a=mix(a,vec3(.88),smoothstep(.30,.36,s)*smoothstep(.50,.44,s)*smoothstep(.72,.5,c)*.8); a*=1.-ln*.2; gloss=top?.25:0.; }
  } else {
    float x=vP.x, up=vI.z; // up: 1=背, -1=腹
    if(uKind<.5){
      a=vec3(.97); a=mix(a,vec3(.60,.645,.70),smoothstep(.30,.62,up)*smoothstep(.17,.10,x)*smoothstep(-.24,-.17,x));
      a=mix(a,vec3(.86,.58,.20),smoothstep(.334,.341,x)); a=mix(a,vec3(.05),smoothstep(.0125,.0075,length(vec2(x-.303,vP.z-.026)))*step(.02,vY));
    } else {
      vec3 blue=vec3(.040,.065,.125), cream=vec3(.86,.80,.72), rust=vec3(.40,.15,.075);
      float side=smoothstep(-.12,.12,up+.10-smoothstep(.12,.30,x)*.28);
      a=mix(cream,blue,side); a=mix(a,blue,smoothstep(.150,.165,x)*smoothstep(.205,.190,x)); a=mix(a,rust,(1.-side)*smoothstep(.195,.215,x));
      a=mix(a,rust,smoothstep(.325,.335,x)*smoothstep(.0,.35,up)); a=mix(a,vec3(.07,.08,.10),smoothstep(.350,.356,x)); gloss=side*smoothstep(.36,.34,x)*.45;
      a=mix(a,vec3(.02),smoothstep(.014,.009,length(vec2(x-.316,vP.z-.014)))*step(.02,vY));
    }
  }
  // 光: 太陽(uSun の向き。多くは鳥の後ろ上)、空の青、下の雲の白。薄い羽は後ろからの光を通し、輪郭は細く光る
  a*=.95+.10*grain(vI.x==1.?vec2(s*90.,c*26.):vP.xz*70.);
  float d=dot(n,uSun), lit=smoothstep(-.10,.80,d), back=max(-d,0.)*thin, up=clamp(n.y*.5+.5,0.,1.);
  float ao=vI.x==1.?mix(.62,1.,smoothstep(.0,.24,s)):mix(.86,1.,smoothstep(.02,.10,vY));
  vec3 around=mix(vec3(.74,.77,.82),vec3(.44,.53,.67),up)*(vI.x==1.&&!top?.93:1.);
  vec3 k=around*ao+vec3(.98,.95,.89)*lit*.62+vec3(1.04,1.00,.90)*back*.50;
  vec3 col=a*k; float edge=pow(1.-clamp(n.z,0.,1.),3.), sun=clamp(dot(normalize(n.xy+1e-4),normalize(uSun.xy+1e-4)),0.,1.);
  col+=edge*sun*max(-uSun.z,0.)*vec3(.62,.60,.55)*(.35+.65*dot(a,vec3(.33)));
  vec3 h=normalize(uSun+vec3(0.,0.,1.)); col+=gloss*(pow(max(dot(n,h),0.),22.)*vec3(.26,.32,.42)+edge*vec3(.07,.10,.16));
  col=col*(1.+col*.12)/(1.+col*.16);
  col=mix(col,uHaze.rgb,uHaze.a); o=vec4(clamp(col,0.,1.),1.)*uAlpha;
}`;

// ---- 飛び方 ---------------------------------------------------------------
// 画面の座標は x=右, y=下, z=手前 (px)。輪(ring)は回り続け、道(way)は端から端へ飛んで画面の外で戻る
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, rad = Math.PI / 180;
const ring = (x, y, r, tilt, turn = 1) => ({ closed: true, pts: Array.from({ length: 12 }, (_, i) => { const a = turn * i * Math.PI / 6; return [x + r * Math.cos(a), y - r * Math.sin(a) * Math.sin(-tilt * rad), r * Math.sin(a) * Math.cos(tilt * rad)]; }) });
const way = pts => ({ closed: false, pts: pts.map(([x, y, z = 0]) => [x, y, z]) });
const track = ({ pts, closed }) => {                          // 点を滑らかにつなぎ、長さで引けるようにする
  const n = pts.length, m = closed ? n : n - 1, N = m * 24, q = i => pts[closed ? (i % n + n) % n : clamp(i, 0, n - 1)];
  const P = u => { const i = Math.min(m - 1, Math.floor(u)), t = u - i; return [0, 1, 2].map(k => { const a = q(i - 1)[k], b = q(i)[k], c = q(i + 1)[k], d = q(i + 2)[k]; return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }); };
  const to = [0]; let p = P(0); for (let i = 1; i <= N; i++) { const r = P(i * m / N); to.push(to[i - 1] + Math.hypot(r[0] - p[0], r[1] - p[1], r[2] - p[2])); p = r; }
  const len = to[N];
  return { len, at(s) { s = closed ? (s % len + len) % len : clamp(s, 0, len); let a = 0, b = N; while (b - a > 1) { const c = a + b >> 1; to[c] <= s ? a = c : b = c; } return P((a + (s - to[a]) / (to[b] - to[a] || 1)) * m / N); } };
};
// 種類ごとの癖: 羽ばたきの回数/秒, 羽ばたきと滑空がひと回りする秒数, 曲がるときの傾きやすさ(px)
const habit = { gull: { beat: 1.9, cycle: 6.4, share: .12, bank: 150 }, swallow: { beat: 5, cycle: 2.3, share: .5, bank: 230 } };
const pose = (kind, th, a) => {                               // 肩, 手首, たたみ, 体の上下。a=0で滑空, 1で羽ばたき
  const s = Math.sin(th), up = Math.max(0, Math.cos(th));
  return kind === 'gull' ? [.17 + .50 * s * a, -.22 - .30 * up * a, .10 + .42 * up * a, -.05 * s * a] : [.10 + .70 * s * a, -.12 - .34 * up * a, mix(.46, .10 + .55 * up, a), -.05 * s * a];
};

// 群れの表。hero=最初の画面と一緒に動く, sky=画面に固定(章の間の空に見える)
// size=翼の端から端まで(px), speed=1秒に進むpx, tilt=見る角度(−は下から見上げる), haze=遠くのかすみ, start=最初の位置(0〜1)
// path(W,H,b,i): W,H=画面, b=名前の位置(top,bottom,right)と最初の画面の高さ(hero), i=何羽目か
const wide = (W, b) => W - b.right > 420;                     // 名前の右に空きがあるか(なければ名前の下を飛ぶ)
const flocks = [
  { on: 'hero', kind: 'gull', speed: 104, tilt: -21, size: [78, 64, 70, 54, 60], start: [.36, .08, .90, .80, .97], path: (W, H, b, i) => {
    const big = wide(W, b), R = W - b.right; if (W < 640 && i > 2) return null;
    const r = big ? Math.min(205, R * .25) : W * .24;
    return ring((big ? b.right + R * .29 : W * .60) + [0, 26, -10, 34, 14][i] * (big ? 1 : .5), (big ? b.hero * .30 : b.bottom + 58) + [0, -34, 26, 12, -14][i] * (big ? 1 : .5), r * [1, .72, .86, .58, 1.08][i], -21, i === 3 ? -1 : 1); } },
  { on: 'hero', kind: 'gull', speed: 34, tilt: -8, haze: .30, size: [27, 22, 24, 20], start: [.60, .605, .618, .63], path: (W, H, b, i) => { const y = b.bottom + 40 + [0, 10, -4, 7][i]; return way([[W + 160, y + 22, 200], [W * .7, y + 6, 60], [W * .4, y + 18, -60], [-160, y, 40]]); } },
  { on: 'hero', kind: 'swallow', speed: 290, tilt: -12, size: [82, 70], start: [.42, .404], path: (W, H, b, i) => {
    const d = [0, 16][i];
    if (!wide(W, b)) { const y = u => b.bottom + 34 + (b.hero * .80 - b.bottom - 34) * u + d; return way([[W + 1500, y(1), 0], [W + 120, y(.9), 60], [W * .66, y(.55), 160], [W * .30, y(.62), 60], [W * .10, y(.25), -90], [W * .40, y(.0), -200], [W * .8, y(.3), -120], [W + 160, y(.1), 0], [W + 1300, y(0), 0]]); }
    const x = u => b.right + 60 + (W - b.right - 60) * u, y = u => b.hero * u + d;
    return way([[W + 1500, y(1), 0], [x(1.25), y(.86), 60], [x(.82), y(.66), 190], [x(.48), y(.62), 210], [x(.17), y(.50), 90], [x(.05), y(.27), -120], [x(.20), y(.11), -260], [x(.46), y(.18), -220], [x(.70), y(.34), -40], [x(.98), y(.25), 90], [x(1.3), y(.06), 0], [W + 1300, y(-.2), 0]]); } },
  { on: 'sky', kind: 'gull', speed: 128, tilt: -20, size: [84, 70, 76, 60], start: [.05, .33, .58, .82], path: (W, H, b, i) => { const r = Math.min(W * .36, 430) * [1, .7, .86, .5][i]; return ring(W * [.42, .62, .34, .68][i], H * [.34, .58, .74, .22][i], r, -20, i % 2 ? -1 : 1); } },
  { on: 'sky', kind: 'swallow', speed: 330, tilt: -14, size: [84, 74, 68], start: [.10, .07, .52], path: (W, H, b, i) => { const d = [0, 34, -60][i], y = u => H * u + d; return way([[-900, y(.3), 0], [-160, y(.36), 0], [W * .22, y(.62), 160], [W * .50, y(.70), 240], [W * .74, y(.46), 60], [W * .62, y(.22), -240], [W * .36, y(.30), -260], [W * .26, y(.52), -60], [W * .52, y(.84), 180], [W * .86, y(.66), 120], [W + 160, y(.40), 0], [W + 900, y(.3), 0]]); } }
];

// ---- 描画 -----------------------------------------------------------------
const compile = (type, text) => { const h = gl.createShader(type); gl.shaderSource(h, text); gl.compileShader(h); return h; };
let prog, U, mesh;
const setup = () => {
  prog = gl.createProgram(); gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
  U = Object.fromEntries(['uR', 'uAt', 'uWing', 'uWrist', 'uKind', 'uHaze', 'uSun', 'uDeep', 'uAlpha'].map(n => [n, gl.getUniformLocation(prog, n)]));
  mesh = Object.fromEntries(['gull', 'swallow'].map(kind => {
    const m = build(kind), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, m.V, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.I, gl.STATIC_DRAW);
    [3, 3, 4].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, [0, 12, 24][i]); });
    return [kind, { vao, count: m.I.length, wrist: m.wrist, wx: m.wx }];
  }));
  gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);
};
let W, H, hero, sun, open = [], birds = [];
const measure = () => {                                       // 画面と名前の大きさを測り、通り道を引く
  W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
  const k = Math.min(devicePixelRatio > 1 ? devicePixelRatio : 1.5, 2, Math.sqrt(3e6 / (W * H))); const cw = Math.round(W * k), ch = Math.round(H * k); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; gl.viewport(0, 0, cw, ch); }
  const g = document.querySelector('.sun')?.getBoundingClientRect(); sun = g ? [g.left + g.width / 2, g.top + g.height / 2 + scrollY] : [W * .7, 200];   // 最初の画面の太陽の位置
  const h1 = document.querySelector('h1'), t = document.createRange(); t.selectNodeContents(h1);
  const r = h1.getBoundingClientRect(), y = scrollY; hero = document.querySelector('header').offsetHeight;
  const b = { top: r.top + y, bottom: r.bottom + y, right: t.getBoundingClientRect().right, hero }, s = Math.min(1, .5 + W / 2100);
  const parts = [...document.querySelectorAll('section')].map(e => { const q = e.getBoundingClientRect(); return [q.top + y, q.bottom + y]; });
  open = parts.map(([, end], i) => [end, parts[i + 1]?.[0] ?? 1e9]).filter(([a, z]) => z - a > 40);
  birds = flocks.flatMap(f => f.size.flatMap((size, i) => {
    const p = f.path(W, H, b, i); if (!p) return [];         // 狭い画面では数を減らす
    const old = birds.find(q => q.f === f && q.i === i), way = track(p);
    return { f, i, way, size: size * s, s: old ? old.s / old.way.len * way.len : f.start[i] * way.len, th: old?.th ?? i * 2.1, clock: old?.clock ?? i * 1.7 };
  }));
};
const draw = dt => {
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); const top = scrollY; let vao;
  for (const o of birds) {
    const { f, way, i } = o, h = habit[f.kind], k = Math.min(1, W / 900) * .35 + .65;
    o.s = (o.s + dt * f.speed * k) % way.len; o.clock += dt;
    const e = 9, p = way.at(o.s), p0 = way.at(o.s - e), p1 = way.at(o.s + e), y = p[1] - (f.on === 'hero' ? top : 0), size = o.size * (1 + p[2] / 1100);
    const go = norm([p1[0] - p0[0], p0[1] - p1[1], p1[2] - p0[2]]), bend = [p1[0] - 2 * p[0] + p0[0], 2 * p[1] - p1[1] - p0[1], p1[2] - 2 * p[2] + p0[2]].map(x => x / (e * e));
    // 羽ばたき: 上るときと、周期の決まった部分だけ。残りは滑空
    const beat = smooth(-.25, .35, Math.sin(o.clock * 2 * Math.PI / h.cycle + i * 1.9) + (h.share - .5) * 2 + go[1] * 1.6), a = o.a = o.a === undefined ? beat : mix(o.a, beat, clamp(dt * 5));
    o.th += dt * 2 * Math.PI * h.beat * (1 + i * .035) * (f.haze ? .8 : 1);
    if (y < -size || y > H + size || p[0] < -size || p[0] > W + size) continue;
    const alpha = f.on === 'hero' ? 1 : clamp((y - (hero - top) + 60) / 60); if (!alpha) continue;
    // 向き: 進む方向が前。曲がるときは内側へ傾く
    const sway = .05 * Math.sin(o.clock * 1.1 + i * 2), up0 = [sway, Math.cos(f.tilt * rad), Math.sin(f.tilt * rad)], lift = norm(up0.map((u, j) => u + bend[j] * h.bank)), left = norm(cross(lift, go)), up = cross(go, left);
    const m = mesh[f.kind]; if (vao !== m) { gl.bindVertexArray(m.vao); gl.uniform2f(U.uWrist, m.wrist, m.wx); gl.uniform1f(U.uKind, f.kind === 'gull' ? 0 : 1); vao = m; }
    gl.uniformMatrix3fv(U.uR, false, [...go, ...left, ...up]); gl.uniform4f(U.uAt, p[0] / W * 2 - 1, 1 - y / H * 2, size / W, size / H);
    gl.uniform4f(U.uWing, ...pose(f.kind, o.th, a)); gl.uniform4f(U.uHaze, .52, .70, .90, (f.haze || .03) + Math.max(0, -p[2]) / 2600);
    // 太陽は鳥の向こう側にあるので、光は後ろ上から、太陽のある側へ寄って当たる
    gl.uniform3f(U.uSun, ...norm(f.on === 'hero' ? [clamp((sun[0] - p[0]) / 420, -1, 1), .85 + clamp((p[1] - sun[1]) / 420, -.6, .6), -.62] : [-.5, .85, -.5])); gl.uniform1f(U.uDeep, clamp(p[2] / 1400, -.9, .9)); gl.uniform1f(U.uAlpha, alpha);
    gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
  }
};
const still = matchMedia('(prefers-reduced-motion:reduce)'); let last = 0, wait = 0;
const inSky = () => scrollY < hero || open.some(([a, z]) => z > scrollY && a < scrollY + H);   // 空が見えていない間は止まり、スクロールで再開する
const tick = now => { wait = 0; if (gl.isContextLost()) return; if (!inSky()) return; draw(still.matches ? 0 : Math.min(.05, (now - last) / 1000)); last = now; if (!still.matches) next(); };
const next = () => { wait ||= requestAnimationFrame(tick); };
setup(); measure(); next();
let lastW = 0, lastH = 0; const resize = () => { if (canvas.clientWidth === lastW && canvas.clientHeight === lastH) return; lastW = canvas.clientWidth; lastH = canvas.clientHeight; measure(); next(); };
addEventListener('resize', resize); addEventListener('scroll', next, { passive: true }); still.addEventListener('change', next);
document.fonts?.ready.then(() => { measure(); next(); });
new ResizeObserver(() => { measure(); next(); }).observe(document.body);
canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => { setup(); measure(); next(); });
}
}
