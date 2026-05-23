import { createServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import app from "./app";
import { logger } from "./lib/logger";
import { connectMongoDB } from "./db/mongoose";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const httpServer = createServer(app);

const io = new SocketIOServer(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
  path: "/api/socket.io",
});

io.on("connection", (socket) => {
  logger.info({ socketId: socket.id }, "Socket connected");

  socket.on("join-project", (projectId: string) => {
    void socket.join(`project:${projectId}`);
    logger.info({ socketId: socket.id, projectId }, "Joined project room");
  });

  socket.on("leave-project", (projectId: string) => {
    void socket.leave(`project:${projectId}`);
  });

  socket.on("file-updated", (data: { projectId: string; fileId: string; content: string }) => {
    socket.to(`project:${data.projectId}`).emit("file-updated", data);
  });

  socket.on("file-created", (data: { projectId: string; file: unknown }) => {
    socket.to(`project:${data.projectId}`).emit("file-created", data);
  });

  socket.on("file-deleted", (data: { projectId: string; fileId: string }) => {
    socket.to(`project:${data.projectId}`).emit("file-deleted", data);
  });

  socket.on("disconnect", () => {
    logger.info({ socketId: socket.id }, "Socket disconnected");
  });
});

async function start() {
  if (process.env["MONGO_URI"]) {
    try {
      await connectMongoDB();
    } catch (err) {
      logger.error({ err }, "Failed to connect to MongoDB — server will start but DB calls will fail");
    }
  } else {
    logger.warn("MONGO_URI not set — MongoDB not connected. Set the MONGO_URI secret to enable persistence.");
  }

  httpServer.listen(port, (err?: Error) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }
    logger.info({ port }, "Server listening");
  });
}

start().catch((err) => {
  logger.error({ err }, "Fatal startup error");
  process.exit(1);
});
