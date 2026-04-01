const mongoose = require("mongoose");

const studyGroupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    subject: { type: String, required: true },
    course: { type: String, default: "" },
    semester: { type: String, default: "" },
    creator: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    members: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        role: { type: String, enum: ["member", "leader"], default: "member" },
        joinedAt: { type: Date, default: Date.now },
      },
    ],
    maxMembers: { type: Number, default: 10 },
    schedule: [
      {
        day: { type: String },
        startTime: { type: String },
        endTime: { type: String },
        topic: { type: String },
      },
    ],
    meetingLink: { type: String, default: "" },
    tags: [{ type: String }],
    resources: [
      {
        title: String,
        url: String,
        type: String,
        addedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        addedAt: { type: Date, default: Date.now },
      },
    ],
    goals: [
      {
        title: String,
        completed: { type: Boolean, default: false },
        dueDate: Date,
      },
    ],
    isActive: { type: Boolean, default: true },
    isPrivate: { type: Boolean, default: false },
    memberCount: { type: Number, default: 0 },
    nextSession: { type: Date },
    category: { type: String, default: "general" },
  },
  { timestamps: true }
);

studyGroupSchema.pre("save", function (next) {
  this.memberCount = this.members.length;
  next();
});

module.exports = mongoose.model("StudyGroup", studyGroupSchema);
