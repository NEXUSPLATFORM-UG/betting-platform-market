import { useState, useEffect, useCallback } from "react";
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
import {
  LayoutDashboard, TicketCheck, Settings, Wallet,
  Eye, Trash2, ChevronLeft,
  Bell, Shield, UserCog, KeyRound, AlertTriangle, Ban, Loader2,
  ArrowDownToLine, ArrowUpFromLine, TrendingUp, TrendingDown, Clock
} from "lucide-react";

const PAYOUT_API = "https://function-bun-production-4110.up.railway.app";

const statusColor: Record<string, string> = {
  pending: "bg-accent text-accent-foreground",
  won: "bg-[hsl(var(--success))] text-[hsl(var(--success-foreground))]",
  lost: "bg-destructive text-destructive-foreground",
  cashout: "bg-accent text-accent-foreground",
};

const txIcon = (type: string) => {
  if (type === "Deposit") return <ArrowDownToLine size={13} className="text-[hsl(var(--success))]" />;
  if (type === "Withdrawal") return <ArrowUpFromLine size={13} className="text-destructive" />;
  if (type?.includes("Bet") || type?.includes("Win")) return <TicketCheck size={13} className="text-accent" />;
  return <Clock size={13} className="text-muted-foreground" />;
};

const Dashboard = () => {
  const {
    isLoggedIn, profile, bets, loading, balance, bonusBalance, transactions,
    deleteBet, changePassword, resetPassword,
    updateProfile, deleteAccount, user, cashoutBet, withdraw
  } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("overview");
  const [ticketOpen, setTicketOpen] = useState<string | null>(null);
  const [betFilter, setBetFilter] = useState("all");
  const [betType, setBetType] = useState("sportbook");
  const [cashingOut, setCashingOut] = useState(false);
  const [liveScores, setLiveScores] = useState<Record<number, MatchResult>>({});

  // Deposit state
  const [depositOpen, setDepositOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState("");
  const [depositLoading, setDepositLoading] = useState(false);

  // Withdraw state
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawAcctNum, setWithdrawAcctNum] = useState("");
  const [withdrawAcctName, setWithdrawAcctName] = useState("");
  const [withdrawBankCode, setWithdrawBankCode] = useState("");
  const [withdrawPhone, setWithdrawPhone] = useState(profile?.phone || "");
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [banks, setBanks] = useState<{ name: string; code: string }[]>([]);
  const [banksLoading, setBanksLoading] = useState(false);

  // Settings state
  const [settingsName, setSettingsName] = useState(profile?.fullName || "");
  const [settingsPhone, setSettingsPhone] = useState(profile?.phone || "");
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [deletePw, setDeletePw] = useState("");
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  useEffect(() => {
    if (!loading && !isLoggedIn) navigate("/");
  }, [loading, isLoggedIn, navigate]);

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

  const fetchBanks = useCallback(async () => {
    if (banks.length > 0) return;
    setBanksLoading(true);
    try {
      const res = await fetch(`${PAYOUT_API}/banks`);
      const data = await res.json();
      const list = Array.isArray(data) ? data : (data?.data ?? []);
      setBanks(list.map((b: any) => ({ name: b.name || b.bankName, code: b.code || b.bankCode })));
    } catch {
      toast.error("Could not load banks list");
    } finally {
      setBanksLoading(false);
    }
  }, [banks.length]);

  useEffect(() => {
    if (withdrawOpen) {
      fetchBanks();
      setWithdrawPhone(profile?.phone || "");
    }
  }, [withdrawOpen]);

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
  const cashoutAmount = selectedTicket && selectedTicket.status === "pending"
    ? calculateCashout(selectedTicket.stake, selectedTicket.matches)
    : 0;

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

  const handleDeposit = async () => {
    const amount = parseInt(depositAmount);
    if (!amount || amount < 500) { toast.error("Minimum deposit is UGX 500"); return; }
    if (!user || !profile) return;
    setDepositLoading(true);
    try {
      const reference = `dep-${user.uid.slice(0, 8)}-${Date.now()}`;
      localStorage.setItem("pendingDepositRef", reference);
      localStorage.setItem("pendingDepositAmount", String(amount));

      const res = await fetch(`${PAYOUT_API}/payments/checkout/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          currency: "UGX",
          reference,
          customer: {
            name: profile.fullName || user.email?.split("@")[0] || "Customer",
            email: user.email || "user@betmali.com",
          },
          redirectUrl: `${window.location.origin}/payment-success`,
          feeBearer: "business",
          settlementDestination: "wallet",
          paymentMethods: ["card", "bank_transfer", "mobile_money"],
          metadata: { userId: user.uid },
        }),
      });
      const data = await res.json();
      const link = data?.fincra?.data?.link || data?.fincra?.link || data?.link || data?.data?.link;
      if (link) {
        window.location.href = link;
      } else {
        toast.error("Could not initiate payment. Please try again.");
        localStorage.removeItem("pendingDepositRef");
        localStorage.removeItem("pendingDepositAmount");
      }
    } catch (e: any) {
      toast.error(e.message || "Payment failed");
      localStorage.removeItem("pendingDepositRef");
      localStorage.removeItem("pendingDepositAmount");
    } finally {
      setDepositLoading(false);
    }
  };

  const handleWithdraw = async () => {
    const amount = parseInt(withdrawAmount);
    if (!amount || amount < 500) { toast.error("Minimum withdrawal is UGX 500"); return; }
    if (amount > balance) { toast.error("Insufficient balance"); return; }
    if (!withdrawAcctNum) { toast.error("Enter account number"); return; }
    if (!withdrawBankCode) { toast.error("Select a bank"); return; }
    if (!user || !profile) return;

    setWithdrawLoading(true);
    try {
      const reference = `wdw-${user.uid.slice(0, 8)}-${Date.now()}`;
      const res = await fetch(`${PAYOUT_API}/payouts/bank`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceCurrency: "UGX",
          destinationCurrency: "UGX",
          amount,
          description: "BetMali withdrawal",
          customerReference: reference,
          paymentScheme: "NIP",
          beneficiary: {
            name: withdrawAcctName || profile.fullName || "Customer",
            accountNumber: withdrawAcctNum,
            bankCode: withdrawBankCode,
            email: user.email || "",
            phoneNumber: withdrawPhone || profile.phone || "",
            country: "UG",
          },
        }),
      });
      const data = await res.json();
      if (data?.status === "success" || data?.fincra?.status === "success" || res.ok) {
        await withdraw(amount, `Bank (${withdrawBankCode})`);
        toast.success(`UGX ${amount.toLocaleString()} withdrawal initiated!`);
        setWithdrawOpen(false);
        setWithdrawAmount("");
        setWithdrawAcctNum("");
        setWithdrawBankCode("");
        setWithdrawAcctName("");
      } else {
        const msg = data?.message || data?.fincra?.message || "Withdrawal failed. Please try again.";
        toast.error(msg);
      }
    } catch (e: any) {
      toast.error(e.message || "Withdrawal failed");
    } finally {
      setWithdrawLoading(false);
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
          <TabsList className="w-full flex bg-secondary rounded-lg h-auto p-1 gap-0.5">
            {[
              { val: "overview", icon: LayoutDashboard, label: "Overview" },
              { val: "wallet", icon: Wallet, label: "Wallet" },
              { val: "mybets", icon: TicketCheck, label: "My Bets" },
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
            <div className="grid grid-cols-2 gap-2 md:gap-4">
              <div className="bg-card rounded-xl p-3 md:p-5 border border-border">
                <p className="text-[9px] md:text-xs text-muted-foreground">Pending Bets</p>
                <p className="text-sm md:text-2xl font-bold text-accent">{bets.filter(b => b.status === "pending").length}</p>
              </div>
              <div className="bg-card rounded-xl p-3 md:p-5 border border-border">
                <p className="text-[9px] md:text-xs text-muted-foreground">Won</p>
                <p className="text-sm md:text-2xl font-bold text-[hsl(var(--success))]">{bets.filter(b => b.status === "won").length}</p>
              </div>
            </div>
          </TabsContent>

          {/* WALLET */}
          <TabsContent value="wallet" className="mt-4 md:mt-6 space-y-4">
            {/* Balance card */}
            <div className="bg-primary rounded-2xl p-5 md:p-7 text-primary-foreground">
              <p className="text-[10px] md:text-xs opacity-70 mb-1">Total Balance</p>
              <p className="text-2xl md:text-4xl font-bold text-accent mb-1">
                UGX {(balance + bonusBalance).toLocaleString()}
              </p>
              {bonusBalance > 0 && (
                <p className="text-[10px] md:text-xs opacity-60">
                  Includes UGX {bonusBalance.toLocaleString()} bonus
                </p>
              )}
              <div className="flex gap-3 mt-5">
                <button
                  data-testid="button-deposit-wallet"
                  onClick={() => { setDepositAmount(""); setDepositOpen(true); }}
                  className="flex-1 flex items-center justify-center gap-1.5 bg-accent text-accent-foreground rounded-xl py-2.5 md:py-3 font-bold text-xs md:text-sm hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <ArrowDownToLine size={14} /> Deposit
                </button>
                <button
                  data-testid="button-withdraw-wallet"
                  onClick={() => { setWithdrawAmount(""); setWithdrawOpen(true); }}
                  className="flex-1 flex items-center justify-center gap-1.5 bg-secondary text-secondary-foreground border border-border rounded-xl py-2.5 md:py-3 font-bold text-xs md:text-sm hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <ArrowUpFromLine size={14} /> Withdraw
                </button>
              </div>
            </div>

            {/* Transactions */}
            <div className="bg-card rounded-xl border border-border p-4 md:p-5">
              <h3 className="font-semibold text-foreground text-sm mb-3">Transaction History</h3>
              {transactions.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-8">No transactions yet</p>
              ) : (
                <div className="space-y-2">
                  {transactions.map(tx => (
                    <div key={tx.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                          {txIcon(tx.type)}
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-foreground">{tx.type}</p>
                          <p className="text-[10px] text-muted-foreground">{tx.method} · {tx.date}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className={`text-xs font-bold ${tx.amount >= 0 ? "text-[hsl(var(--success))]" : "text-destructive"}`}>
                          {tx.amount >= 0 ? "+" : ""}UGX {Math.abs(tx.amount).toLocaleString()}
                        </p>
                        <span className="text-[9px] text-muted-foreground">{tx.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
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

      {/* Deposit Modal */}
      <Dialog open={depositOpen} onOpenChange={setDepositOpen}>
        <DialogContent className="bg-card max-w-sm">
          <DialogHeader><DialogTitle className="text-foreground text-sm flex items-center gap-2"><ArrowDownToLine size={16} className="text-accent" /> Deposit Funds</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="text-xs text-muted-foreground">Amount (UGX)</Label>
              <Input
                data-testid="input-deposit-amount"
                type="number"
                min={500}
                value={depositAmount}
                onChange={e => setDepositAmount(e.target.value)}
                placeholder="e.g. 5000"
                className="mt-1 text-sm"
              />
              <p className="text-[10px] text-muted-foreground mt-1">Minimum deposit: UGX 500</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {[1000, 5000, 10000, 50000].map(amt => (
                <button
                  key={amt}
                  onClick={() => setDepositAmount(String(amt))}
                  className="px-3 py-1 text-[10px] font-semibold bg-secondary text-secondary-foreground rounded-full hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                >
                  {amt.toLocaleString()}
                </button>
              ))}
            </div>
            <Button
              data-testid="button-confirm-deposit"
              className="w-full gap-2"
              onClick={handleDeposit}
              disabled={depositLoading || !depositAmount}
            >
              {depositLoading ? <><Loader2 size={14} className="animate-spin" /> Processing...</> : <><ArrowDownToLine size={14} /> Pay with Card / Bank Transfer</>}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Withdraw Modal */}
      <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <DialogContent className="bg-card max-w-sm max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="text-foreground text-sm flex items-center gap-2"><ArrowUpFromLine size={16} className="text-accent" /> Withdraw Funds</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs text-muted-foreground">Amount (UGX)</Label>
              <Input
                data-testid="input-withdraw-amount"
                type="number"
                min={500}
                value={withdrawAmount}
                onChange={e => setWithdrawAmount(e.target.value)}
                placeholder="e.g. 5000"
                className="mt-1 text-sm"
              />
              <p className="text-[10px] text-muted-foreground mt-1">Available: UGX {balance.toLocaleString()}</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Bank</Label>
              {banksLoading ? (
                <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground"><Loader2 size={12} className="animate-spin" /> Loading banks...</div>
              ) : (
                <select
                  data-testid="select-bank"
                  value={withdrawBankCode}
                  onChange={e => setWithdrawBankCode(e.target.value)}
                  className="mt-1 w-full text-sm border border-input rounded-md px-3 py-2 bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">Select bank...</option>
                  {banks.map(b => (
                    <option key={b.code} value={b.code}>{b.name}</option>
                  ))}
                  {banks.length === 0 && <option disabled>No banks loaded</option>}
                </select>
              )}
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Account Number</Label>
              <Input
                data-testid="input-withdraw-acct"
                value={withdrawAcctNum}
                onChange={e => setWithdrawAcctNum(e.target.value)}
                placeholder="Enter account number"
                className="mt-1 text-sm"
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Account Name</Label>
              <Input
                data-testid="input-withdraw-acct-name"
                value={withdrawAcctName}
                onChange={e => setWithdrawAcctName(e.target.value)}
                placeholder="Account holder name"
                className="mt-1 text-sm"
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Phone Number</Label>
              <Input
                data-testid="input-withdraw-phone"
                value={withdrawPhone}
                onChange={e => setWithdrawPhone(e.target.value)}
                placeholder="+256700000000"
                className="mt-1 text-sm"
              />
            </div>
            <Button
              data-testid="button-confirm-withdraw"
              className="w-full gap-2"
              onClick={handleWithdraw}
              disabled={withdrawLoading}
            >
              {withdrawLoading ? <><Loader2 size={14} className="animate-spin" /> Processing...</> : <><ArrowUpFromLine size={14} /> Withdraw</>}
            </Button>
          </div>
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
