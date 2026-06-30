"use client";
import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { CATEGORIES, ACCOUNTS, getCategoryById, formatCurrency, getMonthYear, getMonthLabel, navigateMonth } from "@/lib/utils";

const API = (process.env.NEXT_PUBLIC_AWS_API_URL || "").replace(/\/$/, "");

type Transaction = {
  transactionId: string;
  type: "expense" | "income";
  amount: number;
  merchant?: string;
  note?: string;
  category: string;
  account: string;
  timestamp: string;
  items?: any[];
  tax?: number;
  subtotal?: number;
  total?: number;
};

const TABS = ["Overview", "Records", "Analysis", "Budgets", "Accounts"];

export default function Dashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [userId, setUserId] = useState("");
  const [activeTab, setActiveTab] = useState("Overview");
  const [monthYear, setMonthYear] = useState(getMonthYear());
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Record<string, number>>({});
  const [accounts, setAccounts] = useState<any[]>([]);
  const [insight, setInsight] = useState<string | null>(null);
  const [prediction, setPrediction] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [scanResult, setScanResult] = useState<any>(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [budgetEdit, setBudgetEdit] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  // Add transaction form
  const [form, setForm] = useState({ type: "expense", amount: "", merchant: "", note: "", category: "auto", account: "cash", date: new Date().toISOString().slice(0, 10) });

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) { router.push("/auth"); return; }
      setUser(session.user);
      setUserId(session.user.id);
    });
  }, []);

  useEffect(() => {
    if (!userId) return;
    fetchAll();
  }, [userId, monthYear]);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [txRes, allTxRes, budgetRes, accountRes, insightRes] = await Promise.all([
        fetch(`${API}/transactions?userId=${userId}&monthYear=${monthYear}`),
        fetch(`${API}/transactions?userId=${userId}`),
        fetch(`${API}/budgets?userId=${userId}&monthYear=${monthYear}`),
        fetch(`${API}/accounts?userId=${userId}`),
        fetch(`${API}/insights?userId=${userId}`),
      ]);
      const [tx, allTx, budget, acc, ins] = await Promise.all([txRes.json(), allTxRes.json(), budgetRes.json(), accountRes.json(), insightRes.json()]);
      setTransactions(Array.isArray(tx) ? tx : []);
      setAllTransactions(Array.isArray(allTx) ? allTx : []);
      setBudgets(budget.budgets || {});
      setBudgetDraft(Object.fromEntries(Object.entries(budget.budgets || {}).map(([k, v]) => [k, String(v)])));
      setAccounts(Array.isArray(acc) ? acc : []);
      setInsight(ins.insight || null);
      setPrediction(ins.prediction || {});
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  const addTransaction = async () => {
    if (!form.amount) return;
    try {
      await fetch(`${API}/transactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, ...form, amount: parseFloat(form.amount), timestamp: new Date(form.date).toISOString() })
      });
      setShowAddModal(false);
      setForm({ type: "expense", amount: "", merchant: "", note: "", category: "auto", account: "cash", date: new Date().toISOString().slice(0, 10) });
      fetchAll();
    } catch (e) { console.error(e); }
  };

  const deleteTransaction = async (transactionId: string) => {
    await fetch(`${API}/transactions`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, transactionId })
    });
    fetchAll();
  };

  const saveBudgets = async () => {
    const parsed = Object.fromEntries(Object.entries(budgetDraft).filter(([, v]) => v).map(([k, v]) => [k, parseFloat(v)]));
    await fetch(`${API}/budgets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, monthYear, budgets: parsed })
    });
    setBudgets(parsed);
    setBudgetEdit(false);
    fetchAll();
  };

  const handleScanUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanLoading(true);
    setScanResult(null);
    setShowReceiptModal(true);
    try {
      const urlRes = await fetch(`${API}/scan-upload-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, contentType: file.type })
      });
      const { uploadUrl, fileKey } = await urlRes.json();
      await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
      const scanRes = await fetch(`${API}/scan-receipt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileKey })
      });
      const data = await scanRes.json();
      setScanResult(data);
    } catch (e) { console.error(e); }
    setScanLoading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const logScannedReceipt = async () => {
    if (!scanResult) return;
    // Log summary transaction
    await fetch(`${API}/transactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId, type: "expense",
        amount: scanResult.total || 0,
        merchant: scanResult.merchant,
        category: scanResult.category || "auto",
        account: "card",
        items: scanResult.items,
        tax: scanResult.tax,
        subtotal: scanResult.subtotal,
        total: scanResult.total,
        timestamp: scanResult.date ? new Date(scanResult.date).toISOString() : new Date().toISOString()
      })
    });
    setShowReceiptModal(false);
    setScanResult(null);
    fetchAll();
  };

  // Computed values
  const totalExpense = transactions.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0);
  const totalIncome = transactions.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const balance = totalIncome - totalExpense;

  const categorySpend = CATEGORIES.filter(c => c.id !== "salary").map(cat => ({
    ...cat,
    spent: transactions.filter(t => t.type === "expense" && t.category === cat.id).reduce((s, t) => s + t.amount, 0)
  })).filter(c => c.spent > 0);

  // Group transactions by date
  const grouped = transactions.reduce((acc: Record<string, Transaction[]>, t) => {
    const d = new Date(t.timestamp).toDateString();
    if (!acc[d]) acc[d] = [];
    acc[d].push(t);
    return acc;
  }, {});

  // Last 6 months for bar chart
  const last6 = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setMonth(d.getMonth() - (5 - i));
    const my = getMonthYear(d);
    const txs = allTransactions.filter(t => t.timestamp?.startsWith(my));
    return {
      month: d.toLocaleDateString("en-US", { month: "short" }),
      income: txs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0),
      expense: txs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0),
    };
  });

  if (!user) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "#0a0a0f" }}>
      <div className="w-6 h-6 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
    </div>
  );

  return (
    <div className="min-h-screen" style={{ background: "#0a0a0f" }}>

      {/* Top Nav */}
      <nav className="sticky top-0 z-40 flex items-center justify-between px-6 py-4" style={{ background: "rgba(10,10,15,0.9)", backdropFilter: "blur(12px)", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center text-sm" style={{ background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}>💸</div>
          <span className="font-bold text-white">SpendSense</span>
        </div>

        {/* Tabs */}
        <div className="hidden md:flex items-center gap-1 px-2 py-1 rounded-xl" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>
          {TABS.map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className="px-4 py-1.5 rounded-lg text-sm font-medium transition-all"
              style={activeTab === tab ? { background: "linear-gradient(135deg, #6366f1, #8b5cf6)", color: "white" } : { color: "#64748b" }}>
              {tab}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          {/* Month nav */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>
            <button onClick={() => setMonthYear(navigateMonth(monthYear, -1))} className="text-slate-400 hover:text-white transition-colors">‹</button>
            <span className="text-sm font-medium text-white w-28 text-center">{getMonthLabel(monthYear)}</span>
            <button onClick={() => setMonthYear(navigateMonth(monthYear, 1))} className="text-slate-400 hover:text-white transition-colors">›</button>
          </div>
          <button onClick={() => supabase.auth.signOut().then(() => router.push("/"))}
            className="text-xs px-3 py-1.5 rounded-lg transition-all hover:bg-white/5"
            style={{ border: "1px solid rgba(255,255,255,0.08)", color: "#64748b" }}>
            Sign out
          </button>
        </div>
      </nav>

      {/* Mobile tabs */}
      <div className="md:hidden flex overflow-x-auto gap-1 px-4 py-3 border-b" style={{ borderColor: "rgba(255,255,255,0.05)" }}>
        {TABS.map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className="flex-shrink-0 px-4 py-1.5 rounded-lg text-sm font-medium transition-all"
            style={activeTab === tab ? { background: "linear-gradient(135deg, #6366f1, #8b5cf6)", color: "white" } : { color: "#64748b", background: "rgba(255,255,255,0.03)" }}>
            {tab}
          </button>
        ))}
      </div>

      <div className="max-w-7xl mx-auto px-4 md:px-6 py-6">

        {/* ── OVERVIEW TAB ── */}
        {activeTab === "Overview" && (
          <div className="space-y-6 fade-in">
            {/* Summary cards */}
            <div className="grid grid-cols-3 gap-4">
              {[
                { label: "Income", value: totalIncome, color: "#10b981", icon: "↑" },
                { label: "Expenses", value: totalExpense, color: "#ef4444", icon: "↓" },
                { label: "Balance", value: balance, color: balance >= 0 ? "#6366f1" : "#ef4444", icon: "=" },
              ].map(s => (
                <div key={s.label} className="glass rounded-2xl p-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-medium" style={{ color: "#64748b" }}>{s.label}</span>
                    <span className="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold" style={{ background: `${s.color}20`, color: s.color }}>{s.icon}</span>
                  </div>
                  <p className="text-2xl font-bold" style={{ color: s.color }}>{formatCurrency(s.value)}</p>
                </div>
              ))}
            </div>

            {/* AI Insight */}
            {insight && (
              <div className="glass rounded-2xl p-5 flex items-start gap-4" style={{ borderColor: "rgba(99,102,241,0.2)", background: "rgba(99,102,241,0.05)" }}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: "rgba(99,102,241,0.15)" }}>🧠</div>
                <div>
                  <p className="text-xs font-medium mb-1" style={{ color: "#6366f1" }}>AI Insight</p>
                  <p className="text-sm text-white">{insight}</p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Donut chart */}
              <div className="glass rounded-2xl p-6">
                <h3 className="font-semibold text-white mb-6">Spending by Category</h3>
                {categorySpend.length === 0 ? (
                  <div className="h-48 flex items-center justify-center" style={{ color: "#475569" }}>No expenses this month</div>
                ) : (
                  <div className="flex items-center gap-6">
                    <ResponsiveContainer width={160} height={160}>
                      <PieChart>
                        <Pie data={categorySpend} cx="50%" cy="50%" innerRadius={45} outerRadius={75} dataKey="spent" paddingAngle={2}>
                          {categorySpend.map((c, i) => <Cell key={i} fill={c.color} />)}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="flex-1 space-y-2">
                      {categorySpend.map(c => (
                        <div key={c.id} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full" style={{ background: c.color }} />
                            <span className="text-xs" style={{ color: "#94a3b8" }}>{c.name}</span>
                          </div>
                          <span className="text-xs font-medium text-white">{formatCurrency(c.spent)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Recent transactions */}
              <div className="glass rounded-2xl p-6">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="font-semibold text-white">Recent</h3>
                  <button onClick={() => setActiveTab("Records")} className="text-xs" style={{ color: "#6366f1" }}>See all →</button>
                </div>
                <div className="space-y-3">
                  {transactions.slice(0, 6).map(t => {
                    const cat = getCategoryById(t.category);
                    return (
                      <div key={t.transactionId} className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl flex items-center justify-center text-base flex-shrink-0" style={{ background: `${cat.color}15` }}>
                          {cat.icon}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-white truncate">{t.merchant || t.note || cat.name}</p>
                          <p className="text-xs" style={{ color: "#475569" }}>{new Date(t.timestamp).toLocaleDateString()}</p>
                        </div>
                        <span className={`text-sm font-semibold ${t.type === "income" ? "text-emerald-400" : "text-red-400"}`}>
                          {t.type === "income" ? "+" : "-"}{formatCurrency(t.amount)}
                        </span>
                      </div>
                    );
                  })}
                  {transactions.length === 0 && <p className="text-center text-sm py-4" style={{ color: "#475569" }}>No transactions this month</p>}
                </div>
              </div>
            </div>

            {/* AI Predictions */}
            {Object.keys(prediction).length > 0 && (
              <div className="glass rounded-2xl p-6">
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: "rgba(139,92,246,0.15)" }}>🔮</div>
                  <div>
                    <h3 className="font-semibold text-white">Next Month Prediction</h3>
                    <p className="text-xs" style={{ color: "#64748b" }}>Based on your last 3 months</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {Object.entries(prediction).slice(0, 8).map(([cat, amt]) => {
                    const c = getCategoryById(cat);
                    return (
                      <div key={cat} className="rounded-xl p-3" style={{ background: "rgba(255,255,255,0.03)" }}>
                        <div className="text-lg mb-1">{c.icon}</div>
                        <p className="text-xs mb-1" style={{ color: "#64748b" }}>{c.name}</p>
                        <p className="text-sm font-bold text-white">{formatCurrency(amt)}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── RECORDS TAB ── */}
        {activeTab === "Records" && (
          <div className="space-y-4 fade-in">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Transactions</h2>
              <div className="flex gap-2">
                <input type="file" accept="image/*" ref={fileRef} onChange={handleScanUpload} className="hidden" />
                <button onClick={() => fileRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all hover:opacity-90"
                  style={{ background: "rgba(16,185,129,0.1)", color: "#34d399", border: "1px solid rgba(16,185,129,0.2)" }}>
                  📸 Scan Receipt
                </button>
                <button onClick={() => setShowAddModal(true)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
                  style={{ background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}>
                  + Add
                </button>
              </div>
            </div>

            {Object.keys(grouped).length === 0 ? (
              <div className="glass rounded-2xl p-16 text-center">
                <p className="text-4xl mb-4">💸</p>
                <p className="text-white font-medium mb-2">No transactions yet</p>
                <p className="text-sm mb-6" style={{ color: "#64748b" }}>Add your first transaction or scan a receipt</p>
                <button onClick={() => setShowAddModal(true)}
                  className="px-6 py-2.5 rounded-xl text-sm font-semibold text-white"
                  style={{ background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}>
                  Add Transaction
                </button>
              </div>
            ) : (
              Object.entries(grouped).sort((a, b) => new Date(b[0]).getTime() - new Date(a[0]).getTime()).map(([date, txs]) => (
                <div key={date}>
                  <p className="text-xs font-semibold mb-2 px-1" style={{ color: "#475569" }}>{date}</p>
                  <div className="glass rounded-2xl overflow-hidden">
                    {txs.map((t, i) => {
                      const cat = getCategoryById(t.category);
                      return (
                        <div key={t.transactionId} className={`flex items-center gap-4 p-4 transition-colors hover:bg-white/[0.02] ${i < txs.length - 1 ? "border-b" : ""}`}
                          style={{ borderColor: "rgba(255,255,255,0.04)" }}>
                          <div className="w-10 h-10 rounded-xl flex items-center justify-center text-lg flex-shrink-0" style={{ background: `${cat.color}15` }}>
                            {cat.icon}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-white truncate">{t.merchant || t.note || cat.name}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: `${cat.color}15`, color: cat.color }}>{cat.name}</span>
                              <span className="text-xs" style={{ color: "#475569" }}>{t.account}</span>
                              {t.items && <span className="text-xs" style={{ color: "#475569" }}>{t.items.length} items</span>}
                            </div>
                          </div>
                          <div className="text-right">
                            <p className={`text-sm font-bold ${t.type === "income" ? "text-emerald-400" : "text-red-400"}`}>
                              {t.type === "income" ? "+" : "-"}{formatCurrency(t.amount)}
                            </p>
                            {t.tax && t.tax > 0 && <p className="text-xs" style={{ color: "#475569" }}>Tax: {formatCurrency(t.tax)}</p>}
                          </div>
                          <button onClick={() => deleteTransaction(t.transactionId)} className="text-slate-600 hover:text-red-400 transition-colors ml-2">×</button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ── ANALYSIS TAB ── */}
        {activeTab === "Analysis" && (
          <div className="space-y-6 fade-in">
            <h2 className="text-lg font-bold text-white">Analysis</h2>

            {/* Bar chart */}
            <div className="glass rounded-2xl p-6">
              <h3 className="font-semibold text-white mb-6">Income vs Expenses — Last 6 Months</h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={last6} barGap={4}>
                  <XAxis dataKey="month" tick={{ fill: "#475569", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "#475569", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `$${v}`} />
                  <Tooltip contentStyle={{ background: "#1a1a24", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 12, color: "#f1f5f9" }} formatter={(v: any) => formatCurrency(v)} />
                  <Bar dataKey="income" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expense" fill="#6366f1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
              <div className="flex gap-4 mt-2">
                <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-emerald-400" /><span className="text-xs" style={{ color: "#64748b" }}>Income</span></div>
                <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-indigo-400" /><span className="text-xs" style={{ color: "#64748b" }}>Expenses</span></div>
              </div>
            </div>

            {/* Category breakdown */}
            <div className="glass rounded-2xl p-6">
              <h3 className="font-semibold text-white mb-6">Category Breakdown — {getMonthLabel(monthYear)}</h3>
              {categorySpend.length === 0 ? (
                <p className="text-center py-8 text-sm" style={{ color: "#475569" }}>No expenses this month</p>
              ) : (
                <div className="space-y-4">
                  {categorySpend.sort((a, b) => b.spent - a.spent).map(c => {
                    const pct = totalExpense > 0 ? (c.spent / totalExpense) * 100 : 0;
                    return (
                      <div key={c.id}>
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-2">
                            <span>{c.icon}</span>
                            <span className="text-sm text-white">{c.name}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-xs" style={{ color: "#64748b" }}>{pct.toFixed(1)}%</span>
                            <span className="text-sm font-semibold text-white">{formatCurrency(c.spent)}</span>
                          </div>
                        </div>
                        <div className="h-1.5 rounded-full" style={{ background: "rgba(255,255,255,0.05)" }}>
                          <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: c.color }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── BUDGETS TAB ── */}
        {activeTab === "Budgets" && (
          <div className="space-y-6 fade-in">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Budgets — {getMonthLabel(monthYear)}</h2>
              <button onClick={() => budgetEdit ? saveBudgets() : setBudgetEdit(true)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
                style={{ background: budgetEdit ? "linear-gradient(135deg, #10b981, #06b6d4)" : "linear-gradient(135deg, #6366f1, #8b5cf6)" }}>
                {budgetEdit ? "Save Budgets" : "Edit Budgets"}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {CATEGORIES.filter(c => c.id !== "salary").map(cat => {
                const spent = transactions.filter(t => t.type === "expense" && t.category === cat.id).reduce((s, t) => s + t.amount, 0);
                const limit = budgets[cat.id] || 0;
                const pct = limit > 0 ? Math.min((spent / limit) * 100, 100) : 0;
                const over = limit > 0 && spent > limit;

                return (
                  <div key={cat.id} className="glass rounded-2xl p-5">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center text-lg" style={{ background: `${cat.color}15` }}>{cat.icon}</div>
                        <div>
                          <p className="text-sm font-medium text-white">{cat.name}</p>
                          <p className="text-xs" style={{ color: "#475569" }}>
                            {formatCurrency(spent)} {limit > 0 ? `/ ${formatCurrency(limit)}` : "— no limit set"}
                          </p>
                        </div>
                      </div>
                      {over && <span className="text-xs px-2 py-1 rounded-full font-medium" style={{ background: "rgba(239,68,68,0.1)", color: "#f87171" }}>Over!</span>}
                    </div>

                    {budgetEdit ? (
                      <input type="number" placeholder="Set limit..." value={budgetDraft[cat.id] || ""}
                        onChange={e => setBudgetDraft(p => ({ ...p, [cat.id]: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl text-sm text-white outline-none"
                        style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }} />
                    ) : limit > 0 ? (
                      <>
                        <div className="h-2 rounded-full mb-2" style={{ background: "rgba(255,255,255,0.06)" }}>
                          <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: over ? "#ef4444" : cat.color }} />
                        </div>
                        <p className="text-xs" style={{ color: "#475569" }}>
                          {over ? `${formatCurrency(spent - limit)} over budget` : `${formatCurrency(limit - spent)} remaining`}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs" style={{ color: "#334155" }}>No budget set for this category</p>
                    )}

                    {/* Prediction hint */}
                    {prediction[cat.id] && (
                      <p className="text-xs mt-2" style={{ color: "#6366f1" }}>
                        🔮 Predicted next month: {formatCurrency(prediction[cat.id])}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── ACCOUNTS TAB ── */}
        {activeTab === "Accounts" && (
          <div className="space-y-6 fade-in">
            <h2 className="text-lg font-bold text-white">Accounts</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {ACCOUNTS.map(acc => (
                <div key={acc.id} className="glass rounded-2xl p-5">
                  <div className="text-3xl mb-3">{acc.icon}</div>
                  <p className="text-sm font-medium text-white mb-1">{acc.name}</p>
                  <p className="text-xs" style={{ color: "#64748b" }}>
                    Spent: {formatCurrency(transactions.filter(t => t.type === "expense" && t.account === acc.id).reduce((s, t) => s + t.amount, 0))}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── ADD TRANSACTION MODAL ── */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.7)", backdropFilter: "blur(4px)" }}>
          <div className="w-full max-w-md rounded-2xl p-6 fade-in" style={{ background: "#111118", border: "1px solid rgba(255,255,255,0.08)" }}>
            <div className="flex items-center justify-between mb-6">
              <h3 className="font-semibold text-white">Add Transaction</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-500 hover:text-white">×</button>
            </div>

            {/* Type toggle */}
            <div className="flex gap-2 mb-5 p-1 rounded-xl" style={{ background: "rgba(255,255,255,0.04)" }}>
              {["expense", "income"].map(t => (
                <button key={t} onClick={() => setForm(f => ({ ...f, type: t }))}
                  className="flex-1 py-2 rounded-lg text-sm font-medium capitalize transition-all"
                  style={form.type === t ? { background: t === "expense" ? "#ef4444" : "#10b981", color: "white" } : { color: "#64748b" }}>
                  {t}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              <input type="number" placeholder="Amount ($)" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
                className="w-full px-4 py-3 rounded-xl text-white text-lg font-bold outline-none"
                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }} />
              <input type="text" placeholder="Merchant / Description" value={form.merchant} onChange={e => setForm(f => ({ ...f, merchant: e.target.value }))}
                className="w-full px-4 py-3 rounded-xl text-white text-sm outline-none"
                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }} />
              <div className="grid grid-cols-2 gap-3">
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                  className="px-4 py-3 rounded-xl text-sm outline-none"
                  style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", color: form.category === "auto" ? "#64748b" : "#f1f5f9" }}>
                  <option value="auto">🤖 Auto-detect</option>
                  {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
                </select>
                <select value={form.account} onChange={e => setForm(f => ({ ...f, account: e.target.value }))}
                  className="px-4 py-3 rounded-xl text-sm outline-none"
                  style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", color: "#f1f5f9" }}>
                  {ACCOUNTS.map(a => <option key={a.id} value={a.id}>{a.icon} {a.name}</option>)}
                </select>
              </div>
              <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                className="w-full px-4 py-3 rounded-xl text-sm outline-none"
                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", color: "#f1f5f9" }} />
            </div>

            <button onClick={addTransaction}
              className="w-full mt-5 py-3 rounded-xl font-semibold text-white transition-all hover:opacity-90"
              style={{ background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}>
              Add Transaction
            </button>
          </div>
        </div>
      )}

      {/* ── RECEIPT SCAN MODAL ── */}
      {showReceiptModal && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.7)", backdropFilter: "blur(4px)" }}>
          <div className="w-full max-w-lg rounded-2xl p-6 fade-in" style={{ background: "#111118", border: "1px solid rgba(255,255,255,0.08)" }}>
            <div className="flex items-center justify-between mb-6">
              <h3 className="font-semibold text-white">Receipt Scanner</h3>
              <button onClick={() => { setShowReceiptModal(false); setScanResult(null); }} className="text-slate-500 hover:text-white">×</button>
            </div>

            {scanLoading && (
              <div className="text-center py-12">
                <div className="w-12 h-12 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin mx-auto mb-4" />
                <p className="text-sm text-white mb-1">Gemini Vision AI analyzing...</p>
                <p className="text-xs" style={{ color: "#64748b" }}>Extracting all items, tax, and totals</p>
              </div>
            )}

            {scanResult && !scanLoading && (
              <div className="space-y-4">
                <div className="rounded-xl p-4" style={{ background: "rgba(255,255,255,0.03)" }}>
                  <div className="flex items-center justify-between mb-3">
                    <p className="font-semibold text-white text-lg">{scanResult.merchant}</p>
                    {scanResult.date && <p className="text-xs" style={{ color: "#64748b" }}>{scanResult.date}</p>}
                  </div>

                  {/* Line items */}
                  {scanResult.items && scanResult.items.length > 0 && (
                    <div className="space-y-1.5 mb-4">
                      <p className="text-xs font-medium mb-2" style={{ color: "#64748b" }}>Items ({scanResult.items.length})</p>
                      {scanResult.items.map((item: any, i: number) => (
                        <div key={i} className="flex items-center justify-between text-sm">
                          <span className="text-slate-300">{item.quantity > 1 ? `${item.quantity}x ` : ""}{item.name}</span>
                          <span className="text-white font-medium">{formatCurrency(item.price)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Totals */}
                  <div className="pt-3 space-y-1" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                    {scanResult.subtotal > 0 && (
                      <div className="flex justify-between text-sm">
                        <span style={{ color: "#64748b" }}>Subtotal</span>
                        <span style={{ color: "#94a3b8" }}>{formatCurrency(scanResult.subtotal)}</span>
                      </div>
                    )}
                    {scanResult.tax > 0 && (
                      <div className="flex justify-between text-sm">
                        <span style={{ color: "#64748b" }}>Tax</span>
                        <span style={{ color: "#94a3b8" }}>{formatCurrency(scanResult.tax)}</span>
                      </div>
                    )}
                    {scanResult.discount > 0 && (
                      <div className="flex justify-between text-sm">
                        <span style={{ color: "#64748b" }}>Discount</span>
                        <span className="text-emerald-400">-{formatCurrency(scanResult.discount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-base pt-1">
                      <span className="text-white">Total</span>
                      <span className="text-white">{formatCurrency(scanResult.total)}</span>
                    </div>
                  </div>
                </div>

                <button onClick={logScannedReceipt}
                  className="w-full py-3 rounded-xl font-semibold text-white transition-all hover:opacity-90"
                  style={{ background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}>
                  Log This Receipt
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}