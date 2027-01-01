// The first page: scrolling is diving. The film of the descent first, then scenes that open through a porthole.
import { ScrollFilm } from "./scroll-film.js";

const dive = document.querySelector(".dive"), views = document.querySelector(".views"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = x => x * x * (3 - 2 * x);

const count = +dive.dataset.count, small = matchMedia("(max-width: 760px)").matches;
const beats = [...dive.querySelectorAll(".beat")], title = dive.querySelector(".title"), knob = dive.querySelector(".line i");
// The picture rests at every sentence.
const keys = [[0, 0], [.10, Math.round(count * .05)]], rests = beats.map((_, k) => .16 + k * (.80 / beats.length));
beats.forEach((_, k) => { const f = Math.round((count - 1) * ((k + 1) / (beats.length + .35))); keys.push([rests[k] + .03, f], [rests[k] + .11, Math.min(f + 3, count - 1)]); });
keys.push([1, count - 1]);
const say = p => {
  title.style.opacity = 1 - ease(clamp((p - .045) / .06));
  title.style.transform = `translateY(${-60 * clamp(p / .12)}px)`;
  title.style.visibility = p > .11 ? "hidden" : "";
  beats.forEach((b, k) => {
    const last = k === beats.length - 1, o = ease(clamp((p - rests[k] + .005) / .035)) * (last ? 1 - ease(clamp((p - .955) / .04)) : 1 - ease(clamp((p - rests[k] - .125) / .035)));
    b.style.opacity = o;
    b.style.transform = `translateY(${(1 - o) * (p < rests[k] + .06 ? 26 : -26)}px)`;
  });
  knob.style.transform = `translateY(${p * 100}%)`;
};
new ScrollFilm({
  section: dive, canvas: dive.querySelector("canvas"), keys, onUpdate: ({ progress }) => say(progress),
  frames: { count, src: i => `${dive.dataset.src}${small ? "sm" : "lg"}/${String(i).padStart(3, "0")}.webp` },
  onReady: () => dive.classList.add("ready"),
});
say(0);

// Each scene lies on the one before it and opens from a point: a round window that grows until it is the whole sea.
const all = [...views.querySelectorAll(".scene")], ring = views.querySelector(".ring");
let waits = false;
const open = () => {
  waits = false;
  const box = views.getBoundingClientRect(), high = innerHeight, wide = innerWidth, way = clamp(-box.top / (box.height - high)) * all.length;
  const far = Math.hypot(wide, high);
  let rim = null;
  all.forEach((v, k) => {
    const t = way - k + (k ? 0 : 1), r = calm ? (t > .25 ? 1 : 0) : ease(clamp(t / .55)), shown = r > 0 && way < k + 1.6;
    v.style.visibility = shown ? "visible" : "hidden";
    if (!shown) return;
    const s = getComputedStyle(v), x = parseFloat(s.getPropertyValue("--x")) / 100 * wide, y = parseFloat(s.getPropertyValue("--y")) / 100 * high;
    v.style.clipPath = r < 1 ? `circle(${r * far}px at ${x}px ${y}px)` : "none";
    v.firstElementChild.style.transform = calm ? "" : `scale(${1.16 - .14 * clamp(t / 1.5)})`;
    v.lastElementChild.style.opacity = ease(clamp((t - .42) / .22)) * (k === all.length - 1 ? 1 : 1 - ease(clamp((t - 1.02) / .2)));
    if (r > 0 && r < 1) rim = [x, y, r * far];
  });
  ring.style.opacity = rim ? 1 : 0;
  if (rim) { ring.style.width = ring.style.height = `${rim[2] * 2}px`; ring.style.transform = `translate(${rim[0] - rim[2]}px,${rim[1] - rim[2]}px)`; }
};
const ask = () => { if (!waits) { waits = true; requestAnimationFrame(open); } };
addEventListener("scroll", ask, { passive: true });
addEventListener("resize", ask);
open();
