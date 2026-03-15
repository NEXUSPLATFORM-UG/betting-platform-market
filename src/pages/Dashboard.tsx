import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { useAuth } from "@/contexts/AuthContext";
import { calculateCashout, fetchMatchResult, MatchResult } from "@/lib/betSettlement";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { livraDeposit, livraWithdraw, pollLivraStatus, formatPhoneToInternational } from "@/lib/livra";
import {
  LayoutDashboard, Wallet, TicketCheck, ArrowLeftRight, Settings,
  ArrowDownToLine, ArrowUpFromLine, Eye, Trash2, ChevronLeft,
  Bell, Shield, UserCog, KeyRound, AlertTriangle, Ban, Loader2
} from "lucide-react";

const statusColor: Record<string, string> = {
  pending: "bg-accent text-accent-foreground",
  won: "bg-[hsl(var(--success))] text-[hsl(var(--success-foreground))]",
  lost: "bg-destructive text-destructive-foreground",
  cashout: "bg-accent text-accent-foreground",
};

const Dashboard = () => {
  const {
    isLoggedIn, profile, balance, bonusBalance, bets, transactions, loading,
    deposit, withdraw, deleteBet, changePassword, resetPassword,
    updateProfile, deleteAccount, logout, user, cashoutBet
  } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("overview");
  const [depositOpen, setDepositOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [ticketOpen, setTicketOpen] = useState<string | null>(null);
  const [betFilter, setBetFilter] = useState("all");
  const [betType, setBetType] = useState("sportbook");
  const [cashingOut, setCashingOut] = useState(false);
  const [liveScores, setLiveScores] = useState<Record<number, MatchResult>>({});

  // Deposit state
  const [depositAmount, setDepositAmount] = useState("");
  const [depositPhone, setDepositPhone] = useState("");
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositStatus, setDepositStatus] = useState("");

  // Withdraw state
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawPhone, setWithdrawPhone] = useState("");
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [withdrawStatus, setWithdrawStatus] = useState("");

  // Settings state
  const [settingsName, setSettingsName] = useState(profile?.fullName || "");
  const [settingsPhone, setSettingsPhone] = useState(profile?.phone || "");
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [deletePw, setDeletePw] = useState("");
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // Settlement polling is now handled globally in AuthContext - no need here

  // Redirect if not logged in
  useEffect(() => {
    if (!loading && !isLoggedIn) navigate("/");
  }, [loading, isLoggedIn, navigate]);

  // Fetch live scores for the selected ticket
  useEffect(() => {
    const ticket = bets.find(b => b.id === ticketOpen);
    if (!ticket) { setLiveScores({}); return; }
    let cancelled = false;

    const fetchScores = async () => {
      const scores: Record<number, MatchResult> = {};
      for (const m of ticket.matches) {
        if (m.matchId) {
          const result = await fetchMatchResult(m.matchId);
          if (result && !cancelled) scores[m.matchId] = result;
        }
      }
      if (!cancelled) setLiveScores(scores);
    };

    fetchScores();
    const interval = setInterval(fetchScores, 30_000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [ticketOpen]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="animate-spin text-muted-foreground" size={32} />
      </div>
    );
  }

  if (!isLoggedIn) return null;

  const filteredBets = bets
    .filter(b => betFilter === "all" || b.status === betFilter)
    .filter(b => b.type === betType);

  const selectedTicket = bets.find(b => b.id === ticketOpen);

  // Calculate cashout for selected ticket
  const cashoutAmount = selectedTicket && selectedTicket.status === "pending"
    ? calculateCashout(selectedTicket.stake, selectedTicket.matches)
    : 0;

  const handleDeposit = async () => {
    const amt = Number(depositAmount);
    if (!amt || amt <= 0) { toast.error("Enter a valid amount"); return; }
    if (!depositPhone) { toast.error("Enter your phone number"); return; }

    const formatted = formatPhoneToInternational(depositPhone);
    if (!/^\+256\d{9}$/.test(formatted)) {
      toast.error("Invalid phone number. Use format: 07XXXXXXXX");
      return;
    }

    setDepositLoading(true);
    setDepositStatus("Initiating payment...");
    try {
      const initRes = await livraDeposit(depositPhone, amt, "BetMali Deposit");
      if (!initRes.success || !initRes.internal_reference) {
        toast.error(initRes.message || "Failed to initiate deposit");
        setDepositLoading(false);
        setDepositStatus("");
        return;
      }

      setDepositStatus("Waiting for mobile money confirmation... Check your phone.");
      toast.info("Please approve the payment on your phone");

      const { promise } = pollLivraStatus(
        initRes.internal_reference,
        (res) => {
          if (res.request_status === "pending") {
            setDepositStatus("Waiting for confirmation...");
          }
        },
        5000,
        60
      );

      const finalRes = await promise;

      if (finalRes.request_status === "success" || finalRes.status === "success") {
        await deposit(amt, formatted);
        toast.success(`Deposited UGX ${amt.toLocaleString()} successfully!`);
        setDepositOpen(false);
        setDepositAmount("");
        setDepositPhone("");
        setDepositStatus("");
      } else {
        toast.error(finalRes.message || "Payment failed or timed out");
        setDepositStatus("");
      }
    } catch (e: any) {
      toast.error(e.message || "Deposit failed");
      setDepositStatus("");
    } finally {
      setDepositLoading(false);
    }
  };

  const handleWithdraw = async () => {
    const amt = Number(withdrawAmount);
    if (!amt || amt <= 0) { toast.error("Enter a valid amount"); return; }
    if (!withdrawPhone) { toast.error("Enter your phone number"); return; }
    if (amt > balance) { toast.error("Insufficient balance"); return; }

    const formatted = formatPhoneToInternational(withdrawPhone);
    if (!/^\+256\d{9}$/.test(formatted)) {
      toast.error("Invalid phone number. Use format: 07XXXXXXXX");
      return;
    }

    setWithdrawLoading(true);
    setWithdrawStatus("Initiating withdrawal...");
    try {
      const initRes = await livraWithdraw(withdrawPhone, amt, "BetMali Withdrawal");
      if (!initRes.success || !initRes.internal_reference) {
        toast.error(initRes.message || "Failed to initiate withdrawal");
        setWithdrawLoading(false);
        setWithdrawStatus("");
        return;
      }

      setWithdrawStatus("Processing withdrawal...");

      const { promise } = pollLivraStatus(
        initRes.internal_reference,
        (res) => {
          if (res.request_status === "pending") {
            setWithdrawStatus("Processing...");
          }
        },
        5000,
        60
      );

      const finalRes = await promise;

      if (finalRes.request_status === "success" || finalRes.status === "success") {
        await withdraw(amt, formatted);
        toast.success(`Withdrawn UGX ${amt.toLocaleString()} successfully!`);
        setWithdrawOpen(false);
        setWithdrawAmount("");
        setWithdrawPhone("");
        setWithdrawStatus("");
      } else {
        toast.error(finalRes.message || "Withdrawal failed or timed out");
        setWithdrawStatus("");
      }
    } catch (e: any) {
      toast.error(e.message || "Withdrawal failed");
      setWithdrawStatus("");
    } finally {
      setWithdrawLoading(false);
    }
  };

  const handleDeleteBet = async (id: string) => {
    try {
      await deleteBet(id);
      setTicketOpen(null);
      toast.success("Bet deleted");
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const handleCashout = async () => {
    if (!selectedTicket) return;
    setCashingOut(true);
    try {
      await cashoutBet(selectedTicket.id);
      toast.success(`Cashed out UGX ${cashoutAmount.toLocaleString()} successfully!`);
      setTicketOpen(null);
    } catch (e: any) {
      toast.error(e.message || "Cashout failed");
    } finally {
      setCashingOut(false);
    }
  };

  const handleSaveProfile = async () => {
    setSettingsLoading(true);
    try {
      await updateProfile({ fullName: settingsName, phone: settingsPhone });
      toast.success("Profile updated!");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSettingsLoading(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPw || !newPw) { toast.error("Fill in all password fields"); return; }
    if (newPw !== confirmPw) { toast.error("Passwords don't match"); return; }
    if (newPw.length < 6) { toast.error("Password must be at least 6 characters"); return; }
    setSettingsLoading(true);
    try {
      await changePassword(currentPw, newPw);
      toast.success("Password changed!");
      setCurrentPw(""); setNewPw(""); setConfirmPw("");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSettingsLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!user?.email) return;
    try {
      await resetPassword(user.email);
      toast.success("Password reset email sent!");
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const handleDeleteAccount = async () => {
    if (!deletePw) { toast.error("Enter your password to confirm"); return; }
    setSettingsLoading(true);
    try {
      await deleteAccount(deletePw);
      toast.success("Account deleted");
      navigate("/");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSettingsLoading(false);
      setDeleteConfirmOpen(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <div className="pt-[90px] md:pt-[72px] max-w-5xl mx-auto px-3 md:px-4 pb-20 md:pb-10">
        <button onClick={() => navigate("/")} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4 cursor-pointer">
          <ChevronLeft size={16} /> Back to Home
        </button>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="w-full flex bg-secondary rounded-lg h-auto p-1 gap-0.5 flex-wrap">
            {[
              { val: "overview", icon: LayoutDashboard, label: "Overview" },
              { val: "wallet", icon: Wallet, label: "Wallet" },
              { val: "mybets", icon: TicketCheck, label: "Bets" },
              { val: "transactions", icon: ArrowLeftRight, label: "History" },
              { val: "settings", icon: Settings, label: "Settings" },
            ].map(t => (
              <TabsTrigger key={t.val} value={t.val} className="flex-1 gap-1 text-[9px] md:text-xs py-2 md:py-2.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground rounded-md text-secondary-foreground">
                <t.icon size={12} className="md:hidden" />
                <t.icon size={14} className="hidden md:block" />
                <span className="hidden sm:inline">{t.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>

          {/* OVERVIEW */}
          <TabsContent value="overview" className="mt-4 md:mt-6 space-y-4">
            <div className="grid grid-cols-3 gap-2 md:gap-4">
              <div className="bg-card rounded-xl p-3 md:p-5 border border-border">
                <p className="text-[9px] md:text-xs text-muted-foreground">Balance</p>
                <p className="text-sm md:text-2xl font-bold text-foreground">UGX {balance.toLocaleString()}</p>
                {bonusBalance > 0 && (
                  <p className="text-[9px] text-accent font-bold mt-0.5">+ {bonusBalance.toLocaleString()} bonus</p>
                )}
              </div>
              <div className="bg-card rounded-xl p-3 md:p-5 border border-border">
                <p className="text-[9px] md:text-xs text-muted-foreground">Pending</p>
                <p className="text-sm md:text-2xl font-bold text-accent">{bets.filter(b => b.status === "pending").length}</p>
              </div>
              <div className="bg-card rounded-xl p-3 md:p-5 border border-border">
                <p className="text-[9px] md:text-xs text-muted-foreground">Won</p>
                <p className="text-sm md:text-2xl font-bold text-[hsl(var(--success))]">{bets.filter(b => b.status === "won").length}</p>
              </div>
            </div>
            <div className="bg-card rounded-xl p-4 md:p-5 border border-border">
              <h3 className="font-semibold text-foreground mb-3 text-sm md:text-base">Recent Activity</h3>
              {transactions.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No activity yet</p>}
              {transactions.slice(0, 5).map(tx => (
                <div key={tx.id} className="flex justify-between py-2 border-b border-border last:border-0 text-xs md:text-sm">
                  <span className="text-foreground">{tx.type}</span>
                  <span className={tx.amount > 0 ? "text-[hsl(var(--success))] font-semibold" : "text-destructive font-semibold"}>
                    {tx.amount > 0 ? "+" : ""}{tx.amount.toLocaleString()} UGX
                  </span>
                </div>
              ))}
            </div>
          </TabsContent>

          {/* WALLET */}
          <TabsContent value="wallet" className="mt-4 md:mt-6 space-y-4">
            <div className="bg-card rounded-xl p-5 md:p-6 border border-border text-center">
              <p className="text-xs text-muted-foreground">Available Balance</p>
              <p className="text-2xl md:text-3xl font-bold text-foreground mt-1">UGX {balance.toLocaleString()}</p>
              {bonusBalance > 0 && (
                <div className="mt-1.5 inline-flex items-center gap-1 bg-accent/15 border border-accent/30 rounded-full px-2.5 py-0.5">
                  <span className="text-[10px] font-black text-accent uppercase">Free Bet</span>
                  <span className="text-[11px] font-bold text-accent">{bonusBalance.toLocaleString()} UGX</span>
                </div>
              )}
              <div className="flex gap-2 md:gap-3 justify-center mt-5">
                <Button onClick={() => setDepositOpen(true)} size="sm" className="gap-1.5 bg-[hsl(var(--success))] hover:bg-[hsl(var(--success))]/90 text-[hsl(var(--success-foreground))]">
                  <ArrowDownToLine size={14} /> Deposit
                </Button>
                <Button onClick={() => setWithdrawOpen(true)} variant="destructive" size="sm" className="gap-1.5">
                  <ArrowUpFromLine size={14} /> Withdraw
                </Button>
              </div>
            </div>
          </TabsContent>

          {/* MY BETS */}
          <TabsContent value="mybets" className="mt-4 md:mt-6 space-y-4">
            <div className="flex gap-2 flex-wrap">
              {["sportbook", "virtual"].map(t => (
                <Button key={t} size="sm" variant={betType === t ? "default" : "outline"} onClick={() => setBetType(t)} className="capitalize text-xs">
                  {t === "sportbook" ? "Sportbook" : "Virtual"}
                </Button>
              ))}
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {["all", "pending", "won", "lost"].map(f => (
                <Button key={f} size="sm" variant={betFilter === f ? "default" : "outline"} onClick={() => setBetFilter(f)} className="capitalize text-[10px] md:text-xs px-2 md:px-3">
                  {f}
                </Button>
              ))}
            </div>
            <div className="space-y-2">
              {filteredBets.length === 0 && <p className="text-sm text-muted-foreground text-center py-8">No bets found</p>}
              {filteredBets.map(bet => (
                <div key={bet.id} onClick={() => setTicketOpen(bet.id)} className="bg-card rounded-lg border border-border p-3 md:p-4 flex justify-between items-center cursor-pointer hover:border-primary/30 transition-colors">
                  <div>
                    <p className="font-semibold text-foreground text-xs md:text-sm">BET#{bet.id.slice(-4)}</p>
                    <p className="text-[10px] md:text-xs text-muted-foreground">{bet.date} · {bet.matches.length} match(es)</p>
                  </div>
                  <div className="flex items-center gap-2 md:gap-3">
                    <p className="text-[10px] md:text-xs text-muted-foreground">Stake: {bet.stake.toLocaleString()}</p>
                    <span className={`text-[9px] md:text-[10px] font-bold px-1.5 md:px-2 py-0.5 md:py-1 rounded-full uppercase ${statusColor[bet.status]}`}>{bet.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>

          {/* TRANSACTIONS */}
          <TabsContent value="transactions" className="mt-4 md:mt-6">
            <div className="bg-card rounded-xl border border-border overflow-hidden">
              <div className="grid grid-cols-4 md:grid-cols-5 text-[9px] md:text-xs font-semibold text-muted-foreground bg-muted/50 px-3 md:px-4 py-2 md:py-3">
                <span className="hidden md:block">ID</span><span>Type</span><span>Amount</span><span>Date</span><span>Status</span>
              </div>
              {transactions.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-8">No transactions yet</p>
              )}
              {transactions.map(tx => (
                <div key={tx.id} className="grid grid-cols-4 md:grid-cols-5 text-[10px] md:text-sm px-3 md:px-4 py-2 md:py-3 border-t border-border">
                  <span className="hidden md:block text-foreground font-mono text-xs">{tx.id.slice(-6)}</span>
                  <span className="text-foreground">{tx.type}</span>
                  <span className={tx.amount > 0 ? "text-[hsl(var(--success))] font-semibold" : "text-destructive font-semibold"}>
                    {tx.amount > 0 ? "+" : ""}{tx.amount.toLocaleString()}
                  </span>
                  <span className="text-muted-foreground">{tx.date}</span>
                  <span className="text-[hsl(var(--success))]">{tx.status}</span>
                </div>
              ))}
            </div>
          </TabsContent>

          {/* SETTINGS */}
          <TabsContent value="settings" className="mt-4 md:mt-6 space-y-4">
            <div className="bg-card rounded-xl border border-border p-4 md:p-5 space-y-4">
              <h3 className="font-semibold text-foreground flex items-center gap-2 text-sm"><UserCog size={16} /> Profile</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                <div><Label className="text-xs text-muted-foreground">Full Name</Label><Input value={settingsName} onChange={e => setSettingsName(e.target.value)} className="mt-1" /></div>
                <div><Label className="text-xs text-muted-foreground">Email</Label><Input value={profile?.email || ""} disabled className="mt-1 opacity-60" /></div>
                <div><Label className="text-xs text-muted-foreground">Phone</Label><Input value={settingsPhone} onChange={e => setSettingsPhone(e.target.value)} className="mt-1" /></div>
              </div>
              <Button size="sm" onClick={handleSaveProfile} disabled={settingsLoading}>
                {settingsLoading ? "Saving..." : "Save Changes"}
              </Button>
            </div>
            <div className="bg-card rounded-xl border border-border p-4 md:p-5 space-y-3">
              <h3 className="font-semibold text-foreground flex items-center gap-2 text-sm"><Bell size={16} /> Notifications</h3>
              {["Email Notifications", "SMS Notifications", "Push Notifications", "Promotional Offers"].map(n => (
                <div key={n} className="flex justify-between items-center">
                  <span className="text-xs md:text-sm text-foreground">{n}</span>
                  <Switch defaultChecked={n.includes("Email")} />
                </div>
              ))}
            </div>
            <div className="bg-card rounded-xl border border-border p-4 md:p-5 space-y-4">
              <h3 className="font-semibold text-foreground flex items-center gap-2 text-sm"><Shield size={16} /> Security</h3>
              <div className="space-y-3">
                <div><Label className="text-xs text-muted-foreground">Current Password</Label><Input type="password" value={currentPw} onChange={e => setCurrentPw(e.target.value)} className="mt-1" /></div>
                <div><Label className="text-xs text-muted-foreground">New Password</Label><Input type="password" value={newPw} onChange={e => setNewPw(e.target.value)} className="mt-1" /></div>
                <div><Label className="text-xs text-muted-foreground">Confirm Password</Label><Input type="password" value={confirmPw} onChange={e => setConfirmPw(e.target.value)} className="mt-1" /></div>
                <div className="flex gap-2">
                  <Button size="sm" className="gap-1.5" onClick={handleChangePassword} disabled={settingsLoading}><KeyRound size={13} /> Change</Button>
                  <Button size="sm" variant="outline" onClick={handleResetPassword}>Reset</Button>
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl border border-destructive/30 p-4 md:p-5 space-y-3">
              <h3 className="font-semibold text-destructive flex items-center gap-2 text-sm"><AlertTriangle size={16} /> Danger Zone</h3>
              <Button size="sm" variant="destructive" className="gap-1.5" onClick={() => setDeleteConfirmOpen(true)}>
                <Ban size={13} /> Delete Account
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Deposit Modal */}
      <Dialog open={depositOpen} onOpenChange={(o) => { if (!depositLoading) { setDepositOpen(o); setDepositStatus(""); } }}>
        <DialogContent className="bg-card max-w-sm">
          <DialogHeader><DialogTitle className="text-foreground text-sm md:text-base">Deposit via Mobile Money</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label className="text-xs text-muted-foreground">Amount (UGX)</Label><Input type="number" value={depositAmount} onChange={e => setDepositAmount(e.target.value)} placeholder="Enter amount" className="mt-1" /></div>
            <div className="flex gap-1 flex-wrap">
              {[5000, 10000, 20000, 50000, 100000].map(a => (
                <Button key={a} size="sm" variant="outline" className="text-[10px] md:text-xs px-2" onClick={() => setDepositAmount(String(a))}>{a.toLocaleString()}</Button>
              ))}
            </div>
            <div><Label className="text-xs text-muted-foreground">Phone Number</Label><Input value={depositPhone} onChange={e => setDepositPhone(e.target.value)} placeholder="07XXXXXXXX" className="mt-1" /></div>
            {depositStatus && (
              <div className="flex items-center gap-2 text-xs text-accent bg-accent/10 rounded-md p-2">
                <Loader2 size={12} className="animate-spin" />
                {depositStatus}
              </div>
            )}
            <Button onClick={handleDeposit} disabled={depositLoading} className="w-full bg-[hsl(var(--success))] hover:bg-[hsl(var(--success))]/90 text-[hsl(var(--success-foreground))]">
              {depositLoading ? <><Loader2 size={14} className="animate-spin mr-2" />Processing...</> : "Confirm Deposit"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Withdraw Modal */}
      <Dialog open={withdrawOpen} onOpenChange={(o) => { if (!withdrawLoading) { setWithdrawOpen(o); setWithdrawStatus(""); } }}>
        <DialogContent className="bg-card max-w-sm">
          <DialogHeader><DialogTitle className="text-foreground text-sm md:text-base">Withdraw to Mobile Money</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label className="text-xs text-muted-foreground">Amount (UGX)</Label><Input type="number" value={withdrawAmount} onChange={e => setWithdrawAmount(e.target.value)} placeholder="Enter amount" className="mt-1" /></div>
            <p className="text-[10px] md:text-xs text-muted-foreground">Available: UGX {balance.toLocaleString()}</p>
            <div><Label className="text-xs text-muted-foreground">Phone Number</Label><Input value={withdrawPhone} onChange={e => setWithdrawPhone(e.target.value)} placeholder="07XXXXXXXX" className="mt-1" /></div>
            {withdrawStatus && (
              <div className="flex items-center gap-2 text-xs text-accent bg-accent/10 rounded-md p-2">
                <Loader2 size={12} className="animate-spin" />
                {withdrawStatus}
              </div>
            )}
            <Button onClick={handleWithdraw} disabled={withdrawLoading} variant="destructive" className="w-full">
              {withdrawLoading ? <><Loader2 size={14} className="animate-spin mr-2" />Processing...</> : "Confirm Withdrawal"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Ticket Preview Modal */}
      <Dialog open={!!ticketOpen} onOpenChange={() => setTicketOpen(null)}>
        <DialogContent className="bg-card max-w-[95vw] md:max-w-md mx-auto max-h-[80vh] overflow-y-auto p-3 md:p-6">
          <DialogHeader><DialogTitle className="text-foreground text-xs md:text-sm">BET#{selectedTicket?.id.slice(-4)}</DialogTitle></DialogHeader>
          {selectedTicket && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5 text-[10px] md:text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase ${statusColor[selectedTicket.status]}`}>{selectedTicket.status}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Odds</span>
                  <span className="font-semibold text-foreground">{selectedTicket.totalOdds.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Stake</span>
                  <span className="font-semibold text-foreground">{selectedTicket.stake.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Win</span>
                  <span className="font-semibold text-accent">{selectedTicket.potentialWin.toLocaleString()}</span>
                </div>
              </div>
              <div className="border-t border-border pt-2 space-y-1">
                <p className="text-[9px] md:text-[10px] font-semibold text-muted-foreground">Matches</p>
                {selectedTicket.matches.map((m, i) => {
                  const score = m.matchId ? liveScores[m.matchId] : null;
                  return (
                    <div key={i} className="bg-muted/50 rounded p-1.5 md:p-2 text-[10px] md:text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-foreground font-medium truncate mr-1">{m.team1} v {m.team2}</span>
                        <span className={`text-[8px] font-bold px-1 py-0.5 rounded-full uppercase flex-shrink-0 ${statusColor[m.status] || statusColor.pending}`}>{m.status}</span>
                      </div>
                      {score && (
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[9px] font-bold text-accent">{score.homeScore} - {score.awayScore}</span>
                          <span className="text-[8px] text-muted-foreground capitalize">{score.matchStatus}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-[9px] text-muted-foreground mt-0.5">
                        <span className="truncate mr-1">{m.selection}</span>
                        <span className="flex-shrink-0">{m.odds}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex gap-1.5 pt-1">
                {selectedTicket.status === "pending" && cashoutAmount > 0 && (
                  <Button
                    size="sm"
                    className="flex-1 h-8 text-[10px] md:text-xs bg-accent text-accent-foreground hover:bg-accent/90"
                    onClick={handleCashout}
                    disabled={cashingOut}
                  >
                    {cashingOut ? (
                      <><Loader2 size={11} className="animate-spin mr-1" /> Cashing out...</>
                    ) : (
                      <><Eye size={11} className="mr-1" /> Cashout {cashoutAmount.toLocaleString()} UGX</>
                    )}
                  </Button>
                )}
                {(selectedTicket.status === "won" || selectedTicket.status === "lost") && (
                  <Button size="sm" variant="destructive" className="flex-1 h-8 text-[10px] md:text-xs" onClick={() => handleDeleteBet(selectedTicket.id)}>
                    <Trash2 size={11} className="mr-1" /> Delete
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Account Confirmation */}
      <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <DialogContent className="bg-card max-w-sm">
          <DialogHeader><DialogTitle className="text-destructive text-sm">Delete Account</DialogTitle></DialogHeader>
          <p className="text-xs md:text-sm text-muted-foreground">This action is permanent. Enter your password to confirm.</p>
          <Input type="password" value={deletePw} onChange={e => setDeletePw(e.target.value)} placeholder="Enter password" />
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" size="sm" onClick={() => setDeleteConfirmOpen(false)}>Cancel</Button>
            <Button variant="destructive" className="flex-1" size="sm" onClick={handleDeleteAccount} disabled={settingsLoading}>
              {settingsLoading ? "Deleting..." : "Delete Forever"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Dashboard;
