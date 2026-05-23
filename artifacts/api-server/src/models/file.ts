import { mongoose } from "../db/mongoose";

export type FileType = "file" | "folder";

export interface IFile {
  _id: mongoose.Types.ObjectId;
  name: string;
  path: string;
  content?: string;
  type: FileType;
  language?: string;
  parentId?: mongoose.Types.ObjectId | null;
  projectId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

function detectLanguage(name: string): string | undefined {
  const ext = name.split(".").pop()?.toLowerCase();
  const map: Record<string, string> = {
    html: "html",
    css: "css",
    js: "javascript",
    jsx: "javascript",
    ts: "typescript",
    tsx: "typescript",
    json: "json",
    md: "markdown",
    py: "python",
    sh: "shell",
  };
  return ext ? map[ext] : undefined;
}

const fileSchema = new mongoose.Schema<IFile>(
  {
    name: { type: String, required: true, trim: true },
    path: { type: String, required: true },
    content: { type: String, default: "" },
    type: { type: String, enum: ["file", "folder"], required: true },
    language: { type: String },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: "File", default: null },
    projectId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "Project" },
  },
  { timestamps: true }
);

fileSchema.pre("save", function (next) {
  if (this.type === "file" && !this.language) {
    this.language = detectLanguage(this.name);
  }
  next();
});

fileSchema.index({ projectId: 1 });

export const File = mongoose.model<IFile>("File", fileSchema);
