import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Calendar, BookOpen, LogOut } from 'lucide-react';
import { Doubt, currentUser } from '@/data/mockData';

interface ProfileProps {
  onNavigate: (page: string) => void;
  onSelectDoubt: (doubt: Doubt) => void;
  onLogout?: () => void;
}

const Profile = ({
  onNavigate,
  onSelectDoubt,
  onLogout
}: ProfileProps) => {
  const isFacultyOrTA = currentUser.role === 'faculty' || currentUser.role === 'ta' || currentUser.role === 'admin';

  // User data based on role
  const userData = isFacultyOrTA ? {
    name: 'Prof. Deepanshu',
    avatar: 'PD',
    email: 'deepanshu@bits.edu',
    jobTitle: 'Assistant Professor, Department of Management',
    joinDate: 'January 2020',
    class: 'Faculty',
    subjects: ['Management', 'Business Analytics', 'Operations Research']
  } : {
    name: 'Aryan',
    avatar: 'AR',
    email: 'aryan@wipro.com',
    jobTitle: 'Data Analyst at WIPRO',
    joinDate: 'September 2024',
    class: 'Working Professional',
    subjects: ['Mathematics', 'Physics', 'Chemistry']
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto p-6">
        {/* Profile Header */}
        <Card className="bg-card border-border">
          <CardContent className="pt-6">
            <div className="flex items-start space-x-4">
              <Avatar className="w-20 h-20">
                <AvatarFallback className="bg-primary text-primary-foreground text-2xl">
                  {userData.avatar}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <h1 className="text-2xl font-bold text-foreground mb-2">{userData.name}</h1>
                <p className="text-muted-foreground mb-1">{userData.jobTitle}</p>
                <p className="text-muted-foreground mb-2">{userData.email}</p>
                <div className="flex items-center space-x-4 text-sm text-muted-foreground mb-4">
                  <div className="flex items-center space-x-1">
                    <Calendar className="w-4 h-4" />
                    <span>Joined {userData.joinDate}</span>
                  </div>
                  <div className="flex items-center space-x-1">
                    <BookOpen className="w-4 h-4" />
                    <span>{userData.class}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {userData.subjects.map(subject => (
                    <Badge key={subject} variant="secondary">
                      {subject}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm">
                  Edit Profile
                </Button>
                {onLogout && (
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={onLogout} 
                    className="text-destructive border-destructive hover:bg-destructive hover:text-destructive-foreground"
                  >
                    <LogOut className="w-4 h-4 mr-2" />
                    Logout
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Profile;
