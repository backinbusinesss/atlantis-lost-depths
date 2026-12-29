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

class Water {
  constructor(canvas, first) {
    this.canvas = canvas;
    this.gl = still.matches ? null : canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!this.gl) return;
    const gl = this.gl, made = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(kind);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      gl.attachShader(made, s);
    }
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) { this.gl = null; return; }
    gl.useProgram(made);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(made, 0, "p");
    gl.vertexAttribPointer(gl.getAttribLocation(made, "p"), 2, gl.FLOAT, false, 0, 0);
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
  async picture(img) {
    if (this.kept.has(img)) return this.kept.get(img);
    img.loading = "eager";
    await img.decode();
    const gl = this.gl, tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const got = { tex, size: [img.naturalWidth, img.naturalHeight] };
    this.kept.set(img, got);
    return got;
  }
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

/* The bosses: one at a time fills the screen. Scrolling goes through them, the pointer or the keyboard chooses one. */
const lair = document.querySelector(".lair");
if (lair && matchMedia("(min-width: 761px)").matches) {
  const names = [...lair.querySelectorAll("li")], water = new Water(lair.querySelector(".sea"), names[0].querySelector("img"));
  let now = 0;
  const pick = (i, from) => {
    if (i === now) return;
    names[now].classList.remove("now");
    names[now = i].classList.add("now");
    water.show(names[i].querySelector("img"), from);
  };
  let was = -1;
  addEventListener("scroll", () => {
    const r = lair.getBoundingClientRect(), i = Math.max(0, Math.min(names.length - 1, Math.floor(-r.top / (r.height - innerHeight) * names.length)));
    if (i !== was) pick(was = i);
  }, { passive: true });
  names.forEach((li, i) => {
    li.addEventListener("pointerenter", e => { if (e.pointerType !== "touch") pick(i, water.gl && water.place(e)); });
    li.addEventListener("focusin", () => pick(i));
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
  const a = e.target.closest('a[href*="wiki/"],.shelf a'), img = a && a.querySelector("img");
  if (img) img.style.viewTransitionName = "face";
});
addEventListener("pageshow", () => document.querySelectorAll("a img[style]").forEach(i => { i.style.viewTransitionName = ""; }));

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

/* Over the first picture the bar is clear; below it, it is solid. */
const bar = document.querySelector(".home .bar"), first = document.querySelector(".hero");
if (bar && first) new IntersectionObserver(([e]) => bar.classList.toggle("sunk", !e.isIntersecting), { rootMargin: "-70px 0px 0px" }).observe(first);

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
  const wide = matchMedia("(min-width: 1000px)"), set = () => { side.open = wide.matches; };
  set();
  wide.addEventListener("change", set);
  const here = side.querySelector("[aria-current]");
  if (here && wide.matches) side.scrollTop = here.offsetTop - side.clientHeight / 2;
}

/* A picture opens large; arrows go through those of the same page. */
const views = [...document.querySelectorAll("[data-view]")];
if (views.length) {
  const box = document.createElement("dialog"), image = document.createElement("img"), words = document.createElement("p");
  const button = (text, name, act) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.className = name;
    b.ariaLabel = name === "shut" ? document.body.dataset.close : text;
    b.addEventListener("click", act);
    return b;
  };
  let at = 0;
  const show = i => {
    at = (i + views.length) % views.length;
    image.src = views[at].href;
    image.alt = words.textContent = views[at].dataset.view;
  };
  box.append(button("‹", "back", () => show(at - 1)), image, button("›", "on", () => show(at + 1)), words, button("×", "shut", () => box.close()));
  box.className = "view";
  document.body.append(box);
  box.addEventListener("click", e => { if (e.target === box) box.close(); });
  box.addEventListener("keydown", e => { if (e.key === "ArrowRight") show(at + 1); if (e.key === "ArrowLeft") show(at - 1); });
  views.forEach((v, i) => v.addEventListener("click", e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    show(i);
    box.showModal();
  }));
}
