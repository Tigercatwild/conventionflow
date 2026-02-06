import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { isUnauthorizedError } from "@/lib/authUtils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Edit2, FileText, Clock, MapPin, User, Upload, Copy } from "lucide-react";
import type { ConventionWithDetails, ConventionSession, SessionWithPapers, Room } from "@shared/schema";
import { CreateSessionDialog } from "@/components/create-session-dialog";
import { BulkCreateSessionsDialog } from "@/components/bulk-create-sessions-dialog";
import { EditSessionDialog } from "@/components/edit-session-dialog";
import { PaperAssignmentDialog } from "@/components/paper-assignment-dialog";
import { RoundtablePresenterDialog } from "@/components/roundtable-presenter-dialog";
import { CSVSessionImportDialog } from "@/components/csv-session-import-dialog";
import { deriveTimeBlocks, sortSessionsByTitle } from "@/lib/schedule-utils";

interface SessionsManagerProps {
  convention: ConventionWithDetails;
}

const SESSION_TYPE_COLORS: Record<string, string> = {
  paper: "bg-gradient-to-r from-purple-500 to-purple-700 text-white",
  poster: "bg-gradient-to-r from-pink-500 to-rose-600 text-white",
  workshop: "bg-gradient-to-r from-orange-500 to-yellow-500 text-white",
  keynote: "bg-gradient-to-r from-red-600 to-red-700 text-white",
  ceremony: "bg-gradient-to-r from-teal-600 to-blue-900 text-white",
  plenary: "bg-gradient-to-r from-teal-400 to-pink-300 text-white",
  roundtable: "bg-gradient-to-r from-blue-500 to-indigo-600 text-white",
};

const SESSION_TYPE_LABELS: Record<string, string> = {
  paper: "Paper Session",
  poster: "Poster Session",
  workshop: "Workshop",
  keynote: "Keynote",
  ceremony: "Ceremony",
  plenary: "Plenary",
  roundtable: "Roundtable",
};

export function SessionsManager({ convention }: SessionsManagerProps) {
  const { toast } = useToast();
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showBulkCreateDialog, setShowBulkCreateDialog] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [editingSession, setEditingSession] = useState<SessionWithPapers | null>(null);
  const [assigningPapers, setAssigningPapers] = useState<SessionWithPapers | null>(null);
  const [managingPresenters, setManagingPresenters] = useState<SessionWithPapers | null>(null);

  const { data: sessions = [], isLoading: sessionsLoading } = useQuery<SessionWithPapers[]>({
    queryKey: ["/api/conventions", convention.id, "sessions"],
  });

  const { data: rooms = [], isLoading: roomsLoading } = useQuery<Room[]>({
    queryKey: ["/api/conventions", convention.id, "rooms"],
  });

  const isLoading = sessionsLoading || roomsLoading;

  // Helper to get room name by ID
  const getRoomName = (roomId: string | null | undefined): string | null => {
    if (!roomId) return null;
    const room = rooms.find(r => r.id === roomId);
    return room?.name || null;
  };

  const deleteSession = useMutation({
    mutationFn: async (sessionId: string) => {
      await apiRequest("DELETE", `/api/sessions/${sessionId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", convention.id, "sessions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", convention.id] });
      toast({
        title: "Success",
        description: "Session deleted successfully",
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
        description: "Failed to delete session",
        variant: "destructive",
      });
    },
  });

  const daySchedules = useMemo(() => {
    return deriveTimeBlocks(sessions, convention.startDate);
  }, [sessions, convention.startDate]);

  const unscheduledSessions = useMemo(() => {
    return sortSessionsByTitle(sessions.filter(s => !s.day || !s.startTime || !s.endTime));
  }, [sessions]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground mb-2">Sessions</h2>
          <p className="text-muted-foreground">
            Create and manage sessions for your convention
          </p>
        </div>
        <div className="flex gap-2">
          <Button 
            variant="outline"
            onClick={() => setShowImportDialog(true)}
            data-testid="button-import-csv"
          >
            <Upload className="w-4 h-4 mr-2" />
            Import CSV
          </Button>
          <Button 
            variant="outline"
            onClick={() => setShowBulkCreateDialog(true)}
            data-testid="button-bulk-create-sessions"
          >
            <Copy className="w-4 h-4 mr-2" />
            Create Multiple
          </Button>
          <Button 
            onClick={() => setShowCreateDialog(true)}
            data-testid="button-create-session"
          >
            <Plus className="w-4 h-4 mr-2" />
            New Session
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="p-4 animate-pulse">
              <div className="h-6 bg-muted rounded mb-2"></div>
              <div className="h-4 bg-muted rounded w-3/4"></div>
            </Card>
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <Card className="p-12 text-center">
          <FileText className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-card-foreground mb-2">
            No Sessions Yet
          </h3>
          <p className="text-muted-foreground mb-6 max-w-md mx-auto">
            Start by creating sessions for your convention. You can add paper sessions, workshops, keynotes, and more.
          </p>
          <Button 
            onClick={() => setShowCreateDialog(true)}
            data-testid="button-create-first-session"
          >
            <Plus className="w-4 h-4 mr-2" />
            Create First Session
          </Button>
        </Card>
      ) : (
        <div className="space-y-8">
          {/* Scheduled Sessions by Day and Time */}
          {daySchedules.map((daySchedule) => (
            <div key={daySchedule.day} className="space-y-4">
              <div className="sticky top-0 z-10 bg-background py-3 border-b border-border">
                <h3 className="text-xl font-bold text-foreground">
                  {daySchedule.dateLabel}
                </h3>
              </div>
              
              {daySchedule.blocks.map((block, blockIndex) => (
                <div key={`${daySchedule.day}-${blockIndex}`} className="space-y-3">
                  <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                    <Clock className="w-4 h-4" />
                    {block.label}
                  </div>
                  
                  <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {block.sessions.map((session) => (
                      <Card 
                        key={session.id} 
                        className="p-4 hover-elevate transition-all duration-200"
                        data-testid={`card-session-${session.id}`}
                      >
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex-1 min-w-0">
                            <div className={`inline-block px-3 py-1 rounded-md text-sm font-medium mb-2 ${SESSION_TYPE_COLORS[session.type] || "bg-muted text-muted-foreground"}`}>
                              {SESSION_TYPE_LABELS[session.type] || session.type}
                            </div>
                            <h4 className="font-semibold text-card-foreground mb-1 truncate">
                              {session.title}
                            </h4>
                          </div>
                        </div>

                        {session.description && (
                          <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                            {session.description}
                          </p>
                        )}

                        {/* Session Details */}
                        <div className="space-y-1.5 mb-3">
                          {getRoomName(session.roomId) && (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                              <span className="truncate" data-testid={`text-room-${session.id}`}>
                                {getRoomName(session.roomId)}
                              </span>
                            </div>
                          )}
                          {session.moderator && (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <User className="w-3.5 h-3.5 flex-shrink-0" />
                              <span className="truncate" data-testid={`text-moderator-${session.id}`}>
                                Moderator: {session.moderator}
                              </span>
                            </div>
                          )}
                          {session.chair && (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <User className="w-3.5 h-3.5 flex-shrink-0" />
                              <span className="truncate" data-testid={`text-chair-${session.id}`}>
                                Chair: {session.chair}
                              </span>
                            </div>
                          )}
                        </div>

                        {session.isNonConcurrent && (
                          <Badge variant="outline" className="mb-3 border-yellow-500 text-yellow-700">
                            All Attendees
                          </Badge>
                        )}

                        <div className="flex items-center justify-between pt-3 border-t border-border">
                          {session.type === 'roundtable' ? (
                            <span className="text-sm text-muted-foreground">
                              {session.presenters?.length || 0} presenter{session.presenters?.length !== 1 ? 's' : ''}
                            </span>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              {session.papers?.length || 0} paper{session.papers?.length !== 1 ? 's' : ''}
                            </span>
                          )}
                          <div className="flex items-center gap-1">
                            {session.type === 'roundtable' ? (
                              <Button 
                                variant="ghost" 
                                size="icon"
                                onClick={() => setManagingPresenters(session)}
                                data-testid={`button-manage-presenters-${session.id}`}
                              >
                                <FileText className="w-4 h-4" />
                              </Button>
                            ) : (
                              <Button 
                                variant="ghost" 
                                size="icon"
                                onClick={() => setAssigningPapers(session)}
                                data-testid={`button-assign-papers-${session.id}`}
                              >
                                <FileText className="w-4 h-4" />
                              </Button>
                            )}
                            <Button 
                              variant="ghost" 
                              size="icon"
                              onClick={() => setEditingSession(session)}
                              data-testid={`button-edit-session-${session.id}`}
                            >
                              <Edit2 className="w-4 h-4" />
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="icon"
                              onClick={() => {
                                if (confirm("Are you sure you want to delete this session?")) {
                                  deleteSession.mutate(session.id);
                                }
                              }}
                              data-testid={`button-delete-session-${session.id}`}
                            >
                              <Trash2 className="w-4 h-4 text-destructive" />
                            </Button>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}

          {/* Unscheduled Sessions */}
          {unscheduledSessions.length > 0 && (
            <div className="space-y-4">
              <div className="border-t border-border pt-6">
                <h3 className="text-xl font-bold text-foreground mb-4">
                  Unscheduled Sessions
                </h3>
              </div>
              
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {unscheduledSessions.map((session) => (
                  <Card 
                    key={session.id} 
                    className="p-4 hover-elevate transition-all duration-200"
                    data-testid={`card-session-${session.id}`}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1 min-w-0">
                        <div className={`inline-block px-3 py-1 rounded-md text-sm font-medium mb-2 ${SESSION_TYPE_COLORS[session.type] || "bg-muted text-muted-foreground"}`}>
                          {SESSION_TYPE_LABELS[session.type] || session.type}
                        </div>
                        <h4 className="font-semibold text-card-foreground mb-1 truncate">
                          {session.title}
                        </h4>
                      </div>
                    </div>

                    {session.description && (
                      <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                        {session.description}
                      </p>
                    )}

                    {/* Session Details */}
                    <div className="space-y-1.5 mb-3">
                      {getRoomName(session.roomId) && (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                          <span className="truncate" data-testid={`text-room-${session.id}`}>
                            {getRoomName(session.roomId)}
                          </span>
                        </div>
                      )}
                      {session.moderator && (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <User className="w-3.5 h-3.5 flex-shrink-0" />
                          <span className="truncate" data-testid={`text-moderator-${session.id}`}>
                            Moderator: {session.moderator}
                          </span>
                        </div>
                      )}
                      {session.chair && (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <User className="w-3.5 h-3.5 flex-shrink-0" />
                          <span className="truncate" data-testid={`text-chair-${session.id}`}>
                            Chair: {session.chair}
                          </span>
                        </div>
                      )}
                    </div>

                    {session.isNonConcurrent && (
                      <Badge variant="outline" className="mb-3 border-yellow-500 text-yellow-700">
                        All Attendees
                      </Badge>
                    )}

                    <div className="flex items-center justify-between pt-3 border-t border-border">
                      {session.type === 'roundtable' ? (
                        <span className="text-sm text-muted-foreground">
                          {session.presenters?.length || 0} presenter{session.presenters?.length !== 1 ? 's' : ''}
                        </span>
                      ) : (
                        <span className="text-sm text-muted-foreground">
                          {session.papers?.length || 0} paper{session.papers?.length !== 1 ? 's' : ''}
                        </span>
                      )}
                      <div className="flex items-center gap-1">
                        {session.type === 'roundtable' ? (
                          <Button 
                            variant="ghost" 
                            size="icon"
                            onClick={() => setManagingPresenters(session)}
                            data-testid={`button-manage-presenters-${session.id}`}
                          >
                            <FileText className="w-4 h-4" />
                          </Button>
                        ) : (
                          <Button 
                            variant="ghost" 
                            size="icon"
                            onClick={() => setAssigningPapers(session)}
                            data-testid={`button-assign-papers-${session.id}`}
                          >
                            <FileText className="w-4 h-4" />
                          </Button>
                        )}
                        <Button 
                          variant="ghost" 
                          size="icon"
                          onClick={() => setEditingSession(session)}
                          data-testid={`button-edit-session-${session.id}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="icon"
                          onClick={() => {
                            if (confirm("Are you sure you want to delete this session?")) {
                              deleteSession.mutate(session.id);
                            }
                          }}
                          data-testid={`button-delete-session-${session.id}`}
                        >
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <CreateSessionDialog 
        convention={convention}
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
      />

      <BulkCreateSessionsDialog
        convention={convention}
        open={showBulkCreateDialog}
        onOpenChange={setShowBulkCreateDialog}
      />

      {editingSession && (
        <EditSessionDialog 
          session={editingSession}
          conventionDays={convention.days || 3}
          open={!!editingSession}
          onOpenChange={(open) => !open && setEditingSession(null)}
        />
      )}

      {assigningPapers && (
        <PaperAssignmentDialog
          session={assigningPapers}
          conventionId={convention.id}
          open={!!assigningPapers}
          onOpenChange={(open) => !open && setAssigningPapers(null)}
        />
      )}

      {managingPresenters && (
        <RoundtablePresenterDialog
          session={managingPresenters}
          open={!!managingPresenters}
          onOpenChange={(open) => !open && setManagingPresenters(null)}
        />
      )}

      <CSVSessionImportDialog
        conventionId={convention.id}
        open={showImportDialog}
        onClose={() => setShowImportDialog(false)}
      />
    </div>
  );
}
