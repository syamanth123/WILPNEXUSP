import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import Navigation from "@/components/Navigation";
import Home from "@/pages/Home";
import AskDoubt from "@/pages/AskDoubt";
import Responses from "@/pages/Responses";
import Profile from "@/pages/Profile";
import AIChat from "@/pages/AIChat";
import PeerGroups from "@/pages/PeerGroups";
import Feedback from "@/pages/Feedback";
import Notes from "@/pages/Notes";
import { Doubt } from "@/data/mockData";

const queryClient = new QueryClient();

const App = () => {
  const [activeTab, setActiveTab] = useState('home');
  const [selectedDoubt, setSelectedDoubt] = useState<Doubt | null>(null);

  const handleSelectDoubt = (doubt: Doubt) => {
    setSelectedDoubt(doubt);
    setActiveTab('responses');
  };

  const handleNavigate = (page: string) => {
    setActiveTab(page);
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'ask':
        return <AskDoubt onNavigate={handleNavigate} />;
      case 'ai-chat':
        return <AIChat onNavigate={handleNavigate} />;
      case 'peer-groups':
        return <PeerGroups onNavigate={handleNavigate} />;
      case 'notes':
        return <Notes onNavigate={handleNavigate} />;
      case 'feedback':
        return <Feedback onNavigate={handleNavigate} />;
      case 'responses':
        return <Responses doubt={selectedDoubt} onNavigate={handleNavigate} />;
      case 'profile':
        return <Profile onNavigate={handleNavigate} onSelectDoubt={handleSelectDoubt} />;
      case 'home':
      default:
        return <Home onNavigate={handleNavigate} onSelectDoubt={handleSelectDoubt} />;
    }
  };

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <div className="min-h-screen bg-background">
          <Navigation activeTab={activeTab} onTabChange={setActiveTab} />
          {renderContent()}
        </div>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
