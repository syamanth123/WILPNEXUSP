const mongoose = require("mongoose");
const dotenv = require("dotenv");
dotenv.config();

const User = require("./models/User");
const Community = require("./models/Community");
const Event = require("./models/Event");
const StudyGroup = require("./models/StudyGroup");
const Resource = require("./models/Resource");

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/wilp-nexus");
    console.log("Connected");

    await Promise.all([User.deleteMany({}), Community.deleteMany({}), Event.deleteMany({}), StudyGroup.deleteMany({}), Resource.deleteMany({})]);

    const users = await User.create([
      { name: "John Doe", email: "john@example.com", password: "password123", role: "student", department: "Computer Science", year: "2024", bio: "CS student", skills: ["JavaScript", "React", "Node.js"], interests: ["Web Dev", "AI"], points: 150 },
      { name: "Jane Smith", email: "jane@example.com", password: "password123", role: "mentor", department: "CS", company: "Google", designation: "Senior Engineer", bio: "10+ years experience", skills: ["System Design", "Java", "Cloud"], mentorProfile: { expertise: ["System Design", "Career Guidance"], availability: "Weekends", maxMentees: 5, rating: 4.8, totalReviews: 12 }, points: 500 },
      { name: "Alice Johnson", email: "alice@example.com", password: "password123", role: "student", department: "IT", year: "2023", skills: ["Python", "ML", "SQL"], points: 200 },
      { name: "Bob Wilson", email: "bob@example.com", password: "password123", role: "mentor", company: "Microsoft", designation: "Principal Engineer", skills: ["C#", ".NET", "Azure"], mentorProfile: { expertise: ["Architecture", ".NET"], availability: "Evenings", maxMentees: 3, rating: 4.6 }, points: 350 },
      { name: "Admin", email: "admin@example.com", password: "password123", role: "admin", points: 1000 },
    ]);

    const communities = await Community.create([
      { name: "Web Dev Hub", description: "Community for web developers", category: "technology", creator: users[0]._id, admins: [users[0]._id], members: [{ user: users[0]._id, role: "admin" }, { user: users[1]._id }, { user: users[2]._id }], tags: ["web", "javascript", "react"], memberCount: 3 },
      { name: "Data Science Society", description: "Data science and ML", category: "academic", creator: users[2]._id, admins: [users[2]._id], members: [{ user: users[2]._id, role: "admin" }, { user: users[0]._id }, { user: users[3]._id }], tags: ["data-science", "ml", "python"], memberCount: 3 },
      { name: "Career Network", description: "Career growth discussions", category: "career", creator: users[1]._id, admins: [users[1]._id], members: [{ user: users[1]._id, role: "admin" }, { user: users[0]._id }, { user: users[2]._id }, { user: users[3]._id }], tags: ["career", "interviews"], memberCount: 4 },
    ]);

    await Event.create([
      { title: "React Workshop 2024", description: "Hands-on React workshop", type: "workshop", organizer: users[0]._id, community: communities[0]._id, startDate: new Date(Date.now() + 7 * 86400000), endDate: new Date(Date.now() + 7 * 86400000 + 10800000), location: { type: "online", platform: "Zoom", link: "https://zoom.us/j/123" }, tags: ["react", "workshop"], attendees: [{ user: users[0]._id, status: "going" }, { user: users[2]._id, status: "going" }], maxAttendees: 50, status: "upcoming" },
      { title: "AI/ML Seminar", description: "Latest trends in AI/ML", type: "seminar", organizer: users[2]._id, community: communities[1]._id, startDate: new Date(Date.now() + 14 * 86400000), endDate: new Date(Date.now() + 14 * 86400000 + 7200000), location: { type: "hybrid", venue: "Auditorium A", link: "https://meet.google.com/abc" }, tags: ["ai", "ml"], attendees: [{ user: users[2]._id }], status: "upcoming", isFeatured: true },
    ]);

    await StudyGroup.create([
      { name: "DSA Practice", description: "Daily DSA practice", subject: "Data Structures & Algorithms", creator: users[0]._id, members: [{ user: users[0]._id, role: "leader" }, { user: users[2]._id }], maxMembers: 8, tags: ["dsa", "algorithms"], schedule: [{ day: "Monday", startTime: "18:00", endTime: "19:30", topic: "Arrays" }], goals: [{ title: "100 LeetCode problems" }], memberCount: 2, category: "academic" },
    ]);

    await Resource.create([
      { title: "React Complete Guide", description: "Comprehensive React guide", type: "document", category: "technology", url: "https://react.dev", author: users[0]._id, community: communities[0]._id, subject: "Web Dev", tags: ["react", "frontend"], likes: [users[2]._id], downloads: 45, views: 120, rating: 4.5 },
      { title: "System Design Prep", description: "Interview prep resources", type: "document", category: "career", author: users[1]._id, community: communities[2]._id, subject: "Interview Prep", tags: ["system-design", "interview"], likes: [users[0]._id, users[2]._id], downloads: 156, views: 450, rating: 4.9 },
    ]);

    console.log("\nSeed complete!");
    console.log("Student: john@example.com / password123");
    console.log("Mentor:  jane@example.com / password123");
    console.log("Admin:   admin@example.com / password123");
    process.exit(0);
  } catch (err) { console.error(err); process.exit(1); }
})();
