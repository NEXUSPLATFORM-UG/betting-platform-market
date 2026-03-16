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
import { User, LogOut, LayoutDashboard, PlusCircle } from "lucide-react";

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
  const { isLoggedIn, balance, bonusBalance, logout, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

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
                <div className="flex items-center gap-1">
                  <div onClick={() => navigate("/dashboard")} className="flex items-center gap-0.5 bg-secondary px-2 md:px-3 py-0.5 md:py-1 rounded-full cursor-pointer hover:opacity-90 transition-opacity">
                    <span className="text-[8px] md:text-[9px] text-primary-foreground/70">UGX.</span>
                    <span className="text-[9px] md:text-xs font-bold text-accent">{balance.toLocaleString()}</span>
                  </div>
                  <button
                    onClick={() => navigate("/deposit")}
                    className="w-5 h-5 md:w-6 md:h-6 flex items-center justify-center rounded-full bg-accent text-accent-foreground hover:opacity-90 transition-opacity cursor-pointer"
                    title="Deposit"
                    data-testid="button-deposit"
                  >
                    <PlusCircle size={12} className="md:hidden" />
                    <PlusCircle size={14} className="hidden md:block" />
                  </button>
                </div>
                {bonusBalance > 0 && (
                  <div className="flex items-center gap-0.5 bg-accent/20 border border-accent/40 px-1.5 md:px-2 py-0.5 md:py-1 rounded-full">
                    <span className="text-[7px] md:text-[8px] text-accent font-black">FREE</span>
                    <span className="text-[8px] md:text-[9px] font-bold text-accent">{bonusBalance.toLocaleString()}</span>
                  </div>
                )}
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
    </>
  );
};

export default SiteHeader;
