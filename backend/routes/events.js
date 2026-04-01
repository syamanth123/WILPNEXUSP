const express = require("express");
const router = express.Router();
const Event = require("../models/Event");
const { auth, optionalAuth } = require("../middleware/auth");

// GET /api/events/user/upcoming (before /:id)
router.get("/user/upcoming", auth, async (req, res) => {
  try {
    const events = await Event.find({ "attendees.user": req.userId, startDate: { $gte: new Date() } }).populate("organizer", "name avatar").sort({ startDate: 1 }).limit(10);
    res.json({ events });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// GET /api/events
router.get("/", optionalAuth, async (req, res) => {
  try {
    const { search, type, category, status, page = 1, limit = 20 } = req.query;
    const query = {};
    if (search) query.$or = [{ title: { $regex: search, $options: "i" } }, { description: { $regex: search, $options: "i" } }, { tags: { $regex: search, $options: "i" } }];
    if (type && type !== "all") query.type = type;
    if (category && category !== "all") query.category = category;
    if (status && status !== "all") query.status = status;

    const events = await Event.find(query).populate("organizer", "name avatar").populate("community", "name").populate("attendees.user", "name avatar").limit(+limit).skip((+page - 1) * +limit).sort({ startDate: 1 });
    const total = await Event.countDocuments(query);

    const result = events.map(e => {
      const obj = e.toObject();
      if (req.userId) {
        const att = e.attendees.find(a => a.user?._id?.toString() === req.userId);
        obj.isAttending = !!att;
        obj.attendeeStatus = att?.status;
      }
      obj.attendeeCount = e.attendees.length;
      return obj;
    });

    res.json({ events: result, total, page: +page, pages: Math.ceil(total / +limit) });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// GET /api/events/:id
router.get("/:id", optionalAuth, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id).populate("organizer", "name avatar email").populate("community", "name image").populate("attendees.user", "name avatar role department");
    if (!event) return res.status(404).json({ message: "Not found" });

    const obj = event.toObject();
    if (req.userId) {
      const att = event.attendees.find(a => a.user?._id?.toString() === req.userId);
      obj.isAttending = !!att;
      obj.attendeeStatus = att?.status;
      obj.isOrganizer = event.organizer._id.toString() === req.userId;
    }
    obj.attendeeCount = event.attendees.length;
    res.json({ event: obj });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/events
router.post("/", auth, async (req, res) => {
  try {
    const event = await new Event({ ...req.body, organizer: req.userId, attendees: [{ user: req.userId, status: "going" }] }).save();
    const populated = await Event.findById(event._id).populate("organizer", "name avatar").populate("community", "name");
    res.status(201).json({ event: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// PUT /api/events/:id
router.put("/:id", auth, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: "Not found" });
    if (event.organizer.toString() !== req.userId) return res.status(403).json({ message: "Not authorized" });
    Object.assign(event, req.body);
    await event.save();
    const populated = await Event.findById(event._id).populate("organizer", "name avatar").populate("attendees.user", "name avatar");
    res.json({ event: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/events/:id/rsvp
router.post("/:id/rsvp", auth, async (req, res) => {
  try {
    const { status = "going" } = req.body;
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: "Not found" });

    const idx = event.attendees.findIndex(a => a.user?.toString() === req.userId);
    if (idx >= 0) {
      if (status === "not_going") event.attendees.splice(idx, 1);
      else event.attendees[idx].status = status;
    } else {
      if (event.maxAttendees > 0 && event.attendees.length >= event.maxAttendees) return res.status(400).json({ message: "Event is full" });
      event.attendees.push({ user: req.userId, status });
    }
    await event.save();
    res.json({ message: "RSVP updated", event });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// DELETE /api/events/:id/rsvp
router.delete("/:id/rsvp", auth, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: "Not found" });
    event.attendees = event.attendees.filter(a => a.user?.toString() !== req.userId);
    await event.save();
    res.json({ message: "RSVP cancelled" });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// DELETE /api/events/:id
router.delete("/:id", auth, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: "Not found" });
    if (event.organizer.toString() !== req.userId) return res.status(403).json({ message: "Not authorized" });
    await Event.findByIdAndDelete(req.params.id);
    res.json({ message: "Deleted" });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

module.exports = router;
