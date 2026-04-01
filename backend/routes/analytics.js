const express = require("express");
const router = express.Router();
const User = require("../models/User");
const Community = require("../models/Community");
const Event = require("../models/Event");
const StudyGroup = require("../models/StudyGroup");
const Resource = require("../models/Resource");
const Post = require("../models/Post");
const Mentorship = require("../models/Mentorship");
const { auth } = require("../middleware/auth");

// GET /api/analytics/dashboard
router.get("/dashboard", auth, async (req, res) => {
  try {
    const uid = req.userId;
    const [myCommunities, myStudyGroups, myUpcomingEvents, myMentorships, myResources, myPosts] = await Promise.all([
      Community.countDocuments({ "members.user": uid }),
      StudyGroup.countDocuments({ "members.user": uid }),
      Event.countDocuments({ "attendees.user": uid, startDate: { $gte: new Date() } }),
      Mentorship.countDocuments({ $or: [{ mentor: uid }, { mentee: uid }], status: "active" }),
      Resource.countDocuments({ author: uid }),
      Post.countDocuments({ author: uid }),
    ]);

    const recentPosts = await Post.find({ author: uid }).sort({ createdAt: -1 }).limit(5).populate("community", "name");

    const [totalUsers, totalCommunities, totalEvents, totalStudyGroups, totalResources] = await Promise.all([
      User.countDocuments(),
      Community.countDocuments({ isActive: true }),
      Event.countDocuments(),
      StudyGroup.countDocuments({ isActive: true }),
      Resource.countDocuments(),
    ]);

    res.json({
      userStats: { communities: myCommunities, studyGroups: myStudyGroups, upcomingEvents: myUpcomingEvents, activeMentorships: myMentorships, resources: myResources, posts: myPosts, points: req.user.points || 0, badges: req.user.badges?.length || 0 },
      platformStats: { totalUsers, totalCommunities, totalEvents, totalStudyGroups, totalResources },
      recentActivity: recentPosts,
    });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// GET /api/analytics/platform
router.get("/platform", auth, async (req, res) => {
  try {
    const [totalUsers, totalCommunities, totalEvents, totalStudyGroups, totalResources, totalPosts, totalMentorships] = await Promise.all([
      User.countDocuments(), Community.countDocuments(), Event.countDocuments(), StudyGroup.countDocuments(), Resource.countDocuments(), Post.countDocuments(), Mentorship.countDocuments()
    ]);
    const [students, mentors, admins] = await Promise.all([User.countDocuments({ role: "student" }), User.countDocuments({ role: "mentor" }), User.countDocuments({ role: "admin" })]);

    const startOfMonth = new Date(); startOfMonth.setDate(1); startOfMonth.setHours(0, 0, 0, 0);
    const newUsersThisMonth = await User.countDocuments({ createdAt: { $gte: startOfMonth } });

    const monthlyGrowth = [];
    for (let i = 5; i >= 0; i--) {
      const start = new Date(); start.setMonth(start.getMonth() - i); start.setDate(1); start.setHours(0, 0, 0, 0);
      const end = new Date(start); end.setMonth(end.getMonth() + 1);
      const count = await User.countDocuments({ createdAt: { $gte: start, $lt: end } });
      monthlyGrowth.push({ month: start.toLocaleString("default", { month: "short", year: "numeric" }), users: count });
    }

    const topCommunities = await Community.find().sort({ memberCount: -1 }).limit(5).select("name memberCount category");

    res.json({
      totals: { users: totalUsers, communities: totalCommunities, events: totalEvents, studyGroups: totalStudyGroups, resources: totalResources, posts: totalPosts, mentorships: totalMentorships },
      usersByRole: { students, mentors, admins }, newUsersThisMonth, monthlyGrowth, topCommunities,
    });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

// GET /api/analytics/leaderboard
router.get("/leaderboard", auth, async (req, res) => {
  try {
    const leaderboard = await User.find().select("name avatar points badges role department").sort({ points: -1 }).limit(+(req.query.limit || 20));
    res.json({ leaderboard });
  } catch (err) { res.status(500).json({ message: "Server error", error: err.message }); }
});

module.exports = router;
