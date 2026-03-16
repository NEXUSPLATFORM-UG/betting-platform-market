import SiteHeader from "@/components/SiteHeader";
import BottomNav from "@/components/BottomNav";
import { useIsMobile } from "@/hooks/use-mobile";

function getTodayParam() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

const STATS_URL = `https://eventsstat.com/en/statistic/${getTodayParam()}?w=1920&ln=en&r=0&geo=1&tz=3&mh=0&g=-1#1`;

const Results = () => {
  const isMobile = useIsMobile();

  return (
    <>
      <SiteHeader />
      <div
        className={`flex flex-col pt-[58px] md:pt-[72px] ${isMobile ? "pb-16" : ""} bg-background`}
        style={{ height: "100dvh" }}
      >
        <iframe
          src={STATS_URL}
          title="Results & Statistics"
          className="flex-1 w-full border-0"
          allow="fullscreen"
          loading="lazy"
        />
      </div>
      {isMobile && <BottomNav onOpenBetSlip={() => {}} onOpenSports={() => {}} />}
    </>
  );
};

export default Results;
