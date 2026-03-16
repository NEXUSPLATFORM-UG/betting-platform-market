import { useState, useEffect, useCallback, useRef } from "react";
import { COUNTRIES, getCountry, fincraSupportsCard, fincraSupportsMobile, fincraCheckoutMethods, getMinDeposit, getMobileMoneyProviders } from "@/lib/currency";
import { useNavigate } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { useAuth } from "@/contexts/AuthContext";
import { calculateCashout, fetchMatchResult, formatMatchStatus, MatchResult } from "@/lib/betSettlement";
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
  ArrowDownToLine, ArrowUpFromLine, Clock, CreditCard, Smartphone, Globe,
  Building2, CheckCircle2, XCircle, RefreshCw
} from "lucide-react";

const API = "https://function-bun-production-4110.up.railway.app";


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
    updateProfile, updateCountry, deleteAccount, user, cashoutBet, withdraw, creditBalance, currency
  } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("overview");
  const [ticketOpen, setTicketOpen] = useState<string | null>(null);
  const [betFilter, setBetFilter] = useState("all");
  const [betType, setBetType] = useState("sportbook");
  const [cashingOut, setCashingOut] = useState(false);
  const [liveScores, setLiveScores] = useState<Record<number, MatchResult>>({});

  // ── Deposit modal ─────────────────────────────────────────────
  const [depositOpen, setDepositOpen] = useState(false);
  const [depositMethod, setDepositMethod] = useState<"checkout" | "direct" | "mobile">("checkout");
  const [depositAmount, setDepositAmount] = useState("");

  // Checkout flow
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutIframeUrl, setCheckoutIframeUrl] = useState("");
  const [checkoutIframeOpen, setCheckoutIframeOpen] = useState(false);
  const [checkoutRef, setCheckoutRef] = useState("");
  const [checkoutVerifying, setCheckoutVerifying] = useState(false);

  // Direct charge (card) flow
  const [cardNum, setCardNum] = useState("");
  const [cardCVV, setCardCVV] = useState("");
  const [cardExpM, setCardExpM] = useState("");
  const [cardExpY, setCardExpY] = useState("");
  const [directLoading, setDirectLoading] = useState(false);
  const [directChargeId, setDirectChargeId] = useState("");
  const [directStep, setDirectStep] = useState<"form" | "otp" | "done">("form");
  const [directOTP, setDirectOTP] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [directRef, setDirectRef] = useState("");

  // Mobile money deposit
  const [momoDepPhone, setMomoDepPhone] = useState("");
  const [momoDepProvider, setMomoDepProvider] = useState("");
  const [momoDepLoading, setMomoDepLoading] = useState(false);
  const [momoDepStep, setMomoDepStep] = useState<"form" | "otp" | "done">("form");
  const [momoDepChargeId, setMomoDepChargeId] = useState("");
  const [momoDepOTP, setMomoDepOTP] = useState("");
  const [momoDepRef, setMomoDepRef] = useState("");
  const [momoOtpLoading, setMomoOtpLoading] = useState(false);

  // ── Withdraw modal ────────────────────────────────────────────
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawMethod, setWithdrawMethod] = useState<"bank" | "mobile">("bank");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawLoading, setWithdrawLoading] = useState(false);

  // Bank withdraw
  const [withdrawAcctNum, setWithdrawAcctNum] = useState("");
  const [withdrawAcctName, setWithdrawAcctName] = useState("");
  const [withdrawBankCode, setWithdrawBankCode] = useState("");
  const [withdrawPhone, setWithdrawPhone] = useState("");
  const [banks, setBanks] = useState<{ name: string; code: string }[]>([]);
  const [banksLoading, setBanksLoading] = useState(false);

  // Mobile money withdraw
  const [momoWdwPhone, setMomoWdwPhone] = useState("");
  const [momoWdwProvider, setMomoWdwProvider] = useState("");

  // ── Settings ──────────────────────────────────────────────────
  const [settingsName, setSettingsName] = useState(profile?.fullName || "");
  const [settingsPhone, setSettingsPhone] = useState(profile?.phone || "");
  const [settingsCountry, setSettingsCountry] = useState(profile?.country || "UG");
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
    const iv = setInterval(fetchScores, 30_000);
    return () => { cancelled = true; clearInterval(iv); };
  }, [ticketOpen]);

  useEffect(() => {
    const providers = getMobileMoneyProviders(currency);
    const first = providers[0]?.code || "";
    setMomoDepProvider(first);
    setMomoWdwProvider(first);
  }, [currency]);

  useEffect(() => {
    if (banks.length > 0 && !momoWdwProvider) {
      setMomoWdwProvider(banks[0].code);
    }
  }, [banks]);

  useEffect(() => {
    if (withdrawOpen && banks.length === 0) {
      fetchBanks();
    }
    setWithdrawPhone(profile?.phone || "");
    setMomoWdwPhone(profile?.phone || "");
  }, [withdrawOpen]);

  const fetchBanks = async () => {
    const countryCode = profile?.country || "UG";
    setBanksLoading(true);
    try {
      const res = await fetch(`${API}/banks?country=${countryCode}`);
      const data = await res.json();
      // Backend returns { ok: true, fincra: { success: true, data: [...] } }
      const list = data?.fincra?.data ?? data?.data ?? [];
      setBanks(list.map((b: any) => ({ name: b.name || b.bankName, code: b.code || b.bankCode })));
    } catch {
      toast.error("Could not load banks list");
    } finally {
      setBanksLoading(false);
    }
  };

  const resetDepositState = () => {
    setDepositAmount("");
    setCardNum(""); setCardCVV(""); setCardExpM(""); setCardExpY("");
    setDirectChargeId(""); setDirectStep("form"); setDirectOTP(""); setDirectRef("");
    setMomoDepPhone(""); setMomoDepStep("form"); setMomoDepChargeId(""); setMomoDepOTP(""); setMomoDepRef("");
    setCheckoutIframeUrl(""); setCheckoutRef("");
  };

  // ── Checkout deposit ──────────────────────────────────────────
  const handleCheckout = async () => {
    const amount = parseInt(depositAmount);
    if (!amount || amount < getMinDeposit(currency)) { toast.error(`Minimum deposit is ${currency} ${getMinDeposit(currency).toLocaleString()}`); return; }
    if (!user || !profile) return;
    const customerName = profile.fullName?.trim() || user.displayName?.trim() || user.email?.split("@")[0] || "";
    if (!customerName) { toast.error("Please update your full name in Settings before making a payment"); setCheckoutLoading(false); return; }
    setCheckoutLoading(true);
    try {
      const reference = `dep-${user.uid.slice(0, 8)}-${Date.now()}`;
      const res = await fetch(`${API}/payments/checkout/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          currency: currency,
          reference,
          customer: {
            name: customerName,
            email: user.email || "user@betmali.com",
          },
          redirectUrl: `${window.location.origin}/payment-success?ref=${reference}&amount=${amount}`,
          feeBearer: "business",
          settlementDestination: "wallet",
          paymentMethods: fincraCheckoutMethods(currency),
          metadata: { userId: user.uid, amount },
        }),
      });
      const data = await res.json();
      // Backend response: { ok: true, reference, fincra: { status: true, data: { link: "..." } } }
      const link = data?.fincra?.data?.link;
      if (data?.ok && link) {
        setCheckoutRef(reference);
        localStorage.setItem("pendingDepositRef", reference);
        localStorage.setItem("pendingDepositAmount", String(amount));
        setCheckoutIframeUrl(link);
        setDepositOpen(false);
        setCheckoutIframeOpen(true);
      } else {
        // Backend error: { ok: false, message, details: { message: "..." } }
        const msg = data?.details?.message || data?.details?.error || data?.message || "Could not create payment session";
        toast.error(msg);
      }
    } catch (e: any) {
      toast.error(e.message || "Payment initiation failed");
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleVerifyCheckout = async () => {
    if (!checkoutRef) return;
    setCheckoutVerifying(true);
    try {
      const res = await fetch(`${API}/payments/checkout/verify/${encodeURIComponent(checkoutRef)}`);
      const data = await res.json();
      // Backend response: { ok: true, fincra: { status: true, data: { status: "successful", amount: ... } } }
      const payStatus = data?.fincra?.data?.status || data?.fincra?.status;
      const isOk = payStatus === "successful" || payStatus === "success" || payStatus === "paid";
      const pendingAmt = parseInt(localStorage.getItem("pendingDepositAmount") || "0");
      const creditAmt = pendingAmt || parseInt(depositAmount) || 0;
      if (isOk && creditAmt > 0) {
        await creditBalance(creditAmt, "Checkout (Card/Bank Transfer)");
        toast.success(`${currency} ${creditAmt.toLocaleString()} deposited successfully!`);
        setCheckoutIframeOpen(false);
        localStorage.removeItem("pendingDepositRef");
        localStorage.removeItem("pendingDepositAmount");
        setActiveTab("wallet");
      } else {
        toast.error("Payment not confirmed yet. Complete payment in the Fincra window first, then click \"I've Paid\".");
      }
    } catch (e: any) {
      toast.error("Verification failed. Please try again.");
    } finally {
      setCheckoutVerifying(false);
    }
  };

  const handleDirectCharge = async () => {
    const amount = parseInt(depositAmount);
    if (!amount || amount < getMinDeposit(currency)) { toast.error(`Minimum deposit is ${currency} ${getMinDeposit(currency).toLocaleString()}`); return; }
    if (!fincraSupportsCard(currency)) {
      toast.error(`Card payments are not supported for ${currency}. Please use Mobile Money.`);
      setDepositMethod("mobile");
      return;
    }
    if (!cardNum || !cardCVV || !cardExpM || !cardExpY) { toast.error("Fill in all card details"); return; }
    if (!user || !profile) return;
    const customerName = profile.fullName?.trim() || user.displayName?.trim() || user.email?.split("@")[0] || "";
    if (!customerName) { toast.error("Please update your full name in Settings before making a payment"); return; }
    setDirectLoading(true);
    try {
      const reference = `dc-${user.uid.slice(0, 8)}-${Date.now()}`;
      setDirectRef(reference);
      const res = await fetch(`${API}/direct-charge/initiate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          currency: currency,
          type: "card",
          reference,
          customer: {
            name: customerName,
            email: user.email || "user@betmali.com",
          },
          paymentMethod: {
            card: {
              number: cardNum.replace(/\s/g, ""),
              cvv: cardCVV,
              expiryMonth: cardExpM.padStart(2, "0"),
              expiryYear: cardExpY.length === 2 ? `20${cardExpY}` : cardExpY,
            },
          },
          metadata: { userId: user.uid },
        }),
      });
      const data = await res.json();
      if (!data?.ok) {
        const msg = data?.details?.message || data?.details?.error || data?.message || "Card charge failed";
        toast.error(msg);
        return;
      }
      // chargeId is at data._id in Fincra's response
      const chargeId = data?.fincra?.data?._id || data?.fincra?.data?.chargeId || data?.fincra?.data?.id;
      const status = data?.fincra?.data?.status;
      if (status === "successful" || status === "success") {
        await creditBalance(amount, "Direct Charge (Card)");
        toast.success(`${currency} ${amount.toLocaleString()} deposited!`);
        setDirectStep("done");
      } else if (chargeId) {
        setDirectChargeId(chargeId);
        setDirectStep("otp");
        toast.success("OTP sent to your phone/email. Enter it below.");
      } else {
        const msg = data?.details?.message || data?.message || "Card charge failed. Check card details.";
        toast.error(msg);
      }
    } catch (e: any) {
      toast.error(e.message || "Direct charge failed");
    } finally {
      setDirectLoading(false);
    }
  };

  const handleDirectOTP = async () => {
    if (!directOTP) { toast.error("Enter the OTP"); return; }
    setOtpLoading(true);
    try {
      // First authorize with OTP
      const res = await fetch(`${API}/direct-charge/${encodeURIComponent(directChargeId)}/authorize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp: directOTP }),
      });
      const data = await res.json();
      if (!data?.ok) {
        const msg = data?.details?.message || data?.details?.error || data?.message || "OTP verification failed";
        toast.error(msg);
        return;
      }
      const status = data?.fincra?.data?.status;
      if (status === "successful" || status === "success") {
        const amount = parseInt(depositAmount);
        await creditBalance(amount, "Direct Charge (Card)");
        toast.success(`${currency} ${amount.toLocaleString()} deposited!`);
        setDirectStep("done");
      } else {
        // Verify independently to confirm
        const vRes = await fetch(`${API}/direct-charge/${encodeURIComponent(directChargeId)}/verify`);
        const vData = await vRes.json();
        const vStatus = vData?.fincra?.data?.status;
        if (vStatus === "successful" || vStatus === "success") {
          const amount = parseInt(depositAmount);
          await creditBalance(amount, "Direct Charge (Card)");
          toast.success(`${currency} ${amount.toLocaleString()} deposited!`);
          setDirectStep("done");
        } else {
          toast.error(data?.details?.message || data?.message || "OTP verification failed");
        }
      }
    } catch (e: any) {
      toast.error(e.message || "OTP verification failed");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleResendOTP = async () => {
    if (!directChargeId) return;
    setResendLoading(true);
    try {
      await fetch(`${API}/direct-charge/${encodeURIComponent(directChargeId)}/resend-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      toast.success("OTP resent");
    } catch {
      toast.error("Could not resend OTP");
    } finally {
      setResendLoading(false);
    }
  };

  // ── Mobile money deposit ──────────────────────────────────────
  const handleMomoDeposit = async () => {
    const amount = parseInt(depositAmount);
    if (!amount || amount < getMinDeposit(currency)) { toast.error(`Minimum deposit is ${currency} ${getMinDeposit(currency).toLocaleString()}`); return; }
    if (!momoDepPhone) { toast.error("Enter your mobile number"); return; }
    if (!user || !profile) return;
    const customerName = profile.fullName?.trim() || user.displayName?.trim() || user.email?.split("@")[0] || "";
    if (!customerName) { toast.error("Please update your full name in Settings before making a payment"); return; }
    setMomoDepLoading(true);
    try {
      const reference = `momo-dep-${user.uid.slice(0, 8)}-${Date.now()}`;
      setMomoDepRef(reference);
      const phone = momoDepPhone.startsWith("+") ? momoDepPhone : `+256${momoDepPhone.replace(/^0/, "")}`;
      const res = await fetch(`${API}/direct-charge/initiate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          currency: currency,
          type: "mobile_money",
          reference,
          customer: {
            name: customerName,
            email: user.email || "user@betmali.com",
          },
          paymentMethod: {
            mobileNumber: phone,
            mobileMoneyCode: momoDepProvider,
          },
          metadata: { userId: user.uid },
        }),
      });
      const data = await res.json();
      if (!data?.ok) {
        const msg = data?.details?.message || data?.details?.error || data?.message || "Mobile money charge failed";
        toast.error(msg);
        return;
      }
      const chargeId = data?.fincra?.data?._id || data?.fincra?.data?.chargeId || data?.fincra?.data?.id;
      const status = data?.fincra?.data?.status;
      if (status === "successful" || status === "success") {
        await creditBalance(amount, `Mobile Money (${momoDepProvider})`);
        toast.success(`${currency} ${amount.toLocaleString()} deposited!`);
        setMomoDepStep("done");
      } else if (chargeId) {
        setMomoDepChargeId(chargeId);
        setMomoDepStep("otp");
        toast.success("Check your phone for a payment prompt or OTP");
      } else {
        const msg = data?.details?.message || data?.message || "Mobile money charge failed";
        toast.error(msg);
      }
    } catch (e: any) {
      toast.error(e.message || "Mobile money deposit failed");
    } finally {
      setMomoDepLoading(false);
    }
  };

  const handleMomoOTP = async () => {
    if (!momoDepChargeId) { toast.error("No active charge to confirm"); return; }
    setMomoOtpLoading(true);
    try {
      const res = await fetch(`${API}/direct-charge/${encodeURIComponent(momoDepChargeId)}/authorize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp: momoDepOTP }),
      });
      const data = await res.json();
      if (!data?.ok) {
        const msg = data?.details?.message || data?.details?.error || data?.message || "Confirmation failed";
        toast.error(msg);
        return;
      }
      const status = data?.fincra?.data?.status;
      if (status === "successful" || status === "success") {
        const amount = parseInt(depositAmount);
        await creditBalance(amount, `Mobile Money (${momoDepProvider})`);
        toast.success(`${currency} ${amount.toLocaleString()} deposited!`);
        setMomoDepStep("done");
      } else {
        // Verify independently
        const vRes = await fetch(`${API}/direct-charge/${encodeURIComponent(momoDepChargeId)}/verify`);
        const vData = await vRes.json();
        const vStatus = vData?.fincra?.data?.status;
        if (vStatus === "successful" || vStatus === "success") {
          const amount = parseInt(depositAmount);
          await creditBalance(amount, `Mobile Money (${momoDepProvider})`);
          toast.success(`${currency} ${amount.toLocaleString()} deposited!`);
          setMomoDepStep("done");
        } else {
          toast.error(data?.details?.message || data?.message || "Confirmation failed. Try again.");
        }
      }
    } catch (e: any) {
      toast.error(e.message || "Confirmation failed");
    } finally {
      setMomoOtpLoading(false);
    }
  };

  // ── Bank withdraw — POST /payouts/bank ─────────────────────────
  const handleBankWithdraw = async () => {
    const amount = parseInt(withdrawAmount);
    if (!amount || amount < 500) { toast.error(`Minimum withdrawal is ${currency} 500`); return; }
    if (amount > balance) { toast.error("Insufficient balance"); return; }
    if (!withdrawAcctNum || !withdrawBankCode) { toast.error("Fill in all bank details"); return; }
    if (!user || !profile) return;
    setWithdrawLoading(true);
    try {
      const reference = `wdw-${user.uid.slice(0, 8)}-${Date.now()}`;
      const res = await fetch(`${API}/payouts/bank`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceCurrency: currency,
          destinationCurrency: currency,
          amount,
          description: "BetMali withdrawal",
          customerReference: reference,
          beneficiary: {
            name: withdrawAcctName || profile.fullName || "Customer",
            accountNumber: withdrawAcctNum,
            bankCode: withdrawBankCode,
            email: user.email || "",
            phoneNumber: withdrawPhone || profile.phone || "",
            country: profile.country || "UG",
          },
        }),
      });
      const data = await res.json();
      // Backend returns { ok: true, fincra: {...} } on success (HTTP 201)
      if (data?.ok) {
        await withdraw(amount, `Bank (${withdrawBankCode})`);
        toast.success(`${currency} ${amount.toLocaleString()} withdrawal initiated! Processing within 24 hours.`);
        setWithdrawOpen(false);
        setWithdrawAmount(""); setWithdrawAcctNum(""); setWithdrawBankCode(""); setWithdrawAcctName("");
      } else {
        const msg = data?.details?.message || data?.details?.error || data?.message || "Withdrawal failed";
        toast.error(msg);
      }
    } catch (e: any) {
      toast.error(e.message || "Withdrawal failed");
    } finally {
      setWithdrawLoading(false);
    }
  };

  // ── Mobile money withdraw — POST /payouts/mobile-money ────────
  const handleMomoWithdraw = async () => {
    const amount = parseInt(withdrawAmount);
    if (!amount || amount < 500) { toast.error(`Minimum withdrawal is ${currency} 500`); return; }
    if (amount > balance) { toast.error("Insufficient balance"); return; }
    if (!momoWdwPhone) { toast.error("Enter your mobile number"); return; }
    if (!user || !profile) return;
    setWithdrawLoading(true);
    try {
      const reference = `momo-wdw-${user.uid.slice(0, 8)}-${Date.now()}`;
      const res = await fetch(`${API}/payouts/mobile-money`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceCurrency: currency,
          destinationCurrency: currency,
          amount,
          description: "BetMali wallet withdrawal",
          customerReference: reference,
          beneficiary: {
            name: profile.fullName || "Customer",
            mobileNumber: momoWdwPhone,
            mobileMoneyCode: momoWdwProvider,
            email: user.email || "",
            country: profile.country || "UG",
          },
        }),
      });
      const data = await res.json();
      // Backend returns { ok: true, fincra: {...} } on success (HTTP 201)
      if (data?.ok) {
        await withdraw(amount, `Mobile Money (${momoWdwProvider})`);
        toast.success(`${currency} ${amount.toLocaleString()} sent to ${momoWdwPhone}. Processing shortly.`);
        setWithdrawOpen(false);
        setWithdrawAmount(""); setMomoWdwPhone("");
      } else {
        const msg = data?.details?.message || data?.details?.error || data?.message || "Mobile money withdrawal failed";
        toast.error(msg);
      }
    } catch (e: any) {
      toast.error(e.message || "Mobile money withdrawal failed");
    } finally {
      setWithdrawLoading(false);
    }
  };

  // ── Settings handlers ─────────────────────────────────────────
  const handleSaveProfile = async () => {
    setSettingsLoading(true);
    try {
      await updateProfile({ fullName: settingsName, phone: settingsPhone });
      if (settingsCountry !== profile?.country) {
        await updateCountry(settingsCountry);
        toast.success("Profile & currency updated! Your balance has been converted.");
      } else {
        toast.success("Profile updated!");
      }
    } catch (e: any) { toast.error(e.message); }
    finally { setSettingsLoading(false); }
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
    } catch (e: any) { toast.error(e.message); }
    finally { setSettingsLoading(false); }
  };

  const handleDeleteAccount = async () => {
    if (!deletePw) { toast.error("Enter your password to confirm"); return; }
    setSettingsLoading(true);
    try {
      await deleteAccount(deletePw);
      toast.success("Account deleted");
      navigate("/");
    } catch (e: any) { toast.error(e.message); }
    finally { setSettingsLoading(false); setDeleteConfirmOpen(false); }
  };

  const handleCashout = async () => {
    if (!selectedTicket) return;
    setCashingOut(true);
    try {
      await cashoutBet(selectedTicket.id);
      toast.success(`Cashed out ${currency} ${cashoutAmount.toLocaleString()} successfully!`);
      setTicketOpen(null);
    } catch (e: any) { toast.error(e.message || "Cashout failed"); }
    finally { setCashingOut(false); }
  };

  const handleDeleteBet = async (id: string) => {
    try { await deleteBet(id); setTicketOpen(null); toast.success("Bet deleted"); }
    catch (e: any) { toast.error(e.message); }
  };

  if (loading) return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <Loader2 className="animate-spin text-muted-foreground" size={32} />
    </div>
  );

  if (!isLoggedIn) return null;

  const filteredBets = bets.filter(b => betFilter === "all" || b.status === betFilter).filter(b => b.type === betType);
  const selectedTicket = bets.find(b => b.id === ticketOpen);
  const cashoutAmount = selectedTicket?.status === "pending"
    ? calculateCashout(
        selectedTicket.stake,
        selectedTicket.matches,
        Object.keys(liveScores).length > 0 ? liveScores : undefined
      )
    : 0;

  const cardOk = fincraSupportsCard(currency);
  const mobileOk = fincraSupportsMobile(currency);

  const DEPOSIT_TABS = [
    { val: "checkout", icon: Globe, label: "Checkout", available: true },
    { val: "direct", icon: CreditCard, label: "Card", available: cardOk },
    { val: "mobile", icon: Smartphone, label: "Mobile Money", available: mobileOk },
  ];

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

          {/* ── OVERVIEW ── */}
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

          {/* ── WALLET ── */}
          <TabsContent value="wallet" className="mt-4 md:mt-6 space-y-4">
            <div className="bg-primary rounded-2xl p-5 md:p-7 text-primary-foreground">
              <div className="flex items-center justify-between mb-1">
                <p className="text-[10px] md:text-xs opacity-70">Total Balance</p>
                {profile?.country && (
                  <span className="text-[9px] md:text-[10px] opacity-60 bg-primary-foreground/10 px-2 py-0.5 rounded-full">
                    {getCountry(profile.country).name} · {profile.currency || currency}
                  </span>
                )}
              </div>
              <p className="text-2xl md:text-4xl font-bold text-accent mb-1">
                {currency} {(balance + bonusBalance).toLocaleString()}
              </p>
              <div className="flex gap-3 mt-1 mb-1 text-[10px] opacity-60">
                <span>Main: {currency} {balance.toLocaleString()}</span>
                {bonusBalance > 0 && <span>· Bonus: {currency} {bonusBalance.toLocaleString()}</span>}
              </div>
              <div className="flex gap-3 mt-4">
                <button
                  data-testid="button-deposit-wallet"
                  onClick={() => { resetDepositState(); setDepositMethod("checkout"); setDepositOpen(true); }}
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

            <div className="bg-card rounded-xl border border-border p-4 md:p-5">
              <h3 className="font-semibold text-foreground text-sm mb-3">Transaction History</h3>
              {transactions.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-8">No transactions yet</p>
              ) : (
                <div className="space-y-1">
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
                          {tx.amount >= 0 ? "+" : ""}{currency} {Math.abs(tx.amount).toLocaleString()}
                        </p>
                        <span className="text-[9px] text-muted-foreground">{tx.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </TabsContent>

          {/* ── MY BETS ── */}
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

          {/* ── SETTINGS ── */}
          <TabsContent value="settings" className="mt-4 md:mt-6 space-y-4">
            <div className="bg-card rounded-xl border border-border p-4 md:p-5 space-y-4">
              <h3 className="font-semibold text-foreground flex items-center gap-2 text-sm"><UserCog size={16} /> Profile</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                <div><Label className="text-xs text-muted-foreground">Full Name</Label><Input value={settingsName} onChange={e => setSettingsName(e.target.value)} className="mt-1" /></div>
                <div><Label className="text-xs text-muted-foreground">Email</Label><Input value={profile?.email || ""} disabled className="mt-1 opacity-60" /></div>
                <div><Label className="text-xs text-muted-foreground">Phone</Label><Input value={settingsPhone} onChange={e => setSettingsPhone(e.target.value)} className="mt-1" /></div>
                <div>
                  <Label className="text-xs text-muted-foreground">Country & Currency</Label>
                  <div className="relative mt-1">
                    <select
                      value={settingsCountry}
                      onChange={e => setSettingsCountry(e.target.value)}
                      className="w-full h-[38px] border border-border rounded pl-10 pr-3 text-sm bg-background text-foreground focus:outline-none focus:border-primary appearance-none cursor-pointer"
                    >
                      {COUNTRIES.map(c => (
                        <option key={c.code} value={c.code}>{c.name} — {c.currency}</option>
                      ))}
                    </select>
                    <img
                      src={`https://flagcdn.com/24x18/${getCountry(settingsCountry).flag}.png`}
                      alt={getCountry(settingsCountry).name}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 w-5 h-auto rounded-sm pointer-events-none"
                    />
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">Changing country converts your balance at live rates.</p>
                </div>
              </div>
              <Button size="sm" onClick={handleSaveProfile} disabled={settingsLoading}>{settingsLoading ? "Saving..." : "Save Changes"}</Button>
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
                  <Button size="sm" variant="outline" onClick={() => { if (user?.email) resetPassword(user.email).then(() => toast.success("Reset email sent!")); }}>Reset</Button>
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl border border-destructive/30 p-4 md:p-5 space-y-3">
              <h3 className="font-semibold text-destructive flex items-center gap-2 text-sm"><AlertTriangle size={16} /> Danger Zone</h3>
              <Button size="sm" variant="destructive" className="gap-1.5" onClick={() => setDeleteConfirmOpen(true)}><Ban size={13} /> Delete Account</Button>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* ══ DEPOSIT MODAL ══════════════════════════════════════════════ */}
      <Dialog open={depositOpen} onOpenChange={(o) => { if (!o) resetDepositState(); setDepositOpen(o); }}>
        <DialogContent className="bg-card max-w-sm max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-foreground text-sm flex items-center gap-2">
              <ArrowDownToLine size={16} className="text-accent" /> Deposit Funds
            </DialogTitle>
          </DialogHeader>

          {/* Method tabs */}
          <div className="flex rounded-lg border border-border overflow-hidden mb-1">
            {DEPOSIT_TABS.map(t => (
              <button
                key={t.val}
                onClick={() => {
                  if (!t.available) {
                    toast.error(`${t.label} is not supported for ${currency}.`);
                    return;
                  }
                  setDepositMethod(t.val as any);
                  setDirectStep("form");
                  setMomoDepStep("form");
                }}
                title={!t.available ? `Not supported for ${currency}` : undefined}
                className={`flex-1 flex flex-col items-center py-2 gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer relative
                  ${depositMethod === t.val ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-muted"}
                  ${!t.available ? "opacity-40" : ""}`}
              >
                <t.icon size={14} />
                {t.label}
                {!t.available && <span className="absolute top-0.5 right-1 text-[7px] text-destructive font-bold leading-none">✕</span>}
              </button>
            ))}
          </div>

          {/* Amount (shared) */}
          <div>
            <Label className="text-xs text-muted-foreground">Amount ({currency})</Label>
            <Input
              type="number"
              min={getMinDeposit(currency)}
              value={depositAmount}
              onChange={e => setDepositAmount(e.target.value)}
              placeholder={`Min ${getMinDeposit(currency).toLocaleString()} ${currency}`}
              className="mt-1 text-sm"
            />
            <div className="flex gap-1.5 mt-2 flex-wrap">
              {[1000, 5000, 10000, 50000].map(amt => (
                <button key={amt} onClick={() => setDepositAmount(String(amt))}
                  className="px-2.5 py-1 text-[10px] font-semibold bg-secondary text-secondary-foreground rounded-full hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer">
                  {amt.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          {/* ── Checkout ── */}
          {depositMethod === "checkout" && (
            <div className="space-y-3">
              <p className="text-[11px] text-muted-foreground">Pay securely with card or bank transfer via Fincra hosted checkout. A secure payment window will open below — complete payment then click "I've Paid".</p>
              <Button className="w-full gap-2" onClick={handleCheckout} disabled={checkoutLoading || !depositAmount}>
                {checkoutLoading ? <><Loader2 size={14} className="animate-spin" /> Creating session...</> : <><Globe size={14} /> Open Secure Checkout</>}
              </Button>
            </div>
          )}

          {/* ── Direct Card ── */}
          {depositMethod === "direct" && directStep === "form" && (
            <div className="space-y-3">
              <div>
                <Label className="text-xs text-muted-foreground">Card Number</Label>
                <Input value={cardNum} onChange={e => setCardNum(e.target.value)} placeholder="1234 5678 9012 3456" maxLength={19} className="mt-1 text-sm font-mono" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-1">
                  <Label className="text-xs text-muted-foreground">Month</Label>
                  <Input value={cardExpM} onChange={e => setCardExpM(e.target.value)} placeholder="MM" maxLength={2} className="mt-1 text-sm" />
                </div>
                <div className="col-span-1">
                  <Label className="text-xs text-muted-foreground">Year</Label>
                  <Input value={cardExpY} onChange={e => setCardExpY(e.target.value)} placeholder="YY" maxLength={2} className="mt-1 text-sm" />
                </div>
                <div className="col-span-1">
                  <Label className="text-xs text-muted-foreground">CVV</Label>
                  <Input value={cardCVV} onChange={e => setCardCVV(e.target.value)} placeholder="123" maxLength={4} type="password" className="mt-1 text-sm" />
                </div>
              </div>
              <Button className="w-full gap-2" onClick={handleDirectCharge} disabled={directLoading || !depositAmount}>
                {directLoading ? <><Loader2 size={14} className="animate-spin" /> Processing...</> : <><CreditCard size={14} /> Charge Card</>}
              </Button>
            </div>
          )}

          {depositMethod === "direct" && directStep === "otp" && (
            <div className="space-y-3">
              <div className="bg-accent/10 border border-accent/30 rounded-lg p-3 text-center">
                <p className="text-xs font-semibold text-foreground">OTP Sent</p>
                <p className="text-[11px] text-muted-foreground mt-1">Enter the OTP sent to your phone or email to complete payment</p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">One-Time Password (OTP)</Label>
                <Input value={directOTP} onChange={e => setDirectOTP(e.target.value)} placeholder="Enter OTP" className="mt-1 text-sm text-center tracking-widest font-mono" maxLength={8} />
              </div>
              <Button className="w-full gap-2" onClick={handleDirectOTP} disabled={otpLoading}>
                {otpLoading ? <><Loader2 size={14} className="animate-spin" /> Verifying...</> : <><CheckCircle2 size={14} /> Confirm Payment</>}
              </Button>
              <button onClick={handleResendOTP} disabled={resendLoading} className="w-full text-[11px] text-accent hover:underline cursor-pointer disabled:opacity-50">
                {resendLoading ? "Resending..." : "Resend OTP"}
              </button>
            </div>
          )}

          {depositMethod === "direct" && directStep === "done" && (
            <div className="text-center py-4 space-y-3">
              <CheckCircle2 size={40} className="text-[hsl(var(--success))] mx-auto" />
              <p className="font-semibold text-foreground">Payment Successful!</p>
              <p className="text-xs text-muted-foreground">{currency} {parseInt(depositAmount).toLocaleString()} has been added to your wallet.</p>
              <Button className="w-full" onClick={() => { setDepositOpen(false); resetDepositState(); }}>Done</Button>
            </div>
          )}

          {/* ── Mobile Money Deposit ── */}
          {depositMethod === "mobile" && momoDepStep === "form" && (
            <div className="space-y-3">
              <p className="text-[11px] text-muted-foreground">Enter your mobile number — a payment prompt will be sent directly to your phone. Approve it with your PIN to complete the deposit.</p>
              <div>
                <Label className="text-xs text-muted-foreground">Mobile Money Provider</Label>
                <select value={momoDepProvider} onChange={e => setMomoDepProvider(e.target.value)}
                  className="mt-1 w-full text-sm border border-input rounded-md px-3 py-2 bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
                  {getMobileMoneyProviders(currency).map(m => <option key={m.code} value={m.code}>{m.label}</option>)}
                </select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Mobile Number</Label>
                <Input value={momoDepPhone} onChange={e => setMomoDepPhone(e.target.value)} placeholder="+256700000000" className="mt-1 text-sm" />
              </div>
              <Button className="w-full gap-2" onClick={handleMomoDeposit} disabled={momoDepLoading || !depositAmount}>
                {momoDepLoading ? <><Loader2 size={14} className="animate-spin" /> Sending prompt...</> : <><Smartphone size={14} /> Send Payment Prompt</>}
              </Button>
            </div>
          )}

          {depositMethod === "mobile" && momoDepStep === "otp" && (
            <div className="space-y-3">
              <div className="bg-accent/10 border border-accent/30 rounded-lg p-3 text-center">
                <Smartphone size={20} className="text-accent mx-auto mb-1" />
                <p className="text-xs font-semibold text-foreground">Approve on Your Phone</p>
                <p className="text-[11px] text-muted-foreground mt-1">Check your phone for the payment prompt and enter your PIN, or enter an OTP below if prompted</p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">OTP / PIN (if required)</Label>
                <Input value={momoDepOTP} onChange={e => setMomoDepOTP(e.target.value)} placeholder="Enter OTP if required" className="mt-1 text-sm text-center tracking-widest font-mono" />
              </div>
              <Button className="w-full gap-2" onClick={handleMomoOTP} disabled={momoOtpLoading}>
                {momoOtpLoading ? <><Loader2 size={14} className="animate-spin" /> Verifying...</> : <><CheckCircle2 size={14} /> Confirm</>}
              </Button>
            </div>
          )}

          {depositMethod === "mobile" && momoDepStep === "done" && (
            <div className="text-center py-4 space-y-3">
              <CheckCircle2 size={40} className="text-[hsl(var(--success))] mx-auto" />
              <p className="font-semibold text-foreground">Deposit Successful!</p>
              <p className="text-xs text-muted-foreground">{currency} {parseInt(depositAmount).toLocaleString()} has been added to your wallet.</p>
              <Button className="w-full" onClick={() => { setDepositOpen(false); resetDepositState(); }}>Done</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ══ CHECKOUT IFRAME MODAL ════════════════════════════════════ */}
      <Dialog open={checkoutIframeOpen} onOpenChange={(o) => { if (!o) { setCheckoutIframeOpen(false); setCheckoutIframeUrl(""); } }}>
        <DialogContent className="bg-card max-w-lg w-full p-0 overflow-hidden" style={{ height: "85vh", maxHeight: "700px" }}>
          <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-secondary">
            <div className="flex items-center gap-2">
              <Globe size={14} className="text-accent" />
              <span className="text-xs font-semibold text-foreground">Secure Checkout</span>
            </div>
            <div className="flex gap-2 items-center">
              <span className="text-[10px] text-muted-foreground bg-[hsl(var(--success))]/10 text-[hsl(var(--success))] border border-[hsl(var(--success))]/20 px-2 py-0.5 rounded-full">🔒 SSL Secured</span>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-[11px] gap-1 px-2"
                onClick={handleVerifyCheckout}
                disabled={checkoutVerifying}
              >
                {checkoutVerifying ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
                {checkoutVerifying ? "Verifying..." : "I've Paid"}
              </Button>
            </div>
          </div>
          <div className="relative flex-1" style={{ height: "calc(85vh - 52px)", maxHeight: "648px" }}>
            {checkoutIframeUrl ? (
              <iframe
                src={checkoutIframeUrl}
                className="w-full h-full border-0"
                allow="payment"
                title="Secure Payment Checkout"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-top-navigation"
              />
            ) : (
              <div className="flex items-center justify-center h-full">
                <Loader2 size={24} className="animate-spin text-muted-foreground" />
              </div>
            )}
          </div>
          <div className="px-4 py-2 border-t border-border bg-secondary/50 text-center">
            <p className="text-[10px] text-muted-foreground">Complete payment above, then click <strong>"I've Paid"</strong> to credit your wallet</p>
          </div>
        </DialogContent>
      </Dialog>

      {/* ══ WITHDRAW MODAL ══════════════════════════════════════════ */}
      <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <DialogContent className="bg-card max-w-sm max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-foreground text-sm flex items-center gap-2">
              <ArrowUpFromLine size={16} className="text-accent" /> Withdraw Funds
            </DialogTitle>
          </DialogHeader>

          {/* Method tabs */}
          <div className="flex rounded-lg border border-border overflow-hidden">
            {[
              { val: "bank", icon: Building2, label: "Bank Transfer", available: true },
              { val: "mobile", icon: Smartphone, label: "Mobile Money", available: mobileOk },
            ].filter(t => t.available).map(t => (
              <button key={t.val} onClick={() => setWithdrawMethod(t.val as any)}
                className={`flex-1 flex flex-col items-center py-2 gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${withdrawMethod === t.val ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-muted"}`}>
                <t.icon size={14} />
                {t.label}
              </button>
            ))}
          </div>

          <div>
            <Label className="text-xs text-muted-foreground">Amount ({currency})</Label>
            <Input type="number" min={500} value={withdrawAmount} onChange={e => setWithdrawAmount(e.target.value)} placeholder="e.g. 5000" className="mt-1 text-sm" />
            <p className="text-[10px] text-muted-foreground mt-1">Available: {currency} {balance.toLocaleString()}</p>
          </div>

          {/* Bank withdraw fields */}
          {withdrawMethod === "bank" && (
            <div className="space-y-3">
              <div>
                <Label className="text-xs text-muted-foreground">Bank</Label>
                {banksLoading ? (
                  <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground"><Loader2 size={12} className="animate-spin" /> Loading banks...</div>
                ) : (
                  <select value={withdrawBankCode} onChange={e => setWithdrawBankCode(e.target.value)}
                    className="mt-1 w-full text-sm border border-input rounded-md px-3 py-2 bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
                    <option value="">Select bank...</option>
                    {banks.map(b => <option key={b.code} value={b.code}>{b.name}</option>)}
                    {banks.length === 0 && <option disabled>No banks loaded — {" "}
                    </option>}
                  </select>
                )}
                {banks.length === 0 && !banksLoading && (
                  <button onClick={fetchBanks} className="text-[10px] text-accent underline cursor-pointer mt-1">Retry loading banks</button>
                )}
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Account Number</Label>
                <Input value={withdrawAcctNum} onChange={e => setWithdrawAcctNum(e.target.value)} placeholder="Enter account number" className="mt-1 text-sm" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Account Name</Label>
                <Input value={withdrawAcctName} onChange={e => setWithdrawAcctName(e.target.value)} placeholder="Account holder name" className="mt-1 text-sm" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Phone Number</Label>
                <Input value={withdrawPhone} onChange={e => setWithdrawPhone(e.target.value)} placeholder="+256700000000" className="mt-1 text-sm" />
              </div>
              <Button className="w-full gap-2" onClick={handleBankWithdraw} disabled={withdrawLoading}>
                {withdrawLoading ? <><Loader2 size={14} className="animate-spin" /> Processing...</> : <><Building2 size={14} /> Withdraw to Bank</>}
              </Button>
            </div>
          )}

          {/* Mobile money withdraw fields */}
          {withdrawMethod === "mobile" && (
            <div className="space-y-3">
              <div>
                <Label className="text-xs text-muted-foreground">Mobile Money Provider</Label>
                {(() => {
                  const knownCodes = new Set(getMobileMoneyProviders(currency).map(p => p.code));
                  const filtered = banks.filter(b => knownCodes.has(b.code));
                  const momoOptions = filtered.length > 0
                    ? filtered.map(b => ({ label: b.name, code: b.code }))
                    : getMobileMoneyProviders(currency);
                  if (banksLoading) return (
                    <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground"><Loader2 size={12} className="animate-spin" /> Loading providers...</div>
                  );
                  return (
                    <>
                      <select value={momoWdwProvider} onChange={e => setMomoWdwProvider(e.target.value)}
                        className="mt-1 w-full text-sm border border-input rounded-md px-3 py-2 bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
                        <option value="">Select provider...</option>
                        {momoOptions.map(m => <option key={m.code} value={m.code}>{m.label}</option>)}
                      </select>
                      {momoOptions.length === 0 && (
                        <button onClick={fetchBanks} className="text-[10px] text-accent underline cursor-pointer mt-1">Retry loading providers</button>
                      )}
                    </>
                  );
                })()}
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Mobile Number</Label>
                <Input value={momoWdwPhone} onChange={e => setMomoWdwPhone(e.target.value)} placeholder="+256700000000" className="mt-1 text-sm" />
              </div>
              <Button className="w-full gap-2" onClick={handleMomoWithdraw} disabled={withdrawLoading}>
                {withdrawLoading ? <><Loader2 size={14} className="animate-spin" /> Processing...</> : <><Smartphone size={14} /> Withdraw via Mobile Money</>}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ══ TICKET PREVIEW ═════════════════════════════════════════ */}
      <Dialog open={!!ticketOpen} onOpenChange={() => setTicketOpen(null)}>
        <DialogContent className="bg-card max-w-[95vw] md:max-w-md mx-auto max-h-[80vh] overflow-y-auto p-3 md:p-6">
          <DialogHeader><DialogTitle className="text-foreground text-xs md:text-sm">BET#{selectedTicket?.id.slice(-4)}</DialogTitle></DialogHeader>
          {selectedTicket && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5 text-[10px] md:text-xs">
                <div className="flex justify-between"><span className="text-muted-foreground">Status</span><span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase ${statusColor[selectedTicket.status]}`}>{selectedTicket.status}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Odds</span><span className="font-semibold text-foreground">{selectedTicket.totalOdds.toFixed(2)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Stake</span><span className="font-semibold text-foreground">{selectedTicket.stake.toLocaleString()}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Win</span><span className="font-semibold text-accent">{selectedTicket.potentialWin.toLocaleString()}</span></div>
              </div>
              <div className="border-t border-border pt-2 space-y-1">
                <p className="text-[9px] md:text-[10px] font-semibold text-muted-foreground">Matches</p>
                {selectedTicket.matches.map((m, i) => {
                  const score = m.matchId ? liveScores[m.matchId] : null;
                  const readableStatus = score ? formatMatchStatus(score.matchStatus) : null;
                  const isLive = readableStatus && readableStatus !== "Not Started" && readableStatus !== "Full Time";
                  return (
                    <div key={i} className="bg-muted/50 rounded p-1.5 md:p-2 text-[10px] md:text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-foreground font-medium truncate mr-1">{m.team1} v {m.team2}</span>
                        <span className={`text-[8px] font-bold px-1 py-0.5 rounded-full uppercase flex-shrink-0 ${statusColor[m.status] || statusColor.pending}`}>{m.status}</span>
                      </div>
                      {score && (
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span className="text-[10px] font-bold text-accent">{score.homeScore} - {score.awayScore}</span>
                          <span className={`text-[8px] font-semibold px-1 py-0.5 rounded-full flex-shrink-0 ${
                            readableStatus === "Full Time"
                              ? "bg-blue-500/20 text-blue-400"
                              : readableStatus === "Not Started"
                              ? "bg-muted text-muted-foreground"
                              : readableStatus === "Half Time"
                              ? "bg-yellow-500/20 text-yellow-500"
                              : readableStatus === "Extra Time" || readableStatus === "Penalties"
                              ? "bg-orange-500/20 text-orange-400"
                              : "bg-[hsl(var(--success))]/20 text-[hsl(var(--success))]"
                          }`}>
                            {isLive && <span className="inline-block w-1 h-1 rounded-full bg-current mr-0.5 animate-pulse align-middle" />}
                            {readableStatus}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between text-[9px] text-muted-foreground mt-0.5">
                        <span className="truncate mr-1">{m.selection}</span><span className="flex-shrink-0">{m.odds}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex gap-1.5 pt-1">
                {selectedTicket.status === "pending" && cashoutAmount > 0 && (
                  <Button size="sm" className="flex-1 h-8 text-[10px] md:text-xs bg-accent text-accent-foreground hover:bg-accent/90" onClick={handleCashout} disabled={cashingOut}>
                    {cashingOut ? <><Loader2 size={11} className="animate-spin mr-1" /> Cashing out...</> : <><Eye size={11} className="mr-1" /> Cashout {cashoutAmount.toLocaleString()} {currency}</>}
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

      {/* ══ DELETE ACCOUNT ════════════════════════════════════════ */}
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
