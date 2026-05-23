import { Router } from "express";
import { Package } from "../models/package";
import { Project } from "../models/project";
import { requireAuth, type AuthRequest } from "../middlewares/auth";
import mongoose from "mongoose";

const router = Router();

async function assertProjectOwner(projectId: string, userId: string): Promise<boolean> {
  if (!mongoose.isValidObjectId(projectId)) return false;
  const project = await Project.findOne({ _id: projectId, userId });
  return !!project;
}

router.get("/projects/:projectId/packages", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { projectId } = req.params;
    const owns = await assertProjectOwner(projectId, req.userId!);
    if (!owns) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const packages = await Package.find({ projectId });
    res.json(
      packages.map((p) => ({
        id: String(p._id),
        name: p.name,
        version: p.version ?? null,
        projectId: String(p.projectId),
      }))
    );
  } catch (err) {
    req.log.error({ err }, "listPackages error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/projects/:projectId/packages", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { projectId } = req.params;
    const { name, version } = req.body as { name: string; version?: string };

    const owns = await assertProjectOwner(projectId, req.userId!);
    if (!owns) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    if (!name || !name.trim()) {
      res.status(400).json({ error: "name is required" });
      return;
    }

    const existing = await Package.findOne({ projectId, name: name.trim() });
    if (existing) {
      res.status(409).json({ error: "Package already added" });
      return;
    }

    const pkg = await Package.create({
      name: name.trim(),
      version: version ?? "latest",
      projectId,
    });

    res.status(201).json({
      id: String(pkg._id),
      name: pkg.name,
      version: pkg.version ?? null,
      projectId: String(pkg.projectId),
    });
  } catch (err) {
    req.log.error({ err }, "addPackage error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/projects/:projectId/packages/:packageId", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { projectId, packageId } = req.params;
    const owns = await assertProjectOwner(projectId, req.userId!);
    if (!owns) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    if (!mongoose.isValidObjectId(packageId)) {
      res.status(404).json({ error: "Package not found" });
      return;
    }

    const pkg = await Package.findOneAndDelete({ _id: packageId, projectId });
    if (!pkg) {
      res.status(404).json({ error: "Package not found" });
      return;
    }

    res.json({ message: "Package removed" });
  } catch (err) {
    req.log.error({ err }, "removePackage error");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
