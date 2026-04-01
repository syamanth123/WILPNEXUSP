const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const dotenv = require("dotenv");
const http = require("http");
const { Server } = require("socket.io");

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    credentials: true,
  },
});

app.use(cors({ origin: process.env.FRONTEND_URL || "http://localhost:5173", credentials: true }));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.set("io", io);

async function connectMongo() {
  const uri = process.env.MONGO_URI || "mongodb://localhost:27017/wilp-nexus";
  try {
    await mongoose.connect(uri);
    console.log("MongoDB Connected");
  } catch (err) {
    console.log("Local MongoDB not available, starting embedded MongoDB...");
    const { MongoMemoryServer } = require("mongodb-memory-server");
    const mongod = await MongoMemoryServer.create();
    const memUri = mongod.getUri();
    await mongoose.connect(memUri + "wilp-nexus");
    console.log("MongoDB Connected (in-memory)");
  }
}

connectMongo().catch((err) => console.error("MongoDB connection error:", err));

// Routes
app.use("/api/auth", require("./routes/auth"));
app.use("/api/users", require("./routes/users"));
app.use("/api/communities", require("./routes/communities"));
app.use("/api/events", require("./routes/events"));
app.use("/api/study-groups", require("./routes/studyGroups"));
app.use("/api/mentorship", require("./routes/mentorship"));
app.use("/api/resources", require("./routes/resources"));
app.use("/api/notifications", require("./routes/notifications"));
app.use("/api/messages", require("./routes/messages"));
app.use("/api/analytics", require("./routes/analytics"));
app.use("/api/posts", require("./routes/posts"));

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

// Socket.io
const onlineUsers = new Map();
io.on("connection", (socket) => {
  socket.on("user_online", (userId) => {
    onlineUsers.set(userId, socket.id);
    io.emit("online_users", Array.from(onlineUsers.keys()));
  });
  socket.on("join_conversation", (id) => socket.join(id));
  socket.on("leave_conversation", (id) => socket.leave(id));
  socket.on("send_message", (data) => io.to(data.conversationId).emit("new_message", data));
  socket.on("typing", (data) => socket.to(data.conversationId).emit("user_typing", data));
  socket.on("stop_typing", (data) => socket.to(data.conversationId).emit("user_stop_typing", data));
  socket.on("disconnect", () => {
    for (const [userId, sid] of onlineUsers.entries()) {
      if (sid === socket.id) { onlineUsers.delete(userId); break; }
    }
    io.emit("online_users", Array.from(onlineUsers.keys()));
  });
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: "Something went wrong!", error: err.message });
});

const PORT = process.env.PORT || 5000;
server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is in use. Retrying in 3 seconds...`);
    setTimeout(() => server.listen(PORT), 3000);
  } else {
    throw err;
  }
});
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
