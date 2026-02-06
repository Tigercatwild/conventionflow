import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CalendarDays, ArrowLeft, Settings, Calendar, LayoutGrid, BarChart3, Users, FileText, Tag, Palette, Microscope, Lightbulb, Calculator, Home, BookOpen, Users2, Clock } from "lucide-react";
import type { ConventionWithDetails } from "@shared/schema";
import { ConventionConfig } from "@/components/convention-config";
import { SessionsManager } from "@/components/sessions-manager";
import { VisualSchedule } from "@/components/visual-schedule";
import { ResultsDashboard } from "@/components/results-dashboard";
import { PeopleManager } from "@/components/people-manager";
import { RoomsManager } from "@/components/rooms-manager";
import { MetadataManager } from "@/components/metadata-manager";
import { PapersManager } from "@/components/papers-manager";
import { CapacityPlanner } from "@/components/capacity-planner";
import { CollaboratorsDialog } from "@/components/collaborators-dialog";
import { TimeBlockManager } from "@/components/time-block-manager";
import AuthPage from "./auth";

export default function ConventionBuilder() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("config");
  const [collaboratorsDialogOpen, setCollaboratorsDialogOpen] = useState(false);

  const { data: convention, isLoading } = useQuery<ConventionWithDetails>({
    queryKey: ["/api/conventions", id],
    enabled: !!user && !!id,
  });

  // Authentication guard
  if (authLoading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }

  if (!user) {
    return <AuthPage />;
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <header className="border-b border-border bg-card">
          <div className="container mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-16">
              <div className="flex items-center gap-4">
                <Button 
                  variant="ghost" 
                  size="icon"
                  onClick={() => setLocation("/")}
                >
                  <ArrowLeft className="w-5 h-5" />
                </Button>
                <div className="h-6 w-64 bg-muted rounded animate-pulse"></div>
              </div>
            </div>
          </div>
        </header>
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="space-y-4">
            <div className="h-8 w-48 bg-muted rounded animate-pulse"></div>
            <div className="h-64 bg-muted rounded animate-pulse"></div>
          </div>
        </div>
      </div>
    );
  }

  if (!convention) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <CalendarDays className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-foreground mb-2">Convention Not Found</h2>
          <p className="text-muted-foreground mb-6">
            The convention you're looking for doesn't exist or you don't have access to it.
          </p>
          <Button onClick={() => setLocation("/")}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Conventions
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card sticky top-0 z-50">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4 min-w-0 flex-1">
              <Button 
                variant="ghost" 
                size="icon"
                onClick={() => setLocation("/")}
                data-testid="button-back"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div className="min-w-0 flex-1">
                <h1 className="text-lg font-semibold text-card-foreground truncate">
                  {convention.name}
                </h1>
                {convention.description && (
                  <p className="text-sm text-muted-foreground truncate">
                    {convention.description}
                  </p>
                )}
              </div>
            </div>
            
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCollaboratorsDialogOpen(true)}
                data-testid="button-team"
              >
                <Users2 className="w-4 h-4 mr-2" />
                Team
              </Button>
              <div className="flex items-center gap-3 mr-4">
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
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <div className="overflow-x-auto">
            <TabsList className="inline-flex w-auto min-w-full">
              <TabsTrigger value="config" data-testid="tab-config">
                <Settings className="w-4 h-4 mr-2" />
                <span className="hidden sm:inline">Configuration</span>
                <span className="sm:hidden">Config</span>
              </TabsTrigger>
              <TabsTrigger value="sessions" data-testid="tab-sessions">
                <Calendar className="w-4 h-4 mr-2" />
                Sessions
              </TabsTrigger>
              <TabsTrigger value="people" data-testid="tab-people">
                <Users className="w-4 h-4 mr-2" />
                People
              </TabsTrigger>
              <TabsTrigger value="rooms" data-testid="tab-rooms">
                <Home className="w-4 h-4 mr-2" />
                Rooms
              </TabsTrigger>
              <TabsTrigger value="topic-areas" data-testid="tab-topic-areas">
                <Tag className="w-4 h-4 mr-2" />
                <span className="hidden md:inline">Topic Areas</span>
                <span className="md:hidden">Topics</span>
              </TabsTrigger>
              <TabsTrigger value="genres" data-testid="tab-genres">
                <Palette className="w-4 h-4 mr-2" />
                Genres
              </TabsTrigger>
              <TabsTrigger value="methodologies" data-testid="tab-methodologies">
                <Microscope className="w-4 h-4 mr-2" />
                <span className="hidden lg:inline">Methodologies</span>
                <span className="lg:hidden">Methods</span>
              </TabsTrigger>
              <TabsTrigger value="themes" data-testid="tab-themes">
                <Lightbulb className="w-4 h-4 mr-2" />
                Themes
              </TabsTrigger>
              <TabsTrigger value="authors" data-testid="tab-authors">
                <BookOpen className="w-4 h-4 mr-2" />
                Authors
              </TabsTrigger>
              <TabsTrigger value="papers" data-testid="tab-papers">
                <FileText className="w-4 h-4 mr-2" />
                Papers
              </TabsTrigger>
              <TabsTrigger value="capacity" data-testid="tab-capacity">
                <Calculator className="w-4 h-4 mr-2" />
                Capacity
              </TabsTrigger>
              <TabsTrigger value="schedule" data-testid="tab-schedule">
                <LayoutGrid className="w-4 h-4 mr-2" />
                Schedule
              </TabsTrigger>
              <TabsTrigger value="results" data-testid="tab-results">
                <BarChart3 className="w-4 h-4 mr-2" />
                Results
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="config" className="space-y-6">
            <ConventionConfig convention={convention} />
          </TabsContent>

          <TabsContent value="sessions" className="space-y-6">
            <SessionsManager convention={convention} />
          </TabsContent>

          <TabsContent value="people" className="space-y-6">
            <PeopleManager conventionId={convention.id} />
          </TabsContent>

          <TabsContent value="rooms" className="space-y-6">
            <RoomsManager conventionId={convention.id} />
          </TabsContent>

          <TabsContent value="topic-areas" className="space-y-6">
            <MetadataManager
              conventionId={convention.id}
              type="topic-areas"
              title="Topic Areas"
              description="Manage the topic areas for papers in this convention. Add individual topic areas or import them in bulk from a CSV file."
            />
          </TabsContent>

          <TabsContent value="genres" className="space-y-6">
            <MetadataManager
              conventionId={convention.id}
              type="genres"
              title="Genres"
              description="Manage the genres for papers in this convention. Add individual genres or import them in bulk from a CSV file."
            />
          </TabsContent>

          <TabsContent value="methodologies" className="space-y-6">
            <MetadataManager
              conventionId={convention.id}
              type="methodologies"
              title="Critical Methodologies"
              description="Manage the critical methodologies for papers in this convention. Add individual methodologies or import them in bulk from a CSV file."
            />
          </TabsContent>

          <TabsContent value="themes" className="space-y-6">
            <MetadataManager
              conventionId={convention.id}
              type="themes"
              title="Themes"
              description="Manage the themes for papers in this convention. Add individual themes or import them in bulk from a CSV file."
            />
          </TabsContent>

          <TabsContent value="authors" className="space-y-6">
            <MetadataManager
              conventionId={convention.id}
              type="authors"
              title="Authors"
              description="Manage the authors for papers in this convention. Add individual authors or import them in bulk from a CSV file."
            />
          </TabsContent>

          <TabsContent value="papers" className="space-y-6">
            <PapersManager conventionId={convention.id} />
          </TabsContent>

          <TabsContent value="capacity" className="space-y-6">
            <CapacityPlanner convention={convention} />
          </TabsContent>

          <TabsContent value="schedule" className="space-y-6">
            <Tabs defaultValue="time-blocks" className="space-y-6">
              <TabsList>
                <TabsTrigger value="time-blocks" data-testid="subtab-time-blocks">
                  <Clock className="w-4 h-4 mr-2" />
                  Time Blocks
                </TabsTrigger>
                <TabsTrigger value="visual-schedule" data-testid="subtab-visual-schedule">
                  <LayoutGrid className="w-4 h-4 mr-2" />
                  Visual Schedule
                </TabsTrigger>
              </TabsList>
              
              <TabsContent value="time-blocks">
                <TimeBlockManager convention={convention} />
              </TabsContent>
              
              <TabsContent value="visual-schedule">
                <VisualSchedule convention={convention} />
              </TabsContent>
            </Tabs>
          </TabsContent>

          <TabsContent value="results" className="space-y-6">
            <ResultsDashboard convention={convention} />
          </TabsContent>
        </Tabs>
      </div>

      <CollaboratorsDialog
        open={collaboratorsDialogOpen}
        onOpenChange={setCollaboratorsDialogOpen}
        conventionId={convention.id}
      />
    </div>
  );
}
