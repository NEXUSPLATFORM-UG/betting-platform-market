import { useState, useEffect, useRef } from "react";
import { X, ChevronDown } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { COUNTRIES, detectCountryCode, getCountry, getMinDeposit } from "@/lib/currency";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: "login" | "register" | "forgot";
}

const AuthModal = ({ open, onClose, defaultTab = "login" }: AuthModalProps) => {
  const [tab, setTab] = useState<"login" | "register" | "forgot">(defaultTab);
  const { login, register, resetPassword } = useAuth();
  const [loading, setLoading] = useState(false);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [regFirstName, setRegFirstName] = useState("");
  const [regLastName, setRegLastName] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regCountry, setRegCountry] = useState("UG");
  const [regAgree, setRegAgree] = useState(false);
  const [countryDropOpen, setCountryDropOpen] = useState(false);
  const [detectingCountry, setDetectingCountry] = useState(false);
  const dropRef = useRef<HTMLDivElement>(null);

  const [forgotEmail, setForgotEmail] = useState("");

  const selectedCountry = getCountry(regCountry);

  useEffect(() => {
    if (!open || tab !== "register") return;
    setDetectingCountry(true);
    detectCountryCode().then(code => {
      setRegCountry(code);
      setDetectingCountry(false);
    });
  }, [open, tab]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) {
        setCountryDropOpen(false);
      }
    };
    if (countryDropOpen) document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [countryDropOpen]);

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
    if (!regFirstName.trim()) {
      toast.error("Please enter your first name");
      return;
    }
    if (!regLastName.trim()) {
      toast.error("Please enter your last name");
      return;
    }
    if (!regEmail || !regPhone || !regPassword) {
      toast.error("Please fill in all fields");
      return;
    }
    if (regPassword.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    if (!regAgree) {
      toast.error("You must agree to the Terms and Conditions");
      return;
    }
    const phoneCode = selectedCountry.phoneCode;
    const phoneWithCode = regPhone.startsWith("+") ? regPhone : `${phoneCode}${regPhone.replace(/^0/, "")}`;
    setLoading(true);
    const timeout = setTimeout(() => {
      setLoading(false);
      toast.error("Registration is taking too long. You may already be registered — try logging in.");
    }, 20000);
    try {
      await register(regEmail, phoneWithCode, regPassword, `${regFirstName.trim()} ${regLastName.trim()}`, regCountry, selectedCountry.currency);
      clearTimeout(timeout);
      toast.success("Account created successfully!");
      onClose();
    } catch (e: any) {
      clearTimeout(timeout);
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
      <div className="relative bg-card border border-border rounded-lg shadow-2xl w-[380px] z-10 animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
        <button onClick={onClose} className="absolute top-3 right-3 text-muted-foreground hover:text-foreground cursor-pointer z-10">
          <X size={18} />
        </button>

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
                  data-testid="input-login-email"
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
                  data-testid="input-login-password"
                  type="password"
                  value={loginPassword}
                  onChange={e => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-[38px] border border-border rounded px-3 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue"
                />
              </div>
              <button
                data-testid="button-login-submit"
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
              <div className="bg-accent/10 border border-accent/30 rounded-lg px-3 py-2 flex items-center gap-2.5">
                <img
                  src="https://en.numista.com/catalogue/photos/ouganda/6335bfef46d2a3.54855103-original.jpg"
                  alt="free bet coin"
                  className="w-14 h-10 rounded-md object-contain flex-shrink-0 border border-accent/40 bg-black/10"
                />
                <div>
                  <div className="text-[11px] font-black text-accent uppercase tracking-wide">{getMinDeposit(selectedCountry.currency).toLocaleString()} {selectedCountry.currency} Free Bet!</div>
                  <div className="text-[10px] text-muted-foreground leading-tight">Register now and get a free bet — play to win real money!</div>
                </div>
              </div>

              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="text-[11px] text-muted-foreground font-semibold mb-1 block">First Name</label>
                  <input
                    data-testid="input-register-firstname"
                    type="text"
                    value={regFirstName}
                    onChange={e => setRegFirstName(e.target.value)}
                    placeholder="First name"
                    className="w-full h-[38px] border border-border rounded px-3 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue"
                  />
                </div>
                <div className="flex-1">
                  <label className="text-[11px] text-muted-foreground font-semibold mb-1 block">Last Name</label>
                  <input
                    data-testid="input-register-lastname"
                    type="text"
                    value={regLastName}
                    onChange={e => setRegLastName(e.target.value)}
                    placeholder="Last name"
                    className="w-full h-[38px] border border-border rounded px-3 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] text-muted-foreground font-semibold mb-1 block">
                  Phone number
                  {detectingCountry && <span className="ml-1 text-muted-foreground font-normal">(detecting country...)</span>}
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-shrink-0" ref={dropRef}>
                    <button
                      type="button"
                      data-testid="select-register-country"
                      onClick={() => setCountryDropOpen(v => !v)}
                      className="h-[38px] flex items-center gap-1.5 px-2 border border-border rounded text-xs bg-muted text-foreground hover:border-bet-blue transition-colors cursor-pointer"
                    >
                      <img
                        src={`https://flagcdn.com/24x18/${selectedCountry.flag}.png`}
                        alt={selectedCountry.name}
                        className="w-5 h-auto rounded-sm"
                      />
                      <span className="font-semibold">{selectedCountry.phoneCode}</span>
                      <span className="text-[10px] font-bold text-muted-foreground border border-border rounded px-1 py-0.5 bg-background">
                        {selectedCountry.currency}
                      </span>
                      <ChevronDown size={11} className="text-muted-foreground" />
                    </button>
                    {countryDropOpen && (
                      <div className="absolute top-full left-0 mt-1 z-50 bg-card border border-border rounded-lg shadow-xl min-w-[200px] max-h-[240px] overflow-y-auto">
                        {COUNTRIES.map(c => (
                          <button
                            key={c.code}
                            type="button"
                            onClick={() => { setRegCountry(c.code); setCountryDropOpen(false); }}
                            className={`w-full flex items-center gap-2 px-3 py-2 text-xs text-left hover:bg-muted transition-colors cursor-pointer ${regCountry === c.code ? "bg-muted font-bold" : ""}`}
                          >
                            <img src={`https://flagcdn.com/24x18/${c.flag}.png`} alt={c.name} className="w-5 h-auto rounded-sm flex-shrink-0" />
                            <span className="flex-1">{c.name}</span>
                            <span className="text-muted-foreground font-semibold">{c.currency}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <input
                    data-testid="input-register-phone"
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
                  data-testid="input-register-email"
                  type="email"
                  value={regEmail}
                  onChange={e => setRegEmail(e.target.value)}
                  placeholder="email@example.com"
                  className="w-full h-[38px] border border-border rounded px-3 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue"
                />
              </div>

              <div>
                <label className="text-[11px] text-muted-foreground font-semibold mb-1 block">Password</label>
                <input
                  data-testid="input-register-password"
                  type="password"
                  value={regPassword}
                  onChange={e => setRegPassword(e.target.value)}
                  placeholder="Create password (min 6 chars)"
                  className="w-full h-[38px] border border-border rounded px-3 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue"
                />
              </div>

              <label className="flex items-start gap-2 text-[10px] text-muted-foreground cursor-pointer">
                <input
                  data-testid="checkbox-register-agree"
                  type="checkbox"
                  checked={regAgree}
                  onChange={e => setRegAgree(e.target.checked)}
                  className="mt-0.5"
                />
                I confirm I have read and agree to the Terms and Conditions and Privacy Policy, and I am at least 25 years old.
              </label>

              <button
                data-testid="button-register-submit"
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
                  data-testid="input-forgot-email"
                  type="email"
                  value={forgotEmail}
                  onChange={e => setForgotEmail(e.target.value)}
                  placeholder="email@example.com"
                  className="w-full h-[38px] border border-border rounded px-3 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue"
                />
              </div>
              <button
                data-testid="button-forgot-submit"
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
