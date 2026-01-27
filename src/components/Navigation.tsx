import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Home, MessageSquare, User, Menu, X, Bot, Users, MessageCircle, BookOpen, ClipboardList, LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import wilpLogo from '@/assets/wilp-logo.png';
import { currentUser } from '@/data/mockData';
import NotificationBell from '@/components/NotificationBell';

interface NavigationProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  onLogout?: () => void;
}

const Navigation = ({ activeTab, onTabChange, onLogout }: NavigationProps) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const isFacultyOrTA = currentUser.role === 'faculty' || currentUser.role === 'ta';

  // Different nav items for faculty/TA vs students
  // Faculty/TA: Only Home, My Queue, and Profile - focused on doubt resolution
  const navItems = isFacultyOrTA ? [
    { id: 'faculty-dashboard', label: 'Home', icon: Home, category: 'main' },
    { id: 'my-queue', label: 'My Queue', icon: ClipboardList, category: 'main' },
    { id: 'profile', label: 'Profile', icon: User, category: 'account' },
  ] : [
    { id: 'home', label: 'Home', icon: Home, category: 'main' },
    { id: 'ask', label: 'Ask Doubt', icon: MessageSquare, category: 'main' },
    { id: 'notes', label: 'Notes & Resources', icon: BookOpen, category: 'study' },
    { id: 'ai-chat', label: 'AI Tutor', icon: Bot, category: 'assistance' },
    { id: 'peer-groups', label: 'Peer Groups', icon: Users, category: 'community' },
    { id: 'feedback', label: 'Feedback', icon: MessageCircle, category: 'support' },
    { id: 'profile', label: 'Profile', icon: User, category: 'account' },
  ];

  const getNavCategories = () => {
    const categories = {
      main: navItems.filter(item => item.category === 'main'),
      study: navItems.filter(item => item.category === 'study'),
      assistance: navItems.filter(item => item.category === 'assistance'),
      community: navItems.filter(item => item.category === 'community'),
      support: navItems.filter(item => item.category === 'support'),
      account: navItems.filter(item => item.category === 'account'),
    };
    return categories;
  };

  return (
    <nav className="bg-card border-b border-border px-4 py-3 sticky top-0 z-50 backdrop-blur-sm bg-card/95">
      <div className="max-w-6xl mx-auto flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-3">
            <img 
              src={wilpLogo} 
              alt="WILP Nexus Logo" 
              className="h-12 w-12 object-contain rounded-full mix-blend-multiply"
            />
            <span className="text-xl">
              <span className="font-bold text-primary">WILP</span>
              <span className="font-medium text-muted-foreground"> Nexus</span>
            </span>
          </div>
        </div>
        
        {/* Desktop Navigation - Organized Panel */}
        <div className="hidden lg:flex items-center space-x-6">
          {/* Main Actions */}
          <div className="flex items-center space-x-1">
            {getNavCategories().main.map((item) => {
              const Icon = item.icon;
              return (
                <Button
                  key={item.id}
                  variant={activeTab === item.id ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => onTabChange(item.id)}
                  className={cn(
                    "flex items-center space-x-2 transition-all",
                    activeTab === item.id && "bg-primary text-primary-foreground shadow-md"
                  )}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </Button>
              );
            })}
          </div>

          {/* Study Tools - Only show for non-faculty/TA */}
          {!isFacultyOrTA && getNavCategories().study.length > 0 && (
            <div className="border-l border-border pl-4">
              <div className="flex items-center space-x-1">
                {getNavCategories().study.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Button
                      key={item.id}
                      variant={activeTab === item.id ? 'default' : 'ghost'}
                      size="sm"
                      onClick={() => onTabChange(item.id)}
                      className={cn(
                        "flex items-center space-x-2 transition-all",
                        activeTab === item.id && "bg-primary text-primary-foreground shadow-md"
                      )}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </Button>
                  );
                })}
              </div>
            </div>
          )}

          {/* AI & Community - Only show for non-faculty/TA */}
          {!isFacultyOrTA && (getNavCategories().assistance.length > 0 || getNavCategories().community.length > 0) && (
            <div className="border-l border-border pl-4">
              <div className="flex items-center space-x-1">
                {[...getNavCategories().assistance, ...getNavCategories().community].map((item) => {
                  const Icon = item.icon;
                  return (
                    <Button
                      key={item.id}
                      variant={activeTab === item.id ? 'default' : 'ghost'}
                      size="sm"
                      onClick={() => onTabChange(item.id)}
                      className={cn(
                        "flex items-center space-x-2 transition-all",
                        activeTab === item.id && "bg-primary text-primary-foreground shadow-md"
                      )}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </Button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Notifications & Support & Account */}
          <div className="border-l border-border pl-4">
            <div className="flex items-center space-x-1">
              <NotificationBell userRole={currentUser.role} />
              {[...getNavCategories().support, ...getNavCategories().account].map((item) => {
                const Icon = item.icon;
                return (
                  <Button
                    key={item.id}
                    variant={activeTab === item.id ? 'default' : 'ghost'}
                    size="sm"
                    onClick={() => onTabChange(item.id)}
                    className={cn(
                      "flex items-center space-x-2 transition-all",
                      activeTab === item.id && "bg-primary text-primary-foreground shadow-md"
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </Button>
                );
              })}
              {onLogout && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onLogout}
                  className="flex items-center space-x-2 text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout</span>
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Tablet Navigation */}
        <div className="hidden md:flex lg:hidden items-center space-x-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Button
                key={item.id}
                variant={activeTab === item.id ? 'default' : 'ghost'}
                size="sm"
                onClick={() => onTabChange(item.id)}
                className={cn(
                  "flex items-center space-x-1 transition-all",
                  activeTab === item.id && "bg-primary text-primary-foreground shadow-md"
                )}
              >
                <Icon className="w-4 h-4" />
                <span className="text-xs">{item.label.split(' ')[0]}</span>
              </Button>
            );
          })}
        </div>

        {/* Mobile Menu Button */}
        <div className="md:hidden">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </Button>
        </div>
      </div>

      {/* Mobile Navigation Panel */}
      {isMobileMenuOpen && (
        <div className="md:hidden bg-card/95 backdrop-blur-sm border-t border-border">
          <div className="p-4">
            <div className="space-y-4">
              {/* Main Section */}
              <div>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Main</h3>
                <div className="grid grid-cols-2 gap-2">
                  {getNavCategories().main.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Button
                        key={item.id}
                        variant={activeTab === item.id ? 'default' : 'ghost'}
                        size="sm"
                        onClick={() => {
                          onTabChange(item.id);
                          setIsMobileMenuOpen(false);
                        }}
                        className={cn(
                          "flex items-center justify-start space-x-2 h-10",
                          activeTab === item.id && "bg-primary text-primary-foreground"
                        )}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-sm">{item.label}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>

              {/* Study Tools */}
              <div>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Study Tools</h3>
                <div className="grid grid-cols-1 gap-2">
                  {getNavCategories().study.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Button
                        key={item.id}
                        variant={activeTab === item.id ? 'default' : 'ghost'}
                        size="sm"
                        onClick={() => {
                          onTabChange(item.id);
                          setIsMobileMenuOpen(false);
                        }}
                        className={cn(
                          "flex items-center justify-start space-x-2 h-10",
                          activeTab === item.id && "bg-primary text-primary-foreground"
                        )}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-sm">{item.label}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>

              {/* AI & Community */}
              <div>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Assistance & Community</h3>
                <div className="grid grid-cols-2 gap-2">
                  {[...getNavCategories().assistance, ...getNavCategories().community].map((item) => {
                    const Icon = item.icon;
                    return (
                      <Button
                        key={item.id}
                        variant={activeTab === item.id ? 'default' : 'ghost'}
                        size="sm"
                        onClick={() => {
                          onTabChange(item.id);
                          setIsMobileMenuOpen(false);
                        }}
                        className={cn(
                          "flex items-center justify-start space-x-2 h-10",
                          activeTab === item.id && "bg-primary text-primary-foreground"
                        )}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-sm">{item.label}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>

              {/* Support & Account */}
              <div>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Support & Account</h3>
                <div className="grid grid-cols-2 gap-2">
                  {[...getNavCategories().support, ...getNavCategories().account].map((item) => {
                    const Icon = item.icon;
                    return (
                      <Button
                        key={item.id}
                        variant={activeTab === item.id ? 'default' : 'ghost'}
                        size="sm"
                        onClick={() => {
                          onTabChange(item.id);
                          setIsMobileMenuOpen(false);
                        }}
                        className={cn(
                          "flex items-center justify-start space-x-2 h-10",
                          activeTab === item.id && "bg-primary text-primary-foreground"
                        )}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-sm">{item.label}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navigation;