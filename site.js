"use strict";
const still = matchMedia("(prefers-reduced-motion: reduce)");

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
