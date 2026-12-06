/* 30 Days of Builds — photo and video slider on the front of the Works card (see card-slider.js).
   Visitors learn which day is which inside the panel, so the slides carry no labels.

   ADDING A SLIDE: put the file in assets/builds/ and add one line to SLIDES:
     [day, "Name", "file", "photo" | "video"]
   A video also needs a poster image: assets/builds/<file>.jpg next to <file>.mp4. */
(function () {
  const SLIDES = [
    [30, "PodDeck", "d30-poddeck", "photo"],
    [1, "RockLook", "d01-rocklook", "photo"],
    [2, "AirCanvas", "d02-aircanvas", "video"],
    [4, "BlinkLock", "d04-blinklock", "video"],
    [7, "KeyboardOscilloscope", "d07-oscilloscope", "video"],
    [15, "AudioScope", "d15-audioscope", "video"],
    [17, "DutyGlow", "d17-dutyglow", "photo"],
    [18, "DepthPaint", "d18-depthpaint", "photo"],
    [20, "SenseDeck", "d20-sensedeck", "photo"],
    [21, "WaveCast", "d21-wavecast", "video"],
    [22, "SketchNet", "d22-sketchnet", "photo"],
    [23, "HueHunter", "d23-huehunter", "video"],
    [28, "DitDah", "d28-ditdah", "video"],
    [29, "QuietEye", "d29-quieteye", "photo"],
  ];
  const DIR = "assets/builds/";
  window.cardSlider(document.getElementById("dob-slider"), SLIDES.map(([day, name, file, kind]) => ({
    src: DIR + file + (kind === "video" ? ".mp4" : ".jpg"),
    poster: DIR + file + ".jpg",
    alt: "Day " + day + ": " + name,
  })), "30 Days of Builds photos and videos");

  /* The card is an <article role="button"> (a <button> can't hold the slider's buttons). */
  const card = document.getElementById("dob-card");
  if (card) card.addEventListener("keydown", e => {
    if ((e.key === "Enter" || e.key === " ") && e.target === card) { e.preventDefault(); card.click(); }
  });
})();
