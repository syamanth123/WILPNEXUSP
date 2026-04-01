const express = require("express");
const router = express.Router();
const Resource = require("../models/Resource");
const { auth, optionalAuth } = require("../middleware/auth");

// GET /api/resources
router.get("/", optionalAuth, async (req, res) => {
  try {
    const { search, type, category, subject, semester, page = 1, limit = 20, sort = "newest" } = req.query;
    const query = { isApproved: true };
    if (search) query.$or = [{ title: { $regex: search, $options: "i" } }, { description: { $regex: search, $options: "i" } }, { tags: { $regex: search, $options: "i" } }];
    if (type && type !== "all") query.type = type;
    if (category && category !== "all") query.category = category;
    if (subject) query.subject = { $regex: subject, $options: "i" };
    if (semester) query.semester = semester;

    let sortOpt = { createdAt: -1 };
    if (sort === "popular") sortOpt = { downloads: -1 };
    if (sort === "rating") sortOpt = { rating: -1 };

    const resources = await Resource.find(query).populate("author", "name avatar").populate("community", "name").limit(+limit).skip((+page - 1) * +limit).sort(sortOpt);
    const total = await Resource.countDocuments(query);

    const result = resources.map(r => {
      const obj = r.toObject();
      if (req.userId) obj.isLiked = r.likes.some(l => l.toString() === req.userId);
      obj.likeCount = r.likes.length;
      return obj;
    });
    res.json({ resources: result, total, page: +page, pages: Math.ceil(total / +limit) });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// GET /api/resources/:id
router.get("/:id", optionalAuth, async (req, res) => {
  try {
    const resource = await Resource.findById(req.params.id).populate("author", "name avatar email").populate("community", "name").populate("reviews.user", "name avatar");
    if (!resource) return res.status(404).json({ message: "Not found" });
    resource.views += 1; await resource.save();
    const obj = resource.toObject();
    if (req.userId) { obj.isLiked = resource.likes.some(l => l.toString() === req.userId); obj.isAuthor = resource.author._id.toString() === req.userId; }
    obj.likeCount = resource.likes.length;
    res.json({ resource: obj });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/resources
router.post("/", auth, async (req, res) => {
  try {
    const resource = await new Resource({ ...req.body, author: req.userId }).save();
    const populated = await Resource.findById(resource._id).populate("author", "name avatar");
    res.status(201).json({ resource: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// PUT /api/resources/:id
router.put("/:id", auth, async (req, res) => {
  try {
    const resource = await Resource.findById(req.params.id);
    if (!resource) return res.status(404).json({ message: "Not found" });
    if (resource.author.toString() !== req.userId) return res.status(403).json({ message: "Not authorized" });
    Object.assign(resource, req.body);
    await resource.save();
    const populated = await Resource.findById(resource._id).populate("author", "name avatar");
    res.json({ resource: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/resources/:id/like
router.post("/:id/like", auth, async (req, res) => {
  try {
    const resource = await Resource.findById(req.params.id);
    if (!resource) return res.status(404).json({ message: "Not found" });
    const idx = resource.likes.indexOf(req.userId);
    if (idx > -1) resource.likes.splice(idx, 1); else resource.likes.push(req.userId);
    await resource.save();
    res.json({ liked: idx === -1, likeCount: resource.likes.length });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/resources/:id/download
router.post("/:id/download", auth, async (req, res) => {
  try {
    const resource = await Resource.findByIdAndUpdate(req.params.id, { $inc: { downloads: 1 } }, { new: true });
    if (!resource) return res.status(404).json({ message: "Not found" });
    res.json({ downloads: resource.downloads, url: resource.fileUrl || resource.url });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/resources/:id/reviews
router.post("/:id/reviews", auth, async (req, res) => {
  try {
    const resource = await Resource.findById(req.params.id);
    if (!resource) return res.status(404).json({ message: "Not found" });
    if (resource.reviews.find(r => r.user?.toString() === req.userId)) return res.status(400).json({ message: "Already reviewed" });
    resource.reviews.push({ user: req.userId, rating: req.body.rating, comment: req.body.comment });
    resource.rating = resource.reviews.reduce((s, r) => s + r.rating, 0) / resource.reviews.length;
    await resource.save();
    const populated = await Resource.findById(resource._id).populate("reviews.user", "name avatar");
    res.json({ resource: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// DELETE /api/resources/:id
router.delete("/:id", auth, async (req, res) => {
  try {
    const resource = await Resource.findById(req.params.id);
    if (!resource) return res.status(404).json({ message: "Not found" });
    if (resource.author.toString() !== req.userId) return res.status(403).json({ message: "Not authorized" });
    await Resource.findByIdAndDelete(req.params.id);
    res.json({ message: "Deleted" });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

module.exports = router;
