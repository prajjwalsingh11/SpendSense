"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function Auth() {
  const router = useRouter();
  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgot, setIsForgot] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) router.push("/dashboard");
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    if (isForgot) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/dashboard` });
      setMessage(error ? `Error: ${error.message}` : "✓ Reset link sent! Check your email.");
      setLoading(false);
      return;
    }

    if (isSignUp) {
      const { error } = await supabase.auth.signUp({ email, password });
      if (error) setMessage(`Error: ${error.message}`);
      else setMessage("Account created! You can now sign in.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMessage(`Error: ${error.message}`);
      else router.push("/dashboard");
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex" style={{ background: "#0a0a0f" }}>
      {/* Left */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-16" style={{ borderRight: "1px solid rgba(255,255,255,0.05)" }}>
        <div className="flex items-center gap-2 cursor-pointer" onClick={() => router.push("/")}>
          <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}>💸</div>
          <span className="font-bold text-white">SpendSense</span>
        </div>
        <div>
          <h2 className="text-5xl font-bold text-white leading-tight mb-6">
            Know where<br />every dollar<br /><span className="gradient-text">actually goes.</span>
          </h2>
          <div className="space-y-4">
            {["Upload any receipt — AI reads every line item", "Auto-categorized spending, zero manual work", "Predict next month before it happens"].map(f => (
              <div key={f} className="flex items-center gap-3">
                <div className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: "rgba(99,102,241,0.2)" }}>
                  <span className="text-xs" style={{ color: "#6366f1" }}>✓</span>
                </div>
                <span className="text-sm" style={{ color: "#94a3b8" }}>{f}</span>
              </div>
            ))}
          </div>
        </div>
        <p className="text-xs" style={{ color: "#334155" }}>Free forever · No credit card needed</p>
      </div>

      {/* Right */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-2 mb-10 cursor-pointer" onClick={() => router.push("/")}>
            <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}>💸</div>
            <span className="font-bold text-white">SpendSense</span>
          </div>

          <h2 className="text-2xl font-bold text-white mb-1">
            {isForgot ? "Reset password" : isSignUp ? "Create account" : "Welcome back"}
          </h2>
          <p className="text-sm mb-8" style={{ color: "#64748b" }}>
            {isForgot ? "We'll send you a reset link" : isSignUp ? "Start understanding your money" : "Sign in to your account"}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "#94a3b8" }}>Email</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required
                className="w-full px-4 py-3 rounded-xl text-white text-sm outline-none transition-all"
                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }} />
            </div>
            {!isForgot && (
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: "#94a3b8" }}>Password</label>
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required
                  className="w-full px-4 py-3 rounded-xl text-white text-sm outline-none"
                  style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }} />
              </div>
            )}
            <button type="submit" disabled={loading}
              className="w-full py-3 rounded-xl font-semibold text-white text-sm transition-all hover:opacity-90 disabled:opacity-50"
              style={{ background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}>
              {loading ? "..." : isForgot ? "Send reset link" : isSignUp ? "Create account" : "Sign in"}
            </button>
          </form>

          {message && (
            <div className="mt-4 px-4 py-3 rounded-xl text-sm" style={{ background: message.startsWith("Error") ? "rgba(239,68,68,0.1)" : "rgba(16,185,129,0.1)", color: message.startsWith("Error") ? "#f87171" : "#34d399" }}>
              {message}
            </div>
          )}

          <div className="mt-6 pt-6 flex flex-col items-center gap-2 text-sm" style={{ borderTop: "1px solid rgba(255,255,255,0.05)", color: "#64748b" }}>
            {isForgot ? (
              <button onClick={() => { setIsForgot(false); setMessage(""); }} className="hover:text-white transition-colors">← Back to sign in</button>
            ) : (
              <>
                <button onClick={() => { setIsSignUp(!isSignUp); setMessage(""); }} className="hover:text-white transition-colors">
                  {isSignUp ? "Already have an account? Sign in" : "Don't have an account? Sign up"}
                </button>
                {!isSignUp && <button onClick={() => { setIsForgot(true); setMessage(""); }} className="hover:text-white transition-colors">Forgot password?</button>}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}