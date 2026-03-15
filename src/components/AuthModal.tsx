import { useState } from "react";
import { X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: "login" | "register" | "forgot";
}

const AuthModal = ({ open, onClose, defaultTab = "login" }: AuthModalProps) => {
  const [tab, setTab] = useState<"login" | "register" | "forgot">(defaultTab);
  const { login, register, resetPassword } = useAuth();
  const [loading, setLoading] = useState(false);

  // Login fields
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Register fields
  const [regPhone, setRegPhone] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regAgree, setRegAgree] = useState(false);

  // Forgot
  const [forgotEmail, setForgotEmail] = useState("");

  if (!open) return null;

  const handleLogin = async () => {
    if (!loginEmail || !loginPassword) {
      toast.error("Please fill in all fields");
      return;
    }
    setLoading(true);
    try {
      await login(loginEmail, loginPassword);
      toast.success("Logged in successfully!");
      onClose();
    } catch (e: any) {
      toast.error(e.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    if (!regEmail || !regPhone || !regPassword) {
      toast.error("Please fill in all fields");
      return;
    }
    if (!regAgree) {
      toast.error("You must agree to the Terms and Conditions");
      return;
    }
    const phoneWithCode = regPhone.startsWith("+") ? regPhone : `+256${regPhone.replace(/^0/, "")}`;
    setLoading(true);
    try {
      await register(regEmail, phoneWithCode, regPassword);
      toast.success("Account created successfully!");
      onClose();
    } catch (e: any) {
      toast.error(e.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async () => {
    if (!forgotEmail) {
      toast.error("Please enter your email");
      return;
    }
    setLoading(true);
    try {
      await resetPassword(forgotEmail);
      toast.success("Password reset email sent! Check your inbox.");
      setTab("login");
    } catch (e: any) {
      toast.error(e.message || "Failed to send reset email");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative bg-card border border-border rounded-lg shadow-2xl w-[380px] z-10 animate-in fade-in zoom-in-95 duration-200">
        <button onClick={onClose} className="absolute top-3 right-3 text-muted-foreground hover:text-foreground cursor-pointer">
          <X size={18} />
        </button>

        {/* Tabs */}
        <div className="flex border-b border-border">
          {(["login", "register"] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-3 text-xs font-bold text-center cursor-pointer transition-colors ${
                tab === t ? "border-b-2 border-bet-blue text-foreground" : "text-muted-foreground"
              }`}
            >
              {t === "login" ? "LOG IN" : "REGISTER"}
            </button>
          ))}
        </div>

        <div className="p-5 space-y-3">
          {tab === "login" && (
            <>
              <div>
                <label className="text-[11px] text-muted-foreground font-semibold mb-1 block">Email or Phone</label>
                <input
                  type="text"
                  value={loginEmail}
                  onChange={e => setLoginEmail(e.target.value)}
                  placeholder="email@example.com or 07XX XXX XXX"
                  className="w-full h-[38px] border border-border rounded px-3 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue"
                />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground font-semibold mb-1 block">Password</label>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={e => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-[38px] border border-border rounded px-3 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue"
                />
              </div>
              <button
                onClick={handleLogin}
                disabled={loading}
                className="w-full h-[40px] bg-bet-blue text-bet-blue-foreground font-bold text-sm rounded hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
              >
                {loading ? "LOGGING IN..." : "LOG IN"}
              </button>
              <p
                onClick={() => setTab("forgot")}
                className="text-[11px] text-center text-muted-foreground cursor-pointer hover:underline"
              >
                Forgot password?
              </p>
            </>
          )}

          {tab === "register" && (
            <>
              {/* Free bet promo banner */}
              <div className="bg-accent/10 border border-accent/30 rounded-lg px-3 py-2 flex items-center gap-2.5">
                <img
                  src="https://en.numista.com/catalogue/photos/ouganda/6335bfef46d2a3.54855103-original.jpg"
                  alt="UGX coin"
                  className="w-14 h-10 rounded-md object-contain flex-shrink-0 border border-accent/40 bg-black/10"
                />
                <div>
                  <div className="text-[11px] font-black text-accent uppercase tracking-wide">1,000 UGX Free Bet!</div>
                  <div className="text-[10px] text-muted-foreground leading-tight">Register now and get a free bet — play to win real money!</div>
                </div>
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground font-semibold mb-1 block">Phone number</label>
                <div className="flex gap-2">
                  <span className="h-[38px] flex items-center gap-1.5 px-2 border border-border rounded text-xs bg-muted text-foreground flex-shrink-0">
                    <img src="https://flagcdn.com/24x18/ug.png" alt="Uganda" className="w-5 h-auto rounded-sm" />
                    +256
                  </span>
                  <input
                    type="tel"
                    value={regPhone}
                    onChange={e => setRegPhone(e.target.value)}
                    placeholder="7XX XXX XXX"
                    className="flex-1 h-[38px] border border-border rounded px-3 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground font-semibold mb-1 block">Email</label>
                <input
                  type="email"
                  value={regEmail}
                  onChange={e => setRegEmail(e.target.value)}
                  placeholder="email@example.com"
                  className="w-full h-[38px] border border-border rounded px-3 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue"
                />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground font-semibold mb-1 block">Currency</label>
                <div className="h-[38px] flex items-center px-3 border border-border rounded text-sm bg-muted text-foreground">
                  Ugandan Shilling (UGX)
                </div>
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground font-semibold mb-1 block">Password</label>
                <input
                  type="password"
                  value={regPassword}
                  onChange={e => setRegPassword(e.target.value)}
                  placeholder="Create password (min 6 chars)"
                  className="w-full h-[38px] border border-border rounded px-3 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue"
                />
              </div>
              <label className="flex items-start gap-2 text-[10px] text-muted-foreground">
                <input type="checkbox" checked={regAgree} onChange={e => setRegAgree(e.target.checked)} className="mt-0.5" />
                I confirm I have read and agree to the Terms and Conditions and Privacy Policy, and I am at least 25 years old.
              </label>
              <button
                onClick={handleRegister}
                disabled={loading}
                className="w-full h-[40px] bg-accent text-accent-foreground font-bold text-sm rounded hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
              >
                {loading ? "REGISTERING..." : "REGISTER"}
              </button>
            </>
          )}

          {tab === "forgot" && (
            <>
              <p className="text-xs text-muted-foreground">Enter your email to receive a password reset link.</p>
              <div>
                <label className="text-[11px] text-muted-foreground font-semibold mb-1 block">Email</label>
                <input
                  type="email"
                  value={forgotEmail}
                  onChange={e => setForgotEmail(e.target.value)}
                  placeholder="email@example.com"
                  className="w-full h-[38px] border border-border rounded px-3 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue"
                />
              </div>
              <button
                onClick={handleForgot}
                disabled={loading}
                className="w-full h-[40px] bg-bet-blue text-bet-blue-foreground font-bold text-sm rounded hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
              >
                {loading ? "SENDING..." : "SEND RESET LINK"}
              </button>
              <p
                onClick={() => setTab("login")}
                className="text-[11px] text-center text-muted-foreground cursor-pointer hover:underline"
              >
                Back to Login
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthModal;
