const express = require("express");
const router = express.Router();
const Community = require("../models/Community");
const Post = require("../models/Post");
const User = require("../models/User");
const { auth, optionalAuth } = require("../middleware/auth");

// GET /api/communities/user/my-communities  (must be before /:id)
router.get("/user/my-communities", auth, async (req, res) => {
  try {
    const communities = await Community.find({ "members.user": req.userId }).populate("creator", "name avatar").sort({ updatedAt: -1 });
    res.json({ communities });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// GET /api/communities
router.get("/", optionalAuth, async (req, res) => {
  try {
    const { search, category, page = 1, limit = 20, sort = "popular" } = req.query;
    const query = { isActive: true };
    if (search) query.$or = [{ name: { $regex: search, $options: "i" } }, { description: { $regex: search, $options: "i" } }, { tags: { $regex: search, $options: "i" } }];
    if (category && category !== "all") query.category = category;

    let sortOpt = { memberCount: -1 };
    if (sort === "newest") sortOpt = { createdAt: -1 };
    if (sort === "active") sortOpt = { postCount: -1 };

    const communities = await Community.find(query).populate("creator", "name avatar").limit(+limit).skip((+page - 1) * +limit).sort(sortOpt);
    const total = await Community.countDocuments(query);

    const result = communities.map(c => {
      const obj = c.toObject();
      if (req.userId) obj.isMember = c.members.some(m => m.user?.toString() === req.userId);
      return obj;
    });

    res.json({ communities: result, total, page: +page, pages: Math.ceil(total / +limit) });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// GET /api/communities/:id
router.get("/:id", optionalAuth, async (req, res) => {
  try {
    const community = await Community.findById(req.params.id)
      .populate("creator", "name avatar email")
      .populate("members.user", "name avatar email role department")
      .populate("admins", "name avatar");
    if (!community) return res.status(404).json({ message: "Community not found" });

    const obj = community.toObject();
    if (req.userId) {
      obj.isMember = community.members.some(m => m.user?._id?.toString() === req.userId);
      obj.isAdmin = community.admins.some(a => a._id?.toString() === req.userId) || community.creator._id?.toString() === req.userId;
    }
    res.json({ community: obj });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/communities
router.post("/", auth, async (req, res) => {
  try {
    const { name, description, category, tags, isPrivate, rules, image } = req.body;
    const community = await new Community({
      name, description, category: category || "other", tags: tags || [], isPrivate: isPrivate || false, rules: rules || [], image: image || "",
      creator: req.userId, admins: [req.userId], members: [{ user: req.userId, role: "admin" }],
    }).save();

    await User.findByIdAndUpdate(req.userId, { $addToSet: { communities: community._id } });
    const populated = await Community.findById(community._id).populate("creator", "name avatar").populate("members.user", "name avatar");
    res.status(201).json({ community: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// PUT /api/communities/:id
router.put("/:id", auth, async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) return res.status(404).json({ message: "Not found" });
    const isAdmin = community.creator.toString() === req.userId || community.admins.some(a => a.toString() === req.userId);
    if (!isAdmin) return res.status(403).json({ message: "Not authorized" });

    Object.assign(community, req.body);
    await community.save();
    const populated = await Community.findById(community._id).populate("creator", "name avatar").populate("members.user", "name avatar");
    res.json({ community: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/communities/:id/join
router.post("/:id/join", auth, async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) return res.status(404).json({ message: "Not found" });
    if (community.members.some(m => m.user?.toString() === req.userId)) return res.status(400).json({ message: "Already a member" });

    if (community.isPrivate) { community.pendingRequests.addToSet(req.userId); await community.save(); return res.json({ message: "Request sent", status: "pending" }); }

    community.members.push({ user: req.userId, role: "member" });
    await community.save();
    await User.findByIdAndUpdate(req.userId, { $addToSet: { communities: community._id } });
    res.json({ message: "Joined successfully", community });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/communities/:id/leave
router.post("/:id/leave", auth, async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) return res.status(404).json({ message: "Not found" });
    community.members = community.members.filter(m => m.user?.toString() !== req.userId);
    await community.save();
    await User.findByIdAndUpdate(req.userId, { $pull: { communities: community._id } });
    res.json({ message: "Left successfully" });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// GET /api/communities/:id/posts
router.get("/:id/posts", optionalAuth, async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const posts = await Post.find({ community: req.params.id }).populate("author", "name avatar role").populate("comments.author", "name avatar").limit(+limit).skip((+page - 1) * +limit).sort({ isPinned: -1, createdAt: -1 });
    const total = await Post.countDocuments({ community: req.params.id });
    res.json({ posts, total, page: +page, pages: Math.ceil(total / +limit) });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// DELETE /api/communities/:id
router.delete("/:id", auth, async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) return res.status(404).json({ message: "Not found" });
    if (community.creator.toString() !== req.userId) return res.status(403).json({ message: "Not authorized" });
    await Community.findByIdAndDelete(req.params.id);
    await Post.deleteMany({ community: req.params.id });
    await User.updateMany({ communities: req.params.id }, { $pull: { communities: req.params.id } });
    res.json({ message: "Deleted" });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

module.exports = router;
