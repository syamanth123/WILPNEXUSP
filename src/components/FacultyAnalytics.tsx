import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
} from "recharts";
import { TrendingUp, TrendingDown, Clock, ThumbsUp, CheckCircle } from "lucide-react";

// Mock analytics data
const responseTimeData = [
  { week: "Week 1", avgHours: 4.2 },
  { week: "Week 2", avgHours: 3.8 },
  { week: "Week 3", avgHours: 5.1 },
  { week: "Week 4", avgHours: 2.9 },
  { week: "Week 5", avgHours: 2.4 },
  { week: "Week 6", avgHours: 2.1 },
];

const satisfactionData = [
  { week: "Week 1", score: 4.2, responses: 12 },
  { week: "Week 2", score: 4.5, responses: 18 },
  { week: "Week 3", score: 4.3, responses: 15 },
  { week: "Week 4", score: 4.7, responses: 22 },
  { week: "Week 5", score: 4.8, responses: 25 },
  { week: "Week 6", score: 4.6, responses: 20 },
];

const resolutionData = [
  { week: "Week 1", resolved: 10, pending: 5, escalated: 2 },
  { week: "Week 2", resolved: 15, pending: 3, escalated: 1 },
  { week: "Week 3", resolved: 12, pending: 6, escalated: 3 },
  { week: "Week 4", resolved: 20, pending: 4, escalated: 1 },
  { week: "Week 5", resolved: 22, pending: 3, escalated: 0 },
  { week: "Week 6", resolved: 18, pending: 2, escalated: 1 },
];

const FacultyAnalytics = () => {
  // Calculate trends
  const avgResponseTime = responseTimeData[responseTimeData.length - 1].avgHours;
  const prevResponseTime = responseTimeData[responseTimeData.length - 2].avgHours;
  const responseTimeTrend = ((prevResponseTime - avgResponseTime) / prevResponseTime) * 100;

  const avgSatisfaction = satisfactionData[satisfactionData.length - 1].score;
  const prevSatisfaction = satisfactionData[satisfactionData.length - 2].score;
  const satisfactionTrend = ((avgSatisfaction - prevSatisfaction) / prevSatisfaction) * 100;

  const totalResolved = resolutionData.reduce((sum, w) => sum + w.resolved, 0);
  const resolutionRate = (totalResolved / (totalResolved + resolutionData.reduce((sum, w) => sum + w.pending + w.escalated, 0))) * 100;

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-600/80">Performance Overview</p>
          <h2 className="text-xl font-bold text-foreground">Faculty Analytics</h2>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-fade-in-up">
        <div className="bg-white/80 backdrop-blur-sm rounded-xl p-5 border border-blue-100/60 hover-lift shadow-sm transition-all duration-300 hover:shadow-md">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Avg Response Time</p>
              <p className="text-2xl font-bold text-foreground mt-1">{avgResponseTime}h</p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center">
                <Clock className="w-5 h-5 text-blue-600" />
              </div>
              {responseTimeTrend > 0 ? (
                <span className="text-xs text-emerald-600 flex items-center font-medium">
                  <TrendingDown className="w-3 h-3 mr-0.5" />
                  {responseTimeTrend.toFixed(1)}% faster
                </span>
              ) : (
                <span className="text-xs text-red-500 flex items-center font-medium">
                  <TrendingUp className="w-3 h-3 mr-0.5" />
                  {Math.abs(responseTimeTrend).toFixed(1)}% slower
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white/80 backdrop-blur-sm rounded-xl p-5 border border-indigo-100/60 hover-lift shadow-sm transition-all duration-300 hover:shadow-md">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Student Satisfaction</p>
              <p className="text-2xl font-bold text-foreground mt-1">{avgSatisfaction}/5</p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center">
                <ThumbsUp className="w-5 h-5 text-indigo-600" />
              </div>
              {satisfactionTrend >= 0 ? (
                <span className="text-xs text-emerald-600 flex items-center font-medium">
                  <TrendingUp className="w-3 h-3 mr-0.5" />
                  +{satisfactionTrend.toFixed(1)}%
                </span>
              ) : (
                <span className="text-xs text-red-500 flex items-center font-medium">
                  <TrendingDown className="w-3 h-3 mr-0.5" />
                  {satisfactionTrend.toFixed(1)}%
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white/80 backdrop-blur-sm rounded-xl p-5 border border-emerald-100/60 hover-lift shadow-sm transition-all duration-300 hover:shadow-md">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Resolution Rate</p>
              <p className="text-2xl font-bold text-foreground mt-1">{resolutionRate.toFixed(0)}%</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center">
              <CheckCircle className="w-5 h-5 text-emerald-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-fade-in-up" style={{ animationDelay: "100ms" }}>
        {/* Response Time Trend */}
        <Card className="bg-white/80 backdrop-blur-sm border-blue-100/40 shadow-sm hover:shadow-md transition-all duration-300">
          <CardHeader>
            <CardTitle className="text-foreground text-base">Response Time Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-56 sm:h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={responseTimeData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis 
                    dataKey="week" 
                    tick={{ fontSize: 12 }} 
                    className="text-muted-foreground"
                  />
                  <YAxis 
                    tick={{ fontSize: 12 }} 
                    className="text-muted-foreground"
                    label={{ value: 'Hours', angle: -90, position: 'insideLeft', fontSize: 12 }}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px'
                    }}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="avgHours" 
                    stroke="hsl(var(--primary))" 
                    strokeWidth={2}
                    dot={{ fill: 'hsl(var(--primary))' }}
                    name="Avg Hours"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Student Satisfaction */}
        <Card className="bg-white/80 backdrop-blur-sm border-blue-100/40 shadow-sm hover:shadow-md transition-all duration-300">
          <CardHeader>
            <CardTitle className="text-foreground text-base">Student Satisfaction Trends</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-56 sm:h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={satisfactionData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis 
                    dataKey="week" 
                    tick={{ fontSize: 12 }} 
                    className="text-muted-foreground"
                  />
                  <YAxis 
                    domain={[0, 5]}
                    tick={{ fontSize: 12 }} 
                    className="text-muted-foreground"
                    label={{ value: 'Score', angle: -90, position: 'insideLeft', fontSize: 12 }}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px'
                    }}
                  />
                  <Legend />
                  <Line 
                    type="monotone" 
                    dataKey="score" 
                    stroke="hsl(var(--success))" 
                    strokeWidth={2}
                    dot={{ fill: 'hsl(var(--success))' }}
                    name="Satisfaction Score"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Resolution Metrics */}
        <Card className="bg-white/80 backdrop-blur-sm border-blue-100/40 shadow-sm hover:shadow-md transition-all duration-300 lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-foreground text-base">Doubt Resolution Metrics</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64 sm:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={resolutionData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis 
                    dataKey="week" 
                    tick={{ fontSize: 12 }} 
                    className="text-muted-foreground"
                  />
                  <YAxis 
                    tick={{ fontSize: 12 }} 
                    className="text-muted-foreground"
                    label={{ value: 'Count', angle: -90, position: 'insideLeft', fontSize: 12 }}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px'
                    }}
                  />
                  <Legend />
                  <Bar dataKey="resolved" fill="hsl(var(--success))" name="Resolved" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="pending" fill="hsl(var(--warning))" name="Pending" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="escalated" fill="hsl(var(--destructive))" name="Escalated" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default FacultyAnalytics;
