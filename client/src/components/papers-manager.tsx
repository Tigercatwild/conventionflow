import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { FileText, Trash2, Upload, Clock, BarChart3, Filter, X, Calendar, CheckCircle2, Circle, CheckSquare } from "lucide-react";
import { UnifiedSubmissionImporter } from "@/components/unified-submission-importer";
import { SessionCombobox } from "@/components/session-combobox";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import type { Paper, ConventionSession } from "@shared/schema";

interface PapersManagerProps {
  conventionId: string;
}

export function PapersManager({ conventionId }: PapersManagerProps) {
  const { toast } = useToast();
  const [showImport, setShowImport] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [paperToDelete, setPaperToDelete] = useState<Paper | null>(null);
  
  // Bulk selection state
  const [selectedPaperIds, setSelectedPaperIds] = useState<Set<string>>(new Set());
  const [bulkAssignDialogOpen, setBulkAssignDialogOpen] = useState(false);
  const [bulkAssignSessionId, setBulkAssignSessionId] = useState<string>("");
  
  // Hierarchical filter state (Topic Area is primary)
  // Use "__all__" as placeholder since Radix Select doesn't support empty string values
  const ALL_VALUE = "__all__";
  const [selectedTopicArea, setSelectedTopicArea] = useState<string>(ALL_VALUE);
  const [selectedGenre, setSelectedGenre] = useState<string>(ALL_VALUE);
  const [selectedTheme, setSelectedTheme] = useState<string>(ALL_VALUE);
  const [selectedMethodology, setSelectedMethodology] = useState<string>(ALL_VALUE);
  const [selectedScheduleStatus, setSelectedScheduleStatus] = useState<string>(ALL_VALUE);
  const [selectedAuthor, setSelectedAuthor] = useState<string>(ALL_VALUE);

  const { data: papers = [], isLoading } = useQuery<Paper[]>({
    queryKey: ["/api/conventions", conventionId, "papers"],
  });

  const { data: sessions = [] } = useQuery<ConventionSession[]>({
    queryKey: ["/api/conventions", conventionId, "sessions"],
  });

  const { data: topicAreas = [] } = useQuery<any[]>({
    queryKey: ["/api/conventions", conventionId, "topic-areas"],
  });

  const { data: genres = [] } = useQuery<any[]>({
    queryKey: ["/api/conventions", conventionId, "genres"],
  });

  const { data: methodologies = [] } = useQuery<any[]>({
    queryKey: ["/api/conventions", conventionId, "methodologies"],
  });

  const { data: themes = [] } = useQuery<any[]>({
    queryKey: ["/api/conventions", conventionId, "themes"],
  });

  const deleteMutation = useMutation({
    mutationFn: async (paperId: string) => {
      return await apiRequest("DELETE", `/api/papers/${paperId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "papers"] });
      toast({
        title: "Success",
        description: "Paper deleted successfully",
      });
      setDeleteDialogOpen(false);
      setPaperToDelete(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete paper",
        variant: "destructive",
      });
    },
  });

  const assignToSessionMutation = useMutation({
    mutationFn: async ({ paperId, sessionId }: { paperId: string; sessionId: string | null }) => {
      return await apiRequest("PATCH", `/api/papers/${paperId}`, { sessionId });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "papers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "sessions"] });
      toast({
        title: "Success",
        description: variables.sessionId ? "Paper assigned to session" : "Paper unassigned from session",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update paper assignment",
        variant: "destructive",
      });
    },
  });

  const bulkAssignMutation = useMutation({
    mutationFn: async ({ paperIds, sessionId }: { paperIds: string[]; sessionId: string | null }) => {
      return await apiRequest("POST", `/api/conventions/${conventionId}/papers/bulk-assign`, { 
        paperIds, 
        sessionId 
      });
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "papers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "sessions"] });
      setSelectedPaperIds(new Set());
      setBulkAssignDialogOpen(false);
      setBulkAssignSessionId("");
      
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

  // Selection helpers
  const togglePaperSelection = (paperId: string) => {
    setSelectedPaperIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(paperId)) {
        newSet.delete(paperId);
      } else {
        newSet.add(paperId);
      }
      return newSet;
    });
  };

  const selectAllFiltered = () => {
    // Only select unscheduled papers from the filtered list
    const unscheduledFilteredIds = filteredPapers
      .filter(p => !p.sessionId)
      .map(p => p.id);
    setSelectedPaperIds(new Set(unscheduledFilteredIds));
  };

  const clearSelection = () => {
    setSelectedPaperIds(new Set());
  };

  const handleBulkAssign = () => {
    if (selectedPaperIds.size === 0 || !bulkAssignSessionId) return;
    bulkAssignMutation.mutate({
      paperIds: Array.from(selectedPaperIds),
      sessionId: bulkAssignSessionId,
    });
  };

  const handleDeleteClick = (paper: Paper) => {
    setPaperToDelete(paper);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = () => {
    if (paperToDelete) {
      deleteMutation.mutate(paperToDelete.id);
    }
  };

  const getMetadataName = (metadataId: string | null) => {
    if (!metadataId) return null;
    const allMetadata = [...topicAreas, ...genres, ...methodologies, ...themes];
    const item = allMetadata.find(m => m.id === metadataId);
    return item?.name || null;
  };

  // Helper to get session name by ID
  const getSessionName = (sessionId: string | null) => {
    if (!sessionId) return null;
    const session = sessions.find(s => s.id === sessionId);
    return session?.title || null;
  };

  // Hierarchical filtering: Topic Area → Genre → Theme → Methodology → Schedule Status
  const filteredPapers = useMemo(() => {
    return papers.filter(paper => {
      // 1. Topic Area filter (primary)
      if (selectedTopicArea !== ALL_VALUE && paper.topicAreaId !== selectedTopicArea) return false;
      // 2. Genre filter
      if (selectedGenre !== ALL_VALUE && paper.genreId !== selectedGenre) return false;
      // 3. Theme filter
      if (selectedTheme !== ALL_VALUE) {
        const hasTheme = paper.theme1Id === selectedTheme || 
                        paper.theme2Id === selectedTheme || 
                        paper.theme3Id === selectedTheme;
        if (!hasTheme) return false;
      }
      // 4. Critical Methodology filter
      if (selectedMethodology !== ALL_VALUE && paper.methodologyId !== selectedMethodology) return false;
      // 5. Schedule status filter
      if (selectedScheduleStatus === "scheduled" && !paper.sessionId) return false;
      if (selectedScheduleStatus === "unscheduled" && paper.sessionId) return false;
      // 6. Author filter
      if (selectedAuthor !== ALL_VALUE && paper.authors !== selectedAuthor) return false;
      return true;
    });
  }, [papers, selectedTopicArea, selectedGenre, selectedTheme, selectedMethodology, selectedScheduleStatus, selectedAuthor]);

  // Check if all unscheduled papers in filtered list are selected
  const isAllUnscheduledSelected = useMemo(() => {
    const unscheduledFiltered = filteredPapers.filter(p => !p.sessionId);
    if (unscheduledFiltered.length === 0) return false;
    return unscheduledFiltered.every(p => selectedPaperIds.has(p.id));
  }, [filteredPapers, selectedPaperIds]);

  const unscheduledFilteredCount = useMemo(() => {
    return filteredPapers.filter(p => !p.sessionId).length;
  }, [filteredPapers]);

  // Dynamic filter options based on current filtered set (for hierarchical filtering)
  const availableGenres = useMemo(() => {
    if (selectedTopicArea === ALL_VALUE) return genres;
    const papersInTopicArea = papers.filter(p => p.topicAreaId === selectedTopicArea);
    const genreIds = new Set(papersInTopicArea.map(p => p.genreId).filter(Boolean));
    return genres.filter((g: any) => genreIds.has(g.id));
  }, [papers, genres, selectedTopicArea]);

  const availableThemes = useMemo(() => {
    let filteredPapersForThemes = papers;
    if (selectedTopicArea !== ALL_VALUE) {
      filteredPapersForThemes = filteredPapersForThemes.filter(p => p.topicAreaId === selectedTopicArea);
    }
    if (selectedGenre !== ALL_VALUE) {
      filteredPapersForThemes = filteredPapersForThemes.filter(p => p.genreId === selectedGenre);
    }
    const themeIds = new Set<string>();
    filteredPapersForThemes.forEach(p => {
      if (p.theme1Id) themeIds.add(p.theme1Id);
      if (p.theme2Id) themeIds.add(p.theme2Id);
      if (p.theme3Id) themeIds.add(p.theme3Id);
    });
    return themes.filter((t: any) => themeIds.has(t.id));
  }, [papers, themes, selectedTopicArea, selectedGenre]);

  const availableMethodologies = useMemo(() => {
    let filteredPapersForMethodologies = papers;
    if (selectedTopicArea !== ALL_VALUE) {
      filteredPapersForMethodologies = filteredPapersForMethodologies.filter(p => p.topicAreaId === selectedTopicArea);
    }
    if (selectedGenre !== ALL_VALUE) {
      filteredPapersForMethodologies = filteredPapersForMethodologies.filter(p => p.genreId === selectedGenre);
    }
    if (selectedTheme !== ALL_VALUE) {
      filteredPapersForMethodologies = filteredPapersForMethodologies.filter(p => 
        p.theme1Id === selectedTheme || p.theme2Id === selectedTheme || p.theme3Id === selectedTheme
      );
    }
    const methodologyIds = new Set(filteredPapersForMethodologies.map(p => p.methodologyId).filter(Boolean));
    return methodologies.filter((m: any) => methodologyIds.has(m.id));
  }, [papers, methodologies, selectedTopicArea, selectedGenre, selectedTheme]);

  // Get unique authors for author filter dropdown (basic list for when no topic selected)
  const availableAuthors = useMemo(() => {
    const uniqueAuthors = new Set<string>();
    papers.forEach(paper => {
      if (paper.authors) {
        uniqueAuthors.add(paper.authors);
      }
    });
    return Array.from(uniqueAuthors).sort((a, b) => a.localeCompare(b));
  }, [papers]);

  // Topic-scoped facet counts: counts based ONLY on selected Topic Area (independent, no cascading)
  const topicScopedFacetCounts = useMemo(() => {
    // If no topic area selected, return empty counts
    if (selectedTopicArea === ALL_VALUE) {
      return {
        genres: [] as { id: string; name: string; count: number }[],
        themes: [] as { id: string; name: string; count: number }[],
        methodologies: [] as { id: string; name: string; count: number }[],
        authors: [] as { name: string; count: number }[],
      };
    }

    // Filter papers by selected topic area only
    const topicPapers = papers.filter(p => p.topicAreaId === selectedTopicArea);

    // Count genres
    const genreCounts = new Map<string, number>();
    topicPapers.forEach(p => {
      if (p.genreId) {
        genreCounts.set(p.genreId, (genreCounts.get(p.genreId) || 0) + 1);
      }
    });
    const genresWithCounts = genres
      .filter((g: any) => genreCounts.has(g.id))
      .map((g: any) => ({ id: g.id, name: g.name, count: genreCounts.get(g.id) || 0 }))
      .sort((a, b) => b.count - a.count);

    // Count themes (a paper can have up to 3 themes)
    const themeCounts = new Map<string, number>();
    topicPapers.forEach(p => {
      if (p.theme1Id) themeCounts.set(p.theme1Id, (themeCounts.get(p.theme1Id) || 0) + 1);
      if (p.theme2Id) themeCounts.set(p.theme2Id, (themeCounts.get(p.theme2Id) || 0) + 1);
      if (p.theme3Id) themeCounts.set(p.theme3Id, (themeCounts.get(p.theme3Id) || 0) + 1);
    });
    const themesWithCounts = themes
      .filter((t: any) => themeCounts.has(t.id))
      .map((t: any) => ({ id: t.id, name: t.name, count: themeCounts.get(t.id) || 0 }))
      .sort((a, b) => b.count - a.count);

    // Count methodologies
    const methodologyCounts = new Map<string, number>();
    topicPapers.forEach(p => {
      if (p.methodologyId) {
        methodologyCounts.set(p.methodologyId, (methodologyCounts.get(p.methodologyId) || 0) + 1);
      }
    });
    const methodologiesWithCounts = methodologies
      .filter((m: any) => methodologyCounts.has(m.id))
      .map((m: any) => ({ id: m.id, name: m.name, count: methodologyCounts.get(m.id) || 0 }))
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
  }, [papers, selectedTopicArea, genres, themes, methodologies, ALL_VALUE]);

  const topicAreaDistribution = useMemo(() => {
    if (papers.length === 0) return [];

    const colorPalette = [
      'hsl(var(--primary))',
      'hsl(221 83% 53%)',
      'hsl(142 71% 45%)',
      'hsl(262 83% 58%)',
      'hsl(339 90% 51%)',
      'hsl(24 95% 53%)',
      'hsl(173 58% 39%)',
      'hsl(43 96% 56%)',
    ];

    const distribution = new Map<string, { name: string; count: number }>();
    
    papers.forEach(paper => {
      const topicAreaId = paper.topicAreaId;
      const topicAreaName = getMetadataName(topicAreaId) || 'Unassigned';
      const key = topicAreaId || 'unassigned';
      
      if (distribution.has(key)) {
        const existing = distribution.get(key)!;
        existing.count += 1;
      } else {
        distribution.set(key, {
          name: topicAreaName,
          count: 1
        });
      }
    });

    return Array.from(distribution.values())
      .sort((a, b) => b.count - a.count)
      .map((item, index) => ({
        name: item.name,
        count: item.count,
        fill: colorPalette[index % colorPalette.length]
      }));
  }, [papers, topicAreas, genres, methodologies, themes]);

  const activeFiltersCount = [selectedTopicArea, selectedGenre, selectedTheme, selectedMethodology, selectedScheduleStatus, selectedAuthor].filter(v => v !== ALL_VALUE).length;

  const clearAllFilters = () => {
    setSelectedTopicArea(ALL_VALUE);
    setSelectedGenre(ALL_VALUE);
    setSelectedTheme(ALL_VALUE);
    setSelectedMethodology(ALL_VALUE);
    setSelectedScheduleStatus(ALL_VALUE);
    setSelectedAuthor(ALL_VALUE);
  };

  // Reset child filters when parent filter changes
  const handleTopicAreaChange = (value: string) => {
    setSelectedTopicArea(value);
    setSelectedGenre(ALL_VALUE);
    setSelectedTheme(ALL_VALUE);
    setSelectedMethodology(ALL_VALUE);
  };

  const handleGenreChange = (value: string) => {
    setSelectedGenre(value);
    setSelectedTheme(ALL_VALUE);
    setSelectedMethodology(ALL_VALUE);
  };

  const handleThemeChange = (value: string) => {
    setSelectedTheme(value);
    setSelectedMethodology(ALL_VALUE);
  };

  // Count scheduled vs unscheduled
  const scheduledCount = papers.filter(p => p.sessionId).length;
  const unscheduledCount = papers.length - scheduledCount;

  if (showImport) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-foreground">Import Papers</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Upload a CSV file to import multiple papers at once
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => setShowImport(false)}
            data-testid="button-cancel-import"
          >
            Cancel
          </Button>
        </div>
        <UnifiedSubmissionImporter 
          conventionId={conventionId}
          onImportComplete={() => {
            setShowImport(false);
            queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "papers"] });
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {papers.length > 0 && topicAreaDistribution.length > 0 && (
        <Card data-testid="card-topic-distribution">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5" />
              Papers by Topic Area
            </CardTitle>
            <CardDescription>
              Distribution of {papers.length} paper{papers.length === 1 ? '' : 's'} across topic areas
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[350px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topicAreaDistribution}
                  margin={{ top: 20, right: 30, left: 20, bottom: 80 }}
                >
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis 
                    dataKey="name" 
                    angle={-45}
                    textAnchor="end"
                    height={100}
                    interval={0}
                    tick={{ fontSize: 12 }}
                  />
                  <YAxis 
                    label={{ value: 'Number of Papers', angle: -90, position: 'insideLeft' }}
                    allowDecimals={false}
                    tick={{ fontSize: 12 }}
                  />
                  <Tooltip 
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="rounded-lg border bg-background p-2 shadow-md">
                            <div className="flex flex-col gap-1">
                              <span className="text-sm font-semibold">{data.name}</span>
                              <span className="text-sm text-muted-foreground">
                                {data.count} paper{data.count === 1 ? '' : 's'}
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                    {topicAreaDistribution.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}
      
      {papers.length > 0 && (
        <Card data-testid="card-papers-filters">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Filter className="w-5 h-5" />
                Filter Papers
              </CardTitle>
              {activeFiltersCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearAllFilters}
                  data-testid="button-clear-filters"
                >
                  <X className="w-4 h-4 mr-1" />
                  Clear All
                </Button>
              )}
            </div>
            <CardDescription>
              {activeFiltersCount > 0 ? (
                <>Showing {filteredPapers.length} of {papers.length} papers</>
              ) : (
                <>Filter papers by genre, methodology, or theme</>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {/* Schedule status summary */}
              <div className="flex items-center gap-4 text-sm">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                  <span className="text-muted-foreground">{scheduledCount} scheduled</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <Circle className="w-4 h-4 text-muted-foreground" />
                  <span className="text-muted-foreground">{unscheduledCount} unscheduled</span>
                </span>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                {/* 1. Topic Area - Primary Filter */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">
                    Topic Area <span className="text-xs text-muted-foreground">(Primary)</span>
                  </label>
                  <Select value={selectedTopicArea} onValueChange={handleTopicAreaChange}>
                    <SelectTrigger data-testid="select-topic-area-filter">
                      <SelectValue placeholder="All topic areas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>All topic areas</SelectItem>
                      {topicAreas.map((topicArea) => (
                        <SelectItem key={topicArea.id} value={topicArea.id}>
                          {topicArea.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                {/* 2. Genre */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Genre</label>
                  <Select value={selectedGenre} onValueChange={handleGenreChange}>
                    <SelectTrigger data-testid="select-genre-filter">
                      <SelectValue placeholder="All genres" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>All genres</SelectItem>
                      {selectedTopicArea !== ALL_VALUE ? (
                        topicScopedFacetCounts.genres.map((genre) => (
                          <SelectItem key={genre.id} value={genre.id}>
                            {genre.name} ({genre.count})
                          </SelectItem>
                        ))
                      ) : (
                        availableGenres.map((genre: any) => (
                          <SelectItem key={genre.id} value={genre.id}>
                            {genre.name}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
                
                {/* 3. Theme */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Theme</label>
                  <Select value={selectedTheme} onValueChange={handleThemeChange}>
                    <SelectTrigger data-testid="select-theme-filter">
                      <SelectValue placeholder="All themes" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>All themes</SelectItem>
                      {selectedTopicArea !== ALL_VALUE ? (
                        topicScopedFacetCounts.themes.map((theme) => (
                          <SelectItem key={theme.id} value={theme.id}>
                            {theme.name} ({theme.count})
                          </SelectItem>
                        ))
                      ) : (
                        availableThemes.map((theme: any) => (
                          <SelectItem key={theme.id} value={theme.id}>
                            {theme.name}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
                
                {/* 4. Critical Methodology */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Critical Methodology</label>
                  <Select value={selectedMethodology} onValueChange={setSelectedMethodology}>
                    <SelectTrigger data-testid="select-methodology-filter">
                      <SelectValue placeholder="All methodologies" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>All methodologies</SelectItem>
                      {selectedTopicArea !== ALL_VALUE ? (
                        topicScopedFacetCounts.methodologies.map((methodology) => (
                          <SelectItem key={methodology.id} value={methodology.id}>
                            {methodology.name} ({methodology.count})
                          </SelectItem>
                        ))
                      ) : (
                        availableMethodologies.map((methodology: any) => (
                          <SelectItem key={methodology.id} value={methodology.id}>
                            {methodology.name}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
                
                {/* 5. Schedule Status */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Status</label>
                  <Select value={selectedScheduleStatus} onValueChange={setSelectedScheduleStatus}>
                    <SelectTrigger data-testid="select-status-filter">
                      <SelectValue placeholder="All papers" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>All papers</SelectItem>
                      <SelectItem value="scheduled">Scheduled</SelectItem>
                      <SelectItem value="unscheduled">Unscheduled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                {/* 6. Author */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Author</label>
                  <Select value={selectedAuthor} onValueChange={setSelectedAuthor}>
                    <SelectTrigger data-testid="select-author-filter">
                      <SelectValue placeholder="All authors" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>All authors</SelectItem>
                      {selectedTopicArea !== ALL_VALUE ? (
                        topicScopedFacetCounts.authors.map((author) => (
                          <SelectItem key={author.name} value={author.name}>
                            {author.name} ({author.count})
                          </SelectItem>
                        ))
                      ) : (
                        availableAuthors.map((author) => (
                          <SelectItem key={author} value={author}>
                            {author}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Topic Distribution Panel - Shows when a Topic Area is selected */}
              {selectedTopicArea !== ALL_VALUE && (
                <div className="mt-6 pt-6 border-t">
                  <h4 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4" />
                    Topic Distribution
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Genre Distribution */}
                    <div className="space-y-2">
                      <h5 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Genre</h5>
                      <div className="space-y-1.5">
                        {topicScopedFacetCounts.genres.slice(0, 8).map((genre) => {
                          const maxCount = topicScopedFacetCounts.genres[0]?.count || 1;
                          const percentage = (genre.count / maxCount) * 100;
                          return (
                            <div key={genre.id} className="flex items-center gap-2">
                              <div className="w-24 text-xs text-foreground truncate" title={genre.name}>{genre.name}</div>
                              <div className="flex-1 h-4 bg-muted rounded-sm overflow-hidden">
                                <div 
                                  className="h-full bg-primary/70 rounded-sm transition-all"
                                  style={{ width: `${percentage}%` }}
                                />
                              </div>
                              <div className="w-8 text-xs text-muted-foreground text-right">{genre.count}</div>
                            </div>
                          );
                        })}
                        {topicScopedFacetCounts.genres.length === 0 && (
                          <p className="text-xs text-muted-foreground italic">No genres assigned</p>
                        )}
                      </div>
                    </div>

                    {/* Theme Distribution */}
                    <div className="space-y-2">
                      <h5 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Theme</h5>
                      <div className="space-y-1.5">
                        {topicScopedFacetCounts.themes.slice(0, 8).map((theme) => {
                          const maxCount = topicScopedFacetCounts.themes[0]?.count || 1;
                          const percentage = (theme.count / maxCount) * 100;
                          return (
                            <div key={theme.id} className="flex items-center gap-2">
                              <div className="w-24 text-xs text-foreground truncate" title={theme.name}>{theme.name}</div>
                              <div className="flex-1 h-4 bg-muted rounded-sm overflow-hidden">
                                <div 
                                  className="h-full bg-blue-500/70 rounded-sm transition-all"
                                  style={{ width: `${percentage}%` }}
                                />
                              </div>
                              <div className="w-8 text-xs text-muted-foreground text-right">{theme.count}</div>
                            </div>
                          );
                        })}
                        {topicScopedFacetCounts.themes.length === 0 && (
                          <p className="text-xs text-muted-foreground italic">No themes assigned</p>
                        )}
                      </div>
                    </div>

                    {/* Methodology Distribution */}
                    <div className="space-y-2">
                      <h5 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Critical Methodology</h5>
                      <div className="space-y-1.5">
                        {topicScopedFacetCounts.methodologies.slice(0, 8).map((methodology) => {
                          const maxCount = topicScopedFacetCounts.methodologies[0]?.count || 1;
                          const percentage = (methodology.count / maxCount) * 100;
                          return (
                            <div key={methodology.id} className="flex items-center gap-2">
                              <div className="w-24 text-xs text-foreground truncate" title={methodology.name}>{methodology.name}</div>
                              <div className="flex-1 h-4 bg-muted rounded-sm overflow-hidden">
                                <div 
                                  className="h-full bg-green-500/70 rounded-sm transition-all"
                                  style={{ width: `${percentage}%` }}
                                />
                              </div>
                              <div className="w-8 text-xs text-muted-foreground text-right">{methodology.count}</div>
                            </div>
                          );
                        })}
                        {topicScopedFacetCounts.methodologies.length === 0 && (
                          <p className="text-xs text-muted-foreground italic">No methodologies assigned</p>
                        )}
                      </div>
                    </div>

                    {/* Author Distribution */}
                    <div className="space-y-2">
                      <h5 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Author</h5>
                      <div className="space-y-1.5">
                        {topicScopedFacetCounts.authors.slice(0, 8).map((author) => {
                          const maxCount = topicScopedFacetCounts.authors[0]?.count || 1;
                          const percentage = (author.count / maxCount) * 100;
                          return (
                            <div key={author.name} className="flex items-center gap-2">
                              <div className="w-24 text-xs text-foreground truncate" title={author.name}>{author.name}</div>
                              <div className="flex-1 h-4 bg-muted rounded-sm overflow-hidden">
                                <div 
                                  className="h-full bg-purple-500/70 rounded-sm transition-all"
                                  style={{ width: `${percentage}%` }}
                                />
                              </div>
                              <div className="w-8 text-xs text-muted-foreground text-right">{author.count}</div>
                            </div>
                          );
                        })}
                        {topicScopedFacetCounts.authors.length === 0 && (
                          <p className="text-xs text-muted-foreground italic">No authors assigned</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
      
      <Card data-testid="card-papers-list">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileText className="w-5 h-5" />
                Papers
              </CardTitle>
              <CardDescription className="mt-2">
                Manage papers for this convention. Import papers in bulk or add them individually.
              </CardDescription>
            </div>
            <Button
              onClick={() => setShowImport(true)}
              data-testid="button-import-papers"
            >
              <Upload className="w-4 h-4 mr-2" />
              Import Papers
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-12">
              <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
              <p className="text-muted-foreground">Loading papers...</p>
            </div>
          ) : papers.length === 0 ? (
            <div className="text-center py-12" data-testid="empty-papers-list">
              <FileText className="w-16 h-16 text-muted-foreground mx-auto mb-4 opacity-50" />
              <h3 className="text-lg font-semibold text-foreground mb-2">No Papers Yet</h3>
              <p className="text-muted-foreground mb-6">
                Get started by importing papers from a CSV file
              </p>
              <Button onClick={() => setShowImport(true)} data-testid="button-import-papers-empty">
                <Upload className="w-4 h-4 mr-2" />
                Import Papers
              </Button>
            </div>
          ) : filteredPapers.length === 0 ? (
            <div className="text-center py-12" data-testid="empty-filtered-papers">
              <Filter className="w-16 h-16 text-muted-foreground mx-auto mb-4 opacity-50" />
              <h3 className="text-lg font-semibold text-foreground mb-2">No Papers Match Filters</h3>
              <p className="text-muted-foreground mb-6">
                Try adjusting your filters to see more papers
              </p>
              <Button 
                variant="outline" 
                onClick={clearAllFilters} 
                data-testid="button-clear-filters-empty"
              >
                <X className="w-4 h-4 mr-2" />
                Clear All Filters
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  {activeFiltersCount > 0 ? (
                    <>
                      Showing {filteredPapers.length} of {papers.length} paper{papers.length === 1 ? '' : 's'}
                    </>
                  ) : (
                    <>{papers.length} paper{papers.length === 1 ? '' : 's'} total</>
                  )}
                </p>
              </div>
              
              {/* Bulk Action Toolbar */}
              {selectedPaperIds.size > 0 && (
                <div className="flex items-center gap-4 p-3 bg-primary/10 border border-primary/20 rounded-md" data-testid="bulk-action-toolbar">
                  <div className="flex items-center gap-2">
                    <CheckSquare className="w-4 h-4 text-primary" />
                    <span className="text-sm font-medium">
                      {selectedPaperIds.size} paper{selectedPaperIds.size === 1 ? '' : 's'} selected
                    </span>
                  </div>
                  <div className="flex items-center gap-2 ml-auto">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={clearSelection}
                      data-testid="button-clear-selection"
                    >
                      Clear Selection
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => setBulkAssignDialogOpen(true)}
                      disabled={sessions.length === 0}
                      data-testid="button-bulk-assign"
                    >
                      <Calendar className="w-4 h-4 mr-2" />
                      Assign to Session
                    </Button>
                  </div>
                </div>
              )}
              
              <div className="border rounded-md" data-testid="list-papers">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[40px]">
                        <Checkbox
                          checked={isAllUnscheduledSelected && unscheduledFilteredCount > 0}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              selectAllFiltered();
                            } else {
                              clearSelection();
                            }
                          }}
                          disabled={unscheduledFilteredCount === 0}
                          data-testid="checkbox-select-all"
                          aria-label="Select all unscheduled papers"
                        />
                      </TableHead>
                      <TableHead className="w-[40px]">Status</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>Authors</TableHead>
                      <TableHead>Duration</TableHead>
                      <TableHead>Topic Area</TableHead>
                      <TableHead>Assign to Session</TableHead>
                      <TableHead className="w-[80px]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPapers.map((paper) => (
                      <TableRow 
                        key={paper.id} 
                        data-testid={`row-paper-${paper.id}`}
                        className={`${paper.sessionId ? "bg-green-50/50 dark:bg-green-950/20" : ""} ${selectedPaperIds.has(paper.id) ? "bg-primary/5" : ""}`}
                      >
                        <TableCell>
                          <Checkbox
                            checked={selectedPaperIds.has(paper.id)}
                            onCheckedChange={() => togglePaperSelection(paper.id)}
                            disabled={!!paper.sessionId}
                            data-testid={`checkbox-paper-${paper.id}`}
                            aria-label={`Select ${paper.title}`}
                          />
                        </TableCell>
                        <TableCell>
                          {paper.sessionId ? (
                            <CheckCircle2 className="w-5 h-5 text-green-500" data-testid={`icon-scheduled-${paper.id}`} />
                          ) : (
                            <Circle className="w-5 h-5 text-muted-foreground" data-testid={`icon-unscheduled-${paper.id}`} />
                          )}
                        </TableCell>
                        <TableCell className="font-medium max-w-[300px]">
                          <div className="truncate" title={paper.title}>
                            {paper.title}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground max-w-[200px]">
                          <div className="truncate" title={paper.authors || ''}>
                            {paper.authors || '-'}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="gap-1">
                            <Clock className="w-3 h-3" />
                            {paper.duration} min
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {getMetadataName(paper.topicAreaId) || 'N/A'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {paper.sessionId ? (
                            <div className="flex items-center gap-2">
                              <Badge variant="secondary" className="max-w-[150px] truncate">
                                {getSessionName(paper.sessionId) || 'Assigned'}
                              </Badge>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  assignToSessionMutation.mutate({ 
                                    paperId: paper.id, 
                                    sessionId: null 
                                  });
                                }}
                                disabled={assignToSessionMutation.isPending}
                                data-testid={`button-unassign-${paper.id}`}
                              >
                                Unassign
                              </Button>
                            </div>
                          ) : (
                            <SessionCombobox
                              sessions={sessions}
                              onSelect={(sessionId) => {
                                assignToSessionMutation.mutate({ 
                                  paperId: paper.id, 
                                  sessionId 
                                });
                              }}
                              placeholder="Select session..."
                              disabled={assignToSessionMutation.isPending}
                              className="w-[200px]"
                              data-testid={`select-session-${paper.id}`}
                            />
                          )}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteClick(paper)}
                            disabled={deleteMutation.isPending}
                            data-testid={`button-delete-paper-${paper.id}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Paper</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{paperToDelete?.title}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Assign Dialog */}
      <Dialog open={bulkAssignDialogOpen} onOpenChange={setBulkAssignDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign Papers to Session</DialogTitle>
            <DialogDescription>
              Select a session to assign {selectedPaperIds.size} paper{selectedPaperIds.size === 1 ? '' : 's'} to.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <SessionCombobox
              sessions={sessions}
              value={bulkAssignSessionId}
              onSelect={setBulkAssignSessionId}
              placeholder="Select a session..."
              className="w-full"
              data-testid="select-bulk-assign-session"
            />
          </div>
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => {
                setBulkAssignDialogOpen(false);
                setBulkAssignSessionId("");
              }}
            >
              Cancel
            </Button>
            <Button 
              onClick={handleBulkAssign}
              disabled={!bulkAssignSessionId || bulkAssignMutation.isPending}
              data-testid="button-confirm-bulk-assign"
            >
              {bulkAssignMutation.isPending ? "Assigning..." : `Assign ${selectedPaperIds.size} Paper${selectedPaperIds.size === 1 ? '' : 's'}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
