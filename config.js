// Public settings for the website. The key below is Supabase's "publishable" key: it is meant to be in the browser.
// The database only lets the website call the booking functions; it cannot read or change tables directly.
window.PFD_CONFIG = {
  url: "https://tisybvfjejtdjtykowcb.supabase.co",
  key: "sb_publishable_bmOE0_L81KnjRMqKwncIkA_u6vrXE8k",
  turnstile: "0x4AAAAAAFfiOlx1M3M7lK64", // Cloudflare Turnstile site key (the bot check). Public by design.
};
// TEMP 4 Dec 2026 (Bel): database not answering. If the home or booking page is still loading after 8 seconds, send the customer to the backup booking form. Remove this when the database is back.
(function(){var h=location.hash||"";if(h&&!/^#(home|book)?$/.test(h))return;setTimeout(function(){var a=document.getElementById("app");var t=a?a.textContent:"";if(t.indexOf("กำลังโหลด…")>=0||t.indexOf("โหลดข้อมูลไม่สำเร็จ")>=0)location.replace("https://pfd-booking.pfd-line-bot.workers.dev/");},8000);})();
