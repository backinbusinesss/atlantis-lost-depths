"use strict";
const still = matchMedia("(prefers-reduced-motion: reduce)");

/* Living water: a picture seen through the sea. Blows, notes and the pointer send rings through it; a new picture arrives behind a ring. */
const VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const FRAG = `precision highp float;
uniform sampler2D a,b;uniform vec2 size,ia,ib,from,lamp;uniform float t,m,glow;uniform vec4 rings[10];
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 cover(vec2 u,vec2 i){float s=size.x/size.y,r=i.x/i.y;vec2 k=s>r?vec2(1.,r/s):vec2(s/r,1.);return (1.-k)*vec2(.5,.6)+u*k;}
float snow(vec2 u,float n,float v){u.x+=sin(t*.13+u.y*3.)*.03;u.y+=t*v;u*=n;vec2 c=floor(u),f=fract(u)-.5;float h=hash(c);
 vec2 o=(vec2(h,hash(c+7.))-.5)*.7;return step(.72,h)*smoothstep(.055,.0,length(f-o))*(.4+.6*sin(t*.6+h*40.)*.5+.3);}
vec3 look(sampler2D s,vec2 u,vec2 i,vec2 d){vec2 c=cover(u,i);
 return vec3(texture2D(s,c+d*1.25).r,texture2D(s,c+d).g,texture2D(s,c+d*.75).b);}
void main(){
 vec2 u=gl_FragCoord.xy/size,w=vec2(size.x/size.y,1.);float up=smoothstep(.0,.9,u.y);
 vec2 d=vec2(sin(u.y*34.+t*1.1)+sin(u.y*15.-t*.7+u.x*6.),cos(u.x*29.+t*.9)+sin(u.x*13.-t*.6))*.0011;
 float light=0.;
 for(int i=0;i<10;i++){float age=t-rings[i].z;if(rings[i].w<=0.||age<0.||age>4.)continue;
  vec2 q=(u-rings[i].xy)*w;float l=length(q)+1e-4,e=l-age*.46;
  float k=exp(-e*e*260.)*exp(-age*1.25)*rings[i].w;d+=q/l*sin(e*46.)*k*.03;light+=k;}
 vec3 c=look(a,u,ia,d);
 if(m<1.){vec2 q=(u-from)*w;float l=length(q)+1e-4,e=l-m*(length(w)+.25);float k=exp(-e*e*130.);
  vec2 g=d+q/l*sin(e*30.)*k*.05;c=mix(look(b,u,ib,g),look(a,u,ia,g),smoothstep(.02,-.06,e));light+=k*.9;}
 vec2 q=(u-lamp)*w;c*=1.+glow*.42*exp(-dot(q,q)*9.)*vec3(1.,.86,.6);
 float s=snow(u*w,9.,.012)+snow(u*w+3.7,17.,.02)*.7+snow(u*w+9.1,31.,.03)*.5;
 c+=s*vec3(.62,.86,.9)*(.16+.3*up+glow*.6*exp(-dot(q,q)*14.));
 c+=light*vec3(.22,.62,.68)*.42;
 gl_FragColor=vec4(c,1.);}`;

const program = (gl, frag) => {
  const made = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
    const s = gl.createShader(kind);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    gl.attachShader(made, s);
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) return null;
  gl.useProgram(made);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(made, "p");
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  return made;
};
const picture = async (gl, kept, img) => {
  if (kept.has(img)) return kept.get(img);
  img.loading = "eager";
  await img.decode();
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const got = { tex, size: [img.naturalWidth, img.naturalHeight] };
  kept.set(img, got);
  return got;
};

class Water {
  constructor(canvas, first) {
    this.canvas = canvas;
    this.gl = still.matches ? null : canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!this.gl) return;
    const gl = this.gl, made = program(gl, FRAG);
    if (!made) { this.gl = null; return; }
    this.at = n => gl.getUniformLocation(made, n);
    this.rings = new Float32Array(40);
    this.next = 0;
    this.kept = new Map();
    this.from = [0.5, 0.5];
    this.lamp = [0.5, 0.5];
    this.want = [0.5, 0.5];
    this.glow = this.wantGlow = 0;
    this.turn = 1;
    this.began = this.last = performance.now();
    gl.uniform1i(this.at("a"), 0);
    gl.uniform1i(this.at("b"), 1);
    new ResizeObserver(() => this.size()).observe(canvas);
    new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; this.wake(); }).observe(canvas);
    document.addEventListener("visibilitychange", () => this.wake());
    const near = canvas.parentElement;
    let mark = [0, 0];
    near.addEventListener("pointermove", e => {
      if (e.pointerType === "touch") return;
      this.want = this.place(e);
      this.wantGlow = 1;
      if (Math.hypot(e.clientX - mark[0], e.clientY - mark[1]) > 90) { mark = [e.clientX, e.clientY]; this.ring(this.want, 0.2); }
    });
    near.addEventListener("pointerleave", () => { this.wantGlow = 0; });
    near.addEventListener("pointerdown", e => { if (!e.target.closest("a,button")) this.ring(this.place(e), 1); });
    this.show(first);
  }
  place(e) {
    const r = this.canvas.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height];
  }
  now() { return (performance.now() - this.began) / 1000; }
  ring(at, force) {
    if (!this.gl) return;
    this.rings.set([at[0], at[1], this.now(), force], this.next * 4);
    this.next = (this.next + 1) % 10;
  }
  size() {
    const r = Math.min(devicePixelRatio || 1, 1.5), c = this.canvas;
    c.width = Math.max(1, Math.round(c.clientWidth * r));
    c.height = Math.max(1, Math.round(c.clientHeight * r));
    this.gl.viewport(0, 0, c.width, c.height);
  }
  picture(img) { return picture(this.gl, this.kept, img); }
  async show(img, from) {
    if (!this.gl) return;
    this.asked = img;
    const got = await this.picture(img).catch(() => null);
    if (!got || this.asked !== img || this.a === got) return;
    this.b = this.a;
    this.a = got;
    if (this.b) { this.turn = 0; this.from = from || [0.3, 0.5]; }
    else {
      this.canvas.classList.add("alive");
      setTimeout(() => this.ring([0.5, 0.52], 1.3), 500);
    }
    this.wake();
  }
  wake() {
    if (this.busy || !this.gl || !this.a || !this.seen || document.hidden) return;
    this.busy = true;
    this.last = performance.now();
    requestAnimationFrame(() => this.draw());
  }
  draw() {
    this.busy = false;
    const gl = this.gl, now = performance.now(), step = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.turn = Math.min(1, this.turn + step / 1.15);
    for (const i of [0, 1]) this.lamp[i] += (this.want[i] - this.lamp[i]) * Math.min(1, step * 7);
    this.glow += (this.wantGlow - this.glow) * Math.min(1, step * 4);
    const old = this.b || this.a;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.a.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, old.tex);
    gl.uniform2f(this.at("size"), this.canvas.width, this.canvas.height);
    gl.uniform2f(this.at("ia"), ...this.a.size);
    gl.uniform2f(this.at("ib"), ...old.size);
    gl.uniform2f(this.at("from"), ...this.from);
    gl.uniform2f(this.at("lamp"), ...this.lamp);
    gl.uniform1f(this.at("t"), this.now());
    gl.uniform1f(this.at("m"), this.turn);
    gl.uniform1f(this.at("glow"), this.glow);
    gl.uniform4fv(this.at("rings"), this.rings);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.wake();
  }
}
const top1 = document.querySelector(".hero .sea"), sea = top1 && new Water(top1, document.querySelector(".hero>img"));

/* The descent: one shaft of water through all the places. Going down, a layer of warm and cold water passes over the screen and the next place lies under it.
   Water takes the colours away, the red first; the lamp gives them back where it falls, and what shines by itself keeps its own light. */
const DEEP = `precision highp float;
uniform sampler2D a,b;uniform vec2 size,ia,ib,fa,fb,lamp;uniform float t,m,deep,fall,on;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 cover(vec2 u,vec2 i,vec2 f){float s=size.x/size.y,r=i.x/i.y;vec2 k=s>r?vec2(1.,r/s):vec2(s/r,1.);k*=.88;return clamp(f-k*.5,vec2(0.),1.-k)+u*k;}
float snow(vec2 u,float n,float v){u.x+=sin(t*.13+u.y*3.)*.03;u.y+=t*v-fall*(.6+n*.02);u*=n;vec2 c=floor(u),f=fract(u)-.5;float h=hash(c);
 vec2 o=(vec2(h,hash(c+7.))-.5)*.7;return step(.7,h)*smoothstep(.06,.0,length(f-o))*(.45+.55*sin(t*.6+h*40.));}
void main(){
 vec2 u=gl_FragCoord.xy/size,w=vec2(size.x/size.y,1.);
 vec2 d=vec2(sin(u.y*31.+t*1.)+sin(u.y*14.-t*.6+u.x*6.),cos(u.x*27.+t*.8)+sin(u.x*12.-t*.5))*.0009;
 float edge=m*1.5-.25+sin(u.x*6.+t*.7)*.022+sin(u.x*15.-t*1.1)*.009,e=u.y-edge,k=exp(-e*e*55.)*step(.0001,m);
 d+=vec2(sin(u.y*70.+t*3.+sin(u.x*20.)),cos(u.x*46.+t*2.2+sin(u.y*30.)))*k*.0065;
 vec3 up=texture2D(a,cover(u-vec2(0.,m*.16),ia,fa)+d).rgb,down=texture2D(b,cover(u+vec2(0.,(1.-m)*.16),ib,fb)+d).rgb;
 vec3 c=mix(down,up,smoothstep(-.02,.03,e));
 vec2 q=(u-lamp)*w;float far=dot(q,q),near=exp(-far*mix(3.2,7.,deep))*on,shine=smoothstep(.7,1.,max(c.r,c.g))*.7;
 float grey=dot(c,vec3(.3,.55,.15));
 vec3 cold=mix(c,vec3(grey)*vec3(.62,1.02,1.2),deep*.72)*exp(-deep*vec3(2.1,.8,.42))*(1.-.2*deep)+vec3(0.,.012,.02)*deep;
 vec3 warm=c*(1.+near*.28*vec3(1.,.84,.58));
 c=mix(cold,warm,clamp(near*1.15+shine,0.,1.));
 float ray=max(0.,sin((u.x+(1.-u.y)*.22)*19.+t*.17))*max(0.,sin(u.x*8.-t*.11+1.));
 c+=vec3(.3,.62,.66)*ray*u.y*u.y*pow(1.-deep,2.)*.42;
 c+=vec3(.2,.5,.55)*k*(.10+.16*pow(.5+.5*sin(u.x*52.+sin(u.y*40.+t)*2.+t*1.7),4.))*(1.-deep*.6);
 c+=(snow(u*w,8.,.01)+snow(u*w+3.7,16.,.018)*.7+snow(u*w+9.1,30.,.026)*.5)*vec3(.62,.86,.9)*(.12+.22*deep+near*.5);
 c*=1.-deep*.62*smoothstep(.3,1.25,length((u-.5)*vec2(1.25,1.5)));
 gl_FragColor=vec4(c,1.);}`;

const descent = document.querySelector(".descent");
const dive = () => {
  const gulf = descent.querySelector(".gulf"), shaft = descent.querySelector(".shaft"), canvas = gulf.querySelector(".sea"), falls = [...gulf.querySelectorAll(".fall")], knots = [...gulf.querySelectorAll(".cable a")];
  const gl = still.matches || falls.length < 2 ? null : canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" }), made = gl && program(gl, DEEP);
  if (!made) return;
  const images = falls.map(f => f.querySelector("img")), points = falls.map(f => f.dataset.at.split(",").map(v => v / 100)), kept = new Map(), ready = [], last = falls.length - 1;
  const at = Object.fromEntries(["a", "b", "size", "ia", "ib", "fa", "fb", "lamp", "t", "m", "deep", "fall", "on"].map(n => [n, gl.getUniformLocation(made, n)]));
  gl.uniform1i(at.a, 0);
  gl.uniform1i(at.b, 1);
  descent.classList.add("live");
  let seen = false, busy = false, hand = null, lamp = null, on = 0, before = performance.now(), place = 0, now = 0;
  const load = i => { if (images[i] && ready[i] === undefined) { ready[i] = null; picture(gl, kept, images[i]).then(p => { ready[i] = p; wake(); }).catch(() => {}); } };
  const measure = () => {                                                  // how far down one is: 0 at the first place, last at the last one
    const r = shaft.getBoundingClientRect(), tall = innerHeight;
    gulf.style.setProperty("--in", Math.max(0, Math.min(1, 1 - r.top / tall)).toFixed(3));
    place = Math.max(0, Math.min(last, -r.top / (r.height - tall) * (last + .5) - .25));
    gulf.style.setProperty("--p", (place / last).toFixed(4));
    const next = Math.min(last, Math.round(place + .02));
    if (next !== now) {
      falls[now].classList.remove("now");
      knots[now].removeAttribute("aria-current");
      falls[now = next].classList.add("now");
      knots[now].setAttribute("aria-current", "true");
    }
    if (r.top < tall * 2 && r.bottom > -tall) { load(Math.floor(place)); load(Math.floor(place) + 1); }
  };
  const size = () => {
    const r = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * r));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * r));
    gl.viewport(0, 0, canvas.width, canvas.height);
    measure();
    wake();
  };
  const spot = i => {                                                      // where the subject of a place falls on the screen; the same sum as in cover()
    const s = canvas.width / canvas.height, r = ready[i] ? ready[i].size[0] / ready[i].size[1] : 16 / 9, k = (s > r ? [1, r / s] : [s / r, 1]).map(v => v * .88), f = [points[i][0], 1 - points[i][1]];
    return f.map((v, j) => (v - Math.max(0, Math.min(1 - k[j], v - k[j] / 2))) / k[j]);
  };
  const wake = () => { if (!busy && seen && !document.hidden && ready.some(Boolean)) { busy = true; before = performance.now(); requestAnimationFrame(draw); } };
  const draw = stamp => {
    busy = false;
    const step = Math.min(.05, Math.max(0, (stamp - before) / 1000)), t = stamp / 1000, i = Math.min(last - 1, Math.floor(place)), part = place - i, j = i + 1;
    before = stamp;
    const a = ready[i] || ready[j] || ready.find(Boolean), b = ready[j] || a, m = part < .22 ? 0 : part > .82 ? 1 : (part - .22) / .6;
    const one = spot(i), two = spot(j), ease = m * m * (3 - 2 * m), want = hand || [0, 1].map(k => one[k] + (two[k] - one[k]) * ease + Math.sin(t * (.5 + k * .23)) * .025);
    lamp = lamp ? lamp.map((v, k) => v + (want[k] - v) * Math.min(1, step * (hand ? 8 : 3))) : want;
    on += (1 - on) * Math.min(1, step * 2.5);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, a.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, b.tex);
    gl.uniform2f(at.size, canvas.width, canvas.height);
    gl.uniform2f(at.ia, ...a.size);
    gl.uniform2f(at.ib, ...b.size);
    gl.uniform2f(at.fa, points[i][0], 1 - points[i][1]);
    gl.uniform2f(at.fb, points[j][0], 1 - points[j][1]);
    gl.uniform2f(at.lamp, ...lamp);
    gl.uniform1f(at.t, t % 900);
    gl.uniform1f(at.m, m);
    gl.uniform1f(at.deep, .04 + .96 * place / last);
    gl.uniform1f(at.fall, place);
    gl.uniform1f(at.on, on);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.classList.add("alive");
    wake();
  };
  const hold = e => { const r = canvas.getBoundingClientRect(); hand = [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height]; };
  gulf.addEventListener("pointermove", hold);
  gulf.addEventListener("pointerdown", hold);
  for (const end of ["pointerleave", "pointercancel"]) gulf.addEventListener(end, () => { hand = null; });
  const go = i => scrollTo({ top: shaft.getBoundingClientRect().top + scrollY + (shaft.offsetHeight - innerHeight) * (i + .25) / (last + .5), behavior: Math.abs(i - place) > 1.5 ? "instant" : "smooth" });
  knots.forEach((k, i) => k.addEventListener("click", e => { e.preventDefault(); go(i); }));
  falls.forEach((f, i) => f.addEventListener("focusin", () => { if (i !== now) go(i); }));
  canvas.addEventListener("webglcontextlost", () => { descent.classList.remove("live"); seen = false; });
  new ResizeObserver(size).observe(canvas);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }).observe(canvas);
  document.addEventListener("visibilitychange", wake);
  addEventListener("scroll", measure, { passive: true });
  measure();
  const named = falls.findIndex(f => "#" + f.id === location.hash);
  if (named >= 0) go(named);
};
if (descent) dive();

/* Four rules of the water, drawn by the line of the hydrophone: height, current, sound, breath. The four pieces meet at the middle, so that they read as one line. */
for (const c of document.querySelectorAll("[data-line]")) {
  const pen = c.getContext("2d"), kind = +c.dataset.line, bell = s => Math.sin(Math.PI * s) ** 2;
  const shape = [null,
    (s, t) => Math.sin(s * Math.PI * 2) * bell(s) * (1.05 + .12 * Math.sin(t * .5)),
    (s, t) => bell(s) * (.2 * Math.sin(s * 11 - Math.sin(t * .35) * 7) + .1 * Math.sin(s * 23 - Math.sin(t * .35) * 13)),
    (s, t) => { const u = (t * .28) % 1.5 - .15; return bell(s) * .95 * Math.exp(-((s - u) ** 2) / .012) * Math.sin(s * 130); },
    (s, t) => bell(s) * .75 * (.55 + .45 * Math.sin(t * .85)) * Math.sin(s * Math.PI)][kind];
  let run = false;
  const draw = stamp => {
    const w = c.width, h = c.height, r = w / c.clientWidth, t = still.matches ? 2.2 : stamp / 1000, y = s => h / 2 - shape(s, t) * h * .4;
    pen.clearRect(0, 0, w, h);
    pen.strokeStyle = pen.fillStyle = "#f1c777";
    pen.lineWidth = 1.8 * r;
    pen.beginPath();
    for (let x = 0; x <= w; x += 2) pen.lineTo(x, y(x / w));
    pen.lineTo(w, h / 2);
    pen.stroke();
    if (kind === 1) for (const s of [.27, .73]) { pen.beginPath(); pen.arc(w * s, y(s), 5.5 * r, 0, 7); pen.fill(); }
    if (kind === 2) {
      const flow = Math.sin(t * .35) * 1.4, pull = Math.cos(t * .35);
      for (let i = 0; i < 22; i++) {
        const lane = (i * .618) % 1, s = ((i * .381 + flow * (.5 + lane * .6)) % 1 + 1) % 1, edge = bell(s), long = 34 * r * pull * (.4 + lane), v = h * (.16 + .68 * ((i * .27) % 1));
        pen.globalAlpha = edge * .5 * Math.abs(pull);
        pen.beginPath();
        pen.moveTo(s * w, v);
        pen.lineTo(s * w - long, v);
        pen.stroke();
      }
      pen.globalAlpha = 1;
    }
    if (run && !still.matches) requestAnimationFrame(draw);
  };
  new ResizeObserver(() => { const r = Math.min(devicePixelRatio || 1, 2); c.width = c.clientWidth * r; c.height = c.clientHeight * r; draw(performance.now()); }).observe(c);
  new IntersectionObserver(([e]) => { const was = run; run = e.isIntersecting; if (run && !was) requestAnimationFrame(draw); }).observe(c);
}

/* The bosses: one stands on the stage, the others wait below it. Click, touch or the arrow keys choose. */
const lair = document.querySelector(".lair");
if (lair) {
  const ones = [...lair.querySelectorAll("li")], faces = [...lair.querySelectorAll(".faces button")], wide = matchMedia("(min-width: 761px)");
  let water = null, now = 0;
  const fill = () => { if (wide.matches && !water) water = new Water(lair.querySelector(".sea"), ones[now].querySelector("img")); };
  const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); fill(); wide.addEventListener("change", fill); } }, { rootMargin: "60%" });
  near.observe(lair);
  const pick = i => {
    if (i === now) return;
    ones[now].classList.remove("now");
    faces[now].ariaPressed = "false";
    ones[now = i].classList.add("now");
    faces[now].ariaPressed = "true";
    ones[now].querySelector("img").loading = "eager";
    water?.show(ones[now].querySelector("img"), [.62, .5]);
  };
  faces.forEach((f, i) => {
    f.addEventListener("click", () => pick(i));
    f.addEventListener("keydown", e => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (step) { e.preventDefault(); const to = (i + step + faces.length) % faces.length; faces[to].focus(); pick(to); }
    });
  });
}

/* The creatures stand in the dark: the pointer is the lamp. Without a pointer the lamp stays in the middle of the screen. */
const cave = document.querySelector(".cave ul");
if (cave) {
  const light = (x, y) => { const r = cave.getBoundingClientRect(); cave.style.setProperty("--x", x - r.left + "px"); cave.style.setProperty("--y", y - r.top + "px"); };
  cave.addEventListener("pointermove", e => light(e.clientX, e.clientY));
  cave.addEventListener("focusin", e => { const r = e.target.getBoundingClientRect(); light(r.left + r.width / 2, r.top + r.height / 2); });
  if (matchMedia("(hover: none)").matches) addEventListener("scroll", () => light(innerWidth / 2, innerHeight / 2), { passive: true });
}

/* The picture one clicks becomes the head of the page it leads to. */
document.addEventListener("click", e => {
  const a = e.target.closest('a[href*="wiki/"],.shelf a,.see a'), img = a && a.querySelector("img");
  if (img) img.style.viewTransitionName = "face";
});
addEventListener("pageshow", () => document.querySelectorAll("a img").forEach(i => { i.style.viewTransitionName = ""; }));

/* The hydrophone: a trace of the sound along the foot of the first picture. The notes are those of the theme (Tools/Audio/music.py, CALL). */
const trace = document.querySelector(".trace"), listen = document.querySelector(".listen");
if (trace && listen) {
  const notes = [[62, 0, 2], [69, 2, 1], [67, 3, 1], [70, 4, 3], [69, 7, 1], [65, 8, 2], [64, 10, 4]], beat = 0.62;
  const pen = trace.getContext("2d");
  let sound = null, ear = null, heard = null, ends = 0, running = false, level = 0;

  const size = () => {
    const r = Math.min(devicePixelRatio || 1, 2);
    trace.width = trace.clientWidth * r;
    trace.height = trace.clientHeight * r;
  };
  const draw = now => {
    const w = trace.width, h = trace.height, t = still.matches ? 0 : now / 1000;
    let loud = 0;
    if (ear && sound) {
      ear.getFloatTimeDomainData(heard);
      for (const v of heard) loud = Math.max(loud, Math.abs(v));
    }
    level += (Math.min(1, loud * 4) - level) * 0.12;
    pen.clearRect(0, 0, w, h);
    pen.lineWidth = Math.max(1.5, h / 90);
    pen.strokeStyle = "#f1c777";
    pen.beginPath();
    for (let x = 0; x <= w; x += 3) {
      const s = x / w, hump = Math.exp(-((s - 0.62) ** 2) / 0.018) + 0.35 * Math.exp(-((s - 0.2) ** 2) / 0.006);
      const swell = 0.05 + 0.2 * hump + level * 0.7 * Math.sin(Math.PI * s);
      const y = h / 2 + h * 0.42 * swell * (Math.sin(s * 150 + t * 2.1) * 0.6 + Math.sin(s * 61 - t * 1.3) * 0.4) * (0.7 + 0.3 * Math.sin(s * 9 + t * 0.5));
      x ? pen.lineTo(x, y) : pen.moveTo(x, y);
    }
    pen.stroke();
    if (sound && now > ends) silence();
    if (running && (!still.matches || sound)) requestAnimationFrame(draw);
  };
  const silence = () => {
    sound?.close();
    sound = ear = null;
    listen.firstElementChild.textContent = listen.dataset.play;
    listen.classList.remove("on");
  };
  const play = () => {
    sound = new AudioContext();
    ear = sound.createAnalyser();
    ear.fftSize = 512;
    heard = new Float32Array(ear.fftSize);
    const water = sound.createBiquadFilter(), out = sound.createGain(), far = sound.createDelay(1), back = sound.createGain();
    water.type = "lowpass";
    water.frequency.value = 1100;
    out.gain.value = 0.32;
    far.delayTime.value = 0.41;
    back.gain.value = 0.42;
    water.connect(out).connect(ear).connect(sound.destination);
    water.connect(far).connect(back).connect(far);
    back.connect(out);
    const start = sound.currentTime + 0.1;
    for (const [note, at, long] of notes)
      for (const [part, loud] of [[1, 0.5], [2, 0.16], [3.01, 0.06]]) {
        const voice = sound.createOscillator(), swell = sound.createGain(), from = start + at * beat, to = from + long * beat;
        voice.frequency.value = 440 * 2 ** ((note - 69) / 12) * part;
        swell.gain.setValueAtTime(0, from);
        swell.gain.linearRampToValueAtTime(loud, from + 0.12);
        swell.gain.setTargetAtTime(0, to - 0.1, 0.35);
        voice.connect(swell).connect(water);
        voice.start(from);
        voice.stop(to + 2);
      }
    const called = sound;
    if (sea) for (const [, at, long] of notes) setTimeout(() => { if (sound === called) sea.ring([0.5, 0.52], 0.7 + long * 0.2); }, (0.1 + at * beat) * 1000);
    ends = performance.now() + (14 * beat + 3) * 1000;
    listen.firstElementChild.textContent = listen.dataset.stop;
    listen.classList.add("on");
    if (still.matches) requestAnimationFrame(draw);
  };
  listen.addEventListener("click", () => sound ? silence() : play());
  new ResizeObserver(() => { size(); if (still.matches) requestAnimationFrame(draw); }).observe(trace);
  new IntersectionObserver(([e]) => {
    const was = running;
    running = e.isIntersecting;
    if (running && !was) requestAnimationFrame(draw);
  }).observe(trace);
}

/* The bar is clear at the top of a page, leaves while one goes down and comes back as soon as one goes up. On a telephone it opens on the whole screen. */
const bar = document.querySelector(".bar"), chips = document.querySelector(".chips");
if (bar) {
  let was = scrollY, turn = scrollY;
  const top = document.querySelector(".hero,.face"), set = () => {
    const y = scrollY, down = y > was;
    if (down !== bar.down) { bar.down = down; turn = was; }
    if (Math.abs(y - turn) > 24 || y < 80) bar.classList.toggle("away", down && y > 80);
    bar.classList.toggle("sunk", y > (top ? top.offsetHeight - 80 : 60));
    if (chips) chips.style.top = bar.classList.contains("away") ? "0px" : bar.offsetHeight - 1 + "px";
    was = y;
  };
  addEventListener("scroll", set, { passive: true });
  set();
  const menu = bar.querySelector(".menu"), rest = document.querySelectorAll("main,.foot");
  const open = yes => { bar.classList.toggle("open", yes); menu.ariaExpanded = yes; menu.firstElementChild.textContent = yes ? document.body.dataset.close : menu.dataset.name; document.documentElement.style.overflow = yes ? "hidden" : ""; rest.forEach(e => { e.inert = yes; }); };
  menu.dataset.name = menu.textContent;
  menu.addEventListener("click", () => open(!bar.classList.contains("open")));
  addEventListener("keydown", e => { if (e.key === "Escape" && bar.classList.contains("open")) { open(false); menu.focus(); } });
  matchMedia("(min-width: 761px)").addEventListener("change", () => open(false));
}

/* Wiki: the group one is reading is marked in the list of groups. */
const near = document.querySelectorAll(".front .chips a");
if (near.length) {
  const mark = new IntersectionObserver(all => { for (const e of all) if (e.isIntersecting) near.forEach(a => { const on = a.hash === "#" + e.target.id; on ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"); if (on) a.parentElement.parentElement.scrollTo({ left: a.offsetLeft - 40, behavior: "smooth" }); }); }, { rootMargin: "-30% 0px -65%" });
  document.querySelectorAll(".shelf").forEach(s => mark.observe(s));
}

/* Gallery: one group at a time, or all of them. The address keeps the choice. */
const halls = [...document.querySelectorAll(".hall[id]")], doors = [...document.querySelectorAll("[data-hall]")];
if (doors.length) {
  const enter = (name, jump) => {
    halls.forEach(h => { h.hidden = !!name && h.id !== name; });
    doors.forEach(d => d.dataset.hall === name ? d.setAttribute("aria-current", "true") : d.removeAttribute("aria-current"));
    if (jump && scrollY > chips.offsetTop) scrollTo({ top: document.querySelector(".top").offsetHeight, behavior: "instant" });
  };
  const read = () => halls.some(h => "#" + h.id === location.hash) ? location.hash.slice(1) : "";
  doors.forEach(d => d.addEventListener("click", e => { e.preventDefault(); history.replaceState(null, "", d.dataset.hall ? "#" + d.dataset.hall : location.pathname); enter(d.dataset.hall, true); }));
  enter(read());
}

/* The wiki answers while one types; ?q= comes from the search on the first page. */
const find = document.querySelector(".front .find");
if (find) {
  const plain = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const cards = [...document.querySelectorAll("[data-words]")].map(c => [c, plain(c.dataset.words)]);
  const shelves = [...document.querySelectorAll(".shelf")], none = document.querySelector(".none");
  const sift = () => {
    const words = plain(find.q.value).split(/\s+/).filter(Boolean);
    let some = false;
    for (const [c, text] of cards) some = !(c.hidden = !words.every(w => text.includes(w))) || some;
    for (const s of shelves) s.hidden = !s.querySelector("li:not([hidden])");
    none.hidden = some;
  };
  find.q.value = new URLSearchParams(location.search).get("q") || "";
  find.q.addEventListener("input", sift);
  find.addEventListener("submit", e => { e.preventDefault(); sift(); });
  if (find.q.value) sift();
}

/* On a wide screen the list of entries stays open. */
const side = document.querySelector(".side");
if (side) {
  const wide = matchMedia("(min-width: 1101px)"), set = () => { side.open = wide.matches; };
  set();
  wide.addEventListener("change", set);
  const here = side.querySelector("[aria-current]");
  if (here && wide.matches) side.scrollTop = here.offsetTop - side.clientHeight / 2;
}

/* A picture opens large. Arrow keys, a swipe and the two buttons go through those in sight on the page; Escape closes. */
const views = [...document.querySelectorAll("[data-view]")];
if (views.length) {
  const make = (tag, name) => Object.assign(document.createElement(tag), { className: name || "" }), said = document.body.dataset;
  const box = make("dialog", "view"), image = make("img"), line = make("p"), words = make("span"), count = make("span");
  const button = (name, label, act) => { const b = make("button", name); b.type = "button"; b.ariaLabel = label; b.addEventListener("click", act); return b; };
  let list = views, at = 0, start = null;
  const show = i => {
    at = (i + list.length) % list.length;
    const v = list[at], small = v.querySelector("img");
    image.src = small.currentSrc || v.href;                                  // the one already here first, the large one as soon as it is ready
    const large = new Image();
    large.src = v.href;
    large.decode().then(() => { if (list[at] === v) image.src = v.href; }).catch(() => {});
    image.alt = words.textContent = v.dataset.view;
    count.textContent = `${at + 1} / ${list.length}`;
    for (const n of [1, -1]) new Image().src = list[(at + n + list.length) % list.length].href;
  };
  const change = (from, to, act) => {                                      // the small picture grows into the large one, and back
    if (!document.startViewTransition || still.matches || !from || !to) return act();
    from.style.viewTransitionName = "large";
    document.startViewTransition(() => { from.style.viewTransitionName = ""; act(); to.style.viewTransitionName = "large"; }).finished.finally(() => { to.style.viewTransitionName = ""; });
  };
  const shut = () => { const v = list[at], small = v.querySelector("img"), r = v.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) v.scrollIntoView({ block: "center", behavior: "instant" }); change(image, small, () => { box.close(); v.focus({ preventScroll: true }); }); };
  line.append(words, count);
  line.ariaLive = "polite";
  box.append(button("back", said.back, () => show(at - 1)), image, button("on", said.on, () => show(at + 1)), line, button("shut", said.close, shut));
  document.body.append(box);
  box.addEventListener("click", e => { if (e.target === box) shut(); });
  box.addEventListener("cancel", e => { e.preventDefault(); shut(); });
  box.addEventListener("keydown", e => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (step) show(at + step); });
  image.addEventListener("pointerdown", e => { if (e.isPrimary) start = [e.clientX, e.clientY]; });
  image.addEventListener("pointerup", e => {
    if (!start) return;
    const x = e.clientX - start[0], y = e.clientY - start[1];
    start = null;
    if (Math.abs(x) > 44 && Math.abs(x) > Math.abs(y) * 1.4) show(at + (x < 0 ? 1 : -1));
  });
  image.addEventListener("pointercancel", () => { start = null; });
  views.forEach(v => v.addEventListener("click", e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    list = views.filter(o => o.offsetParent);
    change(v.querySelector("img"), image, () => { show(list.indexOf(v)); box.showModal(); });
  }));
}

/* ======================================================================================================
   Abyss edition: the first breath, the snow in the water, the lamp in the hand, the sounding line and the tilt of the weapons.
   ====================================================================================================== */
(() => {
  const root = document.documentElement, fine = matchMedia("(hover: hover) and (pointer: fine)"), hero = document.querySelector(".hero");
  const arrive = () => root.classList.add("arrived");
  setTimeout(arrive, 5200);                                                // whatever happens, the title is never left in the dark

  /* The title: every letter comes up out of the water, one after the other. Readers of the screen hear the title whole. */
  const h1 = hero && hero.querySelector("h1");
  if (h1) {
    let i = 0;
    h1.setAttribute("aria-label", h1.textContent);
    h1.innerHTML = h1.textContent.split(/(\s+)/).map(w => /^\s+$/.test(w) ? " " : `<span class="w" aria-hidden="true">${[...w].map(c => `<span class="c" style="--i:${i++}">${c}</span>`).join("")}</span>`).join("");
  }

  /* The first breath: once a visit, black water, the line of the hydrophone and the sentence above the title; then the sea opens. Any key or click goes straight in. */
  if (hero && !still.matches && !sessionStorage.getItem("breath")) {
    sessionStorage.setItem("breath", "1");
    const curtain = document.createElement("div"), line = document.createElement("canvas"), words = document.createElement("p"), hint = document.createElement("small");
    curtain.className = "curtain";
    curtain.setAttribute("aria-hidden", "true");
    words.textContent = hero.dataset.breath || "";
    hint.textContent = root.lang === "en" ? "Click to dive" : "Clicca per scendere";
    curtain.append(line, words, hint);
    document.body.append(curtain);
    root.classList.add("held");
    const pen = line.getContext("2d"), born = performance.now();
    let gone = false;
    const draw = now => {
      if (gone) return;
      const r = Math.min(devicePixelRatio || 1, 2), w = line.width = line.clientWidth * r, h = line.height = line.clientHeight * r, t = (now - born) / 1000;
      const swell = Math.min(1, Math.max(0, (t - 1.1) / 1.2));
      pen.clearRect(0, 0, w, h);
      pen.lineWidth = 2 * r;
      pen.strokeStyle = "#f1c777";
      pen.shadowColor = "rgba(241,199,119,.8)";
      pen.shadowBlur = 14 * r;
      pen.beginPath();
      for (let x = 0; x <= w; x += 3) {
        const s = x / w, hump = Math.exp(-((s - .5) ** 2) / .03);
        const y = h / 2 + h * .36 * swell * hump * (Math.sin(s * 90 - t * 6) * .6 + Math.sin(s * 37 + t * 3) * .4);
        x ? pen.lineTo(x, y) : pen.moveTo(x, y);
      }
      pen.globalAlpha = Math.min(1, t / .6);
      pen.stroke();
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
    const open = () => {
      if (gone || curtain.classList.contains("open")) return;
      curtain.classList.add("open");
      root.classList.remove("held");
      arrive();
      if (typeof sea !== "undefined" && sea) sea.ring([.5, .42], 1.6);
      setTimeout(() => { gone = true; curtain.remove(); }, 1600);
    };
    setTimeout(() => curtain.classList.add("speak"), 350);
    setTimeout(open, 3300);
    curtain.addEventListener("click", open);
    addEventListener("keydown", open, { once: true });
    addEventListener("wheel", open, { once: true, passive: true });
    addEventListener("touchstart", open, { once: true, passive: true });
  } else requestAnimationFrame(() => requestAnimationFrame(arrive));

  /* The premise is read by the lamp: the words light up as they rise through the middle of the screen. */
  const tale = document.querySelector(".premise .tale");
  let words = [];
  if (tale) {
    tale.innerHTML = tale.textContent.split(/(\s+)/).map(w => /^\s+$/.test(w) ? w : `<span class="x">${w}</span>`).join("");
    words = [...tale.querySelectorAll(".x")];
  }

  /* The sounding line follows the page down and names the part one is in. */
  const parts = [...document.querySelectorAll("main > section")].filter(s => s.querySelector("h2"));
  let sound = null, label = null;
  if (parts.length > 2) {
    sound = document.createElement("div");
    sound.className = "sound";
    sound.setAttribute("aria-hidden", "true");
    label = document.createElement("span");
    sound.append(document.createElement("i"), label);
    document.body.append(sound);
  }

  let lastY = scrollY, speed = 0;
  const onScroll = () => {
    const y = scrollY, tall = innerHeight, all = Math.max(1, document.documentElement.scrollHeight - tall);
    if (hero) hero.style.setProperty("--hy", Math.min(1, Math.max(0, y / hero.offsetHeight)).toFixed(3));
    if (words.length) {
      const r = tale.getBoundingClientRect(), p = Math.min(1, Math.max(0, (tall * .82 - r.top) / (r.height + tall * .35)));
      const upTo = Math.round(p * words.length * 1.05);
      words.forEach((w, i) => w.classList.toggle("read", i < upTo));
    }
    if (sound) {
      sound.style.setProperty("--d", (y / all).toFixed(4));
      sound.classList.toggle("on", y > tall * .6);
      let here = null;
      for (const s of parts) if (s.getBoundingClientRect().top < tall * .5) here = s;
      const name = here ? here.querySelector("h2").textContent : "";
      if (label.textContent !== name) label.textContent = name;
    }
  };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  addEventListener("load", onScroll);
  addEventListener("pageshow", onScroll);
  onScroll();

  /* The lamp in the hand: a warm light that follows the pointer over the whole page. */
  let lamp = null, lx = innerWidth / 2, ly = innerHeight / 2, tx = lx, ty = ly;
  if (fine.matches && !still.matches) {
    lamp = document.createElement("div");
    lamp.className = "lampglow";
    lamp.setAttribute("aria-hidden", "true");
    document.body.append(lamp);
    addEventListener("pointermove", e => { tx = e.clientX; ty = e.clientY; lamp.classList.add("on"); }, { passive: true });
    document.addEventListener("pointerleave", () => lamp.classList.remove("on"));
  }

  /* Marine snow. It falls slowly; when one goes down the page it rises past the glass, as it does past a diver. Near the lamp it shines. */
  if (!still.matches) {
    const snow = document.createElement("canvas"), pen = snow.getContext("2d");
    snow.className = "snow";
    snow.setAttribute("aria-hidden", "true");
    document.body.append(snow);
    let flakes = [], w = 0, h = 0, r = 1;
    const make = () => {
      r = Math.min(devicePixelRatio || 1, 1.5);
      w = snow.width = innerWidth * r;
      h = snow.height = innerHeight * r;
      const n = Math.min(240, Math.round(innerWidth * innerHeight / 7000));
      flakes = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, z: .25 + Math.random() * .75, p: Math.random() * 6.3 }));
    };
    make();
    addEventListener("resize", make);
    const tick = now => {
      const y = scrollY;
      speed += ((y - lastY) - speed) * .2;
      lastY = y;
      if (lamp) { lx += (tx - lx) * .14; ly += (ty - ly) * .14; lamp.style.transform = `translate(${lx}px,${ly}px)`; }
      const t = now / 1000, deep = Math.min(1, y / Math.max(1, document.documentElement.scrollHeight - innerHeight)), mx = lx * r, my = ly * r, lit = lamp && lamp.classList.contains("on");
      pen.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += (.18 - Math.max(-40, Math.min(40, speed)) * .55) * f.z * r;
        f.x += Math.sin(t * .4 + f.p) * .18 * f.z * r;
        if (f.y > h + 10) { f.y = -10; f.x = Math.random() * w; } else if (f.y < -10) { f.y = h + 10; f.x = Math.random() * w; }
        const d = lit ? Math.hypot(f.x - mx, f.y - my) / (260 * r) : 9, near = Math.max(0, 1 - d), stretch = Math.min(6, Math.abs(speed) * .22) * f.z * r;
        const a = (.1 + .32 * f.z) * (.6 + .4 * deep) * (.75 + .25 * Math.sin(t * 1.3 + f.p)) + near * .6;
        pen.fillStyle = near > .05 ? `rgba(255,${Math.round(226 - 20 * near)},${Math.round(170 + 60 * (1 - near))},${a})` : `rgba(190,228,232,${a})`;
        const size = (.7 + 1.5 * f.z) * r * (1 + near * .8);
        if (stretch > 2.5) pen.fillRect(f.x - size / 2, f.y - stretch / 2, size, stretch + size);
        else { pen.beginPath(); pen.arc(f.x, f.y, size, 0, 6.3); pen.fill(); }
      }
      if (!document.hidden) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) requestAnimationFrame(tick); });
  }

  /* The weapons: the rack can be dragged with the mouse, and each weapon tilts toward the hand. */
  const rack = document.querySelector(".rack");
  if (rack && fine.matches) {
    let from = null, left = 0, moved = 0;
    rack.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse" || e.button) return; from = e.clientX; left = rack.scrollLeft; moved = 0; });
    addEventListener("pointermove", e => {
      if (from === null) return;
      moved = Math.max(moved, Math.abs(e.clientX - from));
      if (moved > 6) { rack.classList.add("drag"); rack.scrollLeft = left - (e.clientX - from); }
    });
    addEventListener("pointerup", () => { from = null; setTimeout(() => rack.classList.remove("drag"), 0); });
    rack.addEventListener("click", e => { if (moved > 6) e.preventDefault(); }, true);
    if (!still.matches) rack.querySelectorAll("a").forEach(a => {
      a.addEventListener("pointermove", e => {
        const b = a.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
        a.classList.add("near");
        a.style.setProperty("--ry", ((x - .5) * 9).toFixed(2) + "deg");
        a.style.setProperty("--rx", ((.5 - y) * 6).toFixed(2) + "deg");
        a.style.setProperty("--gx", (x * 100).toFixed(1) + "%");
        a.style.setProperty("--gy", (y * 100).toFixed(1) + "%");
      });
      a.addEventListener("pointerleave", () => { a.classList.remove("near"); a.style.setProperty("--rx", "0deg"); a.style.setProperty("--ry", "0deg"); });
    });
  }
})();

/* Second pass: bubbles from the hero floor, titles that rise once, and the kinds of change on the development page. */
(() => {
  const hero = document.querySelector(".hero");
  if (hero && !still.matches) {
    const box = document.createElement("div");
    box.className = "bubbles";
    box.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 16; i++) {
      const b = document.createElement("i"), s = 4 + Math.random() * 14;
      b.style.cssText = `left:${(Math.random() * 100).toFixed(1)}%;--s:${s.toFixed(1)}px;--t:${(9 + Math.random() * 12).toFixed(1)}s;--d:${(-Math.random() * 20).toFixed(1)}s;--w:${((Math.random() - .5) * 60).toFixed(0)}px`;
      box.append(b);
    }
    hero.insertBefore(box, hero.querySelector(".words"));
  }
  const titles = document.querySelectorAll(".home main .head h2,.fight h2,.door h2,.stage h2");
  if (titles.length && !still.matches && "IntersectionObserver" in window) {
    const seen = new IntersectionObserver(all => { for (const e of all) if (e.isIntersecting) { e.target.classList.add("risen"); seen.unobserve(e.target); } }, { rootMargin: "0px 0px -12% 0px" });
    titles.forEach(t => { t.classList.add("rise"); seen.observe(t); });
  }
  const kinds = [...document.querySelectorAll(".kinds button")];
  if (kinds.length) {
    const log = kinds[0].closest(".log");
    kinds.forEach(k => k.addEventListener("click", () => {
      kinds.forEach(o => { o.ariaPressed = String(o === k); });
      log.querySelectorAll(".changes li").forEach(li => { li.hidden = !!k.dataset.kind && li.dataset.kind !== k.dataset.kind; });
      log.querySelectorAll(".day").forEach(d => { d.hidden = !d.querySelector("li:not([hidden])"); });
    }));
  }
})();
