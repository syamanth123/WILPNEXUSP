const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { auth } = require("../middleware/auth");

function getJwtSecret() {
  const secret = String(process.env.JWT_SECRET || "").trim();
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }
  return secret;
}

const generateToken = (userId) =>
  jwt.sign({ id: userId }, getJwtSecret(), { expiresIn: "7d" });

// GET /api/auth/mock-login (DEV ONLY)
router.get("/mock-login", async (req, res) => {
  try {
    const role = (req.query.role || "student").toLowerCase().trim();
    
    const user = await User.findOne({ role }).select("-password");
    if (!user) {
      return res.status(400).json({ 
        message: `No user found with role=${role}. Seed a user first with this role.` 
      });
    }

    res.json({ token: generateToken(user._id), user: user.toJSON() });
  } catch (err) {
    res.status(500).json({ message: "Mock login failed", error: err.message });
  }
});

// POST /api/auth/register
router.post("/register", async (req, res) => {
  try {
    const { name, email, password, role, department, year, bitsId } = req.body;
    if (await User.findOne({ email })) return res.status(400).json({ message: "User already exists" });

    const hashedPassword = bcrypt.hashSync(password, 10);
    const user = await new User({ name, email, password: hashedPassword, role: role || "student", department, year, bitsId }).save();
    res.status(201).json({ token: generateToken(user._id), user: user.toJSON() });
  } catch (err) {
    res.status(500).json({ message: "Registration failed", error: err.message });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user || !(await user.comparePassword(password)))
      return res.status(400).json({ message: "Invalid credentials" });

    user.isOnline = true;
    user.lastSeen = new Date();
    await user.save();
    res.json({ token: generateToken(user._id), user: user.toJSON() });
  } catch (err) {
    res.status(500).json({ message: "Login failed", error: err.message });
  }
});

// GET /api/auth/me
router.get("/me", auth, async (req, res) => {
  try {
    const user = await User.findById(req.userId)
      .populate("communities", "name image memberCount")
      .populate("studyGroups", "name subject memberCount");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({ user: user.toJSON() });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// PUT /api/auth/profile
router.put("/profile", auth, async (req, res) => {
  try {
    const updates = { ...req.body };
    delete updates.password;
    delete updates.email;
    const user = await User.findByIdAndUpdate(req.userId, updates, { new: true, runValidators: true });
    res.json({ user: user.toJSON() });
  } catch (err) {
    res.status(500).json({ message: "Update failed", error: err.message });
  }
});

// PUT /api/auth/change-password
router.put("/change-password", auth, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!(await user.comparePassword(req.body.currentPassword)))
      return res.status(400).json({ message: "Current password incorrect" });
    user.password = req.body.newPassword;
    await user.save();
    res.json({ message: "Password updated" });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// POST /api/auth/logout
router.post("/logout", auth, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.userId, { isOnline: false, lastSeen: new Date() });
    res.json({ message: "Logged out" });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// POST /api/auth/seed (DEV ONLY)
router.post("/seed", async (req, res) => {
  try {
    // Check if users already exist
    const existingUsers = await User.countDocuments({});
    if (existingUsers > 0) {
      return res.json({ 
        message: "Database already seeded",
        userCount: existingUsers
      });
    }
    
    // Hash passwords manually
    const users = await Promise.all([
      { name: "John Doe", email: "john@example.com", password: bcrypt.hashSync("password123", 10), role: "student", department: "Computer Science", year: "2024" },
      { name: "Jane Smith", email: "jane@example.com", password: bcrypt.hashSync("password123", 10), role: "mentor" },
      { name: "Alice Johnson", email: "alice@example.com", password: bcrypt.hashSync("password123", 10), role: "student", department: "IT", year: "2023" },
      { name: "Bob Wilson", email: "bob@example.com", password: bcrypt.hashSync("password123", 10), role: "mentor" },
      { name: "Dr. Sarah Chen", email: "sarah@example.com", password: bcrypt.hashSync("password123", 10), role: "faculty", department: "Computer Science", designation: "Associate Professor" },
      { name: "Admin User", email: "admin@example.com", password: bcrypt.hashSync("password123", 10), role: "admin" },
    ].map(data => User.create(data)));

    res.status(201).json({ 
      message: "Database seeded successfully", 
      userCount: users.length,
      users: users.map(u => ({ id: u._id, email: u.email, role: u.role }))
    });
  } catch (err) {
    res.status(500).json({ message: "Seed failed", error: err.message });
  }
});

module.exports = router;
