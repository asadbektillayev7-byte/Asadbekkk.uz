/* About me card: a song from my playlist, picked fresh on every load.
   It plays muted (30-second Deezer preview); visitors can unmute it.
   The bars behind the name follow the real sound once unmuted. Clicking the name opens the playlist. */
(() => {
  const card = document.querySelector(".about-card");
  if (!card) return;

  // [title, Deezer track id or null] from my Yandex Music playlist.
  const TRACKS = [["La Maritza", 3786127122], ["The Winner Takes It All", 884035], ["Can't Tell Me Nothing", 630827272], ["Gangsta's Paradise", 1584416372], ["Sarà perché ti amo", 636405], ["I Will Survive", 975366], ["Empire State Of Mind", 90533119], ["Last Christmas", 1036586], ["Without Me", 916424], ["Family Affair", 1161679], ["End of Beginning", 1899060227], ["National Treasures", 4022917821], ["I Need A Dollar", 445997982], ["Love Me", 3721337012], ["Beanie", 3610780762], ["Lonely", 78869181], ["Chamber Of Reflection", 4157689612], ["Snowman", 1934770297], ["Dark Red", 1860754817], ["Somewhere Only We Know", 2317363], ["Dancin", 3873310131], ["La Isla Bonita", 3116520491], ["505", 4315389], ["Until I Found You", 1474534502], ["Self Aware", 3848530521], ["Kurgim Kelar", 2259546527], ["We No Speak Americano", 1147324742], ["Felicita", 2830943132], ["Rasputin", 364962], ["Everyday Normal Guy 2", 71352284], ["Hit the Road Jack", 62882810], ["Cheri Cheri Lady", 74249000], ["Freaks", null], ["Notion", 1800858307], ["Love Me Not", 2810692172], ["Space Song", 373082391], ["Riptide", 3273327131], ["Sailor Song", 3012786851], ["Sweater Weather", 66506871], ["Stayin' Alive", 139138743], ["Come and Get Your Love", 392284592], ["The Fate of Ophelia", 3579685431], ["Remember the Name", 2483636151], ["SNAP", 2800395192], ["Billie Jean", 4603408], ["In This Shirt", 1698799357], ["Love Story Golden Brown", 3952397091], ["Shape Of My Heart", 530979521], ["Cheap Thrills", 118986142], ["(When You Gonna) Give It Up To Me", 2150973147], ["Die With A Smile", 2947516331], ["Daylight", 3231101771], ["Love Me Again", 67446406], ["All the Stars", 456965032], ["Wavin'  Flag", 6125481], ["Sebebi Yar", 4046076601], ["Raindance", 3616144112], ["Counting Stars", 65759979], ["Stereo Hearts (feat. Adam Levine)", 60031431], ["We Are The People", 623719972], ["See You Again", 1342268642], ["C’est la vie", 54790571], ["That's My Name 2010 (feat Lora)", 2726808791], ["Bailando", 765849012], ["Amazing", 81661460], ["Stereo Love", 1254389442], ["Shape of You", 2926827351], ["Blinding Lights", 908604612], ["Are You with Me", 81300218], ["The Nights", 90632837], ["フェイデッド", 140295505], ["Midnight City", 92198180], ["Jananim", null]];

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
  function start(url) {
    audio = new Audio();
    audio.crossOrigin = "anonymous";
    audio.src = url; audio.loop = true; audio.muted = true; audio.preload = "auto";
    audio.play().catch(() => {});
    btn.hidden = false;
  }
  btn.addEventListener("click", () => {
    if (!audio) return;
    if (!analyser) {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        const ctx = new Ctx();
        const src = ctx.createMediaElementSource(audio);
        analyser = ctx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.7;
        freq = new Uint8Array(analyser.frequencyBinCount);
        src.connect(analyser); analyser.connect(ctx.destination);
        ctx.resume();
      } catch (e) {}
    }
    const on = audio.muted;
    audio.muted = !on;
    if (on) audio.play().catch(() => {});
    setBtn(on);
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
