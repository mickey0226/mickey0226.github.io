// 空を飛ぶ鳥(かもめ・つばめ)。形、羽ばたき、光の当たり方を計算し、WebGLで立体として描く。
// 数・大きさ・速さ・通り道は、下のほうの flocks の表で変えられる。WebGL2が使えない環境では鳥を出さない
{
const canvas = document.querySelector('.birds'), gl = canvas?.getContext('webgl2', { antialias: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
if (gl) {
// ---- 鳥の模型 -------------------------------------------------------------
// 座標は x=前, y=左の翼, z=上。片翼の長さ(体の中心から翼の先まで)を1とする。
// 翼は骨(肩→ひじ→手首→指先)に羽を1枚ずつ付けて作る。骨の上の位置 t は 肩=-1, ひじ=0, 手首=1, 指先=2
const line = pts => x => {                                    // 点 [x, 値] を滑らかにつなぐ
  let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++;
  const [a, b] = [pts[i], pts[i + 1]], h = b[0] - a[0], u = Math.min(1, Math.max(0, (x - a[0]) / h)), g = k => { const p = pts[Math.max(0, k - 1)], q = pts[Math.min(pts.length - 1, k + 1)]; return (q[1] - p[1]) / (q[0] - p[0]); };
  const u2 = u * u, u3 = u2 * u; return a[1] * (2 * u3 - 3 * u2 + 1) + g(i) * h * (u3 - 2 * u2 + u) + b[1] * (3 * u2 - 2 * u3) + g(i + 1) * h * (u3 - u2);
};
const kinds = {
  gull: {                                                     // かもめ
    shoulder: [.050, .045], bones: [.180, .205, .160], count: [8, 15, 10],
    len: line([[-1, .175], [-.4, .192], [0, .205], [.5, .215], [.97, .222], [1, .250], [1.25, .305], [1.5, .365], [1.75, .425], [2, .470]]),
    wide: line([[-1, .034], [0, .024], [.95, .024], [1, .030], [1.5, .027], [2, .021]]), bend: .15,
    // 体の輪切り [x, 横の半径, 縦の半径, 高さ]。前の5つがくちばし
    body: [[.408, .002, .003, -.024], [.401, .007, .011, -.015], [.378, .009, .0155, -.004], [.350, .011, .0155, .001], [.322, .015, .020, .004], [.309, .026, .031, .008], [.290, .038, .043, .013], [.264, .047, .051, .016], [.232, .051, .054, .015], [.196, .053, .056, .009], [.154, .061, .065, .002], [.095, .079, .083, -.006], [.028, .091, .094, -.012], [-.046, .090, .090, -.013], [-.120, .077, .075, -.008], [-.186, .058, .054, .000], [-.250, .037, .031, .007], [-.315, .016, .011, .011]],
    tail: { x: -.215, n: 12, len: j => .235 - .012 * j * j, wide: .030, fork: 0 }, feet: [-.315, .013, -.026]
  },
  swallow: {                                                  // つばめ
    shoulder: [.070, .050], bones: [.110, .135, .110], count: [6, 9, 9],
    len: line([[-1, .215], [0, .265], [.6, .280], [.97, .290], [1, .330], [1.25, .400], [1.5, .480], [1.75, .570], [2, .640]]),
    wide: line([[-1, .040], [0, .030], [.95, .030], [1, .034], [1.5, .032], [2, .024]]), bend: .17,
    body: [[.338, .001, .002, -.004], [.332, .006, .005, -.003], [.320, .013, .009, -.002], [.310, .021, .015, .000], [.300, .031, .026, .003], [.284, .043, .040, .007], [.258, .053, .052, .009], [.226, .058, .058, .007], [.186, .064, .066, .001], [.130, .076, .078, -.006], [.060, .084, .085, -.011], [-.010, .080, .080, -.010], [-.080, .066, .064, -.005], [-.150, .046, .042, .002], [-.215, .027, .022, .007], [-.275, .012, .009, .009]],
    tail: { x: -.165, n: 12, len: j => .29 + .035 * j * j + .30 * Math.pow(Math.abs(j), 9), wide: .026, fork: 1 }, feet: [-.20, .009, -.027]
  }
};
const PART = { body: 0, feather: 1, cover: 2, tail: 3, foot: 4 };
// 1頂点は10個の数。羽: [t, 軸からのずれ, 根元からの割合v, 長さ, そり, 何枚目, 部位, 左右, 幅の中の位置u, 0]  体: [x,y,z, 法線, 部位, 0, 0, 0]
const build = kind => {
  const K = kinds[kind], V = [], I = [];
  const grid = (nu, nv, f) => { const base = V.length / 10; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { V.push(...f(i, j)); if (i < nu && j < nv) { const q = base + i * (nv + 1) + j; I.push(q, q + 1, q + nv + 1, q + 1, q + nv + 2, q + nv + 1); } } };
  // 回転体に近い面(体, 足)
  const loft = (rows, nu, nv, part, y0 = 0) => {
    const at = k => line(rows.map((r, i) => [i / (rows.length - 1), r[k]])), X = at(0), A = at(1), B = at(2), Z = at(3);
    const p = (u, a) => [X(u), y0 + Math.max(0, A(u)) * Math.sin(a), Z(u) + Math.max(0, B(u)) * Math.cos(a)];
    grid(nu, nv, (i, j) => { const u = i / nu, a = j / nv * 2 * Math.PI, e = 2e-3, P = p(u, a), q = p(Math.min(1, u + e), a), r = p(Math.max(0, u - e), a), s = p(u, a + e), t = p(u, a - e), d = [0, 1, 2].map(k => q[k] - r[k]), g = [0, 1, 2].map(k => s[k] - t[k]);
      let n = [g[1] * d[2] - g[2] * d[1], g[2] * d[0] - g[0] * d[2], g[0] * d[1] - g[1] * d[0]]; const l = Math.hypot(...n); n = l > 1e-12 ? n.map(x => x / l) : [i ? -1 : 1, 0, 0]; return [...P, ...n, part, 0, 0, 0]; });
  };
  loft(K.body, 52, 22, PART.body);
  const [fx, fy, fz] = K.feet; for (const s of [1, -1]) loft([[fx + .085, .004, .004, fz + .012], [fx + .070, .007, .007, fz + .004], [fx + .035, .006, .006, fz + .004], [fx + .015, .010, .006, fz + .008], [fx, .003, .003, fz + .013]], 6, 6, PART.foot, s * fy);
  // 1枚の羽。先は丸く、軸は前寄り
  const rows = [0, .16, .36, .56, .72, .83, .90, .95, .98, 1], vane = (v, r) => Math.min(1, .45 + v * 4) * (v > 1 - r ? Math.sqrt(Math.max(0, 1 - ((v - 1 + r) / r) ** 2)) : 1);   // r=先の丸みの長さ
  const feather = (t, L, W, lead, bend, id, part, side, r = .1) => grid(rows.length - 1, 2, (i, j) => { const v = rows[i], u = j - 1, w = W * vane(v, r); return [t, u < 0 ? -w * lead : u * w * (1 - lead), v, L, bend, id, part, side, u, 0]; });
  const [n3, n2, n1] = K.count;
  for (const side of [1, -1]) {
    for (let i = 0; i < n3; i++) { const t = -1 + (i + .5) / n3; feather(t, K.len(t), K.wide(t) * 2.4, .42, 0, i, PART.feather, side, .10); }
    for (let i = 0; i < n2; i++) { const t = (i + .5) / n2 * .97; feather(t, K.len(t), K.wide(t) * 1.9, .34, .02, 20 + i, PART.feather, side, .07); }
    for (let i = 0; i < n1; i++) { const q = i / (n1 - 1), t = 1 + q; feather(t, K.len(t), K.wide(t) * (2.0 - .3 * q), .38 - .16 * q, K.bend * q, 41 + i, PART.feather, side, .09 + .10 * q); }
    // 羽の根元を覆う面(上と下)。位置は骨の曲がりで決まるので、ここでは t と前後の割合だけを渡す
    for (const top of [1, -1]) grid(26, 8, (i, j) => [-1 + 3 * i / 26, (j / 8) ** 1.5, top, 0, 0, 0, PART.cover, side, 0, 0]);
  }
  for (let i = 0; i < K.tail.n; i++) { const j = i / (K.tail.n - 1) * 2 - 1, a = Math.abs(j); feather(j, K.tail.len(j), K.tail.wide * (K.tail.fork ? 1 - .45 * a ** 6 : 1.25), .5 - .22 * a, 0, i, PART.tail, j < 0 ? -1 : 1, K.tail.fork ? .3 : .09); }
  return { V: new Float32Array(V), I: new Uint16Array(I) };
};

// ---- 羽ばたき -------------------------------------------------------------
// ph=羽ばたきの位相(0=振り上げた所, 0〜0.5が打ち下ろし, 0.5〜1が振り上げ), a=0で滑空 1で羽ばたき, g=滑空のときの翼のすぼめ方(0=広げる, 1=たたむ)
// 打ち下ろしは翼をいっぱいに広げ、振り上げは手首とひじを曲げて翼をすぼめる。角度は度
const joints = {
  gull:    { open: [-17, 21, -25, -30], fold: [-44, 56, -66, -80], up: 9, swing: 33, wrist: [-5, -46], rest: [15, -27], twist: [.10, -.24], flex: .92 },
  swallow: { open: [-12, 22, -17, -25], fold: [-46, 60, -66, -82], up: 7, swing: 50, wrist: [-3, -50], rest: [9, -13], twist: [.10, -.26], flex: 1.0 }
};
const lerp = (a, b, t) => a + (b - a) * t, deg = Math.PI / 180;
const pose = (kind, ph, a, g) => {
  const K = kinds[kind], R = joints[kind], c = ph - Math.floor(ph), s = Math.sin(2 * Math.PI * c), up = Math.pow(Math.max(0, -Math.sin(2 * Math.PI * (c - .035))), 1.15), down = Math.max(0, s);
  const fold = lerp(g, R.flex * up, a), [h, u, m, tip] = R.open.map((v, i) => lerp(v, R.fold[i], fold) * deg);
  const out = (p, L, ang) => [p[0] + L * Math.sin(ang), p[1] + L * Math.cos(ang)], S = K.shoulder, E = out(S, K.bones[0], h), W = out(E, K.bones[1], u), H = out(W, K.bones[2], m);
  const back = -92 * deg;
  return {
    J0: [...S, ...E], J1: [...W, ...H], fan: [-90 * deg, back, lerp(back, tip, .30 - .12 * fold), tip],
    bend: [lerp(R.rest[0], R.up + R.swing * Math.cos(2 * Math.PI * c), a) * deg, lerp(R.rest[1] - 10 * g, lerp(R.wrist[0], R.wrist[1], up), a) * deg, lerp(.03, R.twist[0] * down + R.twist[1] * up, a), lerp(.10, .20 * down - .10 * up, a)],
    bob: -.035 * Math.cos(2 * Math.PI * c) * a
  };
};

// ---- 描き方 ---------------------------------------------------------------
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; layout(location=2) in vec2 aC;
uniform mat3 uR; uniform vec4 uAt;      // 向き, 画面の位置と大きさ
uniform vec4 uJ0, uJ1;                  // 骨: 肩xy ひじxy, 手首xy 指先xy
uniform vec4 uFan;                      // 羽の向き(角度): 体のそば, ひじ, 手首, 指先
uniform vec4 uBend;                     // 肩の上げ下げ, 手首の上げ下げ, 翼のねじれ, 羽のしなり
uniform vec4 uPose;                     // 体の上下, 頭の戻し(傾き, うなずき), 尾の開き
uniform vec3 uTail; uniform float uDeep;
out vec3 vN; out vec4 vI; out vec4 vP;  // vI=(部位, t, u, v)  vP=(体の座標 または 羽の番号と長さ, 翼の付け根からの距離)
vec2 spin(vec2 p, float a){ float c=cos(a), s=sin(a); return vec2(c*p.x-s*p.y, s*p.x+c*p.y); }
vec2 bone(float t){ vec2 S=uJ0.xy,E=uJ0.zw,W=uJ1.xy,H=uJ1.zw; return t<0.?mix(S,E,t+1.):t<1.?mix(E,W,t):mix(W,H,t-1.); }
float fan(float t){ return t<0.?mix(uFan.x,uFan.y,t+1.):t<1.?mix(uFan.y,uFan.z,t*t):mix(uFan.z,uFan.w,pow(t-1.,.82)); }
vec2 way(float a){ return vec2(sin(a),cos(a)); }
// 平らに並べた翼を、ねじり、手首と肩で曲げて立体にする
vec3 lift(vec3 p){
  float s0=uJ0.y, w=uJ1.y, d=max(p.y-w,0.);
  p.z-=(p.x-.03)*uBend.z*smoothstep(s0,w+.35,p.y); p.z+=uBend.w*d*d;
  float k=smoothstep(w-.17,w+.15,p.y); vec2 q=spin(vec2(p.y-w,p.z),uBend.y*k); p.yz=vec2(q.x+w,q.y);
  k=smoothstep(s0-.03,s0+.12,p.y); q=spin(vec2(p.y-s0,p.z),uBend.x*k); p.yz=vec2(q.x+s0,q.y); return p;
}
float coverLen(float t,float L){ return L*(t<1.?mix(.72,.60,clamp(t+1.,0.,1.)):mix(.50,.20,pow(t-1.,.7))); }
uniform float uLen[13];                 // 羽の長さ(t=-1から2まで, 0.25きざみ)
float len(float t){ float x=clamp((t+1.)*4.,0.,11.999); int i=int(x); return mix(uLen[i],uLen[i+1],x-float(i)); }
vec3 cover(float t,float c,float top,out vec2 dir){
  vec2 W=uJ1.xy, H=uJ1.zw; float q=(t+1.)*.5; vec2 tip=H+way(uFan.w)*len(2.)*.17;
  vec2 S=uJ0.xy+vec2(.050,-.030), F=W+vec2(.020,.004), le=t<1.?mix(S,F,q)+vec2(-.018*sin(q*3.14159),0.):mix(F,tip,t-1.)+vec2(.012,.012)*sin((t-1.)*3.14159);
  vec2 re=bone(t)+way(fan(t))*coverLen(t,len(t)); if(t>1.) re=mix(re,tip+way(uFan.w)*.02,smoothstep(1.6,2.,t));
  dir=re-le; float ch=length(dir); dir/=max(ch,1e-4); float h=ch*(t<1.?.15:mix(.13,.05,t-1.))*sqrt(c)*(1.-c)*1.7;
  return vec3(mix(le,re,c), (top>0.?h*1.05:-h*.42)+ch*.16*c*(1.-c)+.005*top*sqrt(c)-(t>1.?.03:.05)*ch*c*c);
}
void main(){
  float part=aB.z, side=aB.w; vec3 p, n; vI=vec4(part,aA.x,aC.x,aA.z); vP=vec4(aA.xyz,0.);
  if(part<.5||part>3.5){
    p=aA.xyz; n=vec3(aA.w,aB.xy); float k=smoothstep(.10,.22,p.x);
    if(k>0.&&part<.5){ p.yz=spin(p.yz,uPose.y*k); n.yz=spin(n.yz,uPose.y*k); vec2 q=spin(vec2(p.x-.15,p.z),uPose.z*k); p.xz=vec2(q.x+.15,q.y); n.xz=spin(n.xz,uPose.z*k); }
  } else if(part>2.5){                  // 尾羽
    float j=aA.x, a=-1.5708+j*uPose.w-j*uTail.y*aA.z*aA.z; vec2 d=way(a), e=vec2(-d.y,d.x)*(j<0.?-1.:1.);
    vec2 q=vec2(uTail.x,j*.020)+d*aA.w*aA.z+e*aA.y; p=vec3(q,.010-.006*abs(j)-.10*aA.y*(j<0.?-1.:1.)*sign(j)-.30*q.y*q.y); n=normalize(vec3(0.,.6*q.y+.10*sign(j),1.)); vP=vec4(aB.y,aA.w,aA.y,1.);
  } else {                              // 翼
    vec3 g; vec2 d,e; float zd,ze;
    if(part<1.5){ float t=aA.x, v=aA.z, a=fan(t)-aB.x*v*v; d=way(a); e=vec2(-d.y,d.x); vec2 q=bone(t)+way(fan(t)-aB.x*v*v*.5)*aA.w*v+e*aA.y;
      float cam=t<1.?.16:mix(.13,.03,t-1.); g=vec3(q, .004-aA.w*cam*v*v-.16*aA.y); zd=-2.*cam*v; ze=-.16; vP=vec4(aB.y,aA.w,aA.y,q.y); }
    else { vec2 c; g=cover(aA.x,aA.y,aA.z,c); vec2 o; vec3 h=cover(aA.x,min(1.,aA.y+.02),aA.z,o), l=cover(aA.x,max(0.,aA.y-.02),aA.z,o); d=c; e=vec2(-d.y,d.x); zd=clamp((h.z-l.z)/max(length(h.xy-l.xy),1e-4),-3.,3.); ze=0.; vP=vec4(aA.xyz,g.y); }
    vec3 m=normalize(vec3(-d*zd-e*ze,1.)); const float E=.004; p=lift(g); vec3 ex=normalize(lift(g+vec3(E,0,0))-p), ey=normalize(lift(g+vec3(0,E,0))-p), ez=normalize(cross(ex,ey));
    n=normalize(ex*m.x+ey*m.y+ez*m.z); if(part>1.5&&aA.z<0.) n=-n; p.y*=side; n.y*=side;
  }
  p.z+=uPose.x; vN=uR*n; vec3 s=uR*p; gl_Position=vec4(uAt.xy+s.xy*uAt.zw, -s.z*.03-uDeep, 1.);
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vN; in vec4 vI; in vec4 vP; out vec4 o;
uniform float uKind, uAlpha; uniform vec4 uHaze; uniform vec3 uSun;
float hash(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
float grain(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float soft(vec2 p){ vec2 w=fwidth(p); return mix(grain(p),.5,smoothstep(.30,1.,max(w.x,w.y))); }
void main(){
  int part=int(vI.x+.5); vec3 n=normalize(vN); bool upper=n.z>0.; if(part==2) upper=vP.z>0.; else if(part==1||part==3) { if(!upper) n=-n; }
  float t=vI.y, u=vI.z, v=vI.w, thin=0., gloss=0., ao=1.; vec3 a, through=vec3(1.,.96,.88); bool gull=uKind<.5;
  if(part==1){                          // 羽
    float id=vP.x, r=hash(vec2(id,3.)), p=t>1.?(t-1.)*(gull?9.:8.)+1.:0., fw=fwidth(u), fine=smoothstep(1.1,.35,fw);
    float shaft=smoothstep(.10+fw,.0,abs(u))*fine, over=smoothstep(.30,.75,u)*fine;   // 軸の線, 隣の羽と重なって光が通りにくい所
    if(gull){
      a=upper?vec3(.56,.60,.65):vec3(.93,.93,.92);
      if(p<1.) a=mix(a,vec3(.96),smoothstep(.72,.80,v+r*.02)); else a=mix(a,vec3(.96),smoothstep(.84,.90,v)*smoothstep(6.5,5.,p));
      float b=p<4.5?1.1:mix(.92,.34,pow((p-5.)/5.,.9)), k=smoothstep(b-.03,b+.03,v-.10*smoothstep(-.2,.9,u)*(p<9.5?1.:.6)); k*=step(4.5,p);
      float mirror=p>9.5?smoothstep(.775,.79,v)*smoothstep(.925,.91,v):p>8.5?smoothstep(.80,.815,v)*smoothstep(.90,.885,v)*smoothstep(-.35,-.15,u):0.; k*=1.-mirror; k*=1.-smoothstep(.962,.975,v)*.9;
      vec3 black=upper?vec3(.055,.052,.055):vec3(.13,.115,.11); a=mix(a,black,k); a*=1.-shaft*(upper?.12:.22)*(1.-k); a*=1.-over*.06; a*=.96+.08*r;
      thin=mix(1.,.10,k)*(1.-over*.42)*(1.-shaft*.55); if(upper) thin*=.7; through=mix(through,vec3(.80,.62,.48),k);
    } else {
      a=upper?vec3(.080,.078,.088):vec3(.27,.245,.225); a*=.88+.24*r; a*=1.-over*.24; a=mix(a,a*.45,shaft*.7); a=mix(a,a*1.5,smoothstep(.93,1.,v)*.35*fine);
      thin=.42*(1.-over*.5)*(1.-shaft*.6); through=vec3(.66,.47,.33); gloss=upper?.35:.12;
    }
    ao=mix(.80,1.,smoothstep(.10,.35,vP.w))*mix(.80,1.,smoothstep(t<1.?.50:.25,t<1.?.80:.55,v));
  } else if(part==2){                   // 羽の根元を覆う短い羽
    float c=vP.y, m=soft(vec2(t*(t<1.?16.:11.)*3.,c*2.)), edge=smoothstep(.62,.98,c+(m-.5)*.42);
    if(gull){ a=upper?vec3(.56,.60,.65):vec3(.90,.895,.88); if(upper) a=mix(a,vec3(.95),smoothstep(.10,.02,c)*.8); a*=.97+.06*soft(vec2(t*60.,c*14.)); thin=upper?.0:.05+.5*edge; }
    else { a=upper?vec3(.045,.062,.105):mix(vec3(.62,.545,.46),vec3(.27,.245,.225),max(smoothstep(.45,.95,c+(m-.5)*.3),smoothstep(.9,1.35,t))); a*=.93+.14*soft(vec2(t*50.,c*12.)); gloss=upper?.7:0.; thin=.04+.12*edge; through=vec3(.66,.47,.33); }
    ao=mix(.72,1.,smoothstep(.04,.30,vP.w)); if(!upper) ao*=mix(1.,.90,smoothstep(.0,.5,c));
  } else if(part==3){                   // 尾羽
    float j=abs(t), fw=fwidth(u), fine=smoothstep(1.1,.35,fw), shaft=smoothstep(.10+fw,.0,abs(u))*fine, over=smoothstep(.3,.8,u)*fine;
    if(gull){ a=vec3(.95)*(1.-over*.05)*(1.-shaft*.08); thin=.85*(1.-over*.35)*(1.-shaft*.4); }
    else { a=upper?vec3(.055,.065,.09):vec3(.20,.18,.17); float spot=smoothstep(.0,.014,.030-abs(v*vP.y-.185-.05*j*j))*step(.12,j)*smoothstep(-.25,.1,u); a=mix(a,vec3(.88,.86,.82),spot*.9); thin=mix(.25,.8,spot)*(1.-over*.4); through=mix(vec3(.55,.42,.32),vec3(1.,.95,.86),spot); gloss=upper?.3:0.; }
    ao=mix(.72,1.,smoothstep(.15,.6,v));
  } else if(part==4){ a=gull?vec3(.52,.42,.24):vec3(.10,.08,.08); ao=.75; }
  else {                                // 体
    vec3 q=vP.xyz; float up=normalize(vec2(q.y,q.z+.004)).y, f=soft(q.xz*vec2(38.,120.)+q.y*60.);
    if(gull){
      a=vec3(.95)*(.97+.05*f); a=mix(a,vec3(.56,.60,.65),smoothstep(.25,.60,up+(f-.5)*.2)*smoothstep(.155,.09,q.x)*smoothstep(-.21,-.15,q.x));
      float bill=smoothstep(.318,.324,q.x+abs(q.z-.004)*.3); vec3 y=mix(vec3(.80,.63,.24),vec3(.62,.60,.34),smoothstep(.36,.325,q.x)); y=mix(y,vec3(.10,.08,.06),smoothstep(.376,.382,q.x)*smoothstep(.397,.391,q.x)*.8); y*=1.-.5*smoothstep(.0022,.0,abs(q.z+.004+(q.x-.33)*.12))*step(q.x,.385); a=mix(a,y,bill);
      float eye=length(vec2(q.x-.287,q.z-.021)); a=mix(a,vec3(.40),smoothstep(.018,.010,eye)*.45*step(.02,abs(q.y))); a=mix(a,vec3(.03,.028,.03),smoothstep(.0095,.0065,eye)*step(.02,abs(q.y)));
    } else {
      vec3 blue=vec3(.040,.058,.105), cream=vec3(.83,.77,.69), rust=vec3(.29,.125,.075);
      float back=smoothstep(-.16,.12,up+(f-.5)*.25+.05-smoothstep(.14,.27,q.x)*.22); a=mix(cream*(.95+.08*f),blue,back); a=mix(a,blue*1.2,smoothstep(.150,.172,q.x+(f-.5)*.02)*smoothstep(.215,.195,q.x+(f-.5)*.02));
      a=mix(a,rust,(1.-back)*smoothstep(.200,.222,q.x+(f-.5)*.02)); a=mix(a,rust*1.1,smoothstep(.292,.300,q.x)*smoothstep(-.1,.4,up)); a=mix(a,vec3(.05,.05,.055),smoothstep(.308,.314,q.x)); gloss=back*.7;
      a=mix(a,vec3(.015),smoothstep(.0105,.0070,length(vec2(q.x-.283,q.z-.016)))*step(.02,abs(q.y)));
    }
    ao=1.-.20*smoothstep(.20,.0,abs(q.x-.02))*smoothstep(.02,.07,abs(q.y));
  }
  // 光: 太陽(uSun の向き。多くは鳥の後ろ上), 空の青, 下の雲の白。薄い羽は後ろからの光を通す
  float d=dot(n,uSun), lit=smoothstep(-.12,.85,d), back=clamp(-d*1.5,0.,1.)*thin, sky=clamp(n.y*.5+.5,0.,1.);
  vec3 around=mix(vec3(.60,.605,.615),vec3(.42,.50,.62),smoothstep(.42,1.,sky));
  vec3 col=a*(around*ao+vec3(1.,.965,.90)*lit*.78)+through*back*mix(.40,.46,ao)*vec3(1.,.985,.95);
  float rim=pow(1.-clamp(n.z,0.,1.),3.), facing=clamp(dot(normalize(n.xy+1e-4),normalize(uSun.xy+1e-4)),0.,1.); if(part==1||part==3) rim*=.25;
  col+=rim*facing*max(-uSun.z,0.)*vec3(.72,.69,.62)*(.30+.70*dot(a,vec3(.33)));
  vec3 h=normalize(uSun+vec3(0.,0.,1.)); col+=gloss*(pow(max(dot(n,h),0.),18.)*vec3(.16,.20,.28)+rim*vec3(.05,.08,.13)+vec3(.010,.018,.035)*sky);
  col=col*(1.+col*.10)/(1.+col*.13);
  col=mix(col,uHaze.rgb,uHaze.a); o=vec4(clamp(col,0.,1.),1.)*uAlpha;
}`;

// ---- 飛び方 ---------------------------------------------------------------
// 画面の座標は x=右, y=下, z=手前 (px)。輪(ring)は回り続け、道(way)は端から端へ飛んで画面の外で戻る
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
// 少しゆがんだ輪。tiltは見上げる角度(−は下から), turnは回る向き
const ring = (x, y, r, tilt, turn = 1, q = 0) => ({ closed: true, pts: Array.from({ length: 12 }, (_, i) => { const a = turn * i * Math.PI / 6, k = r * (1 + .10 * Math.sin(2 * a + q) + .05 * Math.sin(3 * a + 2 * q)); return [x + k * Math.cos(a), y - k * Math.sin(a) * Math.sin(-tilt * deg) + r * .05 * Math.sin(2 * a + q), k * Math.sin(a) * Math.cos(tilt * deg)]; }) });
const way = pts => ({ closed: false, pts: pts.map(([x, y, z = 0]) => [x, y, z]) });
const track = ({ pts, closed }) => {                          // 点を滑らかにつなぎ、長さで引けるようにする
  const n = pts.length, m = closed ? n : n - 1, N = m * 24, q = i => pts[closed ? (i % n + n) % n : clamp(i, 0, n - 1)];
  const P = u => { const i = Math.min(m - 1, Math.floor(u)), t = u - i; return [0, 1, 2].map(k => { const a = q(i - 1)[k], b = q(i)[k], c = q(i + 1)[k], d = q(i + 2)[k]; return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }); };
  const to = [0]; let p = P(0); for (let i = 1; i <= N; i++) { const r = P(i * m / N); to.push(to[i - 1] + Math.hypot(r[0] - p[0], r[1] - p[1], r[2] - p[2])); p = r; }
  const len = to[N];
  return { len, at(s) { s = closed ? (s % len + len) % len : clamp(s, 0, len); let a = 0, b = N; while (b - a > 1) { const c = a + b >> 1; to[c] <= s ? a = c : b = c; } return P((a + (s - to[a]) / (to[b] - to[a] || 1)) * m / N); } };
};
// 本物の鳥: 翼の端から端 span(m), 速さ v(m/秒), 羽ばたき beat(回/秒)。cycleとshareは、羽ばたきと滑空がひと回りする秒数と羽ばたく割合。
// 画面での速さと羽ばたきは、ここから大きさに合わせて決まる。slowは、落ち着いて見えるように時間をゆっくりにする倍率
const habit = { gull: { span: 1.2, v: 9, beat: 2.9, cycle: 8.5, share: .36, roll: 1.05 }, swallow: { span: .33, v: 10, beat: 7.4, cycle: 2.1, share: .60, roll: 1.9 } }, slow = 3;

// 群れの表。hero=最初の画面と一緒に動く, sky=画面に固定(章の間の空に見える)
// size=翼の端から端まで(px), tilt=見る角度(−は下から見上げる), haze=遠くのかすみ, start=最初の位置(0〜1)
// path(W,H,b,i): W,H=画面, b=名前の位置(top,bottom,right)と最初の画面の高さ(hero), i=何羽目か
const wide = (W, b) => W - b.right > 420;                     // 名前の右に空きがあるか(なければ名前の下を飛ぶ)
const flocks = [
  // 輪をかいて飛ぶかもめ
  { on: 'hero', kind: 'gull', tilt: -26, size: [50, 42, 46, 38], start: [.30, .47, .86, .10], path: (W, H, b, i) => {
    const big = wide(W, b), R = W - b.right; if (W < 640 && i > 2) return null; const k = big ? 1 : .55;
    return ring((big ? b.right + R * .36 : W * .50) + [0, 34, -26, 60][i] * k, (big ? b.hero * .34 : b.bottom + 66) + [0, -30, 24, -8][i] * k, (big ? Math.min(270, R * .33) : W * .30) * [1, .84, .92, .72][i], -24, 1, i * 1.7); } },
  // 近くを横切るかもめ
  { on: 'hero', kind: 'gull', tilt: -30, size: [118, 100], start: [.385, .80], path: (W, H, b, i) => {
    if (!wide(W, b)) return i ? null : way([[W + 1300, b.hero * .9, 0], [W + 130, b.hero * .74, 60], [W * .62, b.bottom + 74, 120], [W * .22, b.bottom + 40, 40], [-140, b.bottom + 96, -60], [-1100, b.bottom + 60, 0]]);
    const x = u => b.right + 40 + (W - b.right - 40) * u, y = u => b.hero * u;
    return way(i ? [[x(.30), y(-3.4), -200], [x(.40), y(-.9), -160], [x(.40), y(-.12), -60], [x(.56), y(.26), 120], [x(.86), y(.44), 190], [x(1.35), y(.36), 60], [W + 1500, y(-.2), 0]]
      : [[W + 1700, y(1.1), -260], [x(1.45), y(.80), -120], [x(1.0), y(.62), 80], [x(.58), y(.44), 200], [x(.22), y(.18), 160], [x(.02), y(-.24), 0], [x(-.05), y(-1.2), -200], [x(.1), y(-3.6), -200]]); } },
  // 遠くの群れ
  { on: 'hero', kind: 'gull', tilt: -8, haze: .26, size: [25, 21, 23, 19, 22], start: [.60, .612, .626, .641, .655], path: (W, H, b, i) => { const y = b.bottom + 44 + [0, 11, -3, 8, 19][i]; return way([[W + 160, y + 22, 200], [W * .7, y + 6, 60], [W * .4, y + 18, -60], [-160, y, 40]]); } },
  { on: 'hero', kind: 'swallow', tilt: -14, size: [54, 47], start: [.42, .400], path: (W, H, b, i) => {
    const d = [0, 18][i];
    if (!wide(W, b)) { const y = u => b.bottom + 34 + (b.hero * .80 - b.bottom - 34) * u + d; return way([[W + 2600, y(1), 0], [W + 120, y(.9), 60], [W * .66, y(.55), 160], [W * .30, y(.62), 60], [W * .10, y(.25), -90], [W * .40, y(.0), -200], [W * .8, y(.3), -120], [W + 160, y(.1), 0], [W + 2300, y(0), 0]]); }
    const x = u => b.right + 60 + (W - b.right - 60) * u, y = u => b.hero * u + d;
    return way([[W + 3600, y(1), 0], [x(1.25), y(.86), 60], [x(.82), y(.70), 190], [x(.48), y(.66), 210], [x(.17), y(.52), 90], [x(.05), y(.27), -120], [x(.20), y(.10), -260], [x(.46), y(.16), -220], [x(.72), y(.36), -40], [x(.98), y(.27), 90], [x(1.3), y(.06), 0], [W + 3200, y(-.2), 0]]); } },
  { on: 'sky', kind: 'gull', tilt: -24, size: [62, 52, 70, 46], start: [.05, .33, .58, .82], path: (W, H, b, i) => { const r = Math.min(W * .36, 440) * [1, .8, 1.06, .7][i]; return ring(W * [.42, .62, .34, .68][i], H * [.34, .58, .74, .22][i], r, -22, i % 2 ? -1 : 1, i * 1.3); } },
  { on: 'sky', kind: 'gull', tilt: -30, size: [112], start: [.30], path: (W, H) => way([[-1500, H * .95, -120], [-140, H * .72, 40], [W * .32, H * .61, 170], [W * .66, H * .47, 120], [W + 140, H * .38, 0], [W + 1700, H * .2, -160]]) },
  { on: 'sky', kind: 'swallow', tilt: -16, size: [60, 52, 48], start: [.10, .07, .52], path: (W, H, b, i) => { const d = [0, 34, -60][i], y = u => H * u + d; return way([[-1700, y(.3), 0], [-160, y(.36), 0], [W * .22, y(.62), 160], [W * .50, y(.70), 240], [W * .74, y(.46), 60], [W * .62, y(.22), -240], [W * .36, y(.30), -260], [W * .26, y(.52), -60], [W * .52, y(.84), 180], [W * .86, y(.66), 120], [W + 160, y(.40), 0], [W + 1700, y(.3), 0]]); } }
];

// ---- 描画 -----------------------------------------------------------------
const compile = (type, text) => { const h = gl.createShader(type); gl.shaderSource(h, text); gl.compileShader(h); return h; };
let prog, U, mesh;
const setup = () => {
  prog = gl.createProgram(); gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
  U = Object.fromEntries(['uR', 'uAt', 'uJ0', 'uJ1', 'uFan', 'uBend', 'uPose', 'uTail', 'uLen', 'uKind', 'uHaze', 'uSun', 'uDeep', 'uAlpha'].map(n => [n, gl.getUniformLocation(prog, n)]));
  mesh = Object.fromEntries(['gull', 'swallow'].map(kind => {
    const m = build(kind), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, m.V, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.I, gl.STATIC_DRAW);
    [4, 4, 2].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, [0, 16, 32][i]); });
    return [kind, { vao, count: m.I.length, len: Array.from({ length: 13 }, (_, i) => kinds[kind].len(-1 + i / 4)) }];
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
    return { f, i, way, size: size * s, s: old ? old.s / old.way.len * way.len : f.start[i] * way.len, th: old?.th ?? i * .37, clock: old?.clock ?? i * 2.3 };
  }));
};
const draw = dt => {
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); const top = scrollY; let vao;
  for (const o of birds) {
    const { f, way, i } = o, h = habit[f.kind], scale = o.size / h.span;                       // 1mが何pxか
    o.s = (o.s + dt * h.v / slow * scale) % way.len; o.clock += dt;
    const e = Math.max(9, o.size * .25), p = way.at(o.s), p0 = way.at(o.s - e), p1 = way.at(o.s + e), y = p[1] - (f.on === 'hero' ? top : 0), size = o.size * (1 + p[2] / 1100);
    const go = norm([p1[0] - p0[0], p0[1] - p1[1], p1[2] - p0[2]]), bend = [p1[0] - 2 * p[0] + p0[0], 2 * p[1] - p1[1] - p0[1], p1[2] - 2 * p[2] + p0[2]].map(x => x / (e * e));
    // 羽ばたき: 上るときと、周期の決まった部分だけ。残りは滑空
    const beat = smooth(-.18, .22, Math.sin(o.clock * 2 * Math.PI / h.cycle + i * 1.9) + (h.share - .5) * 2.6 + go[1] * 1.5), a = o.a = o.a === undefined ? beat : lerp(o.a, beat, clamp(dt * 4));
    o.th += dt * h.beat / slow * (1 + .05 * Math.sin(i * 2.7 + 1)) * (.35 + .65 * smooth(0, .3, a));
    if (y < -size || y > H + size || p[0] < -size || p[0] > W + size) continue;
    const alpha = f.on === 'hero' ? 1 : clamp((y - (hero - top) + 60) / 60); if (!alpha) continue;
    // 向き: 進む方向が前。曲がるときは、速さと曲がり方に見合うだけ内側へ傾く。頭はなるべく水平に保つ
    const gust = Math.sin(o.clock * .9 + i * 2) + .6 * Math.sin(o.clock * 2.3 + i), up0 = [.04 * gust, Math.cos(f.tilt * deg), Math.sin(f.tilt * deg)];
    let pull = bend.map(x => x * h.v * h.v / 9.8 * scale); const over = Math.hypot(...pull) / h.roll; if (over > 1) pull = pull.map(x => x / over);
    const lift = norm(up0.map((u, j) => u + pull[j])), left0 = norm(cross(up0, go)), left = norm(cross(lift, go)), up = cross(go, left), roll = Math.asin(clamp(left[0] * cross(go, left0)[0] + left[1] * cross(go, left0)[1] + left[2] * cross(go, left0)[2], -1, 1));
    const m = mesh[f.kind]; if (vao !== m) { gl.bindVertexArray(m.vao); gl.uniform1fv(U.uLen, m.len); gl.uniform1f(U.uKind, f.kind === 'gull' ? 0 : 1); const t = kinds[f.kind].tail; gl.uniform3f(U.uTail, t.x, t.fork * .16, 0); vao = m; }
    const q = pose(f.kind, o.th, a, clamp((f.kind === 'gull' ? .22 : .42) + .13 * gust + .20 * Math.abs(roll)));
    gl.uniformMatrix3fv(U.uR, false, [...go, ...left, ...up]); gl.uniform4f(U.uAt, p[0] / W * 2 - 1, 1 - y / H * 2, size / W, size / H);
    gl.uniform4fv(U.uJ0, q.J0); gl.uniform4fv(U.uJ1, q.J1); gl.uniform4fv(U.uFan, q.fan); gl.uniform4fv(U.uBend, q.bend); gl.uniform4f(U.uPose, q.bob, -roll * .65, -.05, (.13 + .16 * Math.abs(roll)));
    gl.uniform4f(U.uHaze, .52, .70, .90, (f.haze || .03) + Math.max(0, -p[2]) / 2600);
    // 太陽は鳥の向こう側にあるので、光は後ろ上から、太陽のある側へ寄って当たる
    gl.uniform3f(U.uSun, ...norm(f.on === 'hero' ? [clamp((sun[0] - p[0]) / 420, -1, 1), .85 + clamp((p[1] - sun[1]) / 420, -.6, .6), -.62] : [-.5, .85, -.5])); gl.uniform1f(U.uDeep, clamp(p[2] / 1400, -.9, .9)); gl.uniform1f(U.uAlpha, alpha);
    gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
  }
};
const still = matchMedia('(prefers-reduced-motion:reduce)'); let last = 0, wait = 0;
const inSky = () => document.documentElement.dataset.sky !== 'night' && (scrollY < hero || open.some(([a, z]) => z > scrollY && a < scrollY + H));   // 空が見えていない間と夜(night.js)は止まり、スクロールで再開する
const tick = now => { wait = 0; if (gl.isContextLost()) return; if (!inSky()) return; draw(still.matches ? 0 : Math.min(.05, (now - last) / 1000)); last = now; if (!still.matches) next(); };
const next = () => { wait ||= requestAnimationFrame(tick); };
setup(); measure(); next();
let lastW = 0, lastH = 0; const resize = () => { if (canvas.clientWidth === lastW && canvas.clientHeight === lastH) return; lastW = canvas.clientWidth; lastH = canvas.clientHeight; measure(); next(); };
document.addEventListener('sky', () => { measure(); next(); }); addEventListener('resize', resize); addEventListener('scroll', next, { passive: true }); still.addEventListener('change', next);
document.fonts?.ready.then(() => { measure(); next(); });
new ResizeObserver(() => { measure(); next(); }).observe(document.body);
canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => { setup(); measure(); next(); });
}
}
