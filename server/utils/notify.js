import nodemailer from "nodemailer";
import Token from "../models/Token.js";
import Service from "../models/Service.js";
import Office from "../models/Office.js";
import Counter from "../models/Counter.js";
import Notification from "../models/Notification.js";
import { todayIST } from "./time.js";
import { getQueueInfo } from "./queue.js";

const NEAR_AHEAD = 3; // notify when 3 or fewer people are ahead (same rule as the tracking page)
const DELAY_COOLDOWN_MIN = 30; // at most one delay notice per token every 30 minutes
const DELAY_MAX_TOKENS = 5; // only the first few in line get delay notices

const clientUrl = () => (process.env.CLIENT_URL || "http://localhost:5173").split(",")[0].trim();
const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtDate = (d) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

// Never lets a notification problem break an API request
export const safe = (promise) =>
  promise.catch((err) => console.error("[notify] error:", err.message));

// ---------- Email ----------
let mailerPromise = null;
const getMailer = () => {
  if (!mailerPromise) {
    mailerPromise = (async () => {
      const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;
      if (SMTP_HOST) {
        const port = Number(SMTP_PORT) || 587;
        return {
          transport: nodemailer.createTransport({
            host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS },
          }),
          from: MAIL_FROM || SMTP_USER,
          test: false,
        };
      }
      const acc = await nodemailer.createTestAccount();
      console.log(`[email] No SMTP set, using a free Ethereal test inbox (${acc.user})`);
      return {
        transport: nodemailer.createTransport({
          host: acc.smtp.host, port: acc.smtp.port, secure: acc.smtp.secure,
          auth: { user: acc.user, pass: acc.pass },
        }),
        from: '"SahiSewaQ" <noreply@sahisewaq.test>',
        test: true,
      };
    })().catch((err) => {
      mailerPromise = null; // try again next time
      throw err;
    });
  }
  return mailerPromise;
};

const sendEmail = async (to, subject, text, html) => {
      if (process.env.EMAIL_MODE === "off") {
    console.log(`[email:simulated] to ${to}: ${subject}`);
    return { status: "simulated" };
  }
  try {
    const m = await getMailer();
    const info = await m.transport.sendMail({ from: m.from, to, subject, text, html });
    const previewUrl = m.test ? nodemailer.getTestMessageUrl(info) || undefined : undefined;
    console.log(`[email] to ${to}: ${subject}${previewUrl ? `\n        preview: ${previewUrl}` : ""}`);
    return { status: "sent", previewUrl };
  } catch (err) {
    console.error("[email] failed:", err.message);
    return { status: "failed", error: err.message };
  }
};

// ---------- SMS (simulated unless Twilio is configured) ----------
const sendSMS = async (mobile, text) => {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: auth, TWILIO_FROM: from } = process.env;
  if (!sid || !auth || !from) {
    console.log(`[sms:simulated] +91${mobile}: ${text}`);
    return { status: "simulated" };
  }
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: "Basic " + Buffer.from(`${sid}:${auth}`).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ To: `+91${mobile}`, From: from, Body: text }),
    });
    if (!res.ok) throw new Error(`Twilio responded with ${res.status}`);
    console.log(`[sms] sent to +91${mobile}`);
    return { status: "sent" };
  } catch (err) {
    console.error("[sms] failed:", err.message);
    return { status: "failed", error: err.message };
  }
};

// ---------- Message templates ----------
const wrap = (title, body, link) => `
<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden">
  <div style="background:#1e3a8a;color:#fff;padding:16px 20px;font-size:20px;font-weight:bold">Sahi<span style="color:#5eead4">Sewa</span><span style="color:#f59e0b">Q</span></div>
  <div style="padding:20px;color:#0f172a">
    <h2 style="margin:0 0 12px;font-size:18px">${title}</h2>
    ${body}
    ${link ? `<p style="margin-top:20px"><a href="${link}" style="background:#0d9488;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Track my token</a></p>` : ""}
  </div>
</div>`;

const compose = (type, { token, service, office, counter }, extra = {}) => {
  const tn = token.tokenNo;
  const name = esc(token.citizenName);
  const link = `${clientUrl()}/track?tokenNo=${encodeURIComponent(tn)}&date=${token.date}`;
  const big = `<p style="font-size:28px;font-weight:bold;margin:8px 0;color:#1e3a8a">${esc(tn)}</p>`;

  const templates = {
    confirmation: {
      subject: `Token ${tn} booked: ${service}`,
      text: `SahiSewaQ: Token ${tn} booked for ${service} at ${office} on ${fmtDate(token.date)}.${extra.queueLine || ""}`,
      html: wrap(
        "Your token is booked",
        `<p>Hello ${name},</p>${big}<p>${esc(service)} at ${esc(office)}<br/>Date: ${fmtDate(token.date)}</p>${
          extra.queueLine ? `<p>${esc(extra.queueLine.trim())}</p>` : ""
        }`,
        link
      ),
    },
    "turn-near": {
      subject: `Your turn is near: token ${tn}`,
      text: `SahiSewaQ: Your turn is near. Token ${tn} is #${extra.position} in line for ${service}. Please reach ${office} now.`,
      html: wrap(
        "Your turn is near",
        `<p>Hello ${name},</p>${big}<p>You are <b>#${extra.position}</b> in line for ${esc(service)}. Please reach ${esc(office)} now.</p>`,
        link
      ),
    },
    called: {
      subject: `It's your turn: token ${tn}`,
      text: `SahiSewaQ: It is your turn! Token ${tn}: please go to ${counter} for ${service} now.`,
      html: wrap(
        "It's your turn",
        `<p>Hello ${name},</p>${big}<p>Please go to <b>${esc(counter)}</b> for ${esc(service)} now.</p>`,
        null
      ),
    },
    delay: {
      subject: `Delay notice for token ${tn}`,
      text:
        extra.status === "paused"
          ? `SahiSewaQ: The counter for ${service} is on a short break. Token ${tn} will be served shortly. Thank you for your patience.`
          : `SahiSewaQ: Counters for ${service} are closed for now, so your wait may be longer. You can reschedule token ${tn} from the Track page.`,
      html: wrap(
        "Service delay",
        `<p>Hello ${name},</p>${big}<p>${
          extra.status === "paused"
            ? `The counter for ${esc(service)} is on a short break. You will be served shortly. Thank you for your patience.`
            : `Counters for ${esc(service)} are closed for now, so your wait may be longer. You can reschedule from the Track page.`
        }</p>`,
        link
      ),
    },
  };
  return { ...templates[type], link };
};

// Sends SMS (always) and email (if the citizen gave one), and logs both
const dispatch = async (ctx, type, extra) => {
  const { token } = ctx;
  const { subject, text, html, link } = compose(type, ctx, extra);
  const base = { tokenId: token._id, tokenNo: token.tokenNo, type, message: text };

  const logs = [];
  const sms = await sendSMS(token.mobile, text);
  logs.push({ ...base, channel: "sms", to: token.mobile, ...sms });

  if (token.email) {
    const mail = await sendEmail(token.email, subject, `${text}\n\nTrack your token: ${link}`, html);
    logs.push({ ...base, channel: "email", to: token.email, subject, ...mail });
  }
  await Notification.insertMany(logs);
};

const loadCtx = async (tokenId) => {
  const token = await Token.findById(tokenId);
  if (!token) return null;
  const [service, office, counter] = await Promise.all([
    Service.findById(token.serviceId).select("name"),
    Office.findById(token.officeId).select("name"),
    token.counterId ? Counter.findById(token.counterId).select("name") : null,
  ]);
  return {
    token,
    service: service?.name || "your service",
    office: office?.name || "the office",
    counter: counter?.name || "your counter",
  };
};

// ---------- Public functions ----------

// Booking (or rescheduling) confirmation
export const notifyConfirmation = async (tokenId) => {
  const ctx = await loadCtx(tokenId);
  if (!ctx) return;
  let queueLine = "";
  if (ctx.token.date === todayIST() && ctx.token.status === "waiting") {
    const q = await getQueueInfo(ctx.token);
    queueLine = ` You are #${q.position} in the queue (about ${q.estimatedWaitMin} min).`;
  }
  await dispatch(ctx, "confirmation", { queueLine });
};

// The token has just been called to a counter
export const notifyCalled = async (tokenId) => {
  const ctx = await loadCtx(tokenId);
  if (ctx) await dispatch(ctx, "called");
};

// Anyone who just moved into the first few places gets one "turn is near" message
export const notifyNearTurns = async (serviceId, date) => {
  if (date !== todayIST()) return;
  const first = await Token.find({ serviceId, date, status: "waiting" })
    .sort({ priority: -1, seq: 1 })
    .limit(NEAR_AHEAD + 1);

  for (const [i, t] of first.entries()) {
    // Atomic claim, so the same token is never notified twice
    const claimed = await Token.findOneAndUpdate(
      { _id: t._id, status: "waiting", nearNotified: { $ne: true } },
      { nearNotified: true }
    );
    if (!claimed) continue;
    const ctx = await loadCtx(t._id);
    if (ctx) await dispatch(ctx, "turn-near", { position: i + 1 });
  }
};

// A counter was paused or closed: warn the people at the front if no other counter serves them
export const notifyDelay = async (counter, status) => {
  const date = todayIST();
  for (const serviceId of counter.serviceIds) {
    const stillOpen = await Counter.countDocuments({ serviceIds: serviceId, status: "open" });
    if (stillOpen > 0) continue;

    const first = await Token.find({ serviceId, date, status: "waiting" })
      .sort({ priority: -1, seq: 1 })
      .limit(DELAY_MAX_TOKENS);
    const cutoff = new Date(Date.now() - DELAY_COOLDOWN_MIN * 60000);

    for (const t of first) {
      const claimed = await Token.findOneAndUpdate(
        {
          _id: t._id,
          status: "waiting",
          $or: [{ delayNotifiedAt: null }, { delayNotifiedAt: { $lt: cutoff } }],
        },
        { delayNotifiedAt: new Date() }
      );
      if (!claimed) continue;
      const ctx = await loadCtx(t._id);
      if (ctx) await dispatch(ctx, "delay", { status });
    }
  }
};