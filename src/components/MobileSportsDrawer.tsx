import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import soccerIcon from "@/assets/icons/soccer.svg";
import basketballIcon from "@/assets/icons/basketball.svg";
import cricketIcon from "@/assets/icons/cricket.svg";
import boxingIcon from "@/assets/icons/boxing.svg";
import tennisIcon from "@/assets/icons/tennis.svg";

const sports = [
  { icon: soccerIcon, label: "Soccer" },
  { icon: basketballIcon, label: "Basketball" },
  { icon: tennisIcon, label: "Tennis" },
  { icon: cricketIcon, label: "Cricket" },
  { icon: boxingIcon, label: "Boxing" },
];

interface MobileSportsDrawerProps {
  open: boolean;
  onClose: () => void;
  activeSport: string;
  onSportChange: (sport: string) => void;
}

const MobileSportsDrawer = ({ open, onClose, activeSport, onSportChange }: MobileSportsDrawerProps) => {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="left" className="w-[260px] p-0">
        <SheetHeader className="px-4 py-3 border-b border-border">
          <SheetTitle className="text-sm font-bold">Sports</SheetTitle>
        </SheetHeader>
        <div className="flex flex-col">
          {sports.map((sport) => (
            <button
              key={sport.label}
              onClick={() => { onSportChange(sport.label); onClose(); }}
              className={`w-full flex items-center gap-3 px-4 py-3.5 text-xs font-bold uppercase tracking-wide transition-colors ${
                activeSport === sport.label
                  ? "bg-bet-blue text-bet-blue-foreground border-l-[3px] border-accent"
                  : "text-foreground hover:bg-muted"
              }`}
            >
              <img src={sport.icon} alt={sport.label} className="w-5 h-5" style={{ filter: activeSport === sport.label ? 'brightness(0) invert(1)' : 'none' }} />
              {sport.label}
            </button>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default MobileSportsDrawer;
