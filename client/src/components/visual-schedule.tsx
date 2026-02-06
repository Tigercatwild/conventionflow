import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { isUnauthorizedError } from "@/lib/authUtils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, Download, GripVertical, X, Home, FileText, Table } from "lucide-react";
import type { ConventionWithDetails, SessionWithPapers, Room, TimeSlot } from "@shared/schema";
import { exportSchedulePdf } from "@/lib/pdf/schedule-report";
import { exportDetailedSchedulePdf } from "@/lib/pdf/detailed-schedule-report";
import { exportScheduleCsv, exportDetailedScheduleCsv } from "@/lib/csv/schedule-export";
import { type DaySchedule, type TimeBlock, formatTime12Hour, sortSessionsByTitle } from "@/lib/schedule-utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface VisualScheduleProps {
  convention: ConventionWithDetails;
}

const SESSION_TYPE_COLORS: Record<string, string> = {
  paper: "from-purple-500 to-purple-700",
  poster: "from-pink-500 to-rose-600",
  workshop: "from-orange-500 to-yellow-500",
  keynote: "from-red-600 to-red-700",
  ceremony: "from-teal-600 to-blue-900",
  plenary: "from-teal-400 to-pink-300",
  roundtable: "from-blue-500 to-indigo-600",
};

export function VisualSchedule({ convention }: VisualScheduleProps) {
  const { toast } = useToast();
  const [isExporting, setIsExporting] = useState(false);

  const { data: allSessions = [], isLoading: sessionsLoading } = useQuery<SessionWithPapers[]>({
    queryKey: ["/api/conventions", convention.id, "sessions"],
  });

  const { data: rooms = [], isLoading: roomsLoading } = useQuery<Room[]>({
    queryKey: ["/api/conventions", convention.id, "rooms"],
  });

  // Fetch manually defined time blocks
  const { data: timeBlocks = [], isLoading: blocksLoading } = useQuery<TimeSlot[]>({
    queryKey: ["/api/conventions", convention.id, "time-blocks"],
    select: (data: any) => {
      // The API returns TimeSlotWithSessions[], we just need the time slot data
      if (Array.isArray(data)) {
        return data.map((item: any) => ({
          id: item.id,
          conventionId: item.conventionId,
          day: item.day,
          label: item.label,
          startTime: item.startTime,
          endTime: item.endTime,
          order: item.order,
          maxConcurrentSessions: item.maxConcurrentSessions,
          createdAt: item.createdAt,
        }));
      }
      return [];
    },
  });

  // Helper function to normalize time strings (strip seconds)
  const normalizeTime = (time: string): string => {
    if (!time) return "";
    const parts = time.split(":");
    return `${parts[0]}:${parts[1]}`; // Only keep HH:mm
  };

  // Helper function to convert HH:mm to minutes from midnight
  const timeToMinutes = (time: string): number => {
    const normalized = normalizeTime(time);
    const [hours, minutes] = normalized.split(":").map(Number);
    return hours * 60 + minutes;
  };

  // Build day schedules from time blocks and match sessions
  const daySchedules: DaySchedule[] = (() => {
    if (timeBlocks.length === 0) return [];

    // Group time blocks by day
    const blocksByDay: Record<number, TimeSlot[]> = {};
    timeBlocks.forEach((block) => {
      if (!blocksByDay[block.day]) {
        blocksByDay[block.day] = [];
      }
      blocksByDay[block.day].push(block);
    });

    // Create day schedules
    return Object.keys(blocksByDay)
      .map((day) => parseInt(day))
      .sort((a, b) => a - b)
      .map((day) => {
        const blocks = blocksByDay[day];

        // Create time blocks with matched sessions, preserving metadata
        const timeBlocksForDay: Array<TimeBlock & { blockId: string; label: string; maxConcurrentSessions: number }> = blocks.map((block) => {
          // Find sessions that match this time block (using normalized times)
          const matchedSessions = allSessions.filter(
            (s) =>
              s.day === block.day &&
              normalizeTime(s.startTime || "") === normalizeTime(block.startTime) &&
              normalizeTime(s.endTime || "") === normalizeTime(block.endTime)
          );

          return {
            blockId: block.id,
            label: block.label,
            startTime: block.startTime,
            endTime: block.endTime,
            startMinutes: timeToMinutes(block.startTime),
            endMinutes: timeToMinutes(block.endTime),
            maxConcurrentSessions: block.maxConcurrentSessions || 1,
            sessions: sortSessionsByTitle(matchedSessions),
          };
        });

        // Sort time blocks chronologically by start time
        timeBlocksForDay.sort((a, b) => a.startMinutes - b.startMinutes);

        return {
          day,
          dateLabel: `Day ${day}`,
          blocks: timeBlocksForDay,
        };
      });
  })();


  const updateSessionRoom = useMutation({
    mutationFn: async ({ sessionId, roomId }: { sessionId: string; roomId: string | null }) => {
      const session = allSessions.find(s => s.id === sessionId);
      if (!session) {
        throw new Error("Session not found");
      }
      // Include all scheduling fields to prevent them from being nulled
      await apiRequest("PATCH", `/api/sessions/${sessionId}`, { 
        roomId,
        day: session.day,
        startTime: session.startTime,
        endTime: session.endTime,
      });
    },
    onSuccess: async () => {
      await queryClient.refetchQueries({ queryKey: ["/api/conventions", convention.id, "sessions"] });
      toast({
        title: "Success",
        description: "Room assignment updated",
      });
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to update room assignment",
        variant: "destructive",
      });
    },
  });

  const assignSessionToBlock = useMutation({
    mutationFn: async ({ sessionId, blockId }: { sessionId: string; blockId: string }) => {
      const block = timeBlocks.find(b => b.id === blockId);
      if (!block) {
        throw new Error("Time block not found");
      }
      
      // Check capacity
      const matchedSessions = allSessions.filter(
        (s) =>
          s.id !== sessionId && // Don't count the session being assigned
          s.day === block.day &&
          normalizeTime(s.startTime || "") === normalizeTime(block.startTime) &&
          normalizeTime(s.endTime || "") === normalizeTime(block.endTime)
      );
      
      if (matchedSessions.length >= (block.maxConcurrentSessions || 1)) {
        throw new Error(`Time block is full (${block.maxConcurrentSessions || 1} max)`);
      }
      
      await apiRequest("PATCH", `/api/sessions/${sessionId}`, {
        day: block.day,
        startTime: block.startTime,
        endTime: block.endTime,
      });
    },
    onSuccess: async () => {
      // Invalidate both sessions and time blocks to refresh the UI
      await Promise.all([
        queryClient.refetchQueries({ queryKey: ["/api/conventions", convention.id, "sessions"] }),
        queryClient.refetchQueries({ queryKey: ["/api/conventions", convention.id, "time-blocks"] })
      ]);
      toast({
        title: "Success",
        description: "Session scheduled successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to schedule session",
        variant: "destructive",
      });
    },
  });

  // Get unscheduled sessions (those without day/time)
  // Note: day can be 0, so use explicit null check
  const unscheduledSessions = allSessions.filter(s => s.day == null || !s.startTime || !s.endTime);

  const isLoading = sessionsLoading || roomsLoading || blocksLoading;

  const handleExportGridPDF = () => {
    if (isLoading || daySchedules.length === 0) {
      toast({
        title: "Cannot Export",
        description: "No scheduled sessions to export",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsExporting(true);
      // Pass time-based schedule data to PDF export
      // Convert daySchedules to the format expected by exportSchedulePdf
      const timeSlots = daySchedules.flatMap(daySchedule => 
        daySchedule.blocks.map((block, index) => ({
          id: `${daySchedule.day}-${block.startTime}-${block.endTime}`,
          conventionId: convention.id,
          day: daySchedule.day,
          startTime: block.startTime,
          endTime: block.endTime,
          label: block.label,
          order: index,
          maxConcurrentSessions: convention.concurrentSessions,
          sessions: block.sessions,
          createdAt: null,
        }))
      );
      
      exportSchedulePdf({
        convention,
        timeSlots,
        sessions: allSessions,
        rooms,
      });
      toast({
        title: "Success",
        description: "Complete schedule PDF exported successfully",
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

  const handleExportDetailedPDF = () => {
    if (isLoading || daySchedules.length === 0) {
      toast({
        title: "Cannot Export",
        description: "No scheduled sessions to export",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsExporting(true);
      exportDetailedSchedulePdf({
        convention,
        sessions: allSessions,
        rooms,
      });
      toast({
        title: "Success",
        description: "Detailed programme PDF exported successfully",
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

  const handleExportCSV = () => {
    if (isLoading || daySchedules.length === 0) {
      toast({
        title: "Cannot Export",
        description: "No scheduled sessions to export",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsExporting(true);
      exportScheduleCsv({
        convention,
        sessions: allSessions,
        rooms,
      });
      toast({
        title: "Success",
        description: "Schedule CSV exported successfully",
      });
    } catch (error) {
      toast({
        title: "Export Failed",
        description: "Failed to generate CSV. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportDetailedCSV = () => {
    if (isLoading || daySchedules.length === 0) {
      toast({
        title: "Cannot Export",
        description: "No scheduled sessions to export",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsExporting(true);
      exportDetailedScheduleCsv({
        convention,
        sessions: allSessions,
        rooms,
      });
      toast({
        title: "Success",
        description: "Detailed schedule CSV exported successfully",
      });
    } catch (error) {
      toast({
        title: "Export Failed",
        description: "Failed to generate CSV. Please try again.",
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
          <h2 className="text-2xl font-bold text-foreground mb-2">Visual Schedule</h2>
          <p className="text-muted-foreground">
            View and organize your convention schedule based on actual session times
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button 
              variant="outline" 
              disabled={isExporting || isLoading || daySchedules.length === 0}
              data-testid="button-export-schedule"
            >
              <Download className="w-4 h-4 mr-2" />
              {isExporting ? "Exporting..." : "Export"}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={handleExportDetailedPDF} data-testid="menu-export-detailed-pdf">
              <FileText className="w-4 h-4 mr-2" />
              Detailed Programme (PDF)
            </DropdownMenuItem>
            <DropdownMenuItem onClick={handleExportGridPDF} data-testid="menu-export-grid-pdf">
              <Calendar className="w-4 h-4 mr-2" />
              Complete Schedule (PDF)
            </DropdownMenuItem>
            <DropdownMenuItem onClick={handleExportCSV} data-testid="menu-export-csv">
              <Table className="w-4 h-4 mr-2" />
              Schedule Summary (CSV)
            </DropdownMenuItem>
            <DropdownMenuItem onClick={handleExportDetailedCSV} data-testid="menu-export-detailed-csv">
              <Table className="w-4 h-4 mr-2" />
              Detailed Schedule (CSV)
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {isLoading ? (
        <Card className="p-8">
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 bg-muted rounded animate-pulse"></div>
            ))}
          </div>
        </Card>
      ) : daySchedules.length === 0 ? (
        <Card className="p-12 text-center">
          <Calendar className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-card-foreground mb-2">
            No Scheduled Sessions Yet
          </h3>
          <p className="text-muted-foreground mb-6 max-w-md mx-auto">
            Sessions need day and time information to appear in the schedule.
            Create sessions with specific start and end times in the Sessions tab.
          </p>
        </Card>
      ) : (
        <div className="grid lg:grid-cols-4 gap-6">
          {/* Unscheduled Sessions Sidebar */}
          <Card className="p-4 lg:col-span-1">
            <h3 className="font-semibold text-foreground mb-4">
              Unscheduled Sessions ({unscheduledSessions.length})
            </h3>
            <div className="space-y-2 max-h-[600px] overflow-y-auto">
              {unscheduledSessions.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  All sessions have times
                </p>
              ) : (
                unscheduledSessions.map((session) => (
                  <div
                    key={session.id}
                    className={`bg-gradient-to-r ${SESSION_TYPE_COLORS[session.type] || "from-muted to-muted-foreground"} text-white p-3 rounded-md shadow-sm`}
                    data-testid={`unscheduled-session-${session.id}`}
                  >
                    <h5 className="font-medium text-sm mb-2 line-clamp-2">
                      {session.title}
                    </h5>
                    {timeBlocks.length > 0 ? (
                      <div onClick={(e) => e.stopPropagation()}>
                        <Select
                          value=""
                          onValueChange={(blockId) => {
                            assignSessionToBlock.mutate({ sessionId: session.id, blockId });
                          }}
                          disabled={assignSessionToBlock.isPending}
                        >
                          <SelectTrigger 
                            className="h-7 text-xs bg-black/20 border-white/30 text-white hover:bg-black/30"
                            data-testid={`assign-session-${session.id}`}
                          >
                            <Calendar className="w-3 h-3 mr-1" />
                            <SelectValue placeholder="Schedule..." />
                          </SelectTrigger>
                          <SelectContent>
                            {timeBlocks
                              .sort((a, b) => a.day - b.day || a.order - b.order)
                              .map((block) => {
                                // Calculate current capacity for this block
                                const currentCount = allSessions.filter(
                                  (s) =>
                                    s.day === block.day &&
                                    normalizeTime(s.startTime || "") === normalizeTime(block.startTime) &&
                                    normalizeTime(s.endTime || "") === normalizeTime(block.endTime)
                                ).length;
                                const isFull = currentCount >= (block.maxConcurrentSessions || 1);
                                
                                return (
                                  <SelectItem 
                                    key={block.id} 
                                    value={block.id}
                                    disabled={isFull}
                                  >
                                    Day {block.day}: {block.label} ({formatTime12Hour(block.startTime)} - {formatTime12Hour(block.endTime)})
                                    {" • "}{currentCount}/{block.maxConcurrentSessions}
                                    {isFull ? " (Full)" : ""}
                                  </SelectItem>
                                );
                              })}
                          </SelectContent>
                        </Select>
                      </div>
                    ) : (
                      <p className="text-xs opacity-90">
                        Create time blocks to schedule
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Schedule Grid by Day and Time Blocks */}
          <div className="lg:col-span-3 space-y-8">
            {daySchedules.map((daySchedule) => (
              <Card key={daySchedule.day} className="p-6">
                <div className="flex items-center gap-2 mb-6">
                  <Badge variant="default" className="text-base px-4 py-1">
                    Day {daySchedule.day}
                  </Badge>
                  <span className="text-sm text-muted-foreground">
                    {daySchedule.blocks.length} time block{daySchedule.blocks.length !== 1 ? 's' : ''}
                  </span>
                </div>

                <div className="space-y-4">
                  {daySchedule.blocks.map((block: any, blockIndex) => (
                    <div key={`${daySchedule.day}-${block.startTime}-${block.endTime}`} className="border border-border rounded-md p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <h4 className="font-semibold text-foreground">{block.label}</h4>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {formatTime12Hour(block.startTime)} - {formatTime12Hour(block.endTime)} • Max {block.maxConcurrentSessions} concurrent
                          </p>
                        </div>
                        <span className="text-sm text-muted-foreground">
                          {block.sessions.length} / {block.maxConcurrentSessions} sessions
                        </span>
                      </div>

                      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {block.sessions.map((session: SessionWithPapers) => {
                          const sessionRoom = rooms.find(r => r.id === session.roomId);
                          return (
                            <div
                              key={session.id}
                              className={`bg-gradient-to-r ${SESSION_TYPE_COLORS[session.type] || "from-muted to-muted-foreground"} text-white p-3 rounded-md shadow-sm relative`}
                              data-testid={`scheduled-session-${session.id}`}
                            >
                              <h5 className="font-medium text-sm mb-1 line-clamp-2">
                                {session.title}
                              </h5>
                              {session.chair && (
                                <p className="text-xs opacity-90 truncate">
                                  {session.chair}
                                </p>
                              )}
                              
                              {/* Room Assignment Selector */}
                              <div className="mt-2" onClick={(e) => e.stopPropagation()}>
                                <Select
                                  value={session.roomId || "_none"}
                                  onValueChange={(value) => {
                                    // Sanitize: convert empty string, "_none", or other falsy values to null
                                    const newRoomId = (!value || value === "_none") ? null : value;
                                    updateSessionRoom.mutate({ sessionId: session.id, roomId: newRoomId });
                                  }}
                                  disabled={updateSessionRoom.isPending || roomsLoading}
                                >
                                  <SelectTrigger 
                                    className="h-7 text-xs bg-black/20 border-white/30 text-white hover:bg-black/30"
                                    data-testid={`select-room-${session.id}`}
                                  >
                                    <Home className="w-3 h-3 mr-1" />
                                    <SelectValue placeholder="Assign room..." />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="_none">No room assigned</SelectItem>
                                    {rooms
                                      .filter(r => {
                                        if (r.type === "single-event") {
                                          return session.type === "keynote" || session.type === "ceremony" || session.type === "plenary";
                                        }
                                        return true;
                                      })
                                      .map((room) => (
                                        <SelectItem key={room.id} value={room.id}>
                                          {room.name} ({room.capacity} capacity)
                                        </SelectItem>
                                      ))}
                                  </SelectContent>
                                </Select>
                              </div>

                              {session.isNonConcurrent && (
                                <Badge 
                                  variant="secondary" 
                                  className="mt-2 text-xs bg-yellow-500/20 text-yellow-100 border-yellow-400"
                                >
                                  All Attendees
                                </Badge>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {daySchedules.length > 0 && (
        <Card className="p-6 bg-muted/30">
          <h3 className="font-semibold text-foreground mb-4">Legend</h3>
          <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {Object.entries(SESSION_TYPE_COLORS).map(([type, gradient]) => (
              <div key={type} className="flex items-center gap-2">
                <div className={`w-4 h-4 rounded bg-gradient-to-r ${gradient}`}></div>
                <span className="text-sm text-foreground capitalize">{type}</span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
