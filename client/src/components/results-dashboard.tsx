import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar, Users, FileText, BarChart3, Download } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { ConventionWithDetails } from "@shared/schema";
import { exportAnalyticsPdf } from "@/lib/pdf/analytics-report";

interface ResultsDashboardProps {
  convention: ConventionWithDetails;
}

interface ConventionStats {
  totalSessions: number;
  totalPapers: number;
  sessionsByType: Record<string, number>;
  roomsRequired: number;
  totalTimeBlocks: number;
  averageSessionsPerBlock: number;
}

const SESSION_TYPE_LABELS: Record<string, string> = {
  paper: "Paper Sessions",
  poster: "Poster Sessions",
  workshop: "Workshops",
  keynote: "Keynotes",
  ceremony: "Ceremonies",
  plenary: "Plenary Sessions",
};

export function ResultsDashboard({ convention }: ResultsDashboardProps) {
  const { toast } = useToast();
  const [isExporting, setIsExporting] = useState(false);
  
  const { data: stats, isLoading } = useQuery<ConventionStats>({
    queryKey: ["/api/conventions", convention.id, "stats"],
  });

  const maxRooms = convention.concurrentSessions;

  const handleExportPDF = () => {
    if (!stats) {
      toast({
        title: "Cannot Export",
        description: "No data available to export",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsExporting(true);
      exportAnalyticsPdf({
        convention,
        stats,
      });
      toast({
        title: "Success",
        description: "Analytics report exported successfully",
      });
    } catch (error) {
      toast({
        title: "Export Failed",
        description: "Failed to generate PDF. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground mb-2">Results & Analytics</h2>
          <p className="text-muted-foreground">
            Overview of your convention planning progress
          </p>
        </div>
        <Button 
          variant="outline" 
          onClick={handleExportPDF}
          disabled={isExporting || isLoading || !stats}
          data-testid="button-export-report"
        >
          <Download className="w-4 h-4 mr-2" />
          {isExporting ? "Exporting..." : "Export Report"}
        </Button>
      </div>

      {isLoading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="p-6 animate-pulse">
              <div className="h-6 bg-muted rounded mb-2"></div>
              <div className="h-8 bg-muted rounded"></div>
            </Card>
          ))}
        </div>
      ) : (
        <>
          {/* Key Metrics */}
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card className="p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-primary/10 rounded-md flex items-center justify-center">
                  <Calendar className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total Sessions</p>
                  <p className="text-2xl font-bold text-foreground">
                    {stats?.totalSessions || 0}
                  </p>
                </div>
              </div>
            </Card>

            <Card className="p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-chart-2/10 rounded-md flex items-center justify-center">
                  <FileText className="w-6 h-6 text-chart-2" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total Papers</p>
                  <p className="text-2xl font-bold text-foreground">
                    {stats?.totalPapers || 0}
                  </p>
                </div>
              </div>
            </Card>

            <Card className="p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-chart-3/10 rounded-md flex items-center justify-center">
                  <Users className="w-6 h-6 text-chart-3" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Rooms Required</p>
                  <p className="text-2xl font-bold text-foreground">
                    {stats?.roomsRequired || 0}
                  </p>
                  <p className="text-xs text-muted-foreground">Max: {maxRooms}</p>
                </div>
              </div>
            </Card>

            <Card className="p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-chart-4/10 rounded-md flex items-center justify-center">
                  <BarChart3 className="w-6 h-6 text-chart-4" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Time Blocks</p>
                  <p className="text-2xl font-bold text-foreground">
                    {stats?.totalTimeBlocks || 0}
                  </p>
                </div>
              </div>
            </Card>
          </div>

          {/* Session Distribution */}
          {stats && stats.totalSessions > 0 && (
            <Card className="p-6">
              <h3 className="text-lg font-semibold text-foreground mb-4">
                Session Distribution by Type
              </h3>
              <div className="space-y-3">
                {Object.entries(stats.sessionsByType || {}).map(([type, count]) => {
                  const percentage = (count / stats.totalSessions) * 100;
                  return (
                    <div key={type}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium text-foreground">
                          {SESSION_TYPE_LABELS[type] || type}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {count} ({percentage.toFixed(0)}%)
                        </span>
                      </div>
                      <div className="w-full bg-muted rounded-full h-2">
                        <div
                          className="bg-primary rounded-full h-2 transition-all duration-300"
                          style={{ width: `${percentage}%` }}
                        ></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Planning Summary */}
          <Card className="p-6 bg-muted/30">
            <h3 className="text-lg font-semibold text-foreground mb-4">
              Planning Summary
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              <div>
                <p className="text-sm text-muted-foreground mb-1">Convention Duration</p>
                <p className="text-lg font-semibold text-foreground">
                  {convention.days} day{convention.days !== 1 ? 's' : ''}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground mb-1">Max Concurrent Sessions</p>
                <p className="text-lg font-semibold text-foreground">
                  {convention.concurrentSessions} tracks
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground mb-1">Default Room Capacity</p>
                <p className="text-lg font-semibold text-foreground">
                  {convention.roomCapacity || 100} people
                </p>
              </div>
              {stats && stats.averageSessionsPerBlock > 0 && (
                <>
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">Avg Sessions/Block</p>
                    <p className="text-lg font-semibold text-foreground">
                      {stats.averageSessionsPerBlock.toFixed(1)}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">Room Utilization</p>
                    <p className="text-lg font-semibold text-foreground">
                      {((stats.averageSessionsPerBlock / maxRooms) * 100).toFixed(0)}%
                    </p>
                  </div>
                </>
              )}
            </div>
          </Card>

          {stats && stats.totalSessions === 0 && (
            <Card className="p-12 text-center">
              <BarChart3 className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-card-foreground mb-2">
                No Data Yet
              </h3>
              <p className="text-muted-foreground max-w-md mx-auto">
                Start adding sessions to see detailed analytics and insights about your convention.
              </p>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
