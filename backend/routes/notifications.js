const express = require("express");
const router = express.Router();
const Notification = require("../models/Notification");
const { auth } = require("../middleware/auth");

// GET /api/notifications/unread-count (before /:id)
router.get("/unread-count", auth, async (req, res) => {
  try {
    const count = await Notification.countDocuments({ recipient: req.userId, isRead: false });
    res.json({ count });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// PUT /api/notifications/read-all (before /:id)
router.put("/read-all", auth, async (req, res) => {
  try {
    await Notification.updateMany({ recipient: req.userId, isRead: false }, { isRead: true, readAt: new Date() });
    res.json({ message: "All marked as read" });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// GET /api/notifications
router.get("/", auth, async (req, res) => {
  try {
    const { page = 1, limit = 20, unreadOnly } = req.query;
    const query = { recipient: req.userId };
    if (unreadOnly === "true") query.isRead = false;

    const notifications = await Notification.find(query).populate("sender", "name avatar").limit(+limit).skip((+page - 1) * +limit).sort({ createdAt: -1 });
    const total = await Notification.countDocuments(query);
    const unreadCount = await Notification.countDocuments({ recipient: req.userId, isRead: false });
    res.json({ notifications, total, unreadCount, page: +page, pages: Math.ceil(total / +limit) });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// PUT /api/notifications/:id/read
router.put("/:id/read", auth, async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate({ _id: req.params.id, recipient: req.userId }, { isRead: true, readAt: new Date() }, { new: true });
    if (!notification) return res.status(404).json({ message: "Not found" });
    res.json({ notification });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// DELETE /api/notifications/:id
router.delete("/:id", auth, async (req, res) => {
  try {
    await Notification.findOneAndDelete({ _id: req.params.id, recipient: req.userId });
    res.json({ message: "Deleted" });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// DELETE /api/notifications
router.delete("/", auth, async (req, res) => {
  try {
    await Notification.deleteMany({ recipient: req.userId });
    res.json({ message: "All deleted" });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

module.exports = router;
