/* Photo and video slider for the front of a Works card.
   Same look as the hiking slider (.wg): swipe, arrows, one dot per slide, blurred sides.
   Clicking the picture opens the card's panel; the arrows and dots only move the slider.

   Nothing moves on its own: visitors change slides themselves, and a video only plays
   after they tap its play button (it stops when they leave the slide or open the panel).

   Usage: cardSlider(hostElement, slides, label)
     slides: [{ src, alt, poster, autoplay }]  — a src ending in .mp4 is a video; poster is its first frame.
     autoplay: the video plays on its own (muted, as browsers require) while the card is on screen,
     with a speaker button to turn the sound on. */
window.cardSlider = function (host, slides, label) {
  if (!host || !slides.length) return;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const isVideo = s => /\.mp4($|\?)/i.test(s.src);
  const many = slides.length > 1;
  host.innerHTML =
    '<div class="wg card-wg' + (many ? " is-many" : "") + '" role="group" aria-roledescription="carousel" aria-label="' + esc(label) + '">' +
    '<div class="wg-track" tabindex="0">' + slides.map((s, i) => {
      const bg = s.poster || s.src;
      const media = isVideo(s)
        ? '<video src="' + esc(s.src) + '" poster="' + esc(s.poster || "") + '"' + (s.autoplay ? ' data-auto' : '') + ' muted loop playsinline preload="' + (s.autoplay ? "metadata" : "none") + '" disablepictureinpicture disableremoteplayback controlslist="nodownload noplaybackrate" aria-label="' + esc(s.alt) + '"></video>' +
          (s.autoplay
            ? '<button type="button" class="card-sound" aria-label="Turn sound on" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path class="cs-off" d="m16 9.5 5 5m0-5-5 5"/><path class="cs-on" d="M16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg></button>'
            : '<button type="button" class="card-play" aria-label="Play video" aria-pressed="false"><span aria-hidden="true"></span></button>')
        : '<img src="' + esc(s.src) + '" alt="' + esc(s.alt) + '" loading="' + (i ? "lazy" : "eager") + '" decoding="async" draggable="false">';
      return '<div class="wg-slide" style="--wg-bg:url(\'' + esc(bg) + '\')">' + media + "</div>";
    }).join("") + "</div>" +
    (many ? '<button class="wg-arrow wg-prev" type="button" aria-label="Previous slide">‹</button>' +
      '<button class="wg-arrow wg-next" type="button" aria-label="Next slide">›</button>' +
      '<div class="wg-dots">' + slides.map((_, i) => '<button type="button" aria-label="Slide ' + (i + 1) + '"' + (i ? "" : ' aria-current="true"') + "></button>").join("") + "</div>" : "") +
    "</div>";

  const g = host.querySelector(".wg"), track = g.querySelector(".wg-track");
  const dots = [...g.querySelectorAll(".wg-dots button")], items = [...track.children];
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let current = 0;

  const cur = () => Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  const go = i => track.scrollTo({ left: Math.max(0, Math.min(items.length - 1, i)) * track.clientWidth, behavior: reduce ? "auto" : "smooth" });
  const setBtn = (v, playing) => {
    const b = v.parentNode.querySelector(".card-play");
    if (!b) return; /* autoplay videos have a sound button instead */
    b.classList.toggle("is-playing", playing); b.setAttribute("aria-pressed", String(playing));
    b.setAttribute("aria-label", playing ? "Pause video" : "Play video");
  };
  const stopAll = () => items.forEach(s => { const v = s.querySelector("video"); if (v && !v.paused) v.pause(); });
  items.forEach(s => {
    const v = s.querySelector("video"); if (!v) return;
    v.addEventListener("play", () => setBtn(v, true));
    v.addEventListener("pause", () => setBtn(v, false));
  });
  const sync = stopAll; /* leaving a slide stops its video */
  track.addEventListener("scroll", () => {
    const c = cur(); if (c === current) return;
    current = c;
    dots.forEach((d, i) => d.toggleAttribute("aria-current", i === c));
    g.classList.toggle("at-start", c === 0); g.classList.toggle("at-end", c === items.length - 1);
    sync(); autoPlay();
  }, { passive: true });
  g.classList.add("at-start");
  if (!many) g.classList.add("at-end");

  /* Slider controls must not open the panel (the whole card is its opener). */
  const stop = (el, fn) => el && el.addEventListener("click", e => { e.stopPropagation(); e.preventDefault(); fn(); });
  dots.forEach((d, i) => stop(d, () => go(i)));
  stop(g.querySelector(".wg-prev"), () => go(cur() - 1));
  stop(g.querySelector(".wg-next"), () => go(cur() + 1));
  track.addEventListener("keydown", e => {
    if (e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); go(cur() + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); go(cur() - 1); }
  });
  /* A swipe can end in a click; don't treat that as "open". */
  let downX = null;
  track.addEventListener("pointerdown", e => { downX = e.clientX; });
  track.addEventListener("click", e => {
    const swiped = downX !== null && Math.abs(e.clientX - downX) > 8; downX = null;
    if (swiped) { e.stopPropagation(); e.preventDefault(); }
  }, true);

  /* Play button: plays or pauses this slide's video, without opening the panel. */
  g.querySelectorAll(".card-play").forEach(b => b.addEventListener("click", e => {
    e.stopPropagation(); e.preventDefault();
    const v = b.parentNode.querySelector("video");
    if (v.paused) { stopAll(); v.muted = true; v.play().catch(() => {}); } else v.pause();
  }));
  /* Autoplay videos: speaker button turns the sound on or off (and restarts it from the top the first time). */
  const autos = items.map(s => s.querySelector("video[data-auto]")).filter(Boolean);
  let heard = false;
  g.querySelectorAll(".card-sound").forEach(b => b.addEventListener("click", e => {
    e.stopPropagation(); e.preventDefault();
    const v = b.parentNode.querySelector("video"), on = v.muted;
    v.muted = !on; if (on && !heard) { heard = true; v.currentTime = 0; }
    b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", on ? "Turn sound off" : "Turn sound on");
    if (v.paused) v.play().catch(() => {});
  }));
  let inView = false, panelOpen = false;
  const autoPlay = () => autos.forEach(v => {
    const onSlide = items[current] && items[current].contains(v);
    if (inView && !panelOpen && onSlide && !reduce) v.play().catch(() => {}); else if (!v.paused) v.pause();
  });

  /* Stop playback when the card scrolls away or its panel opens. */
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(es => { inView = es[0].isIntersecting; if (!inView) stopAll(); autoPlay(); }, { threshold: 0.35 }).observe(host);
  }
  const opener = host.closest("[data-open-dialog]");
  const watch = () => {
    const panel = opener && document.getElementById(opener.dataset.openDialog);
    if (panel) new MutationObserver(() => { panelOpen = panel.open; if (panelOpen) stopAll(); autoPlay(); }).observe(panel, { attributes: true, attributeFilter: ["open"] });
  };
  /* The panel may be created after the card (activities.js builds both). */
  if (document.readyState === "complete") watch(); else window.addEventListener("load", watch);
};
