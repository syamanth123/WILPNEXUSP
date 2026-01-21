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
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-card border-border">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Avg Response Time</p>
                <p className="text-2xl font-bold text-foreground">{avgResponseTime}h</p>
              </div>
              <div className="flex items-center gap-1">
                <Clock className="w-5 h-5 text-primary" />
                {responseTimeTrend > 0 ? (
                  <span className="text-xs text-success flex items-center">
                    <TrendingDown className="w-3 h-3 mr-1" />
                    {responseTimeTrend.toFixed(1)}% faster
                  </span>
                ) : (
                  <span className="text-xs text-destructive flex items-center">
                    <TrendingUp className="w-3 h-3 mr-1" />
                    {Math.abs(responseTimeTrend).toFixed(1)}% slower
                  </span>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Student Satisfaction</p>
                <p className="text-2xl font-bold text-foreground">{avgSatisfaction}/5</p>
              </div>
              <div className="flex items-center gap-1">
                <ThumbsUp className="w-5 h-5 text-primary" />
                {satisfactionTrend >= 0 ? (
                  <span className="text-xs text-success flex items-center">
                    <TrendingUp className="w-3 h-3 mr-1" />
                    +{satisfactionTrend.toFixed(1)}%
                  </span>
                ) : (
                  <span className="text-xs text-destructive flex items-center">
                    <TrendingDown className="w-3 h-3 mr-1" />
                    {satisfactionTrend.toFixed(1)}%
                  </span>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Resolution Rate</p>
                <p className="text-2xl font-bold text-foreground">{resolutionRate.toFixed(0)}%</p>
              </div>
              <CheckCircle className="w-5 h-5 text-success" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Response Time Trend */}
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="text-foreground text-base">Response Time Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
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
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="text-foreground text-base">Student Satisfaction Trends</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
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
        <Card className="bg-card border-border lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-foreground text-base">Doubt Resolution Metrics</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72">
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
