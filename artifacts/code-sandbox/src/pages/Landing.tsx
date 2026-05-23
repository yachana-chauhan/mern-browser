import { useState } from "react";
import { useLocation } from "wouter";
import { useLogin, useRegister } from "@workspace/api-client-react";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { Code2, Terminal, Layers } from "lucide-react";

export default function Landing() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const { login, isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();

  const loginMutation = useLogin();
  const registerMutation = useRegister();

  if (isAuthenticated) {
    setLocation("/dashboard");
    return null;
  }

  const isPending = loginMutation.isPending || registerMutation.isPending;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "login") {
      loginMutation.mutate(
        { data: { email, password } },
        {
          onSuccess: (res) => {
            login(res.token, res.user);
            setLocation("/dashboard");
          },
          onError: (err: unknown) => {
            const msg = (err as { data?: { error?: string } })?.data?.error ?? "Login failed";
            toast.error(msg);
          },
        }
      );
    } else {
      registerMutation.mutate(
        { data: { email, username, password } },
        {
          onSuccess: (res) => {
            login(res.token, res.user);
            setLocation("/dashboard");
          },
          onError: (err: unknown) => {
            const msg = (err as { data?: { error?: string } })?.data?.error ?? "Registration failed";
            toast.error(msg);
          },
        }
      );
    }
  }

  return (
    <div className="min-h-screen bg-[#0d0d0d] flex">
      {/* Left panel — branding */}
      <div className="hidden lg:flex flex-col justify-between w-1/2 p-12 border-r border-white/5">
        <div className="flex items-center gap-2">
          <Terminal className="w-6 h-6 text-[#3b82f6]" />
          <span className="text-white font-semibold text-lg tracking-tight">CodeSandbox</span>
        </div>

        <div>
          <h1 className="text-4xl font-bold text-white leading-tight mb-4">
            Write code.<br />
            See it live.<br />
            <span className="text-[#3b82f6]">No setup needed.</span>
          </h1>
          <p className="text-white/40 text-base leading-relaxed max-w-sm">
            A browser-based IDE for HTML, CSS, and JavaScript. Open a project, write code, and see your changes instantly.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4">
          {[
            { icon: Code2, label: "Monaco Editor", sub: "Full syntax highlighting" },
            { icon: Layers, label: "File Explorer", sub: "Nested folder tree" },
            { icon: Terminal, label: "Live Preview", sub: "Instant iframe render" },
          ].map(({ icon: Icon, label, sub }) => (
            <div key={label} className="bg-white/[0.03] border border-white/[0.06] rounded-lg p-4">
              <Icon className="w-5 h-5 text-[#3b82f6] mb-2" />
              <p className="text-white text-sm font-medium">{label}</p>
              <p className="text-white/30 text-xs mt-0.5">{sub}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Right panel — auth form */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-2 mb-8 lg:hidden">
            <Terminal className="w-5 h-5 text-[#3b82f6]" />
            <span className="text-white font-semibold">CodeSandbox</span>
          </div>

          <h2 className="text-2xl font-bold text-white mb-1">
            {mode === "login" ? "Welcome back" : "Create account"}
          </h2>
          <p className="text-white/40 text-sm mb-8">
            {mode === "login" ? "Sign in to your projects" : "Start coding in seconds"}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs text-white/50 mb-1.5 uppercase tracking-wider">Email</label>
              <input
                data-testid="input-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full bg-white/[0.04] border border-white/10 rounded-md px-3 py-2.5 text-white text-sm placeholder:text-white/20 focus:outline-none focus:border-[#3b82f6]/60 focus:ring-1 focus:ring-[#3b82f6]/30 transition"
                placeholder="you@example.com"
              />
            </div>

            {mode === "register" && (
              <div>
                <label className="block text-xs text-white/50 mb-1.5 uppercase tracking-wider">Username</label>
                <input
                  data-testid="input-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="w-full bg-white/[0.04] border border-white/10 rounded-md px-3 py-2.5 text-white text-sm placeholder:text-white/20 focus:outline-none focus:border-[#3b82f6]/60 focus:ring-1 focus:ring-[#3b82f6]/30 transition"
                  placeholder="yourname"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-white/50 mb-1.5 uppercase tracking-wider">Password</label>
              <input
                data-testid="input-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full bg-white/[0.04] border border-white/10 rounded-md px-3 py-2.5 text-white text-sm placeholder:text-white/20 focus:outline-none focus:border-[#3b82f6]/60 focus:ring-1 focus:ring-[#3b82f6]/30 transition"
                placeholder="••••••••"
              />
            </div>

            <button
              data-testid="button-submit"
              type="submit"
              disabled={isPending}
              className="w-full bg-[#3b82f6] hover:bg-[#2563eb] disabled:opacity-50 text-white text-sm font-medium rounded-md py-2.5 transition mt-2"
            >
              {isPending ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
            </button>
          </form>

          <p className="text-center text-sm text-white/30 mt-6">
            {mode === "login" ? "Don't have an account?" : "Already have an account?"}{" "}
            <button
              data-testid="button-toggle-mode"
              onClick={() => setMode(mode === "login" ? "register" : "login")}
              className="text-[#3b82f6] hover:text-[#60a5fa] transition"
            >
              {mode === "login" ? "Sign up" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
