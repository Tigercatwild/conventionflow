import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { isUnauthorizedError } from "@/lib/authUtils";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  CalendarDays, 
  Plus, 
  LogOut, 
  Trash2,
  Settings,
  MoreVertical,
  Clock
} from "lucide-react";
import type { ConventionWithDetails } from "@shared/schema";
import { CreateConventionDialog } from "@/components/create-convention-dialog";
import { useLocation } from "wouter";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import AuthPage from "./auth";

export default function Home() {
  const { user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [showCreateDialog, setShowCreateDialog] = useState(false);

  const { data: conventions = [], isLoading } = useQuery<ConventionWithDetails[]>({
    queryKey: ["/api/conventions"],
    enabled: !!user,
  });

  const deleteConvention = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/conventions/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions"] });
      toast({
        title: "Success",
        description: "Convention deleted successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete convention",
        variant: "destructive",
      });
    },
  });

  const formatDate = (date: string | Date | null | undefined) => {
    if (!date) return "Not set";
    
    // Parse ISO date string (YYYY-MM-DD) without timezone conversion
    const dateStr = typeof date === 'string' ? date : date.toISOString();
    const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    
    if (match) {
      const [, year, month, day] = match;
      // Create date in local timezone to avoid shifts
      const localDate = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
      return localDate.toLocaleDateString("en-US", { 
        month: "short", 
        day: "numeric", 
        year: "numeric" 
      });
    }
    
    // Fallback for non-ISO dates
    return new Date(date).toLocaleDateString("en-US", { 
      month: "short", 
      day: "numeric", 
      year: "numeric" 
    });
  };

  const formatRelativeTime = (date: string | Date | null | undefined) => {
    if (!date) return "";
    const now = new Date();
    const updated = new Date(date);
    const diffInSeconds = Math.floor((now.getTime() - updated.getTime()) / 1000);
    
    if (diffInSeconds < 60) return "Just now";
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`;
    return formatDate(date);
  };

  // Authentication guard: show auth page if not authenticated
  if (authLoading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }

  if (!user) {
    return <AuthPage />;
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-2">
              <CalendarDays className="w-8 h-8 text-primary" />
              <span className="text-xl font-bold text-card-foreground">ConventionFlow</span>
            </div>
            
            <div className="flex items-center gap-4">
              {user.isAdmin && (
                <Button
                  variant="outline"
                  onClick={() => setLocation("/admin")}
                  data-testid="button-admin"
                >
                  <Settings className="w-4 h-4 mr-2" />
                  Admin
                </Button>
              )}
              <div className="flex items-center gap-3">
                {user.profileImageUrl ? (
                  <img 
                    src={user.profileImageUrl} 
                    alt={user.firstName || "User"} 
                    className="w-8 h-8 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-8 h-8 bg-primary/20 rounded-full flex items-center justify-center">
                    <span className="text-sm font-medium text-primary">
                      {user.firstName?.[0] || user.email?.[0] || "U"}
                    </span>
                  </div>
                )}
                <span className="text-sm font-medium text-card-foreground hidden sm:block">
                  {user.firstName || user.email}
                </span>
              </div>
              <Button 
                variant="ghost" 
                size="icon"
                onClick={async () => {
                  try {
                    await apiRequest("POST", "/api/logout");
                    queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
                  } catch (error) {
                    console.error("Logout failed:", error);
                  }
                }}
                data-testid="button-logout"
              >
                <LogOut className="w-5 h-5" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-foreground mb-2">
              My Conventions
            </h1>
            <p className="text-muted-foreground">
              Manage your academic conference projects
            </p>
          </div>
          <Button 
            onClick={() => setShowCreateDialog(true)}
            data-testid="button-create-convention"
            className="sm:min-w-48"
          >
            <Plus className="w-5 h-5 mr-2" />
            New Convention
          </Button>
        </div>

        {/* Conventions Grid */}
        {isLoading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="p-6 animate-pulse">
                <div className="h-6 bg-muted rounded mb-3"></div>
                <div className="h-4 bg-muted rounded w-3/4 mb-4"></div>
                <div className="space-y-2">
                  <div className="h-3 bg-muted rounded"></div>
                  <div className="h-3 bg-muted rounded w-2/3"></div>
                </div>
              </Card>
            ))}
          </div>
        ) : conventions.length === 0 ? (
          <Card className="p-12 text-center">
            <CalendarDays className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-card-foreground mb-2">
              No Conventions Yet
            </h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Create your first convention to start planning your academic conference
            </p>
            <Button 
              onClick={() => setShowCreateDialog(true)}
              data-testid="button-create-first-convention"
            >
              <Plus className="w-5 h-5 mr-2" />
              Create Your First Convention
            </Button>
          </Card>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {conventions.map((convention) => (
              <Card 
                key={convention.id} 
                className="p-6 hover-elevate transition-all duration-200 cursor-pointer group"
                onClick={() => setLocation(`/convention/${convention.id}`)}
                data-testid={`card-convention-${convention.id}`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1 mr-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-xl font-semibold text-card-foreground group-hover:text-primary transition-colors">
                        {convention.name}
                      </h3>
                      <Badge 
                        variant={convention.userId === user.id ? "default" : "secondary"}
                        className="text-xs"
                      >
                        {convention.userId === user.id ? "Owner" : "Collaborator"}
                      </Badge>
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                      <Button 
                        variant="ghost" 
                        size="icon"
                        className="opacity-0 group-hover:opacity-100 transition-opacity"
                        data-testid={`button-convention-menu-${convention.id}`}
                      >
                        <MoreVertical className="w-4 h-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          setLocation(`/convention/${convention.id}`);
                        }}
                        data-testid={`button-open-${convention.id}`}
                      >
                        <Settings className="w-4 h-4 mr-2" />
                        Open
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          if (confirm("Are you sure you want to delete this convention?")) {
                            deleteConvention.mutate(convention.id);
                          }
                        }}
                        className="text-destructive"
                        data-testid={`button-delete-${convention.id}`}
                      >
                        <Trash2 className="w-4 h-4 mr-2" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {convention.description && (
                  <p className="text-sm text-muted-foreground mb-4 line-clamp-2">
                    {convention.description}
                  </p>
                )}

                <div className="space-y-2 mb-4">
                  <div className="flex items-center text-sm text-muted-foreground">
                    <CalendarDays className="w-4 h-4 mr-2" />
                    {formatDate(convention.startDate)} - {formatDate(convention.endDate)}
                  </div>
                  <div className="flex items-center gap-4 text-sm text-muted-foreground">
                    <span>{convention.days} days</span>
                    <span>•</span>
                    <span>{convention.sessionCount || 0} sessions</span>
                  </div>
                </div>

                <div className="pt-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                  <div className="flex items-center">
                    <Clock className="w-3 h-3 mr-1" />
                    {formatRelativeTime(convention.updatedAt)}
                  </div>
                  <span>{convention.concurrentSessions} concurrent</span>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <CreateConventionDialog 
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
      />
    </div>
  );
}
