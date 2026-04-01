const mongoose = require("mongoose");

const eventSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, required: true },
  type: { type: String, enum: ["workshop", "seminar", "hackathon", "webinar", "meetup", "conference", "other"], default: "other" },
  category: { type: String, default: "general" },
  image: { type: String, default: "" },
  organizer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  community: { type: mongoose.Schema.Types.ObjectId, ref: "Community" },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  startTime: String,
  endTime: String,
  location: {
    type: { type: String, enum: ["online", "offline", "hybrid"], default: "online" },
    venue: { type: String, default: "" },
    address: { type: String, default: "" },
    link: { type: String, default: "" },
    platform: { type: String, default: "" },
  },
  attendees: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    status: { type: String, enum: ["going", "interested", "not_going"], default: "going" },
    registeredAt: { type: Date, default: Date.now },
  }],
  maxAttendees: { type: Number, default: 0 },
  tags: [String],
  speakers: [{ name: String, bio: String, avatar: String, designation: String }],
  isRecurring: { type: Boolean, default: false },
  status: { type: String, enum: ["upcoming", "ongoing", "completed", "cancelled"], default: "upcoming" },
  isFeatured: { type: Boolean, default: false },
  registrationRequired: { type: Boolean, default: false },
  registrationDeadline: Date,
  fee: { type: Number, default: 0 },
}, { timestamps: true });

module.exports = mongoose.model("Event", eventSchema);
