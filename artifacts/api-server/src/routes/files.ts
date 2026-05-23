import { Router } from "express";
import { File } from "../models/file";
import { Project } from "../models/project";
import { requireAuth, type AuthRequest } from "../middlewares/auth";
import mongoose from "mongoose";

const router = Router({ mergeParams: true });

function formatFile(f: InstanceType<typeof File>) {
  return {
    id: String(f._id),
    name: f.name,
    path: f.path,
    content: f.content ?? null,
    type: f.type,
    language: f.language ?? null,
    parentId: f.parentId ? String(f.parentId) : null,
    projectId: String(f.projectId),
    createdAt: f.createdAt.toISOString(),
    updatedAt: f.updatedAt.toISOString(),
  };
}

async function assertProjectOwner(projectId: string, userId: string): Promise<boolean> {
  if (!mongoose.isValidObjectId(projectId)) return false;
  const project = await Project.findOne({ _id: projectId, userId });
  return !!project;
}

const fileRouter = Router();

fileRouter.get("/projects/:projectId/files", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { projectId } = req.params;
    const owns = await assertProjectOwner(projectId, req.userId!);
    if (!owns) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const files = await File.find({ projectId }).sort({ type: -1, name: 1 });
    res.json(files.map(formatFile));
  } catch (err) {
    req.log.error({ err }, "listFiles error");
    res.status(500).json({ error: "Internal server error" });
  }
});

fileRouter.post("/projects/:projectId/files", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { projectId } = req.params;
    const { name, path, content, type, parentId } = req.body as {
      name: string;
      path: string;
      content?: string;
      type: "file" | "folder";
      parentId?: string | null;
    };

    const owns = await assertProjectOwner(projectId, req.userId!);
    if (!owns) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    if (!name || !path || !type) {
      res.status(400).json({ error: "name, path, and type are required" });
      return;
    }

    const file = await File.create({
      name: name.trim(),
      path,
      content: content ?? "",
      type,
      parentId: parentId ?? null,
      projectId,
    });

    await Project.findByIdAndUpdate(projectId, { updatedAt: new Date() });

    res.status(201).json(formatFile(file));
  } catch (err) {
    req.log.error({ err }, "createFile error");
    res.status(500).json({ error: "Internal server error" });
  }
});

fileRouter.get("/projects/:projectId/files/:fileId", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { projectId, fileId } = req.params;
    const owns = await assertProjectOwner(projectId, req.userId!);
    if (!owns) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    if (!mongoose.isValidObjectId(fileId)) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    const file = await File.findOne({ _id: fileId, projectId });
    if (!file) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    res.json(formatFile(file));
  } catch (err) {
    req.log.error({ err }, "getFile error");
    res.status(500).json({ error: "Internal server error" });
  }
});

fileRouter.patch("/projects/:projectId/files/:fileId", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { projectId, fileId } = req.params;
    const { name, content, path } = req.body as {
      name?: string;
      content?: string;
      path?: string;
    };

    const owns = await assertProjectOwner(projectId, req.userId!);
    if (!owns) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    if (!mongoose.isValidObjectId(fileId)) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    const update: Record<string, unknown> = {};
    if (name !== undefined) update["name"] = name;
    if (content !== undefined) update["content"] = content;
    if (path !== undefined) update["path"] = path;

    const file = await File.findOneAndUpdate(
      { _id: fileId, projectId },
      update,
      { new: true }
    );

    if (!file) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    await Project.findByIdAndUpdate(projectId, { updatedAt: new Date() });

    res.json(formatFile(file));
  } catch (err) {
    req.log.error({ err }, "updateFile error");
    res.status(500).json({ error: "Internal server error" });
  }
});

fileRouter.delete("/projects/:projectId/files/:fileId", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { projectId, fileId } = req.params;
    const owns = await assertProjectOwner(projectId, req.userId!);
    if (!owns) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    if (!mongoose.isValidObjectId(fileId)) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    const file = await File.findOneAndDelete({ _id: fileId, projectId });
    if (!file) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    if (file.type === "folder") {
      await File.deleteMany({ parentId: file._id, projectId });
    }

    res.json({ message: "File deleted" });
  } catch (err) {
    req.log.error({ err }, "deleteFile error");
    res.status(500).json({ error: "Internal server error" });
  }
});

void router;

export default fileRouter;
