import { mongoose } from "../db/mongoose";

export interface IPackage {
  _id: mongoose.Types.ObjectId;
  name: string;
  version?: string;
  projectId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const packageSchema = new mongoose.Schema<IPackage>(
  {
    name: { type: String, required: true, trim: true },
    version: { type: String, default: "latest" },
    projectId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "Project" },
  },
  { timestamps: true }
);

packageSchema.index({ projectId: 1 });

export const Package = mongoose.model<IPackage>("Package", packageSchema);
