const express = require("express");
const router = express.Router();
const User = require("../models/User");
const { auth } = require("../middleware/auth");

// GET /api/users
router.get("/", auth, async (req, res) => {
  try {
    const { search, role, department, skills, page = 1, limit = 20 } = req.query;
    const query = {};
    if (search) query.$or = [{ name: { $regex: search, $options: "i" } }, { email: { $regex: search, $options: "i" } }];
    if (role) query.role = role;
    if (department) query.department = { $regex: department, $options: "i" };
    if (skills) query.skills = { $in: skills.split(",") };

    const users = await User.find(query).select("-password").limit(+limit).skip((+page - 1) * +limit).sort({ createdAt: -1 });
    const total = await User.countDocuments(query);
    res.json({ users, total, page: +page, pages: Math.ceil(total / +limit) });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// GET /api/users/role/mentors
router.get("/role/mentors", auth, async (req, res) => {
  try {
    const { search, expertise, page = 1, limit = 20 } = req.query;
    const query = { role: "mentor" };
    if (search) query.$or = [{ name: { $regex: search, $options: "i" } }, { "mentorProfile.expertise": { $regex: search, $options: "i" } }];
    if (expertise) query["mentorProfile.expertise"] = { $in: expertise.split(",") };

    const mentors = await User.find(query).select("-password").limit(+limit).skip((+page - 1) * +limit);
    const total = await User.countDocuments(query);
    res.json({ mentors, total });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// GET /api/users/:id
router.get("/:id", auth, async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select("-password")
      .populate("communities", "name image memberCount")
      .populate("studyGroups", "name subject memberCount");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({ user });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// PUT /api/users/:id
router.put("/:id", auth, async (req, res) => {
  try {
    if (req.userId !== req.params.id) return res.status(403).json({ message: "Not authorized" });
    const updates = { ...req.body }; delete updates.password;
    const user = await User.findByIdAndUpdate(req.params.id, updates, { new: true }).select("-password");
    res.json({ user });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

module.exports = router;
