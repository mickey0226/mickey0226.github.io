// 英語版の夜空。日本が昼のとき、イギリスは夜。オックスフォードの緯度(北緯51.75度)から見える星空を、季節ごとに描く
// ・星: ヒッパルコス星表とティコ星表の位置・明るさ・色をそのまま使う。1つの点が1つの星(1画面に約4万個を収録)
// ・天の川: 銀河の星の分布の模型を、実測した宇宙の塵の地図(Schlegel, Finkbeiner & Davis 1998)ごしに見た明るさ
// ・空の明るさ: 大気が光る分、月明かりが散った分、地平線の近くで星が暗く赤くなる分を足し、写真の写り方に合わせて明るさを決める
// 星のデータ(img/night/*.json)は Big Sky Star Catalog 0.4.1 (c) Steve Berardi, MIT License から作り、欠けていた数個の星の色は d3-celestial (c) Olaf Frohn, BSD 3-Clause で補った
// 絵は1度だけ描いて止めておく。動くのは、明るい星のまたたき、飛行機の灯り、たまに流れる星だけ
'use strict'; {
const root = document.documentElement, sky = document.querySelector('.sky'), scene = document.querySelector('.scene'), header = document.querySelector('header'), icon = document.querySelector('.icon');
const still = matchMedia('(prefers-reduced-motion:reduce)'), theme = document.querySelector('meta[name=theme-color]'), dir = 'img/night/', rand = (a, b) => a + Math.random() * (b - a);

// ---- 季節ごとの空 -----------------------------------------------------------
// at: 名前と入道雲の間に置く所(カメラの中心から測った位置)。milky: 天の川の濃さ、warm: その赤み。from: 流れ星が飛んでくる方向(放射点)
const views = {
  winter: { at: [.23, .17], milky: 1.35, warm: .16, from: [-.25, 1.15] },    // 南西に傾くオリオン座、左下にシリウス、右上にヒアデス星団とすばる
  spring: { at: [-.05, .13], milky: 2.2, warm: .65, from: [.35, 1.3] },      // 夜明け前の南東に昇る天の川
  summer: { at: [-.02, .17], milky: 2.3, warm: .72, from: [.9, 1.2] },       // 南の雲の上に立つ天の川
  autumn: { at: [.02, .15], milky: 2.2, warm: .65, from: [-.8, 1.2] },       // 西へ傾く天の川
};
const months = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
const events = { newyear: 'winter', winter: 'winter', setsubun: 'winter', valentine: 'winter', sakura: 'spring', koi: 'spring', tsuyu: 'summer', tanabata: 'summer', summer: 'summer', tsukimi: 'autumn', autumn: 'autumn', halloween: 'autumn', xmas: 'winter' };
let wish = events[new URLSearchParams(location.search).get('season')];
const season = () => wish ?? months[new Date().getMonth()];

// ---- 読み込み ---------------------------------------------------------------
const picture = src => { const el = new Image(); el.alt = ''; el.src = src; return el.decode().then(() => el); };
const store = {}, got = {};
const load = name => store[name] ??= Promise.all([fetch(`${dir}${name}.json`).then(r => r.json()), picture(`${dir}${name}.webp`)]).then(([data, map]) => got[name] = { ...views[name], n: data.n, top: data.top, bytes: Uint8Array.from(atob(data.stars), c => c.charCodeAt(0)), map }).catch(e => { delete store[name]; throw e; });
let clouds; const moonlit = () => clouds ??= Promise.all(['tower', 'bank', 'base', '1', '2'].map(n => picture(`${dir}cloud-${n}.webp`))).then(([tower]) => { tower.className = 'moonlit'; scene.querySelector('.tower').append(tower); }).catch(() => { clouds = null; });
const ready = () => Promise.allSettled([load(season()), moonlit()]);

// ---- 絵を描く(WebGL) --------------------------------------------------------
const paper = document.createElement('canvas'), ink = paper.getContext('2d'), glint = document.createElement('canvas'), pen = glint.getContext('2d'); paper.className = 'stars'; glint.className = 'glint'; sky.prepend(paper, glint);
let canvas, gl;                                                   // 計算はページに出さない画板で行い、できた絵を paper に写す
const HEAD = '#version 300 es\nprecision highp float;precision highp int;\n', FULL = HEAD + 'void main(){gl_Position=vec4(vec2(gl_VertexID==1?3:-1,gl_VertexID==2?3:-1),0,1);}';
const TONE = `
uint mixed(uvec2 v){v=v*1664525u+1013904223u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;return v.x;}
vec3 enc(vec3 c){return mix(c*12.92,1.055*pow(max(c,1e-6),vec3(1./2.4))-.055,step(.0031308,c));}
// 明るい所ほど詰めて白に近づける(写真の写り方)。最後に、暗い空のむらを防ぐ細かな粒を足す
vec3 develop(vec3 c){float y=max(max(c.r,c.g),max(c.b,1e-6)),m=1.-exp(-pow(y,.92)),w=pow(clamp((m-.55)/.45,0.,1.),1.4)*.9;return mix(c/y*m,vec3(m),w);}
vec3 grain(vec3 c,float k){uvec2 p=uvec2(gl_FragCoord.xy);uint h=mixed(p),g=mixed(p+7919u);return c+((float(h&1023u)+float((h>>10u)&1023u)-1023.)/1023.*k+vec3(g&255u,(g>>8u)&255u,(g>>16u)&255u)/255.*.8-.4)/255.;}`;
const SKY = `
uniform vec4 uCam;uniform vec3 uSize;uniform vec2 uGround;uniform vec3 uMilky;uniform sampler2D uMap;   // uCam: 中心xと中心y・焦点距離(px)・細かさ  uGround: 地平線の高さ, 画面の幅
vec3 fine(vec2 t){vec2 s=vec2(textureSize(uMap,0)),p=t*s-.5,f=fract(p);p-=f;vec4 n=vec4(1,2,3,4),x=n-f.x,y=n-f.y;x=x*x*x;y=y*y*y;   // なめらかに拡大する
 vec4 X=vec4(x.x,x.y-4.*x.x,x.z-4.*x.y+6.*x.x,0);X.w=6.-X.x-X.y-X.z;vec4 Y=vec4(y.x,y.y-4.*y.x,y.z-4.*y.y+6.*y.x,0);Y.w=6.-Y.x-Y.y-Y.z;X/=6.;Y/=6.;vec2 a=vec2(X.x+X.y,Y.x+Y.y),b=vec2(X.z+X.w,Y.z+Y.w);vec2 c=p-.5+vec2(X.y,Y.y)/a,d=p+1.5+vec2(X.w,Y.w)/b;c/=s;d/=s;
 vec3 v=(texture(uMap,vec2(c.x,c.y)).rgb*a.x+texture(uMap,vec2(d.x,c.y)).rgb*b.x)*a.y+(texture(uMap,vec2(c.x,d.y)).rgb*a.x+texture(uMap,vec2(d.x,d.y)).rgb*b.x)*b.y;return pow(max(v,0.),vec3(2.2));}
vec3 night(){
 vec2 p=vec2(gl_FragCoord.x,uSize.y-gl_FragCoord.y)/uCam.w,q=vec2(p.x-uCam.x,uCam.y-p.y)/uCam.z;
 vec3 m=fine(vec2((q.x+1.45)/2.9,(.9-q.y)/2.9))*uMilky.x;float l=dot(m,vec3(.2126,.7152,.0722));m=max(vec3(0),mix(vec3(l)*vec3(.86,.98,1.24),m,uMilky.z));
 float a=degrees(atan(uGround.x-p.y,uCam.z));a=7.+3.*log(1.+exp((a-7.)/3.));                                                           // 地平線からの高さ(度)
 float s=sin(radians(a)),X=1./(s+.50572*pow(a+6.07995,-1.6364)),glow=inversesqrt(1.-.97023*(1.-s*s));                                   // 光が通る空気の量と、大気の光の厚み
 const vec3 K=vec3(.085,.125,.215),R=vec3(.45,1.,2.3);vec3 e=pow(vec3(10),-.4*K*X),moon=(1.-exp(-.055*X*R))/.055/R*exp(-.03*X)*mix(1.22,.86,p.x/uGround.y);
 return m*uMilky.y+25.*glow*vec3(.90,1.08,.98)*pow(vec3(10),-.32*K*X)+23.*e+92.*vec3(.25,.58,1.66)*moon+58.*vec3(.60,.84,1.25)*exp(-a/5.5);}`;
const SKYF = HEAD + SKY + `uniform float uLight;out vec4 o;void main(){o=vec4(night()*uLight*vec3(1.,1.,1.12),1);}`;
const SKYD = HEAD + SKY + TONE + `uniform float uLight;out vec4 o;void main(){o=vec4(grain(enc(develop(night()*uLight*vec3(1.,1.,1.12))),1.6),1);}`;   // 途中の計算を細かい数で持てないとき用
const STARV = HEAD + `
layout(location=0) in float aX;layout(location=1) in float aY;layout(location=2) in float aM;layout(location=3) in float aC;
uniform vec4 uCam;uniform vec3 uSize;uniform vec4 uStar;uniform vec2 uCut;uniform sampler2D uTint;flat out vec3 vC;flat out vec4 vP;   // uStar: 明るさ, 芯の太さ, にじみの広さ, にじみの割合
void main(){
 vec2 p=(uCam.xy+vec2(aX*2.9-1.45,2.-aY*2.9)*uCam.z)*uCam.w;float m=aM*12.75-2.,f=pow(10.,-.4*(m-10.))*uStar.x*(float(gl_VertexID)<uCut.x?uCut.y:1.);
 vec3 c=texture(uTint,vec2((aC*255.+.5)/256.,.5)).rgb;vC=mix(vec3(dot(c,vec3(.3,.5,.2))),c,smoothstep(8.,3.5,m)*.78+.22)*f;
 float h=uStar.w*smoothstep(5.2,3.4,m),n=max(3.2*uStar.y,h>0.?uStar.z*sqrt(max(0.,pow(f*h*.41/(uStar.z*uStar.z)/.0012,1./2.3)-1.)):0.);n=min(n,uSize.z*.5-1.);
 vP=vec4(p.x,uSize.y-p.y,h,n);gl_Position=vec4(p.x/uSize.x*2.-1.,1.-p.y/uSize.y*2.,0,1);gl_PointSize=2.*n+2.;}`;
const STARF = HEAD + `
uniform vec4 uStar;uniform float uDirect;flat in vec3 vC;flat in vec4 vP;out vec4 o;
void main(){vec2 d=gl_FragCoord.xy-vP.xy;float r=dot(d,d),s=2.*uStar.y*uStar.y,z=uStar.z*uStar.z,n=vP.w*vP.w;if(r>n)discard;
 vec3 c=vC*((1.-vP.z)*exp(-r/s)/(3.14159*s)+vP.z*.4138/z*pow(1.+r/z,-2.3))*smoothstep(1.,.7,r/n);
 o=vec4(uDirect>0.?pow(1.-exp(-c),vec3(1./2.2)):c,1);}`;
const LAST = HEAD + TONE + `uniform sampler2D uMap;out vec4 o;void main(){o=vec4(grain(enc(develop(texelFetch(uMap,ivec2(gl_FragCoord.xy),0).rgb)),1.6),1);}`;
const tints = [[.51, .71, 1.42], [.70, .86, 1.42], [.91, .99, 1.34], [1.02, .99, 1.09], [1.14, .97, .87], [1.26, .95, .69], [1.39, .93, .54], [1.42, .85, .39], [1.42, .75, .26], [1.42, .70, .21], [1.42, .70, .21], [1.42, .70, .21]];   // 青い星から赤い星へ(B-V色指数 -0.4〜2.6)
let kit, box, cam, onsky = [], alive = 0;

const build = () => {
  const program = (v, f, ...names) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) || 'shader'); return { p, ...Object.fromEntries(names.map(n => [n, gl.getUniformLocation(p, n)])) }; };
  const deep = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  kit = { deep, sky: program(FULL, deep ? SKYF : SKYD, 'uCam', 'uSize', 'uGround', 'uMilky', 'uMap', 'uLight'), star: program(STARV, STARF, 'uCam', 'uSize', 'uStar', 'uCut', 'uTint', 'uDirect'), last: deep && program(FULL, LAST, 'uMap'), vao: gl.createVertexArray(), data: gl.createBuffer(), map: gl.createTexture(), tint: gl.createTexture(), frame: gl.createFramebuffer(), big: gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1], empty: gl.createVertexArray() };
  const row = new Uint8Array(256 * 4); for (let i = 0; i < 256; i++) { const t = i / 85 / 3 * (tints.length - 1), k = Math.min(tints.length - 2, t | 0); tints[k].forEach((v, j) => { row[i * 4 + j] = Math.min(255, (v + (tints[k + 1][j] - v) * (t - k)) * 170); }); row[i * 4 + 3] = 255; }
  gl.bindTexture(gl.TEXTURE_2D, kit.tint); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, row); soft();
};
const soft = (how = gl.LINEAR) => { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, how); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, how); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };

// 名前と入道雲の間に、その季節の見どころが来るように、カメラの向きを決める
const aim = view => {
  const W = sky.clientWidth, H = sky.clientHeight, hero = header.offsetHeight, name = document.createRange(); name.selectNodeContents(document.querySelector('h1').firstChild);
  const n = name.getBoundingClientRect(), t = scene.querySelector('.tower').getBoundingClientRect(), left = n.right, right = t.left + t.width * .55, wide = right - left > 150;
  const f = Math.max(W * .43, hero * .92, 380), x = wide ? (left + right) / 2 : W * .82, y = wide ? hero * .355 : n.top + scrollY + hero * .1;
  return { W, H, hero, f, x: x - f * view.at[0], y: y + f * view.at[1], ground: hero * .79 };
};
const paint = view => {
  cam = aim(view); const { W, H, f, x, y, ground } = cam, k = Math.min(devicePixelRatio || 1, 2, Math.sqrt(9e6 / (W * H))), w = Math.round(W * k), h = Math.round(H * k); if (!canvas) { canvas = document.createElement('canvas'); gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' }); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); kit = null; }); canvas.addEventListener('webglcontextrestored', () => { kit = null; if (alive) draw(); }); }
  if (!gl || gl.isContextLost()) return false;
  if (!kit) build(); canvas.width = w; canvas.height = h;
  if (kit.view !== view) {
    kit.view = view; gl.bindVertexArray(kit.vao); gl.bindBuffer(gl.ARRAY_BUFFER, kit.data); gl.bufferData(gl.ARRAY_BUFFER, view.bytes, gl.STATIC_DRAW);
    [[gl.UNSIGNED_SHORT, 0], [gl.UNSIGNED_SHORT, 2], [gl.UNSIGNED_BYTE, 4], [gl.UNSIGNED_BYTE, 5]].forEach(([type, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 1, type, true, 0, at * view.n); });
    gl.bindTexture(gl.TEXTURE_2D, kit.map); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, view.map); soft();
  }
  let hold; if (kit.deep) { hold = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, hold); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h); soft(gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, kit.frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, hold, 0); }   // 途中の計算を置く所。描き終えたら捨てる
  const light = 4.2e-5, size = [w, h, Math.min(kit.big, 190 * k)], cut = still.matches ? [0, 1] : [glints, .7];
  gl.bindFramebuffer(gl.FRAMEBUFFER, kit.deep ? kit.frame : null); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE0);
  gl.useProgram(kit.sky.p); gl.bindVertexArray(kit.empty); gl.bindTexture(gl.TEXTURE_2D, kit.map); gl.uniform4f(kit.sky.uCam, x, y, f, k); gl.uniform3f(kit.sky.uSize, ...size); gl.uniform2f(kit.sky.uGround, ground, W); gl.uniform3f(kit.sky.uMilky, view.top, view.milky, view.warm); gl.uniform1f(kit.sky.uLight, light); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.BLEND); kit.deep ? gl.blendFunc(gl.ONE, gl.ONE) : gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
  gl.useProgram(kit.star.p); gl.bindVertexArray(kit.vao); gl.bindTexture(gl.TEXTURE_2D, kit.tint); gl.uniform4f(kit.star.uCam, x, y, f, k); gl.uniform3f(kit.star.uSize, ...size); gl.uniform2f(kit.star.uCut, ...cut); gl.uniform1f(kit.star.uDirect, kit.deep ? 0 : 1);
  gl.uniform4f(kit.star.uStar, light * 4 * 1.5 * (620 * k / 57.2958) ** 2 * (f / 620) ** .8, .42 * k + .18, 2 * k, .15); gl.drawArrays(gl.POINTS, 0, view.n);
  if (kit.deep) { gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(kit.last.p); gl.bindVertexArray(kit.empty); gl.bindTexture(gl.TEXTURE_2D, hold); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.deleteTexture(hold); }
  paper.width = w; paper.height = h; ink.drawImage(canvas, 0, 0); canvas.width = canvas.height = 1; return true;
};

// ---- 動くもの ---------------------------------------------------------------
const glints = 160;                                               // またたかせる星の数(明るい順)
const spot = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const p = c.getContext('2d'), g = p.createRadialGradient(16, 16, 0, 16, 16, 16); [[0, 1], [.16, .82], [.3, .34], [.5, .09], [.75, .02], [1, 0]].forEach(([t, a]) => g.addColorStop(t, `rgba(255,255,255,${a})`)); p.fillStyle = g; p.fillRect(0, 0, 32, 32); return c; })();
const inks = {}, dot = rgb => inks[rgb] ??= (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const p = c.getContext('2d'); p.drawImage(spot, 0, 0); p.globalCompositeOperation = 'source-in'; p.fillStyle = `rgb(${rgb})`; p.fillRect(0, 0, 32, 32); return c; })();
const lamp = { red: dot('255,74,56'), white: dot('236,242,255'), tail: dot('255,214,170') };
let dots = [], plane, trail, due = 0, gaps = [], timer = 0, before = 0;
const gather = view => {                                          // またたく星の、画面の上での場所と色
  const { W, H, f, x, y, ground, hero } = cam, b = view.bytes, n = view.n, u16 = (o, i) => b[o + 2 * i] | b[o + 2 * i + 1] << 8, k = Math.min(devicePixelRatio || 1, 2); glint.width = Math.round(W * k); glint.height = Math.round(H * k); pen.setTransform(k, 0, 0, k, 0, 0); dots = [];
  for (let i = 0; i < Math.min(glints, n); i++) {
    const px = x + (u16(0, i) / 65535 * 2.9 - 1.45) * f, py = y + (2 - u16(2 * n, i) / 65535 * 2.9) * f, m = b[4 * n + i] / 20 - 2; if (px < -9 || px > W + 9 || py < -9 || py > H + 9) continue;
    const t = b[5 * n + i] / 85 / 3 * (tints.length - 1), c = tints[Math.min(tints.length - 1, Math.round(t))], low = Math.max(0, Math.min(1, 1 - (ground - py) / (hero * .75)));   // 低い星ほどよくまたたく
    dots.push({ x: px, y: py, r: Math.max(2.1, 5.4 - m * .75), a: Math.min(.9, 1.05 - m * .14), dot: dot(c.map(v => Math.min(255, Math.round(255 * Math.min(1, v) ** .6)))), w: .10 + .36 * low, p: rand(0, 99), s: rand(2.4, 4.4) });
  }
  const parts = [...document.querySelectorAll('section')].map(e => { const q = e.getBoundingClientRect(); return [q.top + scrollY, q.bottom + scrollY]; }); gaps = parts.map(([, end], i) => [end, parts[i + 1]?.[0] ?? 1e9]).filter(([a, z]) => z - a > 40);
};
const wave = t => { const i = Math.floor(t), q = t - i, h = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); }; return h(i) + (h(i + 1) - h(i)) * q * q * (3 - 2 * q); };   // なめらかな乱れ 0〜1
const streak = (view, near) => {                                  // 流れ星: 放射点から外へ向かって、1秒足らずで流れる
  const { W, hero, f, x, y } = cam, at = near ?? [rand(.12, .95) * W, rand(.06, .5) * hero], c = [x + view.from[0] * f, y - view.from[1] * f], d = Math.atan2(at[1] - c[1], at[0] - c[0]) + rand(-.05, .05), long = (near ? rand(.26, .36) : rand(.12, .28)) * f, bright = near ? 1 : rand(.45, 1);
  trail = { x: at[0] - Math.cos(d) * long * .5, y: at[1] - Math.sin(d) * long * .5, d, long, T: rand(.45, .75), t: 0, bright };
};
const light = (im, x, y, r, a) => { pen.globalAlpha = a; pen.drawImage(im, x - r, y - r, 2 * r, 2 * r); };
const frame = dt => {
  const { W, H, hero } = cam; pen.clearRect(0, 0, W, H); pen.globalCompositeOperation = 'lighter'; const now = performance.now() / 1000;
  for (const s of dots) light(s.dot, s.x, s.y, s.r, s.a * Math.max(0, Math.min(1, .3 + s.w * 1.9 * (.6 * wave(now * s.s + s.p) + .4 * wave(now * s.s * 2.7 + s.p * 3) - .5))));
  if (plane) {                                                    // 遠くの旅客機: 赤い灯りが1回、白い灯りが続けて2回またたく
    plane.x += plane.v * dt; plane.y += plane.v * plane.up * dt; const t = now % 1.25, red = t < .1, white = t > .62 && t < .68 || t > .78 && t < .84; light(lamp.tail, plane.x, plane.y, 1.7, .55); if (red) light(lamp.red, plane.x, plane.y, 5, .95); if (white) light(lamp.white, plane.x, plane.y, 6, 1);
    if (plane.x < -20 || plane.x > W + 20) plane = { ...plane, x: plane.v > 0 ? -400 : W + 400, y: hero * rand(.12, .42) };
  }
  if (trail) {
    const q = trail, u = (q.t += dt) / q.T, head = Math.min(1, u), end = Math.max(0, u - .5) / 1.1, cx = Math.cos(q.d), cy = Math.sin(q.d), p = s => [q.x + cx * q.long * s, q.y + cy * q.long * s];
    if (end >= 1) trail = null; else {
      const a = p(Math.min(head, end)), b = p(head), g = pen.createLinearGradient(...a, ...b), dim = u > 1 ? Math.max(0, 1 - (u - 1) / .6) : 1, k = q.bright * dim; g.addColorStop(0, 'rgba(150,200,190,0)'); g.addColorStop(.55, `rgba(176,222,214,${.32 * k})`); g.addColorStop(1, `rgba(250,252,255,${.95 * k})`);
      pen.globalAlpha = 1; pen.strokeStyle = g; pen.lineCap = 'round'; pen.lineWidth = 1.3 + .7 * q.bright; pen.beginPath(); pen.moveTo(...a); pen.lineTo(...b); pen.stroke(); if (u < 1) light(lamp.white, ...b, 3.2 + 2.4 * q.bright * Math.sin(Math.PI * Math.min(1, u * 1.1)), .9 * k);
    }
  }
  pen.globalAlpha = 1;
};
const seen = () => scrollY < cam.hero || gaps.some(([a, z]) => z > scrollY && a < scrollY + cam.H);   // 空が見えていない間は止める
const tick = now => { timer = 0; if (!alive || still.matches || document.hidden || !seen()) return; next(); if (now - before < 30) return; const dt = Math.min(.1, (now - before) / 1000); before = now; if (!trail && now > due) { if (due) streak(kit.view); due = now + rand(26e3, 64e3); } frame(dt); };
const next = () => { timer ||= requestAnimationFrame(tick); };

// ---- 昼と夜の入れ替え -------------------------------------------------------
const plain = name => { sky.dataset.stars = 'picture'; sky.style.setProperty('--picture', `url(${dir}${name}-sky.webp)`); };   // 同じ空の絵。星のデータが届くまでと、WebGLが使えないときに出す
const draw = () => {
  const name = season(), view = got[name]; if (!view) { plain(name); load(name).then(() => { if (alive) draw(); }, () => {}); return; }
  let ok = false; try { ok = paint(view); } catch (e) { console.warn(e); }
  if (!ok) return plain(name); sky.dataset.stars = 'drawn';
  gather(view); if (still.matches) return;
  const { W, hero } = cam; plane ??= { x: W * .47, y: hero * .30, v: 7 * Math.max(.6, W / 1440), up: -.10 }; if (!due) due = performance.now() + rand(4e3, 7e3); next();
};
const swap = change => document.startViewTransition && !still.matches && !document.hidden ? document.startViewTransition(change).updateCallbackDone : Promise.resolve(change());
const drift = night => { for (const el of document.querySelectorAll('.drift')) el.src = el.src.replace(/img\/(night\/)?/, night ? 'img/night/' : 'img/'); };
let turn = 0;
const fall = async () => { const my = ++turn; await Promise.race([ready(), new Promise(r => setTimeout(r, 2500))]); if (my !== turn) return; await swap(() => { alive = 1; root.dataset.sky = 'night'; if (theme) theme.content = '#141d2f'; drift(true); draw(); document.dispatchEvent(new Event('sky')); }); };
const rise = async () => { const my = ++turn; if (!alive) return; await swap(() => { alive = 0; delete root.dataset.sky; if (theme) theme.content = '#1c52a0'; drift(false); document.dispatchEvent(new Event('sky')); }); };
document.addEventListener('lang', e => { e.detail === 'en' ? fall() : rise(); });
const early = () => { ready(); }; for (const type of ['pointerenter', 'focusin', 'touchstart']) document.querySelector('#lang [value=en]')?.addEventListener(type, early, { once: true, passive: true });
document.addEventListener('season', e => { wish = events[e.detail]; if (alive) draw(); });
icon.addEventListener('click', () => { if (alive && !still.matches && cam && kit?.view && !trail) { const { W, hero } = cam, b = icon.getBoundingClientRect(); streak(kit.view, [Math.min(W * .62, b.left - W * .12) + rand(-40, 40), hero * rand(.16, .34)]); due = performance.now() + rand(26e3, 64e3); next(); } });
let size = ''; const refit = () => { const s = [sky.clientWidth, sky.clientHeight, header.offsetHeight].join(); if (!alive || s === size) return; size = s; draw(); };
addEventListener('resize', refit); addEventListener('scroll', () => { if (alive) next(); }, { passive: true }); document.addEventListener('visibilitychange', () => { if (alive) next(); }); still.addEventListener('change', () => { if (alive) draw(); });
new ResizeObserver(() => { if (alive && cam && kit?.view) gather(kit.view); }).observe(document.querySelector('main'));
if (root.lang === 'en') fall();
}
