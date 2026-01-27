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
import FacultyDashboard from "@/pages/FacultyDashboard";
import Login from "@/pages/Login";
import DevModeSwitch from "@/components/DevModeSwitch";
import { Doubt, currentUser } from "@/data/mockData";

const queryClient = new QueryClient();

const App = () => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [activeTab, setActiveTab] = useState('home');
  const [selectedDoubt, setSelectedDoubt] = useState<Doubt | null>(null);
  const [userRole, setUserRole] = useState<'student' | 'faculty' | 'admin' | 'ta'>(currentUser.role);

  const handleLogin = (role: 'student' | 'faculty') => {
    setIsLoggedIn(true);
    setUserRole(role);
    currentUser.role = role;
    
    if (role === 'faculty') {
      setActiveTab('faculty-dashboard');
    } else {
      setActiveTab('home');
    }
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setUserRole('student');
    currentUser.role = 'student';
    setActiveTab('home');
  };

  const handleSelectDoubt = (doubt: Doubt) => {
    setSelectedDoubt(doubt);
    setActiveTab('responses');
  };

  const handleNavigate = (page: string) => {
    setActiveTab(page);
  };

  const handleRoleChange = (role: 'student' | 'faculty') => {
    setUserRole(role);
    currentUser.role = role;
    if (role === 'faculty') {
      setActiveTab('faculty-dashboard');
    } else {
      setActiveTab('home');
    }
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
        return <Profile onNavigate={handleNavigate} onSelectDoubt={handleSelectDoubt} onLogout={handleLogout} />;
      case 'faculty-dashboard':
      case 'my-queue':
        return <FacultyDashboard onNavigate={handleNavigate} onLogout={handleLogout} />;
      case 'home':
      default:
        return <Home onNavigate={handleNavigate} onSelectDoubt={handleSelectDoubt} />;
    }
  };

  // Show login page if not logged in
  if (!isLoggedIn) {
    return (
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <Login onLogin={handleLogin} />
        </TooltipProvider>
      </QueryClientProvider>
    );
  }

  // Determine if the current page handles its own navigation
  const pageHandlesOwnNav = activeTab === 'faculty-dashboard' || activeTab === 'my-queue';

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <div className="min-h-screen bg-background">
          {!pageHandlesOwnNav && (
            <Navigation activeTab={activeTab} onTabChange={setActiveTab} onLogout={handleLogout} />
          )}
          {renderContent()}
          <DevModeSwitch currentRole={userRole} onRoleChange={handleRoleChange} />
        </div>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
