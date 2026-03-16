import { useState, useMemo, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import betmaliLogo from "@/assets/betmali-logo.png";
import virtualIcon from "@/assets/virtual-soccer-icon.png";
import sportIcon from "@/assets/nav-sport.png";
import gamesIcon from "@/assets/nav-games.png";
import resultIcon from "@/assets/nav-result.png";
import sportTalkIcon from "@/assets/nav-sporttalk.png";
import contactIcon from "@/assets/nav-contact.png";
import AuthModal from "@/components/AuthModal";
import { fincraSupportsCard, fincraSupportsMobile, fincraCheckoutMethods, getMinDeposit, getMobileMoneyProviders } from "@/lib/currency";
import { useAuth } from "@/contexts/AuthContext";
import {
  User, LogOut, LayoutDashboard, PlusCircle, Globe, Loader2,
  RefreshCw, CreditCard, Smartphone, CheckCircle2,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

const API = "https://function-bun-production-4110.up.railway.app";
const ADMIN_EMAIL = "mainplatform.nexus@gmail.com";


const navItems = [
  { label: "SPORT", path: "/", comingSoon: false, icon: sportIcon },
  { label: "VIRTUAL", path: "/virtual", comingSoon: false, icon: virtualIcon },
  { label: "GAMES", path: "/games", comingSoon: false, icon: gamesIcon },
  { label: "RESULT", path: "/results", comingSoon: false, icon: resultIcon },
  { label: "SPORT TALK", path: "/sport-talk", comingSoon: false, icon: sportTalkIcon },
  { label: "CONTACT", path: "/contact", comingSoon: false, icon: contactIcon },
];

const METHODS = [
  { val: "checkout", icon: Globe, label: "Checkout" },
  { val: "direct", icon: CreditCard, label: "Card" },
  { val: "mobile", icon: Smartphone, label: "Mobile" },
] as const;
type DepositMethod = typeof METHODS[number]["val"];

const SiteHeader = () => {
  const [authOpen, setAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const { isLoggedIn, balance, bonusBalance, logout, user, currency, profile, creditBalance } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // ── Deposit modal state ────────────────────────────────────────
  const [depositOpen, setDepositOpen] = useState(false);
  const [depositMethod, setDepositMethod] = useState<DepositMethod>("checkout");
  const [depositAmount, setDepositAmount] = useState("");

  const cardOk = fincraSupportsCard(currency);
  const mobileOk = fincraSupportsMobile(currency);
  const dynamicMethods = useMemo(() => METHODS.map(m => ({
    ...m,
    available: m.val === "direct" ? cardOk : m.val === "mobile" ? mobileOk : true,
  })), [cardOk, mobileOk]);

  const mobileProviders = useMemo(() => getMobileMoneyProviders(currency), [currency]);
  useEffect(() => {
    setMomoProvider(mobileProviders[0]?.code || "");
  }, [currency]);

  // Checkout flow
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutIframeUrl, setCheckoutIframeUrl] = useState("");
  const [checkoutIframeOpen, setCheckoutIframeOpen] = useState(false);
  const [checkoutRef, setCheckoutRef] = useState("");
  const [checkoutVerifying, setCheckoutVerifying] = useState(false);

  // Direct card flow
  const [cardNum, setCardNum] = useState("");
  const [cardCVV, setCardCVV] = useState("");
  const [cardExpM, setCardExpM] = useState("");
  const [cardExpY, setCardExpY] = useState("");
  const [directLoading, setDirectLoading] = useState(false);
  const [directChargeId, setDirectChargeId] = useState("");
  const [directStep, setDirectStep] = useState<"form" | "otp" | "done">("form");
  const [directOTP, setDirectOTP] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [directRef, setDirectRef] = useState("");

  // Mobile money flow
  const [momoPhone, setMomoPhone] = useState("");
  const [momoProvider, setMomoProvider] = useState(() => getMobileMoneyProviders("UGX")[0]?.code || "");
  const [momoLoading, setMomoLoading] = useState(false);
  const [momoStep, setMomoStep] = useState<"form" | "otp" | "done">("form");
  const [momoChargeId, setMomoChargeId] = useState("");
  const [momoOTP, setMomoOTP] = useState("");
  const [momoOtpLoading, setMomoOtpLoading] = useState(false);

  const resetDeposit = () => {
    setDepositAmount("");
    setCheckoutIframeUrl(""); setCheckoutRef("");
    setCardNum(""); setCardCVV(""); setCardExpM(""); setCardExpY("");
    setDirectChargeId(""); setDirectStep("form"); setDirectOTP(""); setDirectRef("");
    setMomoPhone(""); setMomoStep("form"); setMomoChargeId(""); setMomoOTP("");
  };

  const handleOpenDeposit = () => { resetDeposit(); setDepositMethod("checkout"); setDepositOpen(true); };

  const getCustomerName = () =>
    profile?.fullName?.trim() || user?.displayName?.trim() || user?.email?.split("@")[0] || "";

  // ── Checkout ──────────────────────────────────────────────────
  const handleCheckout = async () => {
    const amount = parseInt(depositAmount);
    if (!amount || amount < getMinDeposit(currency)) { toast.error(`Minimum deposit is ${currency} ${getMinDeposit(currency).toLocaleString()}`); return; }
    if (!user || !profile) return;
    const name = getCustomerName();
    if (!name) { toast.error("Please update your full name in Settings before making a payment"); return; }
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
          customer: { name, email: user.email || "user@betmali.com" },
          redirectUrl: `${window.location.origin}/payment-success?ref=${reference}&amount=${amount}`,
          feeBearer: "business",
          settlementDestination: "wallet",
          paymentMethods: fincraCheckoutMethods(currency),
          metadata: { userId: user.uid, amount },
        }),
      });
      const data = await res.json();
      const link = data?.fincra?.data?.link;
      if (data?.ok && link) {
        setCheckoutRef(reference);
        localStorage.setItem("pendingDepositRef", reference);
        localStorage.setItem("pendingDepositAmount", String(amount));
        setCheckoutIframeUrl(link);
        setDepositOpen(false);
        setCheckoutIframeOpen(true);
      } else {
        toast.error(data?.details?.message || data?.message || "Could not create payment session");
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
      const payStatus = data?.fincra?.data?.status || data?.fincra?.status;
      const isOk = payStatus === "successful" || payStatus === "success" || payStatus === "paid";
      const creditAmt = parseInt(localStorage.getItem("pendingDepositAmount") || "0") || parseInt(depositAmount) || 0;
      if (isOk && creditAmt > 0) {
        await creditBalance(creditAmt, "Checkout (Card/Bank Transfer)");
        toast.success(`${currency} ${creditAmt.toLocaleString()} deposited successfully!`);
        setCheckoutIframeOpen(false);
        localStorage.removeItem("pendingDepositRef");
        localStorage.removeItem("pendingDepositAmount");
        resetDeposit();
      } else {
        toast.error("Payment not confirmed yet. Complete payment in the Fincra window first, then click \"I've Paid\".");
      }
    } catch {
      toast.error("Verification failed. Please try again.");
    } finally {
      setCheckoutVerifying(false);
    }
  };

  // ── Direct card ───────────────────────────────────────────────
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
    const name = getCustomerName();
    if (!name) { toast.error("Please update your full name in Settings before making a payment"); return; }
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
          customer: { name, email: user.email || "user@betmali.com" },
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
      if (!data?.ok) { toast.error(data?.details?.message || data?.message || "Card charge failed"); return; }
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
        toast.error(data?.details?.message || data?.message || "Card charge failed. Check card details.");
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
      const res = await fetch(`${API}/direct-charge/${encodeURIComponent(directChargeId)}/authorize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp: directOTP }),
      });
      const data = await res.json();
      if (!data?.ok) { toast.error(data?.details?.message || data?.message || "OTP verification failed"); return; }
      const status = data?.fincra?.data?.status;
      const amount = parseInt(depositAmount);
      if (status === "successful" || status === "success") {
        await creditBalance(amount, "Direct Charge (Card)");
        toast.success(`${currency} ${amount.toLocaleString()} deposited!`);
        setDirectStep("done");
      } else {
        const vRes = await fetch(`${API}/direct-charge/${encodeURIComponent(directChargeId)}/verify`);
        const vData = await vRes.json();
        const vStatus = vData?.fincra?.data?.status;
        if (vStatus === "successful" || vStatus === "success") {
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

  // ── Mobile money ──────────────────────────────────────────────
  const handleMomoDeposit = async () => {
    const amount = parseInt(depositAmount);
    if (!amount || amount < getMinDeposit(currency)) { toast.error(`Minimum deposit is ${currency} ${getMinDeposit(currency).toLocaleString()}`); return; }
    if (!momoPhone) { toast.error("Enter your mobile number"); return; }
    if (!user || !profile) return;
    const name = getCustomerName();
    if (!name) { toast.error("Please update your full name in Settings before making a payment"); return; }
    setMomoLoading(true);
    try {
      const reference = `momo-${user.uid.slice(0, 8)}-${Date.now()}`;
      const phone = momoPhone.startsWith("+") ? momoPhone : `+256${momoPhone.replace(/^0/, "")}`;
      const res = await fetch(`${API}/direct-charge/initiate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          currency: currency,
          type: "mobile_money",
          reference,
          customer: { name, email: user.email || "user@betmali.com" },
          paymentMethod: { mobileNumber: phone, mobileMoneyCode: momoProvider },
          metadata: { userId: user.uid },
        }),
      });
      const data = await res.json();
      if (!data?.ok) { toast.error(data?.details?.message || data?.message || "Mobile money charge failed"); return; }
      const chargeId = data?.fincra?.data?._id || data?.fincra?.data?.chargeId || data?.fincra?.data?.id;
      const status = data?.fincra?.data?.status;
      if (status === "successful" || status === "success") {
        await creditBalance(amount, `Mobile Money (${momoProvider})`);
        toast.success(`${currency} ${amount.toLocaleString()} deposited!`);
        setMomoStep("done");
      } else if (chargeId) {
        setMomoChargeId(chargeId);
        setMomoStep("otp");
        toast.success("Check your phone for a payment prompt or OTP");
      } else {
        toast.error(data?.details?.message || data?.message || "Mobile money charge failed");
      }
    } catch (e: any) {
      toast.error(e.message || "Mobile money deposit failed");
    } finally {
      setMomoLoading(false);
    }
  };

  const handleMomoOTP = async () => {
    if (!momoChargeId) { toast.error("No active charge to confirm"); return; }
    setMomoOtpLoading(true);
    try {
      const res = await fetch(`${API}/direct-charge/${encodeURIComponent(momoChargeId)}/authorize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp: momoOTP }),
      });
      const data = await res.json();
      if (!data?.ok) { toast.error(data?.details?.message || data?.message || "Confirmation failed"); return; }
      const amount = parseInt(depositAmount);
      const status = data?.fincra?.data?.status;
      if (status === "successful" || status === "success") {
        await creditBalance(amount, `Mobile Money (${momoProvider})`);
        toast.success(`${currency} ${amount.toLocaleString()} deposited!`);
        setMomoStep("done");
      } else {
        const vRes = await fetch(`${API}/direct-charge/${encodeURIComponent(momoChargeId)}/verify`);
        const vData = await vRes.json();
        const vStatus = vData?.fincra?.data?.status;
        if (vStatus === "successful" || vStatus === "success") {
          await creditBalance(amount, `Mobile Money (${momoProvider})`);
          toast.success(`${currency} ${amount.toLocaleString()} deposited!`);
          setMomoStep("done");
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

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-[2000] bg-primary text-primary-foreground">
        <div className="flex justify-between items-center px-2 md:px-4 py-1 md:py-1.5">
          <div className="font-bold tracking-tight cursor-pointer" onClick={() => navigate("/")}>
            <img src={betmaliLogo} alt="BetMali" className="w-[60px] md:w-[90px]" />
          </div>
          <div className="flex gap-1 md:gap-2 items-center">
            {isLoggedIn ? (
              <>
                <div className="flex items-center gap-0.5 bg-secondary px-2 md:px-3 py-0.5 md:py-1 rounded-full">
                  <div onClick={() => navigate("/dashboard")} className="flex items-center gap-0.5 cursor-pointer hover:opacity-90 transition-opacity">
                    <span className="text-[8px] md:text-[9px] text-primary-foreground/70">{currency}.</span>
                    <span className="text-[9px] md:text-xs font-bold text-accent">{(balance + bonusBalance).toLocaleString()}</span>
                  </div>
                  <button
                    onClick={handleOpenDeposit}
                    className="ml-1 flex items-center justify-center text-accent hover:opacity-90 transition-opacity cursor-pointer"
                    title="Deposit"
                    data-testid="button-deposit"
                  >
                    <PlusCircle size={12} className="md:hidden" />
                    <PlusCircle size={14} className="hidden md:block" />
                  </button>
                </div>
                <div onClick={() => navigate("/dashboard")} className="w-5 h-5 md:w-7 md:h-7 rounded-full bg-bet-blue flex items-center justify-center cursor-pointer hover:opacity-90 transition-opacity">
                  <User size={10} className="md:hidden text-primary-foreground" />
                  <User size={12} className="hidden md:block text-primary-foreground" />
                </div>
                {user?.email === ADMIN_EMAIL && (
                  <button
                    onClick={() => navigate("/admin")}
                    className="px-2 md:px-3 py-1 md:py-1.5 bg-accent text-accent-foreground rounded-full font-bold text-[8px] md:text-[10px] hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-0.5"
                    title="Admin Dashboard"
                  >
                    <LayoutDashboard size={9} className="md:hidden" />
                    <LayoutDashboard size={11} className="hidden md:block" />
                    <span className="hidden md:inline ml-0.5">ADMIN</span>
                  </button>
                )}
                <button
                  onClick={logout}
                  className="px-2 md:px-3 py-1 md:py-1.5 bg-destructive text-destructive-foreground rounded-full font-bold text-[8px] md:text-[10px] hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-0.5"
                >
                  <LogOut size={9} className="md:hidden" />
                  <LogOut size={10} className="hidden md:block" />
                  <span className="hidden sm:inline">LOGOUT</span>
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => { setAuthTab("login"); setAuthOpen(true); }}
                  className="px-2 md:px-4 py-1 md:py-2 bg-bet-blue text-bet-blue-foreground rounded-full font-bold text-[9px] md:text-xs hover:opacity-90 transition-opacity cursor-pointer"
                >
                  LOG IN
                </button>
                <button
                  onClick={() => { setAuthTab("register"); setAuthOpen(true); }}
                  className="px-2 md:px-4 py-1 md:py-2 bg-accent text-accent-foreground rounded-full font-bold text-[9px] md:text-xs hover:opacity-90 transition-opacity cursor-pointer"
                >
                  REGISTER
                </button>
              </>
            )}
          </div>
        </div>

        {/* Mobile nav */}
        <nav className="bg-secondary border-b-2 border-bet-blue md:hidden flex justify-around items-center w-full">
          {navItems.map((item) => {
            const isActive = item.path === location.pathname;
            return (
              <a
                key={item.label}
                href={item.comingSoon ? undefined : item.path}
                onClick={(e) => { e.preventDefault(); if (!item.comingSoon) navigate(item.path); }}
                className={`flex-1 flex flex-col items-center py-0.5 relative ${isActive ? "border-b-[2px] border-accent" : ""} ${item.comingSoon ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
              >
                <div className={`w-5 h-5 rounded-md flex items-center justify-center mb-px ${isActive ? "bg-accent" : "bg-accent/70"}`}>
                  {item.icon && <img src={item.icon} alt={item.label} className="w-4 h-4 object-contain" />}
                </div>
                <span className="text-primary-foreground font-bold leading-none" style={{ fontSize: "6px" }}>
                  {item.label === "SPORT TALK" ? "S.TALK" : item.label}
                </span>
                {item.comingSoon && <span className="text-accent font-semibold leading-none" style={{ fontSize: "5px" }}>SOON</span>}
              </a>
            );
          })}
        </nav>

        {/* Desktop nav */}
        <nav className="bg-secondary hidden md:flex px-4 border-b-2 border-bet-blue overflow-x-auto scrollbar-none">
          {navItems.map((item) => {
            const isActive = item.path === location.pathname;
            return (
              <a
                key={item.label}
                href={item.comingSoon ? undefined : item.path}
                onClick={(e) => { e.preventDefault(); if (!item.comingSoon) navigate(item.path); }}
                className={`px-3 py-1.5 text-primary-foreground no-underline font-bold text-[11px] flex flex-row items-center gap-1.5 relative whitespace-nowrap ${isActive ? "border-b-[3px] border-accent" : ""} ${item.comingSoon ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
              >
                <div className={`w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 ${isActive ? "bg-accent/30" : "bg-white/10"}`}>
                  {item.icon && <img src={item.icon} alt={item.label} className="w-4 h-4 object-contain" />}
                </div>
                <span className="flex flex-col leading-tight">
                  {item.label}
                  {item.comingSoon && <span className="text-[7px] text-accent font-semibold leading-none">COMING SOON</span>}
                </span>
              </a>
            );
          })}
        </nav>
      </header>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} defaultTab={authTab} />

      {/* ── Floating deposit dialog ── */}
      <Dialog open={depositOpen} onOpenChange={(o) => { if (!o) { setDepositOpen(false); resetDeposit(); } }}>
        <DialogContent className="max-w-sm w-[92vw] rounded-2xl p-4">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">Deposit Funds</DialogTitle>
          </DialogHeader>

          {/* Method tabs */}
          <div className="flex rounded-lg overflow-hidden border border-border">
            {dynamicMethods.map(m => (
              <button
                key={m.val}
                onClick={() => {
                  if (!m.available) {
                    toast.error(`${m.label} is not supported for ${currency}.`);
                    return;
                  }
                  setDepositMethod(m.val);
                }}
                title={!m.available ? `Not supported for ${currency}` : undefined}
                className={`flex-1 flex flex-col items-center py-2 gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer relative
                  ${depositMethod === m.val ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-muted"}
                  ${!m.available ? "opacity-40" : ""}`}
              >
                <m.icon size={13} />
                {m.label}
                {!m.available && <span className="absolute top-0.5 right-1 text-[7px] text-destructive font-bold leading-none">✕</span>}
              </button>
            ))}
          </div>

          {/* Amount */}
          <div>
            <Label className="text-xs text-muted-foreground">Amount ({currency})</Label>
            <Input
              type="number"
              min={getMinDeposit(currency)}
              placeholder={`Min ${getMinDeposit(currency).toLocaleString()} ${currency}`}
              value={depositAmount}
              onChange={e => setDepositAmount(e.target.value)}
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
              <p className="text-[11px] text-muted-foreground">Pay securely with card or bank transfer. A hosted payment window will open — complete payment then click "I've Paid".</p>
              <Button className="w-full gap-2" onClick={handleCheckout} disabled={checkoutLoading || !depositAmount}>
                {checkoutLoading ? <><Loader2 size={13} className="animate-spin" /> Creating session...</> : <><Globe size={13} /> Open Secure Checkout</>}
              </Button>
            </div>
          )}

          {/* ── Direct card ── */}
          {depositMethod === "direct" && directStep === "form" && (
            <div className="space-y-3">
              <div>
                <Label className="text-xs text-muted-foreground">Card Number</Label>
                <Input value={cardNum} onChange={e => setCardNum(e.target.value)} placeholder="1234 5678 9012 3456" maxLength={19} className="mt-1 text-sm font-mono" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label className="text-xs text-muted-foreground">Month</Label>
                  <Input value={cardExpM} onChange={e => setCardExpM(e.target.value)} placeholder="MM" maxLength={2} className="mt-1 text-sm" />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Year</Label>
                  <Input value={cardExpY} onChange={e => setCardExpY(e.target.value)} placeholder="YY" maxLength={2} className="mt-1 text-sm" />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">CVV</Label>
                  <Input value={cardCVV} onChange={e => setCardCVV(e.target.value)} placeholder="123" maxLength={4} type="password" className="mt-1 text-sm" />
                </div>
              </div>
              <Button className="w-full gap-2" onClick={handleDirectCharge} disabled={directLoading || !depositAmount}>
                {directLoading ? <><Loader2 size={13} className="animate-spin" /> Processing...</> : <><CreditCard size={13} /> Charge Card</>}
              </Button>
            </div>
          )}

          {depositMethod === "direct" && directStep === "otp" && (
            <div className="space-y-3">
              <div className="bg-accent/10 border border-accent/30 rounded-lg p-3 text-center">
                <p className="text-xs font-semibold">OTP Sent</p>
                <p className="text-[11px] text-muted-foreground mt-1">Enter the OTP sent to your phone or email</p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">One-Time Password</Label>
                <Input value={directOTP} onChange={e => setDirectOTP(e.target.value)} placeholder="Enter OTP" className="mt-1 text-sm text-center tracking-widest font-mono" maxLength={8} />
              </div>
              <Button className="w-full gap-2" onClick={handleDirectOTP} disabled={otpLoading}>
                {otpLoading ? <><Loader2 size={13} className="animate-spin" /> Verifying...</> : <><CheckCircle2 size={13} /> Confirm Payment</>}
              </Button>
            </div>
          )}

          {depositMethod === "direct" && directStep === "done" && (
            <div className="text-center py-3 space-y-2">
              <CheckCircle2 size={36} className="text-[hsl(var(--success))] mx-auto" />
              <p className="font-semibold text-sm">Payment Successful!</p>
              <p className="text-xs text-muted-foreground">{currency} {parseInt(depositAmount).toLocaleString()} added to wallet.</p>
              <Button className="w-full" onClick={() => { setDepositOpen(false); resetDeposit(); }}>Done</Button>
            </div>
          )}

          {/* ── Mobile money ── */}
          {depositMethod === "mobile" && momoStep === "form" && (
            <div className="space-y-3">
              <p className="text-[11px] text-muted-foreground">A payment prompt will be sent to your phone. Approve with your PIN.</p>
              <div>
                <Label className="text-xs text-muted-foreground">Provider</Label>
                <select value={momoProvider} onChange={e => setMomoProvider(e.target.value)}
                  className="mt-1 w-full text-sm border border-input rounded-md px-3 py-2 bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
                  {mobileProviders.map(m => <option key={m.code} value={m.code}>{m.label}</option>)}
                </select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Mobile Number</Label>
                <Input value={momoPhone} onChange={e => setMomoPhone(e.target.value)} placeholder="+256700000000" className="mt-1 text-sm" />
              </div>
              <Button className="w-full gap-2" onClick={handleMomoDeposit} disabled={momoLoading || !depositAmount}>
                {momoLoading ? <><Loader2 size={13} className="animate-spin" /> Sending prompt...</> : <><Smartphone size={13} /> Send Payment Prompt</>}
              </Button>
            </div>
          )}

          {depositMethod === "mobile" && momoStep === "otp" && (
            <div className="space-y-3">
              <div className="bg-accent/10 border border-accent/30 rounded-lg p-3 text-center">
                <Smartphone size={18} className="text-accent mx-auto mb-1" />
                <p className="text-xs font-semibold">Approve on Your Phone</p>
                <p className="text-[11px] text-muted-foreground mt-1">Or enter the OTP if prompted</p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">OTP (if required)</Label>
                <Input value={momoOTP} onChange={e => setMomoOTP(e.target.value)} placeholder="Enter OTP" className="mt-1 text-sm text-center tracking-widest font-mono" maxLength={8} />
              </div>
              <Button className="w-full gap-2" onClick={handleMomoOTP} disabled={momoOtpLoading}>
                {momoOtpLoading ? <><Loader2 size={13} className="animate-spin" /> Confirming...</> : <><CheckCircle2 size={13} /> Confirm Payment</>}
              </Button>
            </div>
          )}

          {depositMethod === "mobile" && momoStep === "done" && (
            <div className="text-center py-3 space-y-2">
              <CheckCircle2 size={36} className="text-[hsl(var(--success))] mx-auto" />
              <p className="font-semibold text-sm">Payment Successful!</p>
              <p className="text-xs text-muted-foreground">{currency} {parseInt(depositAmount).toLocaleString()} added to wallet.</p>
              <Button className="w-full" onClick={() => { setDepositOpen(false); resetDeposit(); }}>Done</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Fincra checkout iframe dialog ── */}
      <Dialog open={checkoutIframeOpen} onOpenChange={(o) => { if (!o) { setCheckoutIframeOpen(false); setCheckoutIframeUrl(""); } }}>
        <DialogContent className="bg-card max-w-lg w-full p-0 overflow-hidden" style={{ height: "85vh", maxHeight: "700px" }}>
          <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-secondary">
            <div className="flex items-center gap-2">
              <Globe size={14} className="text-accent" />
              <span className="text-xs font-semibold text-foreground">Secure Checkout</span>
            </div>
            <div className="flex gap-2 items-center">
              <span className="text-[10px] bg-[hsl(var(--success))]/10 text-[hsl(var(--success))] border border-[hsl(var(--success))]/20 px-2 py-0.5 rounded-full">🔒 SSL Secured</span>
              <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1 px-2" onClick={handleVerifyCheckout} disabled={checkoutVerifying}>
                {checkoutVerifying ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
                {checkoutVerifying ? "Verifying..." : "I've Paid"}
              </Button>
            </div>
          </div>
          <div className="relative flex-1" style={{ height: "calc(85vh - 52px - 36px)", maxHeight: "612px" }}>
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
    </>
  );
};

export default SiteHeader;
