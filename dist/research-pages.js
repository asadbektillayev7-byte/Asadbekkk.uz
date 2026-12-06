/* Research write-ups as full-screen pop-up pages.
   The card opens its page (site.js handles [data-open-dialog]). This file adds:
   - the address shows #engine-audio / #microneedles while a page is open, so it can be shared;
   - the browser's Back button (or swipe back) closes the page instead of leaving Works;
   - opening works.html#microneedles goes straight to that page. */
(function () {
  const pages = [...document.querySelectorAll("dialog.research-page")];
  if (!pages.length) return;
  const hashOf = d => "#" + d.querySelector("section[id]").id;
  const byHash = h => pages.find(d => hashOf(d) === h);

  pages.forEach(d => {
    new MutationObserver(() => {
      if (!d.open) return;
      d.scrollTop = 0;
      if (location.hash !== hashOf(d)) history.pushState({ researchPage: true }, "", hashOf(d));
    }).observe(d, { attributes: true, attributeFilter: ["open"] });
    d.addEventListener("close", () => {
      if (location.hash !== hashOf(d)) return;
      if (history.state && history.state.researchPage) history.back();
      else history.replaceState(null, "", location.pathname + location.search);
    });
  });
  /* Back button: close whatever page is open */
  window.addEventListener("popstate", () => {
    pages.forEach(d => { if (d.open && location.hash !== hashOf(d)) d.close(); });
    const target = byHash(location.hash);
    if (target && !target.open) target.showModal();
  });
  /* Shared link straight to a page */
  const first = byHash(location.hash);
  if (first) window.addEventListener("load", () => { if (!first.open) first.showModal(); });
})();
