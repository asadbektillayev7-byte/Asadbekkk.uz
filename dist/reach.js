/* Reach form: name, email, message — or, with "Send anonymously" on, the message alone.
   Messages go through FormSubmit straight to Asadbek's Gmail. If that fails, the visitor's mail app opens instead
   (never for anonymous messages: a mail app would reveal the sender). */
(() => {
  const form = document.querySelector("[data-reach-form]");
  if (!form) return;
  const ENDPOINT = "https://formsubmit.co/ajax/asadbektillayev7@gmail.com";
  const TO = "asadbektillayev7@gmail.com";
  const status = form.querySelector("[data-reach-status]");
  const btn = form.querySelector("button[type=submit]");
  const say = (msg, bad) => { status.textContent = msg; status.classList.toggle("is-bad", !!bad); };
  const anon = form.querySelector("[data-reach-anon]"), who = form.querySelector("[data-reach-who]");
  const whoFields = [...who.querySelectorAll("input")];
  const setAnon = () => {
    const on = anon.checked;
    form.classList.toggle("is-anon", on); who.inert = on;
    whoFields.forEach(el => { el.required = !on; el.removeAttribute("aria-invalid"); });
    say("");
  };
  anon.addEventListener("change", setAnon); setAnon();

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    if (d._honey) return;
    const isAnon = anon.checked;
    const name = isAnon ? "Anonymous" : (d.name || "").trim(), email = isAnon ? "" : (d.email || "").trim(), message = (d.message || "").trim();
    for (const el of form.querySelectorAll("input[required],textarea[required]")) el.toggleAttribute("aria-invalid", !el.value.trim() || (el.type === "email" && !el.checkValidity()));
    const bad = form.querySelector("[aria-invalid]");
    if (bad) { say(isAnon ? "Please write a message." : !name || !email || !message ? "Please fill in all three." : "That email doesn’t look right.", true); bad.focus(); return; }

    const viaMail = () => {
      const subject = "Hello from your website — " + name;
      const body = message + "\n\n— " + name + " (" + email + ")";
      location.href = "mailto:" + TO + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
      say("Your mail app should open with the message ready. Just press send.");
    };
    if (!ENDPOINT) return viaMail();
    btn.disabled = true; say("Sending…");
    try {
      const r = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(Object.assign({ name, message, _subject: (isAnon ? "Anonymous message from your website" : "Hello from your website — " + name), _template: "box", _captcha: "false" }, isAnon ? {} : { email })) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || String(j.success) !== "true") throw new Error();
      form.reset(); anon.checked = isAnon; setAnon(); say(isAnon ? "Sent anonymously. Thank you for writing!" : "Thanks, " + name.split(" ")[0] + "! I’ll get back to you soon.");
    } catch (err) { if (isAnon) say("Couldn’t send just now. Please try again in a moment.", true); else viaMail(); }
    btn.disabled = false;
  });
  form.addEventListener("input", e => e.target.removeAttribute("aria-invalid"));
})();
