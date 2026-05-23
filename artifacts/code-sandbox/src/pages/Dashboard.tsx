import { useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListProjects,
  useCreateProject,
  useDeleteProject,
  useGetRecentProjects,
  getListProjectsQueryKey,
  getGetRecentProjectsQueryKey,
} from "@workspace/api-client-react";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import {
  Terminal,
  Plus,
  Search,
  Trash2,
  FolderOpen,
  Clock,
  File,
  LogOut,
  X,
} from "lucide-react";

function formatDate(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const diff = (now.getTime() - d.getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return d.toLocaleDateString();
}

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");

  const { data: projects, isLoading } = useListProjects(
    search ? { search } : {},
    { query: { queryKey: getListProjectsQueryKey(search ? { search } : {}) } }
  );
  const { data: recentProjects } = useGetRecentProjects({
    query: { queryKey: getGetRecentProjectsQueryKey() },
  });

  const createProject = useCreateProject();
  const deleteProject = useDeleteProject();

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    createProject.mutate(
      { data: { name: newName.trim(), description: newDesc.trim() } },
      {
        onSuccess: (project) => {
          queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetRecentProjectsQueryKey() });
          setShowCreate(false);
          setNewName("");
          setNewDesc("");
          toast.success("Project created");
          setLocation(`/editor/${project.id}`);
        },
        onError: () => toast.error("Failed to create project"),
      }
    );
  }

  function handleDelete(id: string, name: string, e: React.MouseEvent) {
    e.stopPropagation();
    if (!confirm(`Delete "${name}"?`)) return;
    deleteProject.mutate(
      { projectId: id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetRecentProjectsQueryKey() });
          toast.success("Project deleted");
        },
        onError: () => toast.error("Failed to delete project"),
      }
    );
  }

  return (
    <div className="min-h-screen bg-[#0d0d0d] text-white">
      {/* Top nav */}
      <header className="flex items-center justify-between px-6 py-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-2">
          <Terminal className="w-5 h-5 text-[#3b82f6]" />
          <span className="font-semibold text-sm">CodeSandbox</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-white/40 text-sm">{user?.username}</span>
          <button
            data-testid="button-logout"
            onClick={logout}
            className="flex items-center gap-1.5 text-white/30 hover:text-white/70 text-sm transition"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-10">
        {/* Header row */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold">Projects</h1>
            <p className="text-white/30 text-sm mt-0.5">
              {projects?.length ?? 0} project{projects?.length !== 1 ? "s" : ""}
            </p>
          </div>
          <button
            data-testid="button-new-project"
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 bg-[#3b82f6] hover:bg-[#2563eb] text-white text-sm font-medium px-4 py-2 rounded-md transition"
          >
            <Plus className="w-4 h-4" />
            New project
          </button>
        </div>

        {/* Recent projects */}
        {recentProjects && recentProjects.length > 0 && !search && (
          <div className="mb-10">
            <div className="flex items-center gap-2 mb-3">
              <Clock className="w-4 h-4 text-white/30" />
              <span className="text-xs text-white/30 uppercase tracking-wider">Recent</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {recentProjects.slice(0, 3).map((p) => (
                <button
                  key={p.id}
                  data-testid={`card-recent-${p.id}`}
                  onClick={() => setLocation(`/editor/${p.id}`)}
                  className="text-left bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] rounded-lg p-4 transition group"
                >
                  <div className="flex items-start justify-between">
                    <FolderOpen className="w-5 h-5 text-[#3b82f6]" />
                    <span className="text-white/20 text-xs">{formatDate(p.updatedAt)}</span>
                  </div>
                  <p className="text-white font-medium text-sm mt-2 truncate">{p.name}</p>
                  {p.description && (
                    <p className="text-white/30 text-xs mt-0.5 truncate">{p.description}</p>
                  )}
                  <p className="text-white/20 text-xs mt-2">
                    <File className="w-3 h-3 inline mr-1" />{p.fileCount} file{p.fileCount !== 1 ? "s" : ""}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Search */}
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20" />
          <input
            data-testid="input-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects..."
            className="w-full bg-white/[0.03] border border-white/[0.06] rounded-md pl-9 pr-4 py-2 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-[#3b82f6]/40 transition"
          />
        </div>

        {/* All projects list */}
        {isLoading ? (
          <div className="space-y-2">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-16 bg-white/[0.03] rounded-lg animate-pulse" />
            ))}
          </div>
        ) : projects && projects.length > 0 ? (
          <div className="space-y-2">
            {projects.map((p) => (
              <div
                key={p.id}
                data-testid={`card-project-${p.id}`}
                className="flex items-center gap-4 bg-white/[0.03] hover:bg-white/[0.05] border border-white/[0.06] rounded-lg px-4 py-3 cursor-pointer group transition"
                onClick={() => setLocation(`/editor/${p.id}`)}
              >
                <FolderOpen className="w-5 h-5 text-[#3b82f6] shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-white text-sm font-medium truncate">{p.name}</p>
                  {p.description && (
                    <p className="text-white/30 text-xs truncate">{p.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-white/20 text-xs hidden sm:block">
                    <File className="w-3 h-3 inline mr-1" />{p.fileCount}
                  </span>
                  <span className="text-white/20 text-xs hidden sm:block">{formatDate(p.updatedAt)}</span>
                  <button
                    data-testid={`button-delete-${p.id}`}
                    onClick={(e) => handleDelete(p.id, p.name, e)}
                    className="opacity-0 group-hover:opacity-100 p-1.5 hover:text-red-400 text-white/30 rounded transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-16 text-white/20">
            <FolderOpen className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm">{search ? "No projects match your search" : "No projects yet — create one to get started"}</p>
          </div>
        )}
      </main>

      {/* Create project modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#141414] border border-white/10 rounded-xl p-6 w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-white font-semibold">New project</h2>
              <button onClick={() => setShowCreate(false)} className="text-white/30 hover:text-white transition">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs text-white/50 mb-1.5 uppercase tracking-wider">Name</label>
                <input
                  data-testid="input-project-name"
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                  placeholder="My awesome project"
                  className="w-full bg-white/[0.04] border border-white/10 rounded-md px-3 py-2.5 text-white text-sm placeholder:text-white/20 focus:outline-none focus:border-[#3b82f6]/60 focus:ring-1 focus:ring-[#3b82f6]/30 transition"
                />
              </div>
              <div>
                <label className="block text-xs text-white/50 mb-1.5 uppercase tracking-wider">Description <span className="normal-case text-white/20">(optional)</span></label>
                <input
                  data-testid="input-project-desc"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="What are you building?"
                  className="w-full bg-white/[0.04] border border-white/10 rounded-md px-3 py-2.5 text-white text-sm placeholder:text-white/20 focus:outline-none focus:border-[#3b82f6]/60 focus:ring-1 focus:ring-[#3b82f6]/30 transition"
                />
              </div>
              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="flex-1 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-white/60 text-sm rounded-md py-2.5 transition"
                >
                  Cancel
                </button>
                <button
                  data-testid="button-create-project"
                  type="submit"
                  disabled={createProject.isPending}
                  className="flex-1 bg-[#3b82f6] hover:bg-[#2563eb] disabled:opacity-50 text-white text-sm font-medium rounded-md py-2.5 transition"
                >
                  {createProject.isPending ? "Creating..." : "Create project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
