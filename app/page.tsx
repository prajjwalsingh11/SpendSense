"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function Landing() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) router.push("/dashboard");
      else setLoading(false);
    });
  }, []);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "#0a0a0f" }}>
      <div className="w-6 h-6 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
    </div>
  );

  return (
    <div className="min-h-screen" style={{ background: "#0a0a0f" }}>
      {/* Nav */}
      <nav className="flex items-center justify-between px-8 py-5 border-b" style={{ borderColor: "rgba(255,255,255,0.05)" }}>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center text-sm" style={{ background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}>💸</div>
          <span className="font-bold text-white text-lg">SpendSense</span>
        </div>
        <button onClick={() => router.push("/auth")}
          className="px-5 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
          style={{ background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}>
          Get Started
        </button>
      </nav>

      {/* Hero */}
      <div className="max-w-6xl mx-auto px-8 pt-24 pb-16 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium mb-8" style={{ background: "rgba(99,102,241,0.1)", border: "1px solid rgba(99,102,241,0.2)", color: "#a5b4fc" }}>
          ✨ AI-powered receipt scanning
        </div>
        <h1 className="text-6xl font-bold text-white leading-tight mb-6">
          Your money,<br />
          <span className="gradient-text">finally understood.</span>
        </h1>
        <p className="text-xl mb-10 max-w-2xl mx-auto" style={{ color: "#64748b" }}>
          Upload any receipt and watch AI break it down to the last penny. Track spending, set budgets, and get insights that actually make sense.
        </p>
        <div className="flex items-center justify-center gap-4">
          <button onClick={() => router.push("/auth")}
            className="px-8 py-4 rounded-2xl text-base font-semibold text-white transition-all hover:scale-105"
            style={{ background: "linear-gradient(135deg, #6366f1, #8b5cf6)", boxShadow: "0 0 40px rgba(99,102,241,0.3)" }}>
            Start tracking free →
          </button>
          <button className="px-8 py-4 rounded-2xl text-base font-semibold transition-all hover:bg-white/5"
            style={{ border: "1px solid rgba(255,255,255,0.1)", color: "#94a3b8" }}>
            See how it works
          </button>
        </div>
      </div>

      {/* Features */}
      <div className="max-w-6xl mx-auto px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            { icon: "📸", title: "Scan any receipt", desc: "Upload a bill from McDonald's, D-Mart, or anywhere. AI extracts every item, tax, and total automatically.", color: "#f97316" },
            { icon: "🧠", title: "Auto-categorized", desc: "Type 'Rapido' and AI knows it's transport. Type 'burger' and it's food. Zero manual work needed.", color: "#6366f1" },
            { icon: "📊", title: "Predict your spending", desc: "Based on your last 3 months, AI tells you what you'll likely spend next month in each category.", color: "#10b981" },
            { icon: "🎯", title: "Budget tracking", desc: "Set limits per category. Get warned before you overspend. See exactly where your money goes.", color: "#8b5cf6" },
            { icon: "💡", title: "Daily insights", desc: "\"Your weekend spending is 3x weekdays.\" Real observations about your actual habits.", color: "#06b6d4" },
            { icon: "🔒", title: "Private & secure", desc: "Your financial data stays yours. Supabase auth, encrypted storage, zero ads.", color: "#f59e0b" },
          ].map((f) => (
            <div key={f.title} className="glass rounded-2xl p-6 fade-in">
              <div className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl mb-4" style={{ background: `${f.color}15` }}>
                {f.icon}
              </div>
              <h3 className="font-semibold text-white mb-2">{f.title}</h3>
              <p className="text-sm leading-relaxed" style={{ color: "#64748b" }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* HLD Section */}
      <div className="max-w-6xl mx-auto px-8 py-16 border-t" style={{ borderColor: "rgba(255,255,255,0.05)" }}>
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-white mb-3">How it's built</h2>
          <p style={{ color: "#64748b" }}>Production-grade architecture, entirely on free tier</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { layer: "Frontend", tech: "Next.js 15", sub: "Hosted on Vercel", icon: "⚡" },
            { layer: "Auth", tech: "Supabase", sub: "JWT sessions", icon: "🔐" },
            { layer: "Backend", tech: "AWS Lambda", sub: "Serverless compute", icon: "☁️" },
            { layer: "Database", tech: "DynamoDB", sub: "NoSQL, ap-south-1", icon: "🗄️" },
            { layer: "Vision AI", tech: "Gemini 2.5 Flash", sub: "Receipt extraction", icon: "👁️" },
            { layer: "Text AI", tech: "AWS Bedrock", sub: "Categorization", icon: "🧠" },
            { layer: "Storage", tech: "AWS S3", sub: "Receipt images", icon: "📦" },
            { layer: "CI/CD", tech: "GitHub → Vercel", sub: "Auto deploy", icon: "🚀" },
          ].map((s) => (
            <div key={s.tech} className="glass rounded-xl p-4">
              <div className="text-2xl mb-2">{s.icon}</div>
              <div className="text-xs font-medium mb-1" style={{ color: "#6366f1" }}>{s.layer}</div>
              <div className="text-sm font-bold text-white">{s.tech}</div>
              <div className="text-xs mt-0.5" style={{ color: "#475569" }}>{s.sub}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t py-8 text-center text-sm" style={{ borderColor: "rgba(255,255,255,0.05)", color: "#475569" }}>
        Built with ❤️ · SpendSense AI · 2026
      </footer>
    </div>
  );
}