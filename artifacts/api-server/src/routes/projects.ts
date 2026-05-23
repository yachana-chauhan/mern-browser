import { Router } from "express";
import { Project } from "../models/project";
import { File } from "../models/file";
import { Package } from "../models/package";
import { requireAuth, type AuthRequest } from "../middlewares/auth";
import mongoose from "mongoose";

const router = Router();

function formatProject(p: InstanceType<typeof Project>, fileCount = 0) {
  return {
    id: String(p._id),
    name: p.name,
    description: p.description ?? null,
    userId: String(p.userId),
    fileCount,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

router.get("/projects/recent", requireAuth, async (req: AuthRequest, res) => {
  try {
    const projects = await Project.find({ userId: req.userId })
      .sort({ updatedAt: -1 })
      .limit(5);

    const result = await Promise.all(
      projects.map(async (p) => {
        const fileCount = await File.countDocuments({ projectId: p._id, type: "file" });
        return formatProject(p, fileCount);
      })
    );

    res.json(result);
  } catch (err) {
    req.log.error({ err }, "getRecentProjects error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/projects", requireAuth, async (req: AuthRequest, res) => {
  try {
    const search = req.query["search"] as string | undefined;
    const query: Record<string, unknown> = { userId: req.userId };
    if (search) {
      query["name"] = { $regex: search, $options: "i" };
    }

    const projects = await Project.find(query).sort({ updatedAt: -1 });

    const result = await Promise.all(
      projects.map(async (p) => {
        const fileCount = await File.countDocuments({ projectId: p._id, type: "file" });
        return formatProject(p, fileCount);
      })
    );

    res.json(result);
  } catch (err) {
    req.log.error({ err }, "listProjects error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/projects", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { name, description } = req.body as { name: string; description?: string };

    if (!name || !name.trim()) {
      res.status(400).json({ error: "name is required" });
      return;
    }

    const project = await Project.create({
      name: name.trim(),
      description: description ?? "",
      userId: req.userId,
    });

    const indexHtml = await File.create({
      name: "index.html",
      path: "/index.html",
      content: `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>${name}</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <h1>Hello from ${name}!</h1>\n  <script src="script.js"></script>\n</body>\n</html>`,
      type: "file",
      language: "html",
      projectId: project._id,
    });

    const styleCss = await File.create({
      name: "style.css",
      path: "/style.css",
      content: `/* Styles for ${name} */\nbody {\n  font-family: system-ui, sans-serif;\n  margin: 40px;\n  background: #f5f5f5;\n  color: #333;\n}\n\nh1 {\n  color: #2563eb;\n}`,
      type: "file",
      language: "css",
      projectId: project._id,
    });

    const scriptJs = await File.create({
      name: "script.js",
      path: "/script.js",
      content: `// JavaScript for ${name}\nconsole.log('Hello from ${name}!');`,
      type: "file",
      language: "javascript",
      projectId: project._id,
    });

    void indexHtml;
    void styleCss;
    void scriptJs;

    res.status(201).json(formatProject(project, 3));
  } catch (err) {
    req.log.error({ err }, "createProject error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/projects/:projectId", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { projectId } = req.params;
    if (!mongoose.isValidObjectId(projectId)) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const project = await Project.findOne({ _id: projectId, userId: req.userId });
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const files = await File.find({ projectId: project._id }).sort({ type: -1, name: 1 });
    const packages = await Package.find({ projectId: project._id });

    res.json({
      id: String(project._id),
      name: project.name,
      description: project.description ?? null,
      userId: String(project.userId),
      files: files.map((f) => ({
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
      })),
      packages: packages.map((p) => ({
        id: String(p._id),
        name: p.name,
        version: p.version ?? null,
        projectId: String(p.projectId),
      })),
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "getProject error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/projects/:projectId", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { projectId } = req.params;
    const { name, description } = req.body as { name?: string; description?: string };

    if (!mongoose.isValidObjectId(projectId)) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const project = await Project.findOneAndUpdate(
      { _id: projectId, userId: req.userId },
      { ...(name ? { name } : {}), ...(description !== undefined ? { description } : {}) },
      { new: true }
    );

    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const fileCount = await File.countDocuments({ projectId: project._id, type: "file" });
    res.json(formatProject(project, fileCount));
  } catch (err) {
    req.log.error({ err }, "updateProject error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/projects/:projectId", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { projectId } = req.params;

    if (!mongoose.isValidObjectId(projectId)) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const project = await Project.findOneAndDelete({ _id: projectId, userId: req.userId });
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    await File.deleteMany({ projectId: project._id });
    await Package.deleteMany({ projectId: project._id });

    res.json({ message: "Project deleted" });
  } catch (err) {
    req.log.error({ err }, "deleteProject error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/projects/:projectId/stats", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { projectId } = req.params;

    if (!mongoose.isValidObjectId(projectId)) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const project = await Project.findOne({ _id: projectId, userId: req.userId });
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const files = await File.find({ projectId: project._id, type: "file" });
    const folderCount = await File.countDocuments({ projectId: project._id, type: "folder" });

    let totalLinesOfCode = 0;
    let lastEditedFile: string | null = null;
    let lastEditedAt: Date | null = null;

    for (const f of files) {
      if (f.content) {
        totalLinesOfCode += f.content.split("\n").length;
      }
      if (!lastEditedAt || f.updatedAt > lastEditedAt) {
        lastEditedAt = f.updatedAt;
        lastEditedFile = f.name;
      }
    }

    res.json({
      fileCount: files.length,
      folderCount,
      lastEditedFile,
      totalLinesOfCode,
    });
  } catch (err) {
    req.log.error({ err }, "getProjectStats error");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
