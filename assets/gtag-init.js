// Google Ads counters: online booking and taps on the phone number. No customer details are sent.
window.dataLayer = window.dataLayer || [];
function gtag() { window.dataLayer.push(arguments); }
gtag("js", new Date());
gtag("config", "AW-18504395628");
window.pfdTrack = function (kind, value) {
  try {
    if (kind === "book") gtag("event", "conversion", { send_to: "AW-18504395628/D3OGCP_MqcIdEOzWyvdE", value: Number(value) || 0, currency: "THB" });
    else if (kind === "call") gtag("event", "conversion", { send_to: "AW-18504395628/LOX_CILNqcIdEOzWyvdE" });
  } catch (e) {}
};
document.addEventListener("click", function (e) {
  var a = e.target && e.target.closest ? e.target.closest('a[href^="tel:"]') : null;
  if (a && !/^#a/.test(location.hash)) window.pfdTrack("call");
}, true);
