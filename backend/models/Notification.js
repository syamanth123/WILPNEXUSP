const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  type: { type: String, enum: ["community_invite", "community_join", "event_reminder", "event_invite", "mentorship_request", "mentorship_accepted", "mentorship_declined", "study_group_invite", "resource_shared", "post_like", "post_comment", "message", "badge_earned", "system", "general"], default: "general" },
  title: { type: String, required: true },
  message: { type: String, required: true },
  link: { type: String, default: "" },
  data: mongoose.Schema.Types.Mixed,
  isRead: { type: Boolean, default: false },
  readAt: Date,
}, { timestamps: true });

module.exports = mongoose.model("Notification", notificationSchema);
