import { useState } from 'react';
import { motion } from 'framer-motion';
import { pageVariants, pageTransition } from '@/lib/design-system/animations';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Trophy,
  Medal,
  Flame,
  Star,
  TrendingUp,
  Zap,
  Crown,
  Loader2,
  Award,
  Target,
} from 'lucide-react';
import { useGamification, useLeaderboard, useAllBadges, type Badge as BadgeType } from '@/hooks/useGamification';
import { useAuth } from '@/auth/AuthContext';

interface LeaderboardProps {
  onNavigate: (
    page: string,
    options?: {
      replace?: boolean;
      assessmentTab?: 'self' | 'faculty' | 'history' | 'leaderboard';
    },
  ) => void;
  returnTo?: string;
  returnAssessmentTab?: 'self' | 'faculty' | 'history' | 'leaderboard';
}

const levelColors: Record<number, string> = {
  1: 'from-gray-400 to-gray-500',
  2: 'from-green-400 to-green-600',
  3: 'from-blue-400 to-blue-600',
  4: 'from-indigo-400 to-indigo-600',
  5: 'from-purple-400 to-purple-600',
  6: 'from-pink-400 to-pink-600',
  7: 'from-red-400 to-red-600',
  8: 'from-orange-400 to-orange-600',
  9: 'from-yellow-400 to-yellow-600',
  10: 'from-amber-400 to-amber-600',
};

const rankEmojis = ['🥇', '🥈', '🥉'];

const Leaderboard = ({ onNavigate }: LeaderboardProps) => {
  const { user } = useAuth();
  const { profile, loading: profileLoading } = useGamification();
  const { entries, loading: lbLoading } = useLeaderboard(50);
  const { badges: allBadges, loading: badgesLoading } = useAllBadges();
  const [activeTab, setActiveTab] = useState('leaderboard');

  const earnedBadgeIds = new Set(profile?.badges?.map((b) => b.id) || []);

  return (
    <motion.div className="min-h-screen" initial="initial" animate="animate" exit="exit" variants={pageVariants} transition={pageTransition}>
      <div className="page-shell max-w-6xl py-6">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-center space-x-3 mb-6"
        >
          <div className="w-12 h-12 bg-gradient-to-br from-amber-400 to-orange-500 rounded-xl flex items-center justify-center shadow-lg shadow-amber-200/40 animate-float-3d">
            <Trophy className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Leaderboard & Achievements</h1>
            <p className="text-muted-foreground">Earn XP, unlock badges, climb the ranks</p>
          </div>
        </motion.div>

        {/* XP Profile Card */}
        {profile && (
          <Card className="mb-6 overflow-hidden">
            <div className={`h-2 bg-gradient-to-r ${levelColors[profile.level] || levelColors[1]}`} />
            <CardContent className="p-6">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div className="text-center">
                  <div className={`w-16 h-16 mx-auto rounded-full bg-gradient-to-br ${levelColors[profile.level] || levelColors[1]} flex items-center justify-center text-white text-xl font-bold mb-2`}>
                    {profile.level}
                  </div>
                  <p className="text-sm font-medium">Level</p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 mb-1">
                    <Zap className="w-5 h-5 text-amber-500" />
                    <span className="text-2xl font-bold">{profile.total_xp}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">Total XP</p>
                  <Progress value={profile.xp_progress} className="mt-1 h-2" />
                  <p className="text-xs text-muted-foreground mt-0.5">{profile.next_level_xp} XP for next level</p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 mb-1">
                    <Flame className="w-5 h-5 text-orange-500" />
                    <span className="text-2xl font-bold">{profile.streak_days}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">Day Streak</p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 mb-1">
                    <Award className="w-5 h-5 text-purple-500" />
                    <span className="text-2xl font-bold">{profile.badges?.length || 0}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">Badges</p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 mb-1">
                    <Target className="w-5 h-5 text-blue-500" />
                    <span className="text-2xl font-bold">{profile.recent_xp?.length || 0}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">Recent Actions</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-4">
            <TabsTrigger value="leaderboard" className="gap-1">
              <Trophy className="w-4 h-4" /> Leaderboard
            </TabsTrigger>
            <TabsTrigger value="badges" className="gap-1">
              <Medal className="w-4 h-4" /> All Badges
            </TabsTrigger>
            <TabsTrigger value="activity" className="gap-1">
              <TrendingUp className="w-4 h-4" /> My Activity
            </TabsTrigger>
          </TabsList>

          {/* LEADERBOARD TAB */}
          <TabsContent value="leaderboard">
            {lbLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="rounded-xl border border-border/40 bg-card p-4 flex items-center gap-4">
                    <Skeleton className="w-10 h-10 rounded-full" />
                    <Skeleton className="w-10 h-10 rounded-full" />
                    <div className="flex-1"><Skeleton className="h-4 w-1/3 rounded mb-1" /><Skeleton className="h-3 w-1/5 rounded" /></div>
                    <Skeleton className="h-5 w-16 rounded" />
                  </div>
                ))}
              </div>
            ) : entries.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <Trophy className="w-12 h-12 mx-auto mb-4 opacity-40" />
                <p>No leaderboard data yet. Start earning XP!</p>
              </div>
            ) : (
              <div className="space-y-2">
                {entries.map((entry) => {
                  const isMe = entry.user_email === user?.email;
                  return (
                    <Card key={entry.user_email} className={`transition-shadow ${isMe ? 'ring-2 ring-primary shadow-md' : 'hover:shadow-sm'}`}>
                      <CardContent className="p-4 flex items-center gap-4">
                        {/* Rank */}
                        <div className="w-10 text-center text-lg font-bold">
                          {entry.rank <= 3 ? (
                            <span className="text-2xl">{rankEmojis[entry.rank - 1]}</span>
                          ) : (
                            <span className="text-muted-foreground">#{entry.rank}</span>
                          )}
                        </div>

                        {/* Avatar */}
                        <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${levelColors[entry.level] || levelColors[1]} flex items-center justify-center text-white font-bold text-sm`}>
                          {entry.level}
                        </div>

                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <span className="font-medium truncate flex items-center">
                            <span className="truncate">{entry.user_name || entry.user_email}</span>
                            {isMe && <Badge className="ml-2 text-xs shrink-0" variant="secondary">You</Badge>}
                          </span>
                          <p className="text-sm text-muted-foreground truncate">{entry.user_role || 'student'}</p>
                        </div>

                        {/* Stats */}
                        <div className="flex items-center gap-4 text-sm">
                          <div className="flex items-center gap-1">
                            <Flame className="w-4 h-4 text-orange-500" />
                            <span>{entry.streak_days}d</span>
                          </div>
                          <div className="flex items-center gap-1 font-medium">
                            <Star className="w-4 h-4 text-amber-500" />
                            <span>{entry.total_xp} XP</span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* BADGES TAB */}
          <TabsContent value="badges">
            {badgesLoading ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="rounded-xl border border-border/40 bg-card p-4 text-center">
                    <Skeleton className="w-12 h-12 rounded-full mx-auto mb-2" />
                    <Skeleton className="h-3.5 w-2/3 mx-auto rounded mb-1" />
                    <Skeleton className="h-3 w-full rounded" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {allBadges.map((badge) => {
                  const earned = earnedBadgeIds.has(badge.id);
                  return (
                    <Card key={badge.id} className={`text-center transition-all ${earned ? 'ring-1 ring-primary/30 bg-primary/5' : 'opacity-60'}`}>
                      <CardContent className="p-4">
                        <div className="text-4xl mb-2">{badge.icon}</div>
                        <p className="font-medium text-sm">{badge.name}</p>
                        <p className="text-xs text-muted-foreground mt-1">{badge.description}</p>
                        {earned ? (
                          <Badge className="mt-2 bg-green-100 text-green-700 text-xs">Earned!</Badge>
                        ) : (
                          <Badge variant="outline" className="mt-2 text-xs">Locked</Badge>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* ACTIVITY TAB */}
          <TabsContent value="activity">
            {profileLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="rounded-xl border border-border/40 bg-card p-4 flex items-center gap-4">
                    <Skeleton className="w-10 h-10 rounded-full" />
                    <div className="flex-1"><Skeleton className="h-3.5 w-1/2 rounded mb-1" /><Skeleton className="h-3 w-1/3 rounded" /></div>
                    <Skeleton className="h-5 w-16 rounded" />
                  </div>
                ))}
              </div>
            ) : !profile?.recent_xp?.length ? (
              <div className="text-center py-16 text-muted-foreground">
                <TrendingUp className="w-12 h-12 mx-auto mb-4 opacity-40" />
                <p>No activity yet. Ask doubts, answer questions, and take quizzes to earn XP!</p>
              </div>
            ) : (
              <div className="space-y-2">
                {profile.recent_xp.map((evt) => (
                  <Card key={evt.id}>
                    <CardContent className="p-4 flex items-center gap-4">
                      <div className="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center">
                        <Zap className="w-5 h-5 text-amber-600" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-medium">
                          {evt.action.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(evt.created_at).toLocaleDateString()} at{' '}
                          {new Date(evt.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                      <Badge className="bg-amber-100 text-amber-700 font-bold">+{evt.xp_earned} XP</Badge>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </motion.div>
  );
};

export default Leaderboard;
