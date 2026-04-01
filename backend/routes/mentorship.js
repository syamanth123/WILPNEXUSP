const express = require("express");
const router = express.Router();
const Mentorship = require("../models/Mentorship");
const User = require("../models/User");
const Notification = require("../models/Notification");
const { auth } = require("../middleware/auth");

// GET /api/mentorship/mentors
router.get("/mentors", auth, async (req, res) => {
  try {
    const { search, expertise, page = 1, limit = 20 } = req.query;
    const query = { role: "mentor" };
    if (search) query.$or = [{ name: { $regex: search, $options: "i" } }, { "mentorProfile.expertise": { $regex: search, $options: "i" } }];
    if (expertise) query["mentorProfile.expertise"] = { $in: expertise.split(",") };
    const mentors = await User.find(query).select("-password").limit(+limit).skip((+page - 1) * +limit);
    const total = await User.countDocuments(query);
    res.json({ mentors, total });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// GET /api/mentorship/my-connections
router.get("/my-connections", auth, async (req, res) => {
  try {
    const connections = await Mentorship.find({ $or: [{ mentor: req.userId }, { mentee: req.userId }] })
      .populate("mentor", "name avatar email role department mentorProfile")
      .populate("mentee", "name avatar email role department")
      .sort({ updatedAt: -1 });
    res.json({ connections });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/mentorship/request
router.post("/request", auth, async (req, res) => {
  try {
    const { mentorId, subject, message } = req.body;
    const mentor = await User.findById(mentorId);
    if (!mentor || mentor.role !== "mentor") return res.status(404).json({ message: "Mentor not found" });

    const existing = await Mentorship.findOne({ mentor: mentorId, mentee: req.userId, status: { $in: ["pending", "active"] } });
    if (existing) return res.status(400).json({ message: "Already have active/pending request" });

    const mentorship = await new Mentorship({ mentor: mentorId, mentee: req.userId, subject, message }).save();

    const notif = await new Notification({ recipient: mentorId, sender: req.userId, type: "mentorship_request", title: "New Mentorship Request", message: `New mentorship request for "${subject}"`, link: "/mentorship" }).save();

    const io = req.app.get("io");
    if (io) io.emit("notification", { userId: mentorId, notification: notif });

    const populated = await Mentorship.findById(mentorship._id).populate("mentor", "name avatar email").populate("mentee", "name avatar email");
    res.status(201).json({ mentorship: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// PUT /api/mentorship/:id/respond
router.put("/:id/respond", auth, async (req, res) => {
  try {
    const { status } = req.body; // "active" or "declined"
    const mentorship = await Mentorship.findById(req.params.id);
    if (!mentorship) return res.status(404).json({ message: "Not found" });
    if (mentorship.mentor.toString() !== req.userId) return res.status(403).json({ message: "Not authorized" });

    mentorship.status = status;
    if (status === "active") mentorship.startDate = new Date();
    await mentorship.save();

    const notifType = status === "active" ? "mentorship_accepted" : "mentorship_declined";
    await new Notification({ recipient: mentorship.mentee, sender: req.userId, type: notifType, title: status === "active" ? "Mentorship Accepted" : "Mentorship Declined", message: status === "active" ? "Your request was accepted!" : "Your request was declined.", link: "/mentorship" }).save();

    const populated = await Mentorship.findById(mentorship._id).populate("mentor", "name avatar email").populate("mentee", "name avatar email");
    res.json({ mentorship: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/mentorship/:id/sessions
router.post("/:id/sessions", auth, async (req, res) => {
  try {
    const mentorship = await Mentorship.findById(req.params.id);
    if (!mentorship) return res.status(404).json({ message: "Not found" });
    mentorship.sessions.push(req.body);
    await mentorship.save();
    res.json({ mentorship });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// PUT /api/mentorship/:id/goals
router.put("/:id/goals", auth, async (req, res) => {
  try {
    const mentorship = await Mentorship.findById(req.params.id);
    if (!mentorship) return res.status(404).json({ message: "Not found" });
    mentorship.goals = req.body.goals;
    await mentorship.save();
    res.json({ mentorship });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/mentorship/:id/feedback
router.post("/:id/feedback", auth, async (req, res) => {
  try {
    const mentorship = await Mentorship.findById(req.params.id);
    if (!mentorship) return res.status(404).json({ message: "Not found" });
    if (mentorship.mentor.toString() === req.userId) { mentorship.feedback.menteeRating = req.body.rating; mentorship.feedback.menteeReview = req.body.review; }
    else { mentorship.feedback.mentorRating = req.body.rating; mentorship.feedback.mentorReview = req.body.review; }
    await mentorship.save();
    res.json({ mentorship });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// PUT /api/mentorship/:id/complete
router.put("/:id/complete", auth, async (req, res) => {
  try {
    const mentorship = await Mentorship.findById(req.params.id);
    if (!mentorship) return res.status(404).json({ message: "Not found" });
    mentorship.status = "completed";
    mentorship.endDate = new Date();
    await mentorship.save();
    res.json({ mentorship });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

module.exports = router;
