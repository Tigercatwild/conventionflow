import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { isUnauthorizedError } from "@/lib/authUtils";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Plus, Trash2, GripVertical, FileText, Search, X } from "lucide-react";
import type { SessionWithPapers, Paper, TopicArea, Genre, Methodology, Theme } from "@shared/schema";
import { RoundtablePresenterDialog } from "./roundtable-presenter-dialog";

const paperSchema = z.object({
  title: z.string().min(1, "Title is required").max(200),
  authors: z.string().min(1, "Authors are required"),
  presenter: z.string().max(100).optional(),
  school: z.string().max(200).optional(),
  duration: z.coerce.number().min(5).max(120).default(20),
  // Required metadata
  topicAreaId: z.string().min(1, "Topic Area is required"),
  genreId: z.string().min(1, "Genre is required"),
  methodologyId: z.string().min(1, "Methodology is required"),
  theme1Id: z.string().min(1, "At least one theme is required"),
  // Optional metadata
  theme2Id: z.string().optional(),
  theme3Id: z.string().optional(),
});

type PaperFormData = z.infer<typeof paperSchema>;

interface PaperAssignmentDialogProps {
  session: SessionWithPapers;
  conventionId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface SortablePaperProps {
  paper: Paper;
  index: number;
  onDelete: (paperId: string) => void;
}

function SortablePaper({ paper, index, onDelete }: SortablePaperProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: paper.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <Card 
      ref={setNodeRef} 
      style={style} 
      className="p-4 hover-elevate transition-all duration-200"
      data-testid={`paper-card-${paper.id}`}
    >
      <div className="flex items-start gap-3">
        <div
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing"
          data-testid={`drag-handle-${paper.id}`}
        >
          <GripVertical className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-0.5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <h4 className="font-medium text-card-foreground mb-1">
                {index + 1}. {paper.title}
              </h4>
              <p className="text-sm text-muted-foreground mb-1">
                {paper.authors}
              </p>
              {paper.presenter && (
                <p className="text-xs text-muted-foreground">
                  Presenter: {paper.presenter}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <span className="text-xs text-muted-foreground">
                {paper.duration} min
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  if (confirm("Remove this paper?")) {
                    onDelete(paper.id);
                  }
                }}
                data-testid={`button-delete-paper-${paper.id}`}
              >
                <Trash2 className="w-4 h-4 text-destructive" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

export function PaperAssignmentDialog({ session, conventionId, open, onOpenChange }: PaperAssignmentDialogProps) {
  const { toast } = useToast();
  const [showAddPaper, setShowAddPaper] = useState(false);
  const [localPapers, setLocalPapers] = useState<Paper[]>([]);
  const [addMode, setAddMode] = useState<"create" | "existing">("existing");
  const [selectedExistingPapers, setSelectedExistingPapers] = useState<Set<string>>(new Set());
  
  // Search and filter state for "Assign Existing" tab
  const ALL_VALUE = "__all__";
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTopicArea, setFilterTopicArea] = useState<string>(ALL_VALUE);
  const [filterGenre, setFilterGenre] = useState<string>(ALL_VALUE);
  const [filterTheme, setFilterTheme] = useState<string>(ALL_VALUE);
  const [filterMethodology, setFilterMethodology] = useState<string>(ALL_VALUE);
  const [filterAuthor, setFilterAuthor] = useState<string>(ALL_VALUE);

  // If this is a roundtable session, use the RoundtablePresenterDialog instead
  if (session.type === "roundtable") {
    return (
      <RoundtablePresenterDialog
        session={session}
        open={open}
        onOpenChange={onOpenChange}
      />
    );
  }

  const { data: papers = [], isLoading } = useQuery<Paper[]>({
    queryKey: ["/api/sessions", session.id, "papers"],
    enabled: open,
  });

  // Fetch metadata for dropdowns
  const { data: topicAreas = [], isLoading: isLoadingTopicAreas, isError: isErrorTopicAreas, refetch: refetchTopicAreas } = useQuery<TopicArea[]>({
    queryKey: ["/api/conventions", conventionId, "topic-areas"],
    enabled: open,
  });

  const { data: genres = [], isLoading: isLoadingGenres, isError: isErrorGenres, refetch: refetchGenres } = useQuery<Genre[]>({
    queryKey: ["/api/conventions", conventionId, "genres"],
    enabled: open,
  });

  const { data: methodologies = [], isLoading: isLoadingMethodologies, isError: isErrorMethodologies, refetch: refetchMethodologies } = useQuery<Methodology[]>({
    queryKey: ["/api/conventions", conventionId, "methodologies"],
    enabled: open,
  });

  const { data: themes = [], isLoading: isLoadingThemes, isError: isErrorThemes, refetch: refetchThemes } = useQuery<Theme[]>({
    queryKey: ["/api/conventions", conventionId, "themes"],
    enabled: open,
  });

  // Fetch all convention papers to show unassigned ones
  const { data: allConventionPapers = [], isLoading: isLoadingAllPapers } = useQuery<Paper[]>({
    queryKey: ["/api/conventions", conventionId, "papers"],
    enabled: open,
  });

  // Filter to only unassigned papers
  const unassignedPapers = allConventionPapers.filter(p => !p.sessionId);

  // Filtered unassigned papers based on search and filters
  const filteredUnassignedPapers = useMemo(() => {
    return unassignedPapers.filter(paper => {
      // Text search on title and authors
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const matchesTitle = paper.title.toLowerCase().includes(query);
        const matchesAuthor = paper.authors?.toLowerCase().includes(query) || false;
        if (!matchesTitle && !matchesAuthor) return false;
      }
      // Topic Area filter
      if (filterTopicArea !== ALL_VALUE && paper.topicAreaId !== filterTopicArea) return false;
      // Genre filter
      if (filterGenre !== ALL_VALUE && paper.genreId !== filterGenre) return false;
      // Theme filter (matches any of the 3 theme slots)
      if (filterTheme !== ALL_VALUE) {
        const hasTheme = paper.theme1Id === filterTheme || 
                        paper.theme2Id === filterTheme || 
                        paper.theme3Id === filterTheme;
        if (!hasTheme) return false;
      }
      // Methodology filter
      if (filterMethodology !== ALL_VALUE && paper.methodologyId !== filterMethodology) return false;
      // Author filter
      if (filterAuthor !== ALL_VALUE && paper.authors !== filterAuthor) return false;
      return true;
    });
  }, [unassignedPapers, searchQuery, filterTopicArea, filterGenre, filterTheme, filterMethodology, filterAuthor, ALL_VALUE]);

  // Get unique authors for author filter dropdown (basic list for when no topic selected)
  const availableAuthors = useMemo(() => {
    const uniqueAuthors = new Set<string>();
    unassignedPapers.forEach(paper => {
      if (paper.authors) {
        uniqueAuthors.add(paper.authors);
      }
    });
    return Array.from(uniqueAuthors).sort((a, b) => a.localeCompare(b));
  }, [unassignedPapers]);

  // Topic-scoped facet counts: counts based ONLY on selected Topic Area (independent, no cascading)
  const topicScopedFacetCounts = useMemo(() => {
    // If no topic area selected, return empty counts
    if (filterTopicArea === ALL_VALUE) {
      return {
        genres: [] as { id: string; name: string; count: number }[],
        themes: [] as { id: string; name: string; count: number }[],
        methodologies: [] as { id: string; name: string; count: number }[],
        authors: [] as { name: string; count: number }[],
      };
    }

    // Filter papers by selected topic area only
    const topicPapers = unassignedPapers.filter(p => p.topicAreaId === filterTopicArea);

    // Count genres
    const genreCounts = new Map<string, number>();
    topicPapers.forEach(p => {
      if (p.genreId) {
        genreCounts.set(p.genreId, (genreCounts.get(p.genreId) || 0) + 1);
      }
    });
    const genresWithCounts = genres
      .filter((g) => genreCounts.has(g.id))
      .map((g) => ({ id: g.id, name: g.name, count: genreCounts.get(g.id) || 0 }))
      .sort((a, b) => b.count - a.count);

    // Count themes (a paper can have up to 3 themes)
    const themeCounts = new Map<string, number>();
    topicPapers.forEach(p => {
      if (p.theme1Id) themeCounts.set(p.theme1Id, (themeCounts.get(p.theme1Id) || 0) + 1);
      if (p.theme2Id) themeCounts.set(p.theme2Id, (themeCounts.get(p.theme2Id) || 0) + 1);
      if (p.theme3Id) themeCounts.set(p.theme3Id, (themeCounts.get(p.theme3Id) || 0) + 1);
    });
    const themesWithCounts = themes
      .filter((t) => themeCounts.has(t.id))
      .map((t) => ({ id: t.id, name: t.name, count: themeCounts.get(t.id) || 0 }))
      .sort((a, b) => b.count - a.count);

    // Count methodologies
    const methodologyCounts = new Map<string, number>();
    topicPapers.forEach(p => {
      if (p.methodologyId) {
        methodologyCounts.set(p.methodologyId, (methodologyCounts.get(p.methodologyId) || 0) + 1);
      }
    });
    const methodologiesWithCounts = methodologies
      .filter((m) => methodologyCounts.has(m.id))
      .map((m) => ({ id: m.id, name: m.name, count: methodologyCounts.get(m.id) || 0 }))
      .sort((a, b) => b.count - a.count);

    // Count authors
    const authorCounts = new Map<string, number>();
    topicPapers.forEach(p => {
      if (p.authors) {
        authorCounts.set(p.authors, (authorCounts.get(p.authors) || 0) + 1);
      }
    });
    const authorsWithCounts = Array.from(authorCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    return {
      genres: genresWithCounts,
      themes: themesWithCounts,
      methodologies: methodologiesWithCounts,
      authors: authorsWithCounts,
    };
  }, [unassignedPapers, filterTopicArea, genres, themes, methodologies, ALL_VALUE]);

  // Check if any filters are active
  const hasActiveFilters = searchQuery || filterTopicArea !== ALL_VALUE || filterGenre !== ALL_VALUE || filterTheme !== ALL_VALUE || filterMethodology !== ALL_VALUE || filterAuthor !== ALL_VALUE;

  const clearAllFilters = () => {
    setSearchQuery("");
    setFilterTopicArea(ALL_VALUE);
    setFilterGenre(ALL_VALUE);
    setFilterTheme(ALL_VALUE);
    setFilterMethodology(ALL_VALUE);
    setFilterAuthor(ALL_VALUE);
  };

  // Reset selection and filters when dialog closes
  useEffect(() => {
    if (!open) {
      setSelectedExistingPapers(new Set());
      setShowAddPaper(false);
      setSearchQuery("");
      setFilterTopicArea(ALL_VALUE);
      setFilterGenre(ALL_VALUE);
      setFilterTheme(ALL_VALUE);
      setFilterMethodology(ALL_VALUE);
      setFilterAuthor(ALL_VALUE);
    }
  }, [open, ALL_VALUE]);

  // Update local state when papers data changes
  useEffect(() => {
    setLocalPapers(papers);
  }, [papers]);

  // Sensors for drag and drop
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const form = useForm<PaperFormData>({
    resolver: zodResolver(paperSchema),
    defaultValues: {
      title: "",
      authors: "",
      presenter: "",
      school: "",
      duration: 20,
      topicAreaId: "",
      genreId: "",
      methodologyId: "",
      theme1Id: "",
      theme2Id: "_none_",
      theme3Id: "_none_",
    },
  });

  const addPaper = useMutation({
    mutationFn: async (data: any) => {
      await apiRequest("POST", `/api/sessions/${session.id}/papers`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/sessions", session.id, "papers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "sessions"] });
      toast({
        title: "Success",
        description: "Paper added successfully",
      });
      form.reset();
      setShowAddPaper(false);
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
        description: "Failed to add paper",
        variant: "destructive",
      });
    },
  });

  const deletePaper = useMutation({
    mutationFn: async (paperId: string) => {
      await apiRequest("DELETE", `/api/papers/${paperId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/sessions", session.id, "papers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "sessions"] });
      toast({
        title: "Success",
        description: "Paper removed successfully",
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
        description: "Failed to remove paper",
        variant: "destructive",
      });
    },
  });

  const reorderPapers = useMutation({
    mutationFn: async (paperIds: string[]) => {
      await apiRequest("PUT", `/api/sessions/${session.id}/papers/reorder`, { paperIds });
    },
    onSuccess: async () => {
      // Refetch to ensure order is persisted
      await queryClient.refetchQueries({ queryKey: ["/api/sessions", session.id, "papers"] });
    },
    onError: (error: Error, variables, context) => {
      // Rollback on error
      if (context) {
        setLocalPapers(context as Paper[]);
      }
      toast({
        title: "Error",
        description: "Failed to reorder papers",
        variant: "destructive",
      });
    },
  });

  // Mutation to assign existing papers to this session
  const assignExistingPapers = useMutation({
    mutationFn: async (paperIds: string[]) => {
      return await apiRequest("POST", `/api/conventions/${conventionId}/papers/bulk-assign`, {
        paperIds,
        sessionId: session.id,
      });
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/sessions", session.id, "papers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "papers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "sessions"] });
      setSelectedExistingPapers(new Set());
      setShowAddPaper(false);

      const assignedCount = data.assigned?.length || 0;
      const failedCount = data.failed?.length || 0;

      if (failedCount > 0) {
        toast({
          title: "Partial Success",
          description: `${assignedCount} paper(s) assigned, ${failedCount} failed`,
        });
      } else {
        toast({
          title: "Success",
          description: `${assignedCount} paper(s) assigned to session`,
        });
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to assign papers",
        variant: "destructive",
      });
    },
  });

  const handleAssignSelected = () => {
    if (selectedExistingPapers.size === 0) return;
    assignExistingPapers.mutate(Array.from(selectedExistingPapers));
  };

  const togglePaperSelection = (paperId: string) => {
    setSelectedExistingPapers(prev => {
      const newSet = new Set(prev);
      if (newSet.has(paperId)) {
        newSet.delete(paperId);
      } else {
        newSet.add(paperId);
      }
      return newSet;
    });
  };

  const onSubmit = (data: PaperFormData) => {
    // Convert empty strings and special "none" values to undefined for optional fields
    const cleanedData: any = {
      conventionId,
      sessionId: session.id,
      title: data.title,
      authors: data.authors,
      presenter: data.presenter?.trim() || undefined,
      school: data.school?.trim() || undefined,
      duration: data.duration,
      topicAreaId: data.topicAreaId,
      genreId: data.genreId,
      methodologyId: data.methodologyId,
      theme1Id: data.theme1Id,
      theme2Id: (data.theme2Id && data.theme2Id !== "_none_") ? data.theme2Id : undefined,
      theme3Id: (data.theme3Id && data.theme3Id !== "_none_") ? data.theme3Id : undefined,
    };
    addPaper.mutate(cleanedData);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = localPapers.findIndex((p) => p.id === active.id);
      const newIndex = localPapers.findIndex((p) => p.id === over.id);

      // Optimistic update
      const newOrder = arrayMove(localPapers, oldIndex, newIndex);
      setLocalPapers(newOrder);

      // Send to server
      const paperIds = newOrder.map((p) => p.id);
      reorderPapers.mutate(paperIds, {
        onError: () => {
          // Revert to original order on error
          setLocalPapers(papers);
        },
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Manage Papers - {session.title}</DialogTitle>
          <DialogDescription>
            Add and organize papers for this session
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-4 pr-2">
          {isLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 bg-muted rounded animate-pulse"></div>
              ))}
            </div>
          ) : papers.length === 0 && !showAddPaper ? (
            <Card className="p-8 text-center">
              <p className="text-muted-foreground mb-4">No papers assigned yet</p>
              <div className="flex flex-col sm:flex-row gap-2 justify-center">
                {unassignedPapers.length > 0 && (
                  <Button 
                    onClick={() => { setShowAddPaper(true); setAddMode("existing"); }}
                    size="sm"
                    data-testid="button-assign-existing-paper"
                  >
                    <FileText className="w-4 h-4 mr-2" />
                    Assign Existing ({unassignedPapers.length})
                  </Button>
                )}
                <Button 
                  onClick={() => { setShowAddPaper(true); setAddMode("create"); }}
                  size="sm"
                  variant={unassignedPapers.length > 0 ? "outline" : "default"}
                  data-testid="button-add-first-paper"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Create New Paper
                </Button>
              </div>
            </Card>
          ) : null}

          {/* Show existing papers list */}
          {!isLoading && localPapers.length > 0 && (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={localPapers.map((p) => p.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-2">
                  {localPapers.map((paper, index) => (
                    <SortablePaper
                      key={paper.id}
                      paper={paper}
                      index={index}
                      onDelete={(id) => deletePaper.mutate(id)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}

          {/* Add more papers button - show when there are papers and not in add mode */}
          {!showAddPaper && localPapers.length > 0 && (
            <div className="flex flex-col sm:flex-row gap-2">
              {unassignedPapers.length > 0 && (
                <Button 
                  onClick={() => { setShowAddPaper(true); setAddMode("existing"); }}
                  variant="outline"
                  className="flex-1"
                  data-testid="button-assign-more-existing"
                >
                  <FileText className="w-4 h-4 mr-2" />
                  Assign Existing ({unassignedPapers.length})
                </Button>
              )}
              <Button 
                onClick={() => { setShowAddPaper(true); setAddMode("create"); }}
                variant="outline"
                className="flex-1"
                data-testid="button-add-another-paper"
              >
                <Plus className="w-4 h-4 mr-2" />
                Create New Paper
              </Button>
            </div>
          )}

          {showAddPaper && (
            <Card className="p-4 border-primary">
              <Tabs value={addMode} onValueChange={(v) => setAddMode(v as "create" | "existing")} className="w-full">
                <TabsList className="grid w-full grid-cols-2 mb-4">
                  <TabsTrigger value="existing" disabled={unassignedPapers.length === 0} data-testid="tab-assign-existing">
                    Assign Existing {unassignedPapers.length > 0 && `(${unassignedPapers.length})`}
                  </TabsTrigger>
                  <TabsTrigger value="create" data-testid="tab-create-new">
                    Create New
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="existing" className="mt-0">
                  {isLoadingAllPapers ? (
                    <div className="space-y-2">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="h-12 bg-muted rounded animate-pulse"></div>
                      ))}
                    </div>
                  ) : unassignedPapers.length === 0 ? (
                    <div className="text-center py-6 text-muted-foreground">
                      <FileText className="w-8 h-8 mx-auto mb-2 opacity-50" />
                      <p>No unassigned papers available.</p>
                      <p className="text-sm">Upload papers in the Papers tab first.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {/* Search box */}
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          placeholder="Search by title or author..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="pl-9 pr-9"
                          data-testid="input-search-papers"
                        />
                        {searchQuery && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="absolute right-1 top-1/2 transform -translate-y-1/2 h-7 w-7"
                            onClick={() => setSearchQuery("")}
                            data-testid="button-clear-search"
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        )}
                      </div>

                      {/* Filters row */}
                      <div className="grid grid-cols-2 gap-2">
                        <Select value={filterTopicArea} onValueChange={setFilterTopicArea}>
                          <SelectTrigger className="h-8 text-xs" data-testid="select-filter-topic-area">
                            <SelectValue placeholder="Topic Area" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={ALL_VALUE}>All Topic Areas</SelectItem>
                            {topicAreas.map((ta) => (
                              <SelectItem key={ta.id} value={ta.id}>{ta.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <Select value={filterGenre} onValueChange={setFilterGenre}>
                          <SelectTrigger className="h-8 text-xs" data-testid="select-filter-genre">
                            <SelectValue placeholder="Genre" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={ALL_VALUE}>All Genres</SelectItem>
                            {filterTopicArea !== ALL_VALUE ? (
                              topicScopedFacetCounts.genres.map((g) => (
                                <SelectItem key={g.id} value={g.id}>{g.name} ({g.count})</SelectItem>
                              ))
                            ) : (
                              genres.map((g) => (
                                <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                              ))
                            )}
                          </SelectContent>
                        </Select>

                        <Select value={filterTheme} onValueChange={setFilterTheme}>
                          <SelectTrigger className="h-8 text-xs" data-testid="select-filter-theme">
                            <SelectValue placeholder="Theme" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={ALL_VALUE}>All Themes</SelectItem>
                            {filterTopicArea !== ALL_VALUE ? (
                              topicScopedFacetCounts.themes.map((t) => (
                                <SelectItem key={t.id} value={t.id}>{t.name} ({t.count})</SelectItem>
                              ))
                            ) : (
                              themes.map((t) => (
                                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                              ))
                            )}
                          </SelectContent>
                        </Select>

                        <Select value={filterMethodology} onValueChange={setFilterMethodology}>
                          <SelectTrigger className="h-8 text-xs" data-testid="select-filter-methodology">
                            <SelectValue placeholder="Methodology" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={ALL_VALUE}>All Methodologies</SelectItem>
                            {filterTopicArea !== ALL_VALUE ? (
                              topicScopedFacetCounts.methodologies.map((m) => (
                                <SelectItem key={m.id} value={m.id}>{m.name} ({m.count})</SelectItem>
                              ))
                            ) : (
                              methodologies.map((m) => (
                                <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                              ))
                            )}
                          </SelectContent>
                        </Select>

                        <Select value={filterAuthor} onValueChange={setFilterAuthor}>
                          <SelectTrigger className="h-8 text-xs" data-testid="select-filter-author">
                            <SelectValue placeholder="Author" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={ALL_VALUE}>All Authors</SelectItem>
                            {filterTopicArea !== ALL_VALUE ? (
                              topicScopedFacetCounts.authors.map((author) => (
                                <SelectItem key={author.name} value={author.name}>{author.name} ({author.count})</SelectItem>
                              ))
                            ) : (
                              availableAuthors.map((author) => (
                                <SelectItem key={author} value={author}>{author}</SelectItem>
                              ))
                            )}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Filter info and clear button */}
                      {hasActiveFilters && (
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Showing {filteredUnassignedPapers.length} of {unassignedPapers.length} papers</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 text-xs"
                            onClick={clearAllFilters}
                            data-testid="button-clear-filters"
                          >
                            <X className="w-3 h-3 mr-1" />
                            Clear filters
                          </Button>
                        </div>
                      )}

                      <ScrollArea className="h-[180px] pr-3">
                        <div className="space-y-2">
                          {filteredUnassignedPapers.length === 0 ? (
                            <div className="text-center py-4 text-muted-foreground text-sm">
                              No papers match your search/filters.
                            </div>
                          ) : (
                            filteredUnassignedPapers.map((paper) => (
                              <div 
                                key={paper.id}
                                className="flex items-start gap-3 p-3 border rounded-md hover-elevate cursor-pointer"
                                onClick={() => togglePaperSelection(paper.id)}
                                data-testid={`existing-paper-${paper.id}`}
                              >
                                <Checkbox
                                  checked={selectedExistingPapers.has(paper.id)}
                                  onCheckedChange={() => togglePaperSelection(paper.id)}
                                  data-testid={`checkbox-paper-${paper.id}`}
                                />
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium text-sm truncate">{paper.title}</p>
                                  <p className="text-xs text-muted-foreground truncate">{paper.authors}</p>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </ScrollArea>
                      <div className="flex justify-between items-center pt-2 border-t">
                        <span className="text-sm text-muted-foreground">
                          {selectedExistingPapers.size} selected
                        </span>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedExistingPapers(new Set());
                              setShowAddPaper(false);
                            }}
                            data-testid="button-cancel-assign"
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={selectedExistingPapers.size === 0 || assignExistingPapers.isPending}
                            onClick={handleAssignSelected}
                            data-testid="button-assign-selected"
                          >
                            {assignExistingPapers.isPending ? "Assigning..." : `Assign ${selectedExistingPapers.size > 0 ? `(${selectedExistingPapers.size})` : ""}`}
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="create" className="mt-0">
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Paper Title</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="e.g., Deep Learning for NLP"
                            {...field}
                            data-testid="input-paper-title"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="authors"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Authors</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="e.g., Smith, J., Doe, A."
                            {...field}
                            data-testid="input-paper-authors"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="presenter"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Presenter (Optional)</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="J. Smith"
                              {...field}
                              data-testid="input-paper-presenter"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="school"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>School/Affiliation (Optional)</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="e.g., University of X"
                              {...field}
                              data-testid="input-paper-school"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="duration"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Duration (minutes)</FormLabel>
                        <FormControl>
                          <Input 
                            type="number"
                            min="5"
                            max="120"
                            {...field}
                            data-testid="input-paper-duration"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="space-y-4 border-t pt-4">
                    <p className="text-sm font-medium text-foreground">Metadata</p>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="topicAreaId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Topic Area *</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value} disabled={isLoadingTopicAreas}>
                              <FormControl>
                                <SelectTrigger data-testid="select-topic-area">
                                  <SelectValue placeholder={isLoadingTopicAreas ? "Loading..." : isErrorTopicAreas ? "Error loading" : topicAreas.length === 0 ? "No topic areas available" : "Select topic area"} />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {isErrorTopicAreas ? (
                                  <div className="px-2 py-1.5">
                                    <p className="text-sm text-destructive mb-2">Failed to load topic areas</p>
                                    <Button variant="outline" size="sm" onClick={() => refetchTopicAreas()} data-testid="button-retry-topic-areas">Retry</Button>
                                  </div>
                                ) : topicAreas.length === 0 ? (
                                  <div className="px-2 py-1.5 text-sm text-muted-foreground">No topic areas available</div>
                                ) : (
                                  topicAreas.map((topic) => (
                                    <SelectItem key={topic.id} value={topic.id} data-testid={`option-topic-${topic.id}`}>
                                      {topic.name}
                                    </SelectItem>
                                  ))
                                )}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="genreId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Genre *</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value} disabled={isLoadingGenres}>
                              <FormControl>
                                <SelectTrigger data-testid="select-genre">
                                  <SelectValue placeholder={isLoadingGenres ? "Loading..." : isErrorGenres ? "Error loading" : genres.length === 0 ? "No genres available" : "Select genre"} />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {isErrorGenres ? (
                                  <div className="px-2 py-1.5">
                                    <p className="text-sm text-destructive mb-2">Failed to load genres</p>
                                    <Button variant="outline" size="sm" onClick={() => refetchGenres()} data-testid="button-retry-genres">Retry</Button>
                                  </div>
                                ) : genres.length === 0 ? (
                                  <div className="px-2 py-1.5 text-sm text-muted-foreground">No genres available</div>
                                ) : (
                                  genres.map((genre) => (
                                    <SelectItem key={genre.id} value={genre.id} data-testid={`option-genre-${genre.id}`}>
                                      {genre.name}
                                    </SelectItem>
                                  ))
                                )}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <FormField
                      control={form.control}
                      name="methodologyId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Critical Methodology *</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value} disabled={isLoadingMethodologies}>
                            <FormControl>
                              <SelectTrigger data-testid="select-methodology">
                                <SelectValue placeholder={isLoadingMethodologies ? "Loading..." : isErrorMethodologies ? "Error loading" : methodologies.length === 0 ? "No methodologies available" : "Select methodology"} />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {isErrorMethodologies ? (
                                <div className="px-2 py-1.5">
                                  <p className="text-sm text-destructive mb-2">Failed to load methodologies</p>
                                  <Button variant="outline" size="sm" onClick={() => refetchMethodologies()} data-testid="button-retry-methodologies">Retry</Button>
                                </div>
                              ) : methodologies.length === 0 ? (
                                <div className="px-2 py-1.5 text-sm text-muted-foreground">No methodologies available</div>
                              ) : (
                                methodologies.map((methodology) => (
                                  <SelectItem key={methodology.id} value={methodology.id} data-testid={`option-methodology-${methodology.id}`}>
                                    {methodology.name}
                                  </SelectItem>
                                ))
                              )}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="theme1Id"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Theme 1 *</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value} disabled={isLoadingThemes}>
                            <FormControl>
                              <SelectTrigger data-testid="select-theme1">
                                <SelectValue placeholder={isLoadingThemes ? "Loading..." : isErrorThemes ? "Error loading" : themes.length === 0 ? "No themes available" : "Select primary theme"} />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {isErrorThemes ? (
                                <div className="px-2 py-1.5">
                                  <p className="text-sm text-destructive mb-2">Failed to load themes</p>
                                  <Button variant="outline" size="sm" onClick={() => refetchThemes()} data-testid="button-retry-themes">Retry</Button>
                                </div>
                              ) : themes.length === 0 ? (
                                <div className="px-2 py-1.5 text-sm text-muted-foreground">No themes available</div>
                              ) : (
                                themes.map((theme) => (
                                  <SelectItem key={theme.id} value={theme.id} data-testid={`option-theme1-${theme.id}`}>
                                    {theme.name}
                                  </SelectItem>
                                ))
                              )}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="grid grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="theme2Id"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Theme 2 (Optional)</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value} disabled={isLoadingThemes}>
                              <FormControl>
                                <SelectTrigger data-testid="select-theme2">
                                  <SelectValue placeholder={isLoadingThemes ? "Loading..." : isErrorThemes ? "Error loading" : "Select theme 2"} />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {isErrorThemes ? (
                                  <div className="px-2 py-1.5">
                                    <p className="text-sm text-destructive mb-2">Failed to load themes</p>
                                    <Button variant="outline" size="sm" onClick={() => refetchThemes()} data-testid="button-retry-themes-2">Retry</Button>
                                  </div>
                                ) : themes.length === 0 ? (
                                  <div className="px-2 py-1.5 text-sm text-muted-foreground">No themes available. Select "None" to continue.</div>
                                ) : null}
                                <SelectItem value="_none_" data-testid="option-theme2-none">None</SelectItem>
                                {themes.map((theme) => (
                                  <SelectItem key={theme.id} value={theme.id} data-testid={`option-theme2-${theme.id}`}>
                                    {theme.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="theme3Id"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Theme 3 (Optional)</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value} disabled={isLoadingThemes}>
                              <FormControl>
                                <SelectTrigger data-testid="select-theme3">
                                  <SelectValue placeholder={isLoadingThemes ? "Loading..." : isErrorThemes ? "Error loading" : "Select theme 3"} />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {isErrorThemes ? (
                                  <div className="px-2 py-1.5">
                                    <p className="text-sm text-destructive mb-2">Failed to load themes</p>
                                    <Button variant="outline" size="sm" onClick={() => refetchThemes()} data-testid="button-retry-themes-3">Retry</Button>
                                  </div>
                                ) : themes.length === 0 ? (
                                  <div className="px-2 py-1.5 text-sm text-muted-foreground">No themes available. Select "None" to continue.</div>
                                ) : null}
                                <SelectItem value="_none_" data-testid="option-theme3-none">None</SelectItem>
                                {themes.map((theme) => (
                                  <SelectItem key={theme.id} value={theme.id} data-testid={`option-theme3-${theme.id}`}>
                                    {theme.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        form.reset();
                        setShowAddPaper(false);
                      }}
                      data-testid="button-cancel-paper"
                    >
                      Cancel
                    </Button>
                    <Button 
                      type="submit"
                      disabled={addPaper.isPending}
                      data-testid="button-submit-paper"
                    >
                      {addPaper.isPending ? "Adding..." : "Add Paper"}
                    </Button>
                  </div>
                </form>
              </Form>
                </TabsContent>
              </Tabs>
            </Card>
          )}
        </div>

        <DialogFooter>
          <Button
            onClick={() => onOpenChange(false)}
            data-testid="button-close-papers"
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
