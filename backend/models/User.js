const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    password: { type: String, required: true, minlength: 6 },
    role: { type: String, enum: ["student", "mentor", "admin", "faculty", "ta", "moderator"], default: "student" },
    avatar: { type: String, default: "" },
    bio: { type: String, default: "" },
    department: { type: String, default: "" },
    year: { type: String, default: "" },
    semester: { type: String, default: "" },
    bitsId: { type: String, default: "" },
    phone: { type: String, default: "" },
    location: { type: String, default: "" },
    company: { type: String, default: "" },
    designation: { type: String, default: "" },
    linkedin: { type: String, default: "" },
    github: { type: String, default: "" },
    website: { type: String, default: "" },
    skills: [String],
    interests: [String],
    communities: [{ type: mongoose.Schema.Types.ObjectId, ref: "Community" }],
    studyGroups: [{ type: mongoose.Schema.Types.ObjectId, ref: "StudyGroup" }],
    mentorProfile: {
      expertise: [String],
      availability: { type: String, default: "" },
      maxMentees: { type: Number, default: 5 },
      currentMentees: { type: Number, default: 0 },
      rating: { type: Number, default: 0 },
      totalReviews: { type: Number, default: 0 },
    },
    notifications: { email: { type: Boolean, default: true }, push: { type: Boolean, default: true }, sms: { type: Boolean, default: false } },
    isOnline: { type: Boolean, default: false },
    lastSeen: { type: Date, default: Date.now },
    points: { type: Number, default: 0 },
    badges: [{ name: String, description: String, icon: String, earnedAt: { type: Date, default: Date.now } }],
  },
  { timestamps: true }
);

// Note: Password hashing is now handled in routes, not in pre-hook to avoid issues

userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

module.exports = mongoose.model("User", userSchema);
