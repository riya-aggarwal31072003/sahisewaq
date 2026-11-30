import mongoose from "mongoose";
import Token from "../models/Token.js";
import Counter from "../models/Counter.js";
import Service from "../models/Service.js";
import Notification from "../models/Notification.js";
import { todayIST, isValidDate } from "../utils/time.js";

const IST = "Asia/Kolkata";
const round1 = (n) => (n == null ? null : Math.round(n * 10) / 10);
const count = (status) => ({ $sum: { $cond: [{ $eq: ["$status", status] }, 1, 0] } });

// Waiting time only makes sense when the token was booked on the day of the visit
const sameDay = {
  $eq: [{ $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: IST } }, "$date"],
};

const eachDate = (from, to) => {
  const out = [];
  const end = new Date(`${to}T00:00:00Z`);
  for (let d = new Date(`${from}T00:00:00Z`); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
};

const bad = (res, msg) => {
  res.status(400);
  throw new Error(msg);
};

// GET /api/admin/reports?from=YYYY-MM-DD&to=YYYY-MM-DD&serviceId=...&officeId=...
export const reports = async (req, res, next) => {
  try {
    const to = req.query.to || todayIST();
    const from = req.query.from || todayIST(-6);
    if (!isValidDate(from) || !isValidDate(to)) bad(res, "Dates must be in YYYY-MM-DD format");
    if (from > to) bad(res, "The start date must not be after the end date");
    const days = eachDate(from, to);
    if (days.length > 92) bad(res, "Please choose a range of 92 days or less");

    const match = { date: { $gte: from, $lte: to } };
    for (const key of ["serviceId", "officeId"]) {
      if (req.query[key]) {
        if (!mongoose.isValidObjectId(req.query[key])) bad(res, `Invalid ${key}`);
        match[key] = new mongoose.Types.ObjectId(req.query[key]);
      }
    }

    const [r] = await Token.aggregate([
      { $match: match },
      {
        $addFields: {
          waitMin: {
            $cond: [
              { $and: [{ $gt: ["$calledAt", null] }, sameDay] },
              { $divide: [{ $subtract: ["$calledAt", "$createdAt"] }, 60000] },
              null,
            ],
          },
          serviceMin: {
            $cond: [
              {
                $and: [
                  { $eq: ["$status", "completed"] },
                  { $gt: ["$calledAt", null] },
                  { $gt: ["$completedAt", null] },
                ],
              },
              { $divide: [{ $subtract: ["$completedAt", "$calledAt"] }, 60000] },
              null,
            ],
          },
          bookedHour: { $hour: { date: "$createdAt", timezone: IST } },
          servedHour: {
            $cond: [{ $gt: ["$calledAt", null] }, { $hour: { date: "$calledAt", timezone: IST } }, null],
          },
        },
      },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                completed: count("completed"),
                skipped: count("skipped"),
                cancelled: count("cancelled"),
                waiting: count("waiting"),
                avgWait: { $avg: "$waitMin" },
                avgService: { $avg: "$serviceMin" },
              },
            },
          ],
          perDay: [
            {
              $group: {
                _id: "$date",
                total: { $sum: 1 },
                completed: count("completed"),
                skipped: count("skipped"),
                cancelled: count("cancelled"),
                avgWait: { $avg: "$waitMin" },
              },
            },
          ],
          perCounter: [
            { $match: { status: "completed", counterId: { $ne: null } } },
            { $group: { _id: "$counterId", served: { $sum: 1 }, avgService: { $avg: "$serviceMin" } } },
          ],
          perService: [
            {
              $group: {
                _id: "$serviceId",
                total: { $sum: 1 },
                completed: count("completed"),
                avgWait: { $avg: "$waitMin" },
              },
            },
          ],
          booked: [{ $group: { _id: "$bookedHour", n: { $sum: 1 } } }],
          served: [{ $match: { servedHour: { $ne: null } } }, { $group: { _id: "$servedHour", n: { $sum: 1 } } }],
        },
      },
    ]);

    const s = r.summary[0] || {};
    const total = s.total || 0;
    const completed = s.completed || 0;
    const cancelled = s.cancelled || 0;
    const issued = total - cancelled;

    const dayMap = Object.fromEntries(r.perDay.map((d) => [d._id, d]));
    const perDay = days.map((date) => {
      const d = dayMap[date] || {};
      return {
        date,
        total: d.total || 0,
        completed: d.completed || 0,
        skipped: d.skipped || 0,
        cancelled: d.cancelled || 0,
        avgWaitMin: round1(d.avgWait),
      };
    });

    const [counters, services] = await Promise.all([
      Counter.find({ _id: { $in: r.perCounter.map((c) => c._id) } }).select("name"),
      Service.find({ _id: { $in: r.perService.map((c) => c._id) } }).select("name department"),
    ]);
    const counterName = Object.fromEntries(counters.map((c) => [String(c._id), c.name]));
    const serviceInfo = Object.fromEntries(services.map((x) => [String(x._id), x]));

    const perCounter = r.perCounter
      .map((c) => ({
        _id: c._id,
        name: counterName[String(c._id)] || "Deleted counter",
        served: c.served,
        avgServiceMin: round1(c.avgService),
      }))
      .sort((a, b) => b.served - a.served);

    const perService = r.perService
      .map((x) => ({
        _id: x._id,
        name: serviceInfo[String(x._id)]?.name || "Deleted service",
        department: serviceInfo[String(x._id)]?.department || "",
        total: x.total,
        completed: x.completed,
        avgWaitMin: round1(x.avgWait),
      }))
      .sort((a, b) => b.total - a.total);

    const bookedMap = Object.fromEntries(r.booked.map((h) => [h._id, h.n]));
    const servedMap = Object.fromEntries(r.served.map((h) => [h._id, h.n]));
    const perHour = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      label: `${String(hour).padStart(2, "0")}:00`,
      booked: bookedMap[hour] || 0,
      served: servedMap[hour] || 0,
    }));

    // Busiest hour: when most people were at the counters (falls back to bookings)
    const key = perHour.some((h) => h.served) ? "served" : "booked";
    const top = [...perHour].sort((a, b) => b[key] - a[key])[0];
    const peakHour = top && top[key] > 0 ? top.label : null;

    res.json({
      success: true,
      from,
      to,
      summary: {
        total,
        completed,
        skipped: s.skipped || 0,
        cancelled,
        waiting: s.waiting || 0,
        completionRate: issued > 0 ? Math.round((completed / issued) * 100) : null,
        avgWaitMin: round1(s.avgWait),
        avgServiceMin: round1(s.avgService),
        peakHour,
      },
      perDay,
      perCounter,
      perService,
      perHour,
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/notifications?limit=20
export const recentNotifications = async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const data = await Notification.find().sort("-createdAt").limit(limit);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};