import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import MonacoEditor from "@monaco-editor/react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import {
  useGetProject,
  useCreateFile,
  useUpdateFile,
  useDeleteFile,
  useAddPackage,
  useRemovePackage,
  useListPackages,
  getGetProjectQueryKey,
  getListPackagesQueryKey,
} from "@workspace/api-client-react";
import type { File as ApiFile, Package } from "@workspace/api-client-react";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import {
  Terminal,
  ChevronRight,
  ChevronDown,
  File,
  Folder,
  FolderOpen,
  Plus,
  Trash2,
  X,
  RefreshCw,
  ArrowLeft,
  Package as PackageIcon,
  Loader2,
} from "lucide-react";

type FileNode = ApiFile & { children?: FileNode[] };

function buildTree(files: ApiFile[]): FileNode[] {
  const map = new Map<string, FileNode>();
  files.forEach((f) => map.set(f.id, { ...f, children: f.type === "folder" ? [] : undefined }));
  const roots: FileNode[] = [];
  map.forEach((node) => {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId)!.children!.push(node);
    } else {
      roots.push(node);
    }
  });
  const sort = (nodes: FileNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    nodes.forEach((n) => n.children && sort(n.children));
  };
  sort(roots);
  return roots;
}

function detectLanguage(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    html: "html", css: "css", js: "javascript", jsx: "javascript",
    ts: "typescript", tsx: "typescript", json: "json", md: "markdown",
    py: "python", sh: "shell",
  };
  return map[ext] ?? "plaintext";
}

function FileIcon({ file }: { file: ApiFile }) {
  if (file.type === "folder") return <Folder className="w-3.5 h-3.5 text-yellow-400/70 shrink-0" />;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const colors: Record<string, string> = {
    html: "text-orange-400", css: "text-blue-400", js: "text-yellow-400",
    jsx: "text-yellow-400", ts: "text-blue-300", tsx: "text-blue-300",
    json: "text-green-400", md: "text-purple-400",
  };
  return <File className={`w-3.5 h-3.5 shrink-0 ${colors[ext] ?? "text-white/40"}`} />;
}

function FileTreeNode({
  node,
  depth,
  activeFileId,
  onSelect,
  onDelete,
  onCreateIn,
}: {
  node: FileNode;
  depth: number;
  activeFileId: string | null;
  onSelect: (f: ApiFile) => void;
  onDelete: (f: ApiFile) => void;
  onCreateIn: (parentId: string | null, type: "file" | "folder") => void;
}) {
  const [open, setOpen] = useState(true);
  const isActive = node.id === activeFileId;

  return (
    <div>
      <div
        data-testid={`file-tree-${node.id}`}
        className={`flex items-center gap-1.5 px-2 py-1 cursor-pointer group rounded transition text-xs
          ${isActive ? "bg-[#3b82f6]/15 text-white" : "hover:bg-white/[0.04] text-white/60 hover:text-white/90"}`}
        style={{ paddingLeft: `${8 + depth * 16}px` }}
        onClick={() => {
          if (node.type === "folder") setOpen((o) => !o);
          else onSelect(node);
        }}
      >
        {node.type === "folder" ? (
          open ? <ChevronDown className="w-3 h-3 shrink-0 text-white/30" /> : <ChevronRight className="w-3 h-3 shrink-0 text-white/30" />
        ) : (
          <span className="w-3 shrink-0" />
        )}
        {node.type === "folder" && open ? (
          <FolderOpen className="w-3.5 h-3.5 text-yellow-400/70 shrink-0" />
        ) : (
          <FileIcon file={node} />
        )}
        <span className="flex-1 truncate">{node.name}</span>
        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5">
          {node.type === "folder" && (
            <>
              <button onClick={(e) => { e.stopPropagation(); onCreateIn(node.id, "file"); }}
                className="p-0.5 hover:text-white/80 rounded" title="New file">
                <Plus className="w-3 h-3" />
              </button>
            </>
          )}
          <button onClick={(e) => { e.stopPropagation(); onDelete(node); }}
            className="p-0.5 hover:text-red-400 rounded" title="Delete">
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
      {node.type === "folder" && open && node.children?.map((child) => (
        <FileTreeNode
          key={child.id}
          node={child}
          depth={depth + 1}
          activeFileId={activeFileId}
          onSelect={onSelect}
          onDelete={onDelete}
          onCreateIn={onCreateIn}
        />
      ))}
    </div>
  );
}

export default function Editor() {
  const { projectId } = useParams<{ projectId: string }>();
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [openTabs, setOpenTabs] = useState<ApiFile[]>([]);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [fileContents, setFileContents] = useState<Record<string, string>>({});
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "idle">("idle");
  const [previewKey, setPreviewKey] = useState(0);

  const [showNewFile, setShowNewFile] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [newFileType, setNewFileType] = useState<"file" | "folder">("file");
  const [newFileParentId, setNewFileParentId] = useState<string | null>(null);

  const [newPkgName, setNewPkgName] = useState("");

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: project, isLoading } = useGetProject(projectId!, {
    query: { enabled: !!projectId, queryKey: getGetProjectQueryKey(projectId!) },
  });

  const { data: packages } = useListPackages(projectId!, {
    query: { enabled: !!projectId, queryKey: getListPackagesQueryKey(projectId!) },
  });

  const createFile = useCreateFile();
  const updateFile = useUpdateFile();
  const deleteFile = useDeleteFile();
  const addPackage = useAddPackage();
  const removePackage = useRemovePackage();

  // Sync file contents when project loads
  useEffect(() => {
    if (project?.files) {
      const contents: Record<string, string> = {};
      project.files.forEach((f) => { contents[f.id] = f.content ?? ""; });
      setFileContents(contents);
    }
  }, [project?.files]);

  const activeFile = openTabs.find((t) => t.id === activeFileId) ?? null;

  function openFile(f: ApiFile) {
    if (!openTabs.find((t) => t.id === f.id)) {
      setOpenTabs((prev) => [...prev, f]);
    }
    setActiveFileId(f.id);
  }

  function closeTab(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    const idx = openTabs.findIndex((t) => t.id === id);
    const next = openTabs.filter((t) => t.id !== id);
    setOpenTabs(next);
    if (activeFileId === id) {
      setActiveFileId(next[Math.max(0, idx - 1)]?.id ?? null);
    }
  }

  const saveContent = useCallback((fileId: string, content: string) => {
    setSaveStatus("saving");
    updateFile.mutate(
      { projectId: projectId!, fileId, data: { content } },
      {
        onSuccess: () => {
          setSaveStatus("saved");
          setTimeout(() => setSaveStatus("idle"), 2000);
          setPreviewKey((k) => k + 1);
        },
        onError: () => {
          setSaveStatus("idle");
          toast.error("Failed to save");
        },
      }
    );
  }, [projectId, updateFile]);

  function handleEditorChange(value: string | undefined) {
    const content = value ?? "";
    if (!activeFileId) return;
    setFileContents((prev) => ({ ...prev, [activeFileId]: content }));
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSaveStatus("saving");
    saveTimerRef.current = setTimeout(() => {
      saveContent(activeFileId, content);
    }, 1500);
  }

  function handleCreateFile(e: React.FormEvent) {
    e.preventDefault();
    if (!newFileName.trim()) return;
    const name = newFileName.trim();
    const path = newFileParentId
      ? `/${name}`
      : `/${name}`;
    createFile.mutate(
      {
        projectId: projectId!,
        data: { name, path, type: newFileType, content: "", parentId: newFileParentId },
      },
      {
        onSuccess: (file) => {
          queryClient.invalidateQueries({ queryKey: getGetProjectQueryKey(projectId!) });
          setShowNewFile(false);
          setNewFileName("");
          if (newFileType === "file") openFile(file);
          toast.success(`${newFileType === "file" ? "File" : "Folder"} created`);
        },
        onError: () => toast.error("Failed to create"),
      }
    );
  }

  function handleDeleteFile(f: ApiFile) {
    if (!confirm(`Delete "${f.name}"?`)) return;
    deleteFile.mutate(
      { projectId: projectId!, fileId: f.id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetProjectQueryKey(projectId!) });
          setOpenTabs((prev) => prev.filter((t) => t.id !== f.id));
          if (activeFileId === f.id) setActiveFileId(null);
          toast.success("Deleted");
        },
        onError: () => toast.error("Failed to delete"),
      }
    );
  }

  function handleAddPackage(e: React.FormEvent) {
    e.preventDefault();
    if (!newPkgName.trim()) return;
    addPackage.mutate(
      { projectId: projectId!, data: { name: newPkgName.trim() } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListPackagesQueryKey(projectId!) });
          setNewPkgName("");
          toast.success("Package added");
        },
        onError: () => toast.error("Package already added or failed"),
      }
    );
  }

  function handleRemovePackage(pkg: Package) {
    removePackage.mutate(
      { projectId: projectId!, packageId: pkg.id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListPackagesQueryKey(projectId!) });
          toast.success("Package removed");
        },
        onError: () => toast.error("Failed to remove package"),
      }
    );
  }

  // Build live preview srcdoc
  function buildPreviewDoc(): string {
    if (!project?.files) return "<html><body></body></html>";
    const allFiles = project.files.map((f) => ({
      ...f,
      content: fileContents[f.id] ?? f.content ?? "",
    }));
    const htmlFile = allFiles.find((f) => f.name === "index.html" || (f.type === "file" && f.name.endsWith(".html")));
    if (!htmlFile) return `<html><body><p style="font-family:monospace;color:#aaa;padding:20px">No index.html found. Create one to see a preview.</p></body></html>`;

    let html = htmlFile.content ?? "";
    const cssFiles = allFiles.filter((f) => f.type === "file" && f.name.endsWith(".css") && f.name !== "index.html");
    const jsFiles = allFiles.filter((f) => f.type === "file" && (f.name.endsWith(".js") || f.name.endsWith(".jsx")) && f.name !== "index.html");

    // Inject linked CSS inline
    cssFiles.forEach((f) => {
      const tag = `<link rel="stylesheet" href="${f.name}">`;
      const inline = `<style>/* ${f.name} */\n${f.content}</style>`;
      html = html.replace(tag, inline);
    });
    // Inject linked JS inline
    jsFiles.forEach((f) => {
      const tag = `<script src="${f.name}"></script>`;
      const inline = `<script>/* ${f.name} */\n${f.content}</script>`;
      html = html.replace(tag, inline);
    });

    return html;
  }

  const fileTree = buildTree(project?.files ?? []);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0d0d0d] flex items-center justify-center">
        <Loader2 className="w-6 h-6 text-[#3b82f6] animate-spin" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen bg-[#0d0d0d] flex items-center justify-center text-white/40 text-sm">
        Project not found.
      </div>
    );
  }

  return (
    <div className="h-screen bg-[#0d0d0d] flex flex-col overflow-hidden">
      {/* Title bar */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#111] border-b border-white/[0.06] shrink-0">
        <div className="flex items-center gap-3">
          <button
            data-testid="button-back"
            onClick={() => setLocation("/dashboard")}
            className="text-white/30 hover:text-white/70 transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1.5">
            <Terminal className="w-4 h-4 text-[#3b82f6]" />
            <span className="text-white/80 text-sm font-medium">{project.name}</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {saveStatus === "saving" && (
            <span className="text-white/30 text-xs flex items-center gap-1">
              <Loader2 className="w-3 h-3 animate-spin" /> Saving...
            </span>
          )}
          {saveStatus === "saved" && (
            <span className="text-white/30 text-xs">Saved</span>
          )}
          <span className="text-white/20 text-xs hidden sm:block">{user?.username}</span>
        </div>
      </div>

      {/* File tabs */}
      {openTabs.length > 0 && (
        <div className="flex items-center gap-0 bg-[#111] border-b border-white/[0.06] overflow-x-auto shrink-0">
          {openTabs.map((tab) => (
            <div
              key={tab.id}
              data-testid={`tab-${tab.id}`}
              onClick={() => setActiveFileId(tab.id)}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs cursor-pointer border-r border-white/[0.06] shrink-0 group
                ${activeFileId === tab.id
                  ? "bg-[#0d0d0d] text-white border-t-2 border-t-[#3b82f6]"
                  : "bg-[#111] text-white/40 hover:text-white/70 hover:bg-white/[0.03]"
                }`}
            >
              <FileIcon file={tab} />
              <span>{tab.name}</span>
              <button
                data-testid={`tab-close-${tab.id}`}
                onClick={(e) => closeTab(tab.id, e)}
                className="opacity-0 group-hover:opacity-100 hover:text-red-400 transition ml-1"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Main layout */}
      <div className="flex-1 overflow-hidden">
        <PanelGroup direction="horizontal">
          {/* Sidebar */}
          <Panel defaultSize={18} minSize={12} maxSize={35}>
            <div className="h-full flex flex-col bg-[#111] border-r border-white/[0.06] overflow-hidden">
              {/* File Explorer */}
              <div className="flex items-center justify-between px-3 py-2 border-b border-white/[0.04]">
                <span className="text-white/30 text-xs uppercase tracking-wider">Explorer</span>
                <div className="flex gap-1">
                  <button
                    data-testid="button-new-file"
                    onClick={() => { setNewFileType("file"); setNewFileParentId(null); setShowNewFile(true); }}
                    className="text-white/30 hover:text-white/70 p-0.5 rounded transition" title="New file">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    data-testid="button-new-folder"
                    onClick={() => { setNewFileType("folder"); setNewFileParentId(null); setShowNewFile(true); }}
                    className="text-white/30 hover:text-white/70 p-0.5 rounded transition" title="New folder">
                    <Folder className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto py-1">
                {fileTree.length === 0 ? (
                  <p className="text-white/20 text-xs text-center py-6 px-3">No files yet</p>
                ) : (
                  fileTree.map((node) => (
                    <FileTreeNode
                      key={node.id}
                      node={node}
                      depth={0}
                      activeFileId={activeFileId}
                      onSelect={openFile}
                      onDelete={handleDeleteFile}
                      onCreateIn={(parentId, type) => {
                        setNewFileParentId(parentId);
                        setNewFileType(type);
                        setShowNewFile(true);
                      }}
                    />
                  ))
                )}
              </div>

              {/* Packages panel */}
              <div className="border-t border-white/[0.06]">
                <div className="flex items-center gap-2 px-3 py-2">
                  <PackageIcon className="w-3.5 h-3.5 text-white/30" />
                  <span className="text-white/30 text-xs uppercase tracking-wider">Packages</span>
                </div>
                <div className="px-2 pb-2">
                  {packages?.map((pkg) => (
                    <div key={pkg.id} className="flex items-center gap-1 py-0.5 px-1 text-xs text-white/40 group rounded hover:bg-white/[0.03]">
                      <span className="flex-1 truncate">{pkg.name}</span>
                      <span className="text-white/20 text-[10px]">{pkg.version}</span>
                      <button
                        data-testid={`button-remove-pkg-${pkg.id}`}
                        onClick={() => handleRemovePackage(pkg)}
                        className="opacity-0 group-hover:opacity-100 hover:text-red-400 transition">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  <form onSubmit={handleAddPackage} className="flex gap-1 mt-1">
                    <input
                      data-testid="input-package-name"
                      value={newPkgName}
                      onChange={(e) => setNewPkgName(e.target.value)}
                      placeholder="add package..."
                      className="flex-1 bg-white/[0.04] border border-white/[0.06] rounded px-2 py-1 text-white text-xs placeholder:text-white/15 focus:outline-none focus:border-[#3b82f6]/40 min-w-0"
                    />
                    <button
                      data-testid="button-add-package"
                      type="submit"
                      disabled={addPackage.isPending}
                      className="bg-white/[0.06] hover:bg-white/[0.10] text-white/50 rounded px-2 py-1 text-xs transition">
                      <Plus className="w-3 h-3" />
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </Panel>

          <PanelResizeHandle className="w-[3px] bg-white/[0.04] hover:bg-[#3b82f6]/40 transition cursor-col-resize" />

          {/* Editor */}
          <Panel defaultSize={45} minSize={25}>
            <div className="h-full bg-[#0d0d0d]">
              {activeFile ? (
                <MonacoEditor
                  height="100%"
                  language={detectLanguage(activeFile.name)}
                  value={fileContents[activeFile.id] ?? ""}
                  theme="vs-dark"
                  onChange={handleEditorChange}
                  options={{
                    fontSize: 13,
                    fontFamily: "'JetBrains Mono', 'Menlo', monospace",
                    minimap: { enabled: false },
                    scrollBeyondLastLine: false,
                    padding: { top: 12 },
                    renderLineHighlight: "line",
                    bracketPairColorization: { enabled: true },
                    automaticLayout: true,
                    tabSize: 2,
                    wordWrap: "on",
                    lineNumbersMinChars: 3,
                    glyphMargin: false,
                  }}
                />
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-white/20 gap-3">
                  <File className="w-10 h-10 opacity-20" />
                  <p className="text-sm">Select a file to edit</p>
                </div>
              )}
            </div>
          </Panel>

          <PanelResizeHandle className="w-[3px] bg-white/[0.04] hover:bg-[#3b82f6]/40 transition cursor-col-resize" />

          {/* Preview */}
          <Panel defaultSize={37} minSize={20}>
            <div className="h-full flex flex-col bg-[#0d0d0d]">
              <div className="flex items-center justify-between px-3 py-1.5 bg-[#111] border-b border-white/[0.06] shrink-0">
                <span className="text-white/30 text-xs uppercase tracking-wider">Preview</span>
                <button
                  data-testid="button-refresh-preview"
                  onClick={() => setPreviewKey((k) => k + 1)}
                  className="text-white/30 hover:text-white/70 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 overflow-hidden">
                <iframe
                  key={previewKey}
                  data-testid="preview-iframe"
                  srcDoc={buildPreviewDoc()}
                  className="w-full h-full border-0 bg-white"
                  sandbox="allow-scripts allow-same-origin"
                  title="Live preview"
                />
              </div>
            </div>
          </Panel>
        </PanelGroup>
      </div>

      {/* New file/folder modal */}
      {showNewFile && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#141414] border border-white/10 rounded-xl p-5 w-full max-w-xs shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-white text-sm font-medium">
                New {newFileType}
              </h3>
              <button onClick={() => setShowNewFile(false)} className="text-white/30 hover:text-white transition">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateFile}>
              <input
                data-testid="input-new-filename"
                autoFocus
                value={newFileName}
                onChange={(e) => setNewFileName(e.target.value)}
                placeholder={newFileType === "file" ? "filename.html" : "folder-name"}
                className="w-full bg-white/[0.04] border border-white/10 rounded-md px-3 py-2 text-white text-sm placeholder:text-white/20 focus:outline-none focus:border-[#3b82f6]/60 mb-3"
              />
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowNewFile(false)}
                  className="flex-1 bg-white/[0.04] border border-white/10 text-white/50 text-xs rounded-md py-2 hover:bg-white/[0.07] transition">
                  Cancel
                </button>
                <button
                  data-testid="button-confirm-new-file"
                  type="submit"
                  disabled={createFile.isPending}
                  className="flex-1 bg-[#3b82f6] hover:bg-[#2563eb] disabled:opacity-50 text-white text-xs font-medium rounded-md py-2 transition">
                  {createFile.isPending ? "Creating..." : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
