import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Users, MessageCircle, Calendar, BookOpen, Plus, TrendingUp } from 'lucide-react';

interface PeerGroupsProps {
  onNavigate: (page: string) => void;
}

const PeerGroups = ({ onNavigate }: PeerGroupsProps) => {
  const [joinedGroups] = useState([
    {
      id: '1',
      name: 'Data Structures Study Group',
      subject: 'Computer Science',
      members: 28,
      activeNow: 5,
      lastActivity: '2 hours ago',
      description: 'Weekly problem-solving sessions for algorithms and data structures',
      topics: ['Arrays', 'Trees', 'Graphs', 'Dynamic Programming'],
      upcoming: 'Tomorrow 3 PM - Tree Traversal Session'
    },
    {
      id: '2',
      name: 'Physics Problem Solvers',
      subject: 'Physics',
      members: 15,
      activeNow: 3,
      lastActivity: '1 hour ago',
      description: 'Solving complex physics problems together',
      topics: ['Mechanics', 'Thermodynamics', 'Electromagnetism'],
      upcoming: 'Friday 5 PM - Quantum Physics Discussion'
    }
  ]);

  const [suggestedGroups] = useState([
    {
      id: '3',
      name: 'Mathematics Masterclass',
      subject: 'Mathematics',
      members: 42,
      description: 'Advanced calculus and linear algebra discussions',
      topics: ['Calculus', 'Linear Algebra', 'Statistics']
    },
    {
      id: '4',
      name: 'Web Development Bootcamp',
      subject: 'Programming',
      members: 35,
      description: 'Full-stack development learning group',
      topics: ['React', 'Node.js', 'Database Design']
    }
  ]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-accent/5 to-secondary/10">
      <div className="max-w-6xl mx-auto p-6">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 bg-gradient-to-br from-primary to-secondary rounded-xl flex items-center justify-center">
                <Users className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-foreground">Peer Study Groups</h1>
                <p className="text-muted-foreground">Connect, collaborate, and learn together</p>
              </div>
            </div>
            <Button className="bg-primary hover:bg-primary/90">
              <Plus className="w-4 h-4 mr-2" />
              Create Group
            </Button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <Users className="w-5 h-5 text-primary" />
                <div>
                  <p className="text-2xl font-bold text-foreground">2</p>
                  <p className="text-sm text-muted-foreground">Groups Joined</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <MessageCircle className="w-5 h-5 text-accent" />
                <div>
                  <p className="text-2xl font-bold text-foreground">47</p>
                  <p className="text-sm text-muted-foreground">Discussions</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <TrendingUp className="w-5 h-5 text-secondary" />
                <div>
                  <p className="text-2xl font-bold text-foreground">89%</p>
                  <p className="text-sm text-muted-foreground">Active Rate</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* My Groups */}
        <div className="mb-8">
          <h2 className="text-xl font-semibold text-foreground mb-4">My Study Groups</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {joinedGroups.map((group) => (
              <Card key={group.id} className="hover:shadow-lg transition-shadow">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-lg">{group.name}</CardTitle>
                      <Badge variant="secondary" className="mt-1">{group.subject}</Badge>
                    </div>
                    <div className="flex items-center space-x-1 text-sm text-muted-foreground">
                      <Users className="w-4 h-4" />
                      <span>{group.members}</span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground mb-3">{group.description}</p>
                  
                  <div className="flex flex-wrap gap-1 mb-3">
                    {group.topics.map((topic) => (
                      <Badge key={topic} variant="outline" className="text-xs">
                        {topic}
                      </Badge>
                    ))}
                  </div>

                  <div className="space-y-2 mb-4">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Active now:</span>
                      <span className="text-primary font-medium">{group.activeNow} members</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Last activity:</span>
                      <span>{group.lastActivity}</span>
                    </div>
                  </div>

                  {group.upcoming && (
                    <div className="bg-accent/10 p-3 rounded-lg mb-4">
                      <div className="flex items-center space-x-2">
                        <Calendar className="w-4 h-4 text-primary" />
                        <span className="text-sm font-medium text-foreground">Upcoming Session</span>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">{group.upcoming}</p>
                    </div>
                  )}

                  <div className="flex space-x-2">
                    <Button size="sm" className="flex-1">
                      <MessageCircle className="w-4 h-4 mr-2" />
                      Join Discussion
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        {/* Suggested Groups */}
        <div>
          <h2 className="text-xl font-semibold text-foreground mb-4">Suggested for You</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {suggestedGroups.map((group) => (
              <Card key={group.id} className="hover:shadow-lg transition-shadow">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-lg">{group.name}</CardTitle>
                      <Badge variant="secondary" className="mt-1">{group.subject}</Badge>
                    </div>
                    <div className="flex items-center space-x-1 text-sm text-muted-foreground">
                      <Users className="w-4 h-4" />
                      <span>{group.members}</span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground mb-3">{group.description}</p>
                  
                  <div className="flex flex-wrap gap-1 mb-4">
                    {group.topics.map((topic) => (
                      <Badge key={topic} variant="outline" className="text-xs">
                        {topic}
                      </Badge>
                    ))}
                  </div>

                  <Button size="sm" variant="outline" className="w-full">
                    <Plus className="w-4 h-4 mr-2" />
                    Join Group
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PeerGroups;