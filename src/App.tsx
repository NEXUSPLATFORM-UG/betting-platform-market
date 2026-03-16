import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { BetSlipProvider } from "@/contexts/BetSlipContext";
import { startMatchSync } from "@/services/matchSync";
import { startVsResultsSync } from "@/services/vsResultsSync";
import Index from "./pages/Index";
import Contact from "./pages/Contact";
import Dashboard from "./pages/Dashboard";
import MatchDetailPage from "./pages/MatchDetailPage";
import SportTalk from "./pages/SportTalk";
import VirtualSoccer from "./pages/VirtualSoccer";
import Results from "./pages/Results";
import VirtualSoccerResults from "./pages/VirtualSoccerResults";
import Games from "./pages/Games";
import AdminDashboard from "./pages/AdminDashboard";
import PaymentSuccess from "./pages/PaymentSuccess";
import NotFound from "./pages/NotFound";

// Start global sync services immediately — run regardless of page or auth state
startMatchSync();
startVsResultsSync();

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <BetSlipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/match/:matchId" element={<MatchDetailPage />} />
              <Route path="/virtual" element={<VirtualSoccer />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/sport-talk" element={<SportTalk />} />
              <Route path="/results" element={<Results />} />
              <Route path="/vs-results" element={<VirtualSoccerResults />} />
              <Route path="/games" element={<Games />} />
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/payment-success" element={<PaymentSuccess />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </BetSlipProvider>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
