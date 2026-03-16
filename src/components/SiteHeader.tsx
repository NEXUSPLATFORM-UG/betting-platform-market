import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import betmaliLogo from "@/assets/betmali-logo.png";
import virtualIcon from "@/assets/virtual-soccer-icon.png";
import sportIcon from "@/assets/nav-sport.png";
import gamesIcon from "@/assets/nav-games.png";
import resultIcon from "@/assets/nav-result.png";
import sportTalkIcon from "@/assets/nav-sporttalk.png";
import contactIcon from "@/assets/nav-contact.png";
import AuthModal from "@/components/AuthModal";
import { useAuth } from "@/contexts/AuthContext";
import { User, LogOut, LayoutDashboard, PlusCircle, Globe, Loader2, RefreshCw } from "lucide-react";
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

const SiteHeader = () => {
  const [authOpen, setAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const { isLoggedIn, balance, bonusBalance, logout, user, currency, profile, creditBalance } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [depositOpen, setDepositOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState("");
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutIframeUrl, setCheckoutIframeUrl] = useState("");
  const [checkoutIframeOpen, setCheckoutIframeOpen] = useState(false);
  const [checkoutRef, setCheckoutRef] = useState("");
  const [checkoutVerifying, setCheckoutVerifying] = useState(false);

  const resetDeposit = () => {
    setDepositAmount("");
    setCheckoutLoading(false);
    setCheckoutIframeUrl("");
    setCheckoutRef("");
  };

  const handleOpenDeposit = () => {
    resetDeposit();
    setDepositOpen(true);
  };

  const handleCheckout = async () => {
    const amount = parseInt(depositAmount);
    if (!amount || amount < 500) { toast.error(`Minimum deposit is ${currency} 500`); return; }
    if (!user || !profile) return;
    const customerName = profile.fullName?.trim() || user.displayName?.trim() || user.email?.split("@")[0] || "";
    if (!customerName) { toast.error("Please update your full name in Settings before making a payment"); return; }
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
          paymentMethods: ["card", "bank_transfer"],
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
        resetDeposit();
      } else {
        toast.error("Payment not confirmed yet. Complete payment in the Fincra window first, then click \"I've Paid\".");
      }
    } catch (e: any) {
      toast.error("Verification failed. Please try again.");
    } finally {
      setCheckoutVerifying(false);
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
        {/* Mobile nav: icon + tiny label, evenly spaced, no scroll */}
        <nav className="bg-secondary border-b-2 border-bet-blue md:hidden flex justify-around items-center w-full">
          {navItems.map((item) => {
            const isActive = item.path === location.pathname;
            return (
              <a
                key={item.label}
                href={item.comingSoon ? undefined : item.path}
                onClick={(e) => {
                  e.preventDefault();
                  if (!item.comingSoon) navigate(item.path);
                }}
                className={`flex-1 flex flex-col items-center py-0.5 relative ${
                  isActive ? "border-b-[2px] border-accent" : ""
                } ${item.comingSoon ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
              >
                <div className={`w-5 h-5 rounded-md flex items-center justify-center mb-px ${
                  isActive ? "bg-accent" : "bg-accent/70"
                }`}>
                  {item.icon && (
                    <img
                      src={item.icon}
                      alt={item.label}
                      className="w-4 h-4 object-contain"
                    />
                  )}
                </div>
                <span className="text-primary-foreground font-bold leading-none" style={{ fontSize: "6px" }}>
                  {item.label === "SPORT TALK" ? "S.TALK" : item.label}
                </span>
                {item.comingSoon && (
                  <span className="text-accent font-semibold leading-none" style={{ fontSize: "5px" }}>SOON</span>
                )}
              </a>
            );
          })}
        </nav>

        {/* Desktop nav: scrollable with icon + full label */}
        <nav className="bg-secondary hidden md:flex px-4 border-b-2 border-bet-blue overflow-x-auto scrollbar-none">
          {navItems.map((item) => {
            const isActive = item.path === location.pathname;
            return (
              <a
                key={item.label}
                href={item.comingSoon ? undefined : item.path}
                onClick={(e) => {
                  e.preventDefault();
                  if (!item.comingSoon) navigate(item.path);
                }}
                className={`px-3 py-1.5 text-primary-foreground no-underline font-bold text-[11px] flex flex-row items-center gap-1.5 relative whitespace-nowrap ${
                  isActive ? "border-b-[3px] border-accent" : ""
                } ${item.comingSoon ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
              >
                <div className={`w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 ${
                  isActive ? "bg-accent/30" : "bg-white/10"
                }`}>
                  {item.icon && (
                    <img
                      src={item.icon}
                      alt={item.label}
                      className="w-4 h-4 object-contain"
                    />
                  )}
                </div>
                <span className="flex flex-col leading-tight">
                  {item.label}
                  {item.comingSoon && (
                    <span className="text-[7px] text-accent font-semibold leading-none">COMING SOON</span>
                  )}
                </span>
              </a>
            );
          })}
        </nav>
      </header>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} defaultTab={authTab} />

      {/* Floating deposit dialog */}
      <Dialog open={depositOpen} onOpenChange={(o) => { if (!o) { setDepositOpen(false); resetDeposit(); } }}>
        <DialogContent className="max-w-sm w-[92vw] rounded-2xl p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Globe size={15} className="text-accent" /> Quick Deposit
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-1">
            <div>
              <Label className="text-xs text-muted-foreground">Amount ({currency})</Label>
              <Input
                data-testid="input-quick-deposit-amount"
                type="number"
                min={500}
                placeholder={`Min 500 ${currency}`}
                value={depositAmount}
                onChange={e => setDepositAmount(e.target.value)}
                className="mt-1"
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Pay securely via card or bank transfer. A Fincra checkout window will open — complete payment then click "I've Paid".
            </p>
            <Button
              data-testid="button-quick-deposit-checkout"
              className="w-full gap-2"
              onClick={handleCheckout}
              disabled={checkoutLoading || !depositAmount}
            >
              {checkoutLoading
                ? <><Loader2 size={14} className="animate-spin" /> Creating session...</>
                : <><Globe size={14} /> Open Secure Checkout</>}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Fincra checkout iframe dialog */}
      <Dialog open={checkoutIframeOpen} onOpenChange={(o) => { if (!o) { setCheckoutIframeOpen(false); setCheckoutIframeUrl(""); } }}>
        <DialogContent className="max-w-lg w-[96vw] p-3 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">Complete Payment</DialogTitle>
          </DialogHeader>
          <div className="flex justify-end mb-2">
            <Button
              size="sm"
              className="gap-1.5 text-xs h-8"
              onClick={handleVerifyCheckout}
              disabled={checkoutVerifying}
            >
              {checkoutVerifying ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
              {checkoutVerifying ? "Verifying..." : "I've Paid"}
            </Button>
          </div>
          {checkoutIframeUrl ? (
            <iframe
              src={checkoutIframeUrl}
              className="w-full rounded-xl border border-border"
              style={{ height: "420px" }}
              title="Fincra Checkout"
            />
          ) : (
            <div className="flex items-center justify-center h-48 text-muted-foreground text-xs">Loading payment window...</div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default SiteHeader;
