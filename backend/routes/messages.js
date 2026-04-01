const express = require("express");
const router = express.Router();
const { Message, Conversation } = require("../models/Message");
const User = require("../models/User");
const { auth } = require("../middleware/auth");

// GET /api/messages/search-users
router.get("/search-users", auth, async (req, res) => {
  try {
    const { search } = req.query;
    if (!search) return res.json({ users: [] });
    const users = await User.find({ _id: { $ne: req.userId }, $or: [{ name: { $regex: search, $options: "i" } }, { email: { $regex: search, $options: "i" } }] }).select("name avatar email isOnline").limit(10);
    res.json({ users });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// GET /api/messages/conversations
router.get("/conversations", auth, async (req, res) => {
  try {
    const conversations = await Conversation.find({ participants: req.userId, isActive: true }).populate("participants", "name avatar isOnline lastSeen").populate("lastMessage.sender", "name").sort({ updatedAt: -1 });
    res.json({ conversations });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/messages/conversations
router.post("/conversations", auth, async (req, res) => {
  try {
    const { participantId, type = "direct", name, participantIds } = req.body;

    if (type === "direct") {
      const existing = await Conversation.findOne({ type: "direct", participants: { $all: [req.userId, participantId], $size: 2 } }).populate("participants", "name avatar isOnline lastSeen");
      if (existing) return res.json({ conversation: existing });
      const conv = await new Conversation({ participants: [req.userId, participantId], type: "direct" }).save();
      const populated = await Conversation.findById(conv._id).populate("participants", "name avatar isOnline lastSeen");
      return res.status(201).json({ conversation: populated });
    }

    const conv = await new Conversation({ participants: [req.userId, ...(participantIds || [])], type: "group", name: name || "Group Chat", admins: [req.userId] }).save();
    const populated = await Conversation.findById(conv._id).populate("participants", "name avatar isOnline lastSeen");
    res.status(201).json({ conversation: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// GET /api/messages/conversations/:conversationId/messages
router.get("/conversations/:conversationId/messages", auth, async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const conv = await Conversation.findById(req.params.conversationId);
    if (!conv) return res.status(404).json({ message: "Not found" });
    if (!conv.participants.some(p => p.toString() === req.userId)) return res.status(403).json({ message: "Not authorized" });

    const messages = await Message.find({ conversationId: req.params.conversationId, isDeleted: false }).populate("sender", "name avatar").limit(+limit).skip((+page - 1) * +limit).sort({ createdAt: -1 });
    const total = await Message.countDocuments({ conversationId: req.params.conversationId, isDeleted: false });
    res.json({ messages: messages.reverse(), total, page: +page, pages: Math.ceil(total / +limit) });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/messages/conversations/:conversationId/messages
router.post("/conversations/:conversationId/messages", auth, async (req, res) => {
  try {
    const conv = await Conversation.findById(req.params.conversationId);
    if (!conv) return res.status(404).json({ message: "Not found" });
    if (!conv.participants.some(p => p.toString() === req.userId)) return res.status(403).json({ message: "Not authorized" });

    const message = await new Message({ conversationId: req.params.conversationId, sender: req.userId, content: req.body.content, type: req.body.type || "text", fileUrl: req.body.fileUrl, fileName: req.body.fileName, readBy: [req.userId] }).save();

    conv.lastMessage = { content: req.body.content, sender: req.userId, createdAt: new Date() };
    await conv.save();

    const populated = await Message.findById(message._id).populate("sender", "name avatar");
    const io = req.app.get("io");
    if (io) io.to(req.params.conversationId).emit("new_message", populated);
    res.status(201).json({ message: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// PUT /api/messages/conversations/:conversationId/read
router.put("/conversations/:conversationId/read", auth, async (req, res) => {
  try {
    await Message.updateMany({ conversationId: req.params.conversationId, readBy: { $ne: req.userId } }, { $addToSet: { readBy: req.userId } });
    res.json({ message: "Marked as read" });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// DELETE /api/messages/messages/:messageId
router.delete("/messages/:messageId", auth, async (req, res) => {
  try {
    const msg = await Message.findById(req.params.messageId);
    if (!msg) return res.status(404).json({ message: "Not found" });
    if (msg.sender.toString() !== req.userId) return res.status(403).json({ message: "Not authorized" });
    msg.isDeleted = true; msg.content = "This message was deleted";
    await msg.save();
    res.json({ message: "Deleted" });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

module.exports = router;
