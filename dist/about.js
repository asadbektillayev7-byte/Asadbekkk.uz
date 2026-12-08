/* About me card: a song from my playlist, picked fresh on every load.
   It plays muted (30-second Deezer preview); visitors can unmute it.
   The bars behind the name follow the real sound once unmuted. Clicking the name opens the playlist. */
(() => {
  const card = document.querySelector(".about-card");
  if (!card) return;

  // [title, Deezer track id or null]. Calm, wordless music that doesn't pull
  // attention from the text; add more here and one is picked per visit.
  const TRACKS = [["Aruarian Dance", 2593430632]];

  let last = null;
  try { last = localStorage.getItem("about-last-track"); } catch (e) {}
  let pickIt = () => TRACKS[Math.floor(Math.random() * TRACKS.length)];
  let track = pickIt();
  for (let i = 0; i < 5 && track[0] === last; i++) track = pickIt();
  try { localStorage.setItem("about-last-track", track[0]); } catch (e) {}

  const link = card.querySelector("[data-about-music]");
  const row = card.querySelector("[data-about-row]");
  const btn = card.querySelector("[data-about-mute]");
  const canvas = card.querySelector("[data-about-bars]");
  link.setAttribute("aria-label", track[0] + ". Open my playlist on Yandex Music");
  for (let i = 0; i < 4; i++) { const s = document.createElement("span"); s.className = "about-song"; s.textContent = track[0]; row.appendChild(s); }

  // ---- bars ----
  const g = canvas.getContext("2d");
  const BARS = 44;
  const seed = Array.from({ length: BARS }, () => Math.random());
  let analyser = null, freq = null, audio = null, visible = true;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function size() {
    const r = canvas.getBoundingClientRect(), d = devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(r.width * d)); canvas.height = Math.max(1, Math.round(r.height * d));
  }
  function levels(t) {
    const out = new Array(BARS);
    if (analyser && audio && !audio.muted && !audio.paused) {
      analyser.getByteFrequencyData(freq);
      const n = Math.floor(freq.length * 0.7);
      for (let i = 0; i < BARS; i++) {
        // mirror around the middle so it reads like a waveform
        const k = Math.abs(i - (BARS - 1) / 2) / ((BARS - 1) / 2);
        out[i] = Math.min(1, (freq[Math.floor(k * (n - 1))] / 255) * 1.15);
      }
      return out;
    }
    // muted: a calm made-up rhythm so it still looks alive
    const beat = 0.55 + 0.45 * Math.pow(Math.abs(Math.sin(t * 2.1)), 3);
    for (let i = 0; i < BARS; i++) {
      const w = 0.5 + 0.5 * Math.sin(t * (2 + seed[i] * 3) + i * 0.7);
      out[i] = 0.18 + 0.7 * w * beat * (0.6 + 0.4 * seed[i]);
    }
    return out;
  }
  const shown = new Array(BARS).fill(0.2);
  function draw(now) {
    if (visible) {
      const t = reduce ? 0 : now / 1000, L = levels(t), W = canvas.width, H = canvas.height;
      g.clearRect(0, 0, W, H);
      const step = W / BARS, bw = Math.max(1, step * 0.42);
      g.fillStyle = "#b9cae0";
      for (let i = 0; i < BARS; i++) {
        shown[i] += (L[i] - shown[i]) * 0.35;
        const h = Math.max(2, shown[i] * H);
        g.fillRect(i * step + (step - bw) / 2, (H - h) / 2, bw, h);
      }
    }
    if (!reduce) requestAnimationFrame(draw);
  }
  size(); addEventListener("resize", size);
  if ("IntersectionObserver" in window) new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(canvas);
  requestAnimationFrame(draw);

  // ---- sound ----
  function setBtn(on) {
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.setAttribute("aria-label", on ? "Mute song" : "Unmute song");
    btn.classList.toggle("is-on", on);
  }
  let ctx = null;
  function connectBars() {
    if (analyser) { if (ctx && ctx.state !== "running") ctx.resume().catch(() => {}); return; }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      ctx = new Ctx();
      const src = ctx.createMediaElementSource(audio);
      analyser = ctx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.7;
      freq = new Uint8Array(analyser.frequencyBinCount);
      src.connect(analyser); analyser.connect(ctx.destination);
      ctx.resume().catch(() => {});
    } catch (e) {}
  }
  function setSound(on) {
    if (!audio) return;
    if (on) connectBars();
    audio.muted = !on;
    audio.play().catch(() => {});
    setBtn(on);
  }
  // Sound starts on its own where the browser allows it; most block that until
  // the visitor first taps or clicks, so it turns on at that moment instead.
  // Once the visitor uses the speaker button, their choice wins.
  let chosen = false;
  // Events that count as permission to play sound (a touch only counts once
  // the finger lifts, so pointerdown alone is not enough on phones).
  const GESTURES = ["pointerup", "touchend", "click", "keydown"];
  function stopWaiting() { GESTURES.forEach((t) => removeEventListener(t, onGesture, true)); }
  function onGesture(event) {
    if (chosen || !audio) return stopWaiting();
    if (btn.contains(event.target)) return;
    connectBars();
    audio.muted = false;
    audio.play().then(() => { setBtn(true); stopWaiting(); })
      .catch(() => { audio.muted = true; audio.play().catch(() => {}); });
  }
  function start(url) {
    audio = new Audio();
    audio.crossOrigin = "anonymous";
    audio.src = url; audio.loop = true; audio.preload = "auto";
    btn.hidden = false;
    audio.muted = false;
    audio.play().then(() => setBtn(true)).catch(() => {
      audio.muted = true;
      audio.play().catch(() => {});
      setBtn(false);
      GESTURES.forEach((t) => addEventListener(t, onGesture, true));
    });
  }
  btn.addEventListener("click", () => {
    if (!audio) return;
    chosen = true;
    setSound(audio.muted);
  });
  setBtn(false);

  // Fresh preview link from Deezer (they expire), via JSONP so it works from any site.
  if (track[1]) {
    const cb = "__aboutDeezer" + Date.now();
    const s = document.createElement("script");
    const done = () => { delete window[cb]; s.remove(); };
    window[cb] = d => { if (d && d.preview) start(d.preview); done(); };
    s.onerror = done;
    s.src = "https://api.deezer.com/track/" + track[1] + "?output=jsonp&callback=" + cb;
    document.head.appendChild(s);
  }
})();
