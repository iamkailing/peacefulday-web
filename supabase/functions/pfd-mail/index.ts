// Peaceful Day — emails (Supabase Edge Function "pfd-mail"), sent through Resend from hello@peacefulday.co.
// Anyone can call it, and that is harmless: a receipt only goes to the booking's own email, once; the backup needs a database-only token.
//  { ref }    : payment confirmation for a paid web booking. Called by the database when a booking becomes paid;
//               it only sends once per booking, so calling it again does nothing.
//  { alert }  : tell the shop about a new web booking (once per booking). Called by the database when a slip is sent or it is paid.
//  { summary }: the daily summary of bookings and money to the shop (pg_cron, same database-only token as the backup).
//  { backup } : the weekly backup of members and bookings (CSV files) to the shop owner. Called by pg_cron with a
//               token that lives only in the database.
// Secrets (Edge Functions → Secrets): RESEND_KEY = Resend API key. "Verify JWT" is off: the database calls this without a login.

const SB_URL = Deno.env.get("SUPABASE_URL") || "";
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const RESEND_KEY = Deno.env.get("RESEND_KEY") || "";
const FROM = "Peaceful Day <hello@peacefulday.co>";
const SITE = "https://peacefulday.co/";
const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function rpc(fn: string, args: Record<string, unknown>) {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  const t = await r.text();
  if (!r.ok) throw new Error(t.slice(0, 200));
  return t ? JSON.parse(t) : null;
}
async function send(mail: Record<string, unknown>) {
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${RESEND_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: FROM, ...mail }) });
  if (!r.ok) throw new Error("resend " + r.status + " " + (await r.text()).slice(0, 200));
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
const baht = (n: unknown) => "฿" + Number(n || 0).toLocaleString("en-US");
const TH_DAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
const TH_MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const thDate = (d: string) => { const [y, m, dd] = d.split("-").map(Number); const w = new Date(Date.UTC(y, m - 1, dd)).getUTCDay(); return `วัน${TH_DAYS[w]}ที่ ${dd} ${TH_MONTHS[m - 1]} ${y + 543}`; };
const thStamp = (iso: string) => new Date(iso).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" });
const METHOD: Record<string, string> = { transfer: "โอนเงิน / พร้อมเพย์", cash: "เงินสด", card: "บัตร", qr: "QR" };

function receiptHtml(b: any) {
  const c = b.cfg || {}, link = `${SITE}#booking/${b.ref}/${b.token}`;
  const row = (k: string, v: string) => `<tr><td style="padding:6px 0;color:#5d675f;width:120px">${k}</td><td style="padding:6px 0;color:#22302a"><b>${v}</b></td></tr>`;
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#22302a;line-height:1.55">
<p style="font-size:13px;color:#5d675f;margin:0 0 4px">Peaceful Day · Ice Bath + Sauna</p>
<h2 style="font-weight:600;margin:0 0 12px">ชำระเงินเรียบร้อย การจองของคุณยืนยันแล้ว</h2>
<p>สวัสดีคุณ ${esc(b.name)} ขอบคุณที่จองกับเรา นี่คือรายละเอียดการจองและการชำระเงินของคุณ</p>
<table style="border-collapse:collapse;width:100%;margin:8px 0 16px;font-size:15px">
${row("รหัสการจอง", esc(b.ref))}
${row("วัน", esc(thDate(b.day)))}
${row("เวลา", `${esc(b.hm)}–${esc(b.end)} น.`)}
${row("จำนวน", `${esc(b.people)} คน`)}
${row("ยอดที่ชำระ", baht(b.total))}
${row("ชำระด้วย", esc(METHOD[b.method] || b.method || "-"))}
${b.paid_at ? row("ชำระเมื่อ", esc(thStamp(b.paid_at))) : ""}
</table>
<p><a href="${link}" style="display:inline-block;background:#2a3d0c;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none">ดูหรือเลื่อนการจอง</a></p>
<p style="font-size:14px">ทุกคนในกลุ่มต้องลงทะเบียนและลงชื่อรับทราบความเสี่ยงก่อนใช้บริการ <a href="${SITE}#waiver/${b.ref}/${b.wtoken}">ลงทะเบียนและลงชื่อล่วงหน้า</a> (ส่งลิงก์นี้ให้เพื่อนในกลุ่มได้) ถึงร้านจะได้เข้าใช้ทันที</p>
<p style="font-size:14px">มาก่อนเวลา 10–15 นาที และเตรียมชุดที่เปียกได้ ถ้ามีโรคประจำตัว แจ้งทีมงานเมื่อมาถึง</p>
<p style="font-size:14px">${esc(c.address_th || "")}${c.map_url ? ` · <a href="${esc(c.map_url)}">เปิดในแผนที่</a>` : ""}<br>สอบถาม โทร ${esc(c.phone || "")}</p>
<p style="font-size:12px;color:#5d675f">อีเมลนี้เป็นหลักฐานการชำระเงิน ไม่ใช่ใบกำกับภาษี</p>
</div>`;
}

const PAY_TH: Record<string, string> = { paid: "ชำระแล้ว", review: "ส่งสลิปแล้ว รอตรวจ", await: "รอโอน", due: "จ่ายที่ร้าน", none: "ไม่มียอด", expired: "หมดเวลาโอน" };
const CH_TH: Record<string, string> = { web: "เว็บไซต์", walk_in: "walk-in", phone: "โทร", line: "LINE" };
const TH_MON_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const thShort = (d: string) => { const [y, m, dd] = d.split("-").map(Number); const w = new Date(Date.UTC(y, m - 1, dd)).getUTCDay(); return `${TH_DAYS[w]} ${dd} ${TH_MON_SHORT[m - 1]}`; };
const WRAP = (inner: string) => `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#2A2A27;line-height:1.55">${inner}<p style="font-size:12px;color:#8C8A84;margin-top:20px">ส่งอัตโนมัติจากเว็บจอง peacefulday.co · ดูรายละเอียดทั้งหมดในหน้าทีมงาน ${SITE}#queue</p></div>`;

// new web booking → the shop (owners + extra addresses)
function alertHtml(b: any) {
  const row = (k: string, v: string) => `<tr><td style="padding:6px 0;color:#5E5C56;width:130px">${k}</td><td style="padding:6px 0"><b>${v}</b></td></tr>`;
  return WRAP(`<p style="font-size:13px;color:#5E5C56;margin:0 0 4px">Peaceful Day · การจองใหม่จากเว็บไซต์</p>
<h2 style="margin:0 0 12px">${esc(thDate(b.day))} ${esc(b.hm)} น. · ${esc(b.people)} คน</h2>
<table style="border-collapse:collapse;width:100%;font-size:15px">
${row("รหัสการจอง", esc(b.ref))}
${row("ชื่อ", esc(b.name))}
${row("โทร", esc(b.phone || "-"))}
${row("อีเมล", esc(b.email || "-"))}
${row("เวลา", `${esc(b.hm)}–${esc(b.end)} น.`)}
${row("ยอด", baht(b.total))}
${row("สถานะการจ่าย", esc(PAY_TH[b.pay] || b.pay))}
${b.package ? row("แพ็กเกจ", esc(b.package)) : ""}
${b.note ? row("หมายเหตุลูกค้า", esc(b.note)) : ""}
</table>`);
}

// daily summary → the shop
function summaryHtml(s: any) {
  const p = s.pending || {}, toCome = Number(p.await || 0) + Number(p.review || 0) + Number(p.due || 0);
  const box = (k: string, v: string, sub = "") => `<td style="padding:12px;border:1px solid #E4E1D8;border-radius:10px;vertical-align:top"><div style="font-size:13px;color:#5E5C56">${k}</div><div style="font-size:22px;font-weight:700">${v}</div>${sub ? `<div style="font-size:12px;color:#8C8A84">${sub}</div>` : ""}</td>`;
  const th = (t: string) => `<th style="text-align:left;padding:6px 8px;border-bottom:2px solid #2A2A27;font-size:13px">${t}</th>`;
  const td = (t: string, right = false) => `<td style="padding:6px 8px;border-bottom:1px solid #E4E1D8;font-size:14px${right ? ";text-align:right" : ""}">${t}</td>`;
  const days = (s.days || []).map((d: any, i: number) => `<tr${i === 0 ? ' style="background:#FBF1C2"' : ""}>${td(esc(thShort(d.day)) + (i === 0 ? " (วันนี้)" : i === 1 ? " (พรุ่งนี้)" : ""))}${td(String(d.bookings), true)}${td(String(d.people), true)}${td(baht(d.paid), true)}${td(baht(d.to_come), true)}</tr>`).join("");
  const today = (s.days || [])[0] || {};
  const tm = (s.tomorrow || []).map((b: any) => `<tr>${td(esc(b.hm))}${td(esc(b.name))}${td(String(b.people), true)}${td(esc(PAY_TH[b.pay] || b.pay))}${td(esc(CH_TH[b.channel] || b.channel))}</tr>`).join("");
  const ch = Object.entries(s.by_channel_today || {}).map(([k, v]) => `${esc(CH_TH[k] || k)} ${v}`).join(" · ");
  return WRAP(`<p style="font-size:13px;color:#5E5C56;margin:0 0 4px">Peaceful Day · สรุปประจำวัน</p>
<h2 style="margin:0 0 14px">${esc(thDate(s.today))}</h2>
<table style="border-collapse:separate;border-spacing:8px;width:100%;margin:0 -8px"><tr>
${box("รับเงินแล้ววันนี้", baht(s.paid_today), `${s.paid_today_n} รายการ`)}
${box("รับเงินแล้วเดือนนี้", baht(s.paid_month))}
${box("รอรับเงิน", baht(toCome), "การจองที่ยังไม่ถึงวัน")}
</tr></table>
<p style="font-size:14px;margin:6px 0 0">รอรับเงินแยกเป็น: รอโอน ${baht(p.await)} (${p.await_n || 0}) · ส่งสลิปแล้วรอตรวจ ${baht(p.review)} (${p.review_n || 0}) · จ่ายที่ร้าน ${baht(p.due)} (${p.due_n || 0})</p>
<p style="font-size:14px;margin:6px 0 0">วันนี้มีการจองใหม่ ${s.new_today} รายการ${ch ? ` (${ch})` : ""} · วันนี้มาใช้บริการ ${today.checked_in || 0} จาก ${today.people || 0} คน${today.no_show ? ` · ไม่มา ${today.no_show}` : ""}${today.cancelled ? ` · ยกเลิก ${today.cancelled}` : ""}</p>
<h3 style="margin:22px 0 6px">การจอง 8 วันข้างหน้า</h3>
<table style="border-collapse:collapse;width:100%"><tr>${th("วัน")}${th("การจอง")}${th("คน")}${th("จ่ายแล้ว")}${th("รอจ่าย")}</tr>${days}</table>
<h3 style="margin:22px 0 6px">รายชื่อพรุ่งนี้</h3>
${tm ? `<table style="border-collapse:collapse;width:100%"><tr>${th("เวลา")}${th("ชื่อ")}${th("คน")}${th("การจ่าย")}${th("จองผ่าน")}</tr>${tm}</table>` : `<p style="font-size:14px;color:#5E5C56">ยังไม่มีการจอง</p>`}`);
}

// one CSV cell: text a spreadsheet would run as a formula gets a leading apostrophe, then quote if needed
const csvCell = (v: unknown) => {
  let t = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = "'" + t;
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "﻿";
  const cols = Object.keys(rows[0]);
  return "﻿" + [cols.join(",")].concat(rows.map((r) => cols.map((k) => csvCell(r[k])).join(","))).join("\r\n");
}
const b64 = (s: string) => { const bytes = new TextEncoder().encode(s); let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };

Deno.serve(async (req) => {
  if (req.method !== "POST") return out({ ok: false }, 405);
  if (!RESEND_KEY) return out({ ok: false, why: "no RESEND_KEY" });
  try {
    const p = await req.json().catch(() => ({}));
    if (p.ref) {
      // taking the booking marks the email as sent (so two calls never both send); on failure it is handed back for the retry job
      const b = await rpc("mail_receipt_get", { p_ref: String(p.ref).slice(0, 20) });
      if (!b) return out({ ok: true, sent: false });
      try { await send({ to: [b.email], subject: `ยืนยันการจอง ${b.ref} · Peaceful Day`, html: receiptHtml(b) }); }
      catch (e) { await rpc("mail_receipt_done", { p_ref: b.ref, p_ok: false }); throw e; }
      await rpc("mail_receipt_done", { p_ref: b.ref, p_ok: true });
      return out({ ok: true, sent: true });
    }
    if (p.alert) {
      const b = await rpc("mail_notify_get", { p_ref: String(p.alert).slice(0, 20) });
      if (!b || !b.to?.length) return out({ ok: true, sent: false });
      try { await send({ to: b.to, subject: `จองใหม่ ${b.ref} · ${thShort(b.day)} ${b.hm} · ${b.people} คน · ${baht(b.total)}`, html: alertHtml(b) }); }
      catch (e) { await rpc("mail_notify_done", { p_ref: b.ref, p_ok: false }); throw e; }
      return out({ ok: true, sent: true });
    }
    if (p.summary) {
      const s = await rpc("mail_summary", { p_token: String(p.summary) });
      if (!s) return out({ ok: false }, 403);
      if (!s.to?.length) return out({ ok: true, sent: false });
      const p2 = s.pending || {}, toCome = Number(p2.await || 0) + Number(p2.review || 0) + Number(p2.due || 0);
      await send({ to: s.to, subject: `สรุปประจำวัน ${thShort(s.today)} · รับแล้ว ${baht(s.paid_today)} · รอรับ ${baht(toCome)}`, html: summaryHtml(s) });
      return out({ ok: true });
    }
    if (p.backup) {
      const d = await rpc("backup_data", { p_token: String(p.backup) });
      if (!d || !d.owners.length) return out({ ok: false }, 403);
      const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
      await send({
        to: d.owners,
        subject: `สำรองข้อมูล Peaceful Day ${day} (สมาชิก ${d.customers.length} · การจอง ${d.bookings.length})`,
        html: `<p>ไฟล์สำรองข้อมูลประจำสัปดาห์ของ Peaceful Day ประจำวันที่ ${day}</p><ul><li>สมาชิก ${d.customers.length} คน</li><li>การจองทั้งหมด ${d.bookings.length} รายการ</li><li>สลิป ${d.slips.length} ใบ (ยอดและเลขอ้างอิง ไม่รวมรูป)</li><li>ลงชื่อรับทราบความเสี่ยง ${(d.waivers || []).length} รายการ (ไม่รวมรูปลายเซ็น)</li></ul><p>เปิดไฟล์ .csv ด้วย Google Sheets หรือ Excel ได้ เก็บอีเมลนี้ไว้ ถ้าวันไหนข้อมูลในระบบเสีย ใช้ไฟล์เหล่านี้กู้คืนได้</p>`,
        attachments: [
          { filename: `peacefulday-members-${day}.csv`, content: b64(toCsv(d.customers)) },
          { filename: `peacefulday-bookings-${day}.csv`, content: b64(toCsv(d.bookings)) },
          { filename: `peacefulday-slips-${day}.csv`, content: b64(toCsv(d.slips)) },
          { filename: `peacefulday-waivers-${day}.csv`, content: b64(toCsv(d.waivers || [])) },
        ],
      });
      return out({ ok: true });
    }
    return out({ ok: false }, 400);
  } catch (e) {
    console.error(String(e));
    return out({ ok: false }, 500);
  }
});
