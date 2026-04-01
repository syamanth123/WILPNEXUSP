const express = require("express");
const router = express.Router();
const Post = require("../models/Post");
const Community = require("../models/Community");
const Notification = require("../models/Notification");
const { auth, optionalAuth } = require("../middleware/auth");

// GET /api/posts/feed (before /:id)
router.get("/feed", auth, async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const userCommunities = await Community.find({ "members.user": req.userId }).select("_id");
    const communityIds = userCommunities.map(c => c._id);

    const filter = { $or: [{ community: { $in: communityIds } }, { author: req.userId }] };
    const posts = await Post.find(filter).populate("author", "name avatar role").populate("community", "name image").populate("comments.author", "name avatar").limit(+limit).skip((+page - 1) * +limit).sort({ isPinned: -1, createdAt: -1 });
    const total = await Post.countDocuments(filter);

    const result = posts.map(p => {
      const obj = p.toObject();
      obj.isLiked = p.likes.some(l => l.toString() === req.userId);
      obj.likeCount = p.likes.length;
      obj.commentCount = p.comments.length;
      return obj;
    });
    res.json({ posts: result, total, page: +page, pages: Math.ceil(total / +limit) });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// GET /api/posts
router.get("/", optionalAuth, async (req, res) => {
  try {
    const { search, community, page = 1, limit = 20 } = req.query;
    const query = {};
    if (search) query.$or = [{ content: { $regex: search, $options: "i" } }, { title: { $regex: search, $options: "i" } }, { tags: { $regex: search, $options: "i" } }];
    if (community) query.community = community;

    const posts = await Post.find(query).populate("author", "name avatar role").populate("community", "name image").populate("comments.author", "name avatar").limit(+limit).skip((+page - 1) * +limit).sort({ createdAt: -1 });
    const total = await Post.countDocuments(query);

    const result = posts.map(p => {
      const obj = p.toObject();
      if (req.userId) obj.isLiked = p.likes.some(l => l.toString() === req.userId);
      obj.likeCount = p.likes.length;
      obj.commentCount = p.comments.length;
      return obj;
    });
    res.json({ posts: result, total, page: +page, pages: Math.ceil(total / +limit) });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// GET /api/posts/:id
router.get("/:id", optionalAuth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id).populate("author", "name avatar role email").populate("community", "name image").populate("comments.author", "name avatar");
    if (!post) return res.status(404).json({ message: "Not found" });
    post.views += 1; await post.save();
    const obj = post.toObject();
    if (req.userId) { obj.isLiked = post.likes.some(l => l.toString() === req.userId); obj.isAuthor = post.author._id.toString() === req.userId; }
    obj.likeCount = post.likes.length; obj.commentCount = post.comments.length;
    res.json({ post: obj });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/posts
router.post("/", auth, async (req, res) => {
  try {
    const post = await new Post({ ...req.body, author: req.userId }).save();
    if (post.community) await Community.findByIdAndUpdate(post.community, { $inc: { postCount: 1 } });
    const populated = await Post.findById(post._id).populate("author", "name avatar role").populate("community", "name image");
    res.status(201).json({ post: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// PUT /api/posts/:id
router.put("/:id", auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Not found" });
    if (post.author.toString() !== req.userId) return res.status(403).json({ message: "Not authorized" });
    Object.assign(post, req.body);
    await post.save();
    const populated = await Post.findById(post._id).populate("author", "name avatar role").populate("community", "name image");
    res.json({ post: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/posts/:id/like
router.post("/:id/like", auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Not found" });
    const idx = post.likes.indexOf(req.userId);
    if (idx > -1) post.likes.splice(idx, 1);
    else {
      post.likes.push(req.userId);
      if (post.author.toString() !== req.userId) await new Notification({ recipient: post.author, sender: req.userId, type: "post_like", title: "Post Liked", message: "Someone liked your post", link: `/posts/${post._id}` }).save();
    }
    await post.save();
    res.json({ liked: idx === -1, likeCount: post.likes.length });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// POST /api/posts/:id/comments
router.post("/:id/comments", auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Not found" });
    post.comments.push({ author: req.userId, content: req.body.content });
    await post.save();
    if (post.author.toString() !== req.userId) await new Notification({ recipient: post.author, sender: req.userId, type: "post_comment", title: "New Comment", message: "Someone commented on your post", link: `/posts/${post._id}` }).save();
    const populated = await Post.findById(post._id).populate("author", "name avatar role").populate("comments.author", "name avatar");
    res.json({ post: populated });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// DELETE /api/posts/:id
router.delete("/:id", auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Not found" });
    if (post.author.toString() !== req.userId) return res.status(403).json({ message: "Not authorized" });
    if (post.community) await Community.findByIdAndUpdate(post.community, { $inc: { postCount: -1 } });
    await Post.findByIdAndDelete(req.params.id);
    res.json({ message: "Deleted" });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

module.exports = router;
