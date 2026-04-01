const express = require("express");
const router = express.Router();
const StudyGroup = require("../models/StudyGroup");
const User = require("../models/User");
const { auth, optionalAuth } = require("../middleware/auth");

// GET /api/study-groups
router.get("/", optionalAuth, async (req, res) => {
  try {
    const { search, subject, category, page = 1, limit = 20 } = req.query;
    const query = { isActive: true };
    if (search) query.$or = [{ name: { $regex: search, $options: "i" } }, { description: { $regex: search, $options: "i" } }, { subject: { $regex: search, $options: "i" } }, { tags: { $regex: search, $options: "i" } }];
    if (subject) query.subject = { $regex: subject, $options: "i" };
    if (category && category !== "all") query.category = category;

    const groups = await StudyGroup.find(query).populate("creator", "name avatar").populate("members.user", "name avatar").limit(+limit).skip((+page - 1) * +limit).sort({ createdAt: -1 });
    const total = await StudyGroup.countDocuments(query);

    const result = groups.map(g => {
      const obj = g.toObject();
      if (req.userId) obj.isMember = g.members.some(m => m.user?._id?.toString() === req.userId);
      return obj;
    });
    res.json({ studyGroups: result, total, page: +page, pages: Math.ceil(total / +limit) });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// GET /api/study-groups/:id
router.get("/:id", optionalAuth, async (req, res) => {
  try {
    const group = await StudyGroup.findById(req.params.id).populate("creator", "name avatar email").populate("members.user", "name avatar role department").populate("resources.addedBy", "name avatar");
    if (!group) return res.status(404).json({ message: "Not found" });
    const obj = group.toObject();
    if (req.userId) { obj.isMember = group.members.some(m => m.user?._id?.toString() === req.userId); obj.isCreator = group.creator._id.toString() === req.userId; }
    res.json({ studyGroup: obj });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/study-groups
router.post("/", auth, async (req, res) => {
  try {
    const group = await new StudyGroup({ ...req.body, creator: req.userId, members: [{ user: req.userId, role: "leader" }] }).save();
    await User.findByIdAndUpdate(req.userId, { $addToSet: { studyGroups: group._id } });
    const populated = await StudyGroup.findById(group._id).populate("creator", "name avatar").populate("members.user", "name avatar");
    res.status(201).json({ studyGroup: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// PUT /api/study-groups/:id
router.put("/:id", auth, async (req, res) => {
  try {
    const group = await StudyGroup.findById(req.params.id);
    if (!group) return res.status(404).json({ message: "Not found" });
    if (group.creator.toString() !== req.userId) return res.status(403).json({ message: "Not authorized" });
    Object.assign(group, req.body);
    await group.save();
    const populated = await StudyGroup.findById(group._id).populate("creator", "name avatar").populate("members.user", "name avatar");
    res.json({ studyGroup: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/study-groups/:id/join
router.post("/:id/join", auth, async (req, res) => {
  try {
    const group = await StudyGroup.findById(req.params.id);
    if (!group) return res.status(404).json({ message: "Not found" });
    if (group.members.some(m => m.user?.toString() === req.userId)) return res.status(400).json({ message: "Already a member" });
    if (group.maxMembers > 0 && group.members.length >= group.maxMembers) return res.status(400).json({ message: "Group is full" });
    group.members.push({ user: req.userId, role: "member" });
    await group.save();
    await User.findByIdAndUpdate(req.userId, { $addToSet: { studyGroups: group._id } });
    res.json({ message: "Joined", studyGroup: group });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/study-groups/:id/leave
router.post("/:id/leave", auth, async (req, res) => {
  try {
    const group = await StudyGroup.findById(req.params.id);
    if (!group) return res.status(404).json({ message: "Not found" });
    group.members = group.members.filter(m => m.user?.toString() !== req.userId);
    await group.save();
    await User.findByIdAndUpdate(req.userId, { $pull: { studyGroups: group._id } });
    res.json({ message: "Left" });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/study-groups/:id/resources
router.post("/:id/resources", auth, async (req, res) => {
  try {
    const group = await StudyGroup.findById(req.params.id);
    if (!group) return res.status(404).json({ message: "Not found" });
    group.resources.push({ ...req.body, addedBy: req.userId });
    await group.save();
    res.json({ studyGroup: group });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// PUT /api/study-groups/:id/goals
router.put("/:id/goals", auth, async (req, res) => {
  try {
    const group = await StudyGroup.findById(req.params.id);
    if (!group) return res.status(404).json({ message: "Not found" });
    group.goals = req.body.goals;
    await group.save();
    res.json({ studyGroup: group });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// DELETE /api/study-groups/:id
router.delete("/:id", auth, async (req, res) => {
  try {
    const group = await StudyGroup.findById(req.params.id);
    if (!group) return res.status(404).json({ message: "Not found" });
    if (group.creator.toString() !== req.userId) return res.status(403).json({ message: "Not authorized" });
    await StudyGroup.findByIdAndDelete(req.params.id);
    await User.updateMany({ studyGroups: req.params.id }, { $pull: { studyGroups: req.params.id } });
    res.json({ message: "Deleted" });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

module.exports = router;
