import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Home, Trophy, Receipt, User, MessageSquare } from "lucide-react";
import { useBetSlip } from "@/contexts/BetSlipContext";

const navItems = [
  { icon: Home, label: "Home", path: "/" },
  { icon: Trophy, label: "Sports", path: "/#sports" },
  { icon: Receipt, label: "Bet Slip", path: "/#betslip" },
  { icon: User, label: "Account", path: "/dashboard" },
  { icon: MessageSquare, label: "Talk", path: "/sport-talk" },
];

interface BottomNavProps {
  onOpenBetSlip: () => void;
  onOpenSports: () => void;
}

const BottomNav = ({ onOpenBetSlip, onOpenSports }: BottomNavProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { selections } = useBetSlip();

  const handleClick = (item: typeof navItems[0]) => {
    if (item.path === "/#betslip") {
      onOpenBetSlip();
    } else if (item.path === "/#sports") {
      onOpenSports();
    } else {
      navigate(item.path);
    }
  };

  const isActive = (path: string) => {
    if (path === "/") return location.pathname === "/";
    if (path.startsWith("/#")) return false;
    return location.pathname === path;
  };

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-[2000] bg-primary border-t border-border md:hidden">
      <div className="flex items-center justify-around h-14">
        {navItems.map((item) => {
          const active = isActive(item.path);
          const isBetSlip = item.path === "/#betslip";
          return (
            <button
              key={item.label}
              onClick={() => handleClick(item)}
              className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full relative transition-colors ${
                active ? "text-accent" : "text-primary-foreground/70"
              }`}
            >
              <div className="relative">
                <item.icon size={20} />
                {isBetSlip && selections.length > 0 && (
                  <span className="absolute -top-1.5 -right-2 bg-accent text-accent-foreground text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                    {selections.length}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-semibold">{item.label}</span>
            </button>
          );
        })}
      </div>
      {/* Safe area for notched phones */}
      <div className="h-[env(safe-area-inset-bottom)] bg-primary" />
    </nav>
  );
};

export default BottomNav;
