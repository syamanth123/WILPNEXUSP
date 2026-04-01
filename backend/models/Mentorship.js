const mongoose = require("mongoose");

const mentorshipSchema = new mongoose.Schema({
  mentor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  mentee: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  status: {
    type: String,
    enum: ["pending", "active", "completed", "declined", "cancelled"],
    default: "pending",
  },
  subject: { type: String, default: "" },
  message: { type: String, default: "" },
  goals: [{ title: String, description: String, completed: { type: Boolean, default: false }, dueDate: Date }],
  sessions: [{ date: Date, duration: Number, notes: String, status: { type: String, enum: ["scheduled", "completed", "cancelled"], default: "scheduled" } }],
  feedback: {
    mentorRating: { type: Number, min: 1, max: 5 },
    mentorReview: String,
    menteeRating: { type: Number, min: 1, max: 5 },
    menteeReview: String,
  },
  startDate: Date,
  endDate: Date,
  meetingFrequency: { type: String, default: "weekly" },
  nextMeeting: Date,
}, { timestamps: true });

module.exports = mongoose.model("Mentorship", mentorshipSchema);
