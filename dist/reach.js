/* Reach form: name, email, message.
   Messages go through FormSubmit straight to Asadbek's Gmail. If that fails, the visitor's mail app opens instead. */
(() => {
  const form = document.querySelector("[data-reach-form]");
  if (!form) return;
  const ENDPOINT = "https://formsubmit.co/ajax/asadbektillayev7@gmail.com";
  const TO = "asadbektillayev7@gmail.com";
  const status = form.querySelector("[data-reach-status]");
  const btn = form.querySelector("button[type=submit]");
  const say = (msg, bad) => { status.textContent = msg; status.classList.toggle("is-bad", !!bad); };

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    if (d._honey) return;
    const name = (d.name || "").trim(), email = (d.email || "").trim(), message = (d.message || "").trim();
    for (const el of form.querySelectorAll("input[required],textarea[required]")) el.toggleAttribute("aria-invalid", !el.value.trim() || (el.type === "email" && !el.checkValidity()));
    const bad = form.querySelector("[aria-invalid]");
    if (bad) { say(!name || !email || !message ? "Please fill in all three." : "That email doesn’t look right.", true); bad.focus(); return; }

    const viaMail = () => {
      const subject = "Hello from your website — " + name;
      const body = message + "\n\n— " + name + " (" + email + ")";
      location.href = "mailto:" + TO + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
      say("Your mail app should open with the message ready. Just press send.");
    };
    if (!ENDPOINT) return viaMail();
    btn.disabled = true; say("Sending…");
    try {
      const r = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ name, email, message, _subject: "Hello from your website — " + name, _template: "box", _captcha: "false" }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || String(j.success) !== "true") throw new Error();
      form.reset(); say("Thanks, " + name.split(" ")[0] + "! I’ll get back to you soon.");
    } catch (err) { viaMail(); }
    btn.disabled = false;
  });
  form.addEventListener("input", e => e.target.removeAttribute("aria-invalid"));
})();
