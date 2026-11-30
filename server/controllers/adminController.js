import Counter from "../models/Counter.js";
import Service from "../models/Service.js";
import Token from "../models/Token.js";
import { getStats, estimateWait } from "../utils/queue.js";
import { todayIST, isValidDate } from "../utils/time.js";

// GET /api/admin/monitor?date=YYYY-MM-DD&officeId=...
export const monitor = async (req, res, next) => {
  try {
    const date = req.query.date || todayIST();
    if (!isValidDate(date)) {
      res.status(400);
      throw new Error("Date must be in YYYY-MM-DD format");
    }
    const filter = req.query.officeId ? { officeId: req.query.officeId } : {};

    const [services, counters] = await Promise.all([
      Service.find({ ...filter, isActive: true }).sort("name"),
      Counter.find(filter).populate("staffId", "name").sort("name"),
    ]);
    const serviceIds = services.map((s) => s._id);
    const counterIds = counters.map((c) => c._id);

    const [grouped, inProgress, served] = await Promise.all([
      Token.aggregate([
        { $match: { serviceId: { $in: serviceIds }, date } },
        { $group: { _id: { serviceId: "$serviceId", status: "$status" }, n: { $sum: 1 } } },
      ]),
      Token.find({ serviceId: { $in: serviceIds }, date, status: "in-progress" }).select(
        "tokenNo counterId calledAt"
      ),
      Token.aggregate([
        { $match: { counterId: { $in: counterIds }, date, status: "completed" } },
        { $group: { _id: "$counterId", n: { $sum: 1 } } },
      ]),
    ]);

    const counts = {};
    grouped.forEach((g) => {
      const id = String(g._id.serviceId);
      counts[id] = counts[id] || {};
      counts[id][g._id.status] = g.n;
    });

    const serviceRows = await Promise.all(
      services.map(async (s) => {
        const c = counts[String(s._id)] || {};
        const stats = await getStats(s);
        const waiting = c.waiting || 0;
        return {
          _id: s._id,
          name: s.name,
          department: s.department,
          dailyTokenLimit: s.dailyTokenLimit,
          total: Object.values(c).reduce((a, b) => a + b, 0),
          waiting,
          inProgress: c["in-progress"] || 0,
          completed: c.completed || 0,
          skipped: c.skipped || 0,
          cancelled: c.cancelled || 0,
          avgServiceMin: stats.avg,
          activeCounters: stats.openCounters,
          estimatedWaitMin: estimateWait(waiting, stats),
        };
      })
    );

    const servedMap = Object.fromEntries(served.map((s) => [String(s._id), s.n]));
    const counterRows = counters.map((c) => {
      const cur = inProgress.find((t) => String(t.counterId) === String(c._id));
      return {
        _id: c._id,
        name: c.name,
        status: c.status,
        staff: c.staffId?.name || null,
        current: cur
          ? { tokenNo: cur.tokenNo, minutes: Math.floor((Date.now() - cur.calledAt) / 60000) }
          : null,
        servedToday: servedMap[String(c._id)] || 0,
      };
    });

    const sum = (key) => serviceRows.reduce((n, s) => n + s[key], 0);
    res.json({
      success: true,
      date,
      totals: {
        waiting: sum("waiting"),
        inProgress: sum("inProgress"),
        completed: sum("completed"),
        counters: counterRows.length,
        openCounters: counterRows.filter((c) => c.status === "open").length,
      },
      services: serviceRows,
      counters: counterRows,
    });
  } catch (err) {
    next(err);
  }
};