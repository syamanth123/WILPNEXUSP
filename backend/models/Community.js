const mongoose = require("mongoose");

const communitySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: {
      type: String,
      enum: ["academic", "technology", "career", "hobby", "sports", "cultural", "other"],
      default: "other",
    },
    image: { type: String, default: "" },
    banner: { type: String, default: "" },
    creator: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    admins: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    moderators: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    members: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        role: { type: String, enum: ["member", "moderator", "admin"], default: "member" },
        joinedAt: { type: Date, default: Date.now },
      },
    ],
    pendingRequests: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    tags: [String],
    rules: [String],
    isPrivate: { type: Boolean, default: false },
    memberCount: { type: Number, default: 0 },
    postCount: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

communitySchema.pre("save", function (next) { this.memberCount = this.members.length; next(); });

module.exports = mongoose.model("Community", communitySchema);
