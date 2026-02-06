import { useState, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Upload, FileText, AlertCircle, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { InsertPaper } from "@shared/schema";
import Papa from "papaparse";

interface MetadataItem {
  id: string;
  name: string;
}

interface PaperImportManagerProps {
  conventionId: string;
  onImportComplete?: () => void;
}

interface ParsedPaper {
  row: number;
  data: InsertPaper;
  errors: string[];
}

export function PaperImportManager({ conventionId, onImportComplete }: PaperImportManagerProps) {
  const [parsedPapers, setParsedPapers] = useState<ParsedPaper[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  // Fetch all metadata for resolution
  const { data: topicAreas = [], isLoading: topicAreasLoading } = useQuery<MetadataItem[]>({
    queryKey: [`/api/conventions/${conventionId}/topic-areas`]
  });

  const { data: genres = [], isLoading: genresLoading } = useQuery<MetadataItem[]>({
    queryKey: [`/api/conventions/${conventionId}/genres`]
  });

  const { data: methodologies = [], isLoading: methodologiesLoading } = useQuery<MetadataItem[]>({
    queryKey: [`/api/conventions/${conventionId}/methodologies`]
  });

  const { data: themes = [], isLoading: themesLoading } = useQuery<MetadataItem[]>({
    queryKey: [`/api/conventions/${conventionId}/themes`]
  });

  const { data: sessions = [], isLoading: sessionsLoading } = useQuery<any[]>({
    queryKey: [`/api/conventions/${conventionId}/sessions`]
  });

  const metadataLoading = topicAreasLoading || genresLoading || methodologiesLoading || themesLoading || sessionsLoading;

  const bulkImportMutation = useMutation({
    mutationFn: async (papers: InsertPaper[]) => {
      const response = await apiRequest("POST", `/api/conventions/${conventionId}/papers/bulk`, { papers });
      return response.json();
    },
    onSuccess: (result: any) => {
      queryClient.invalidateQueries({ queryKey: [`/api/conventions/${conventionId}/papers`] });
      
      const successCount = result.created?.length || 0;
      const errorCount = result.errors?.length || 0;

      toast({
        title: "Import Complete",
        description: `Successfully imported ${successCount} papers${errorCount > 0 ? `, ${errorCount} errors` : ""}`
      });

      if (errorCount > 0) {
        console.error("Import errors:", result.errors);
      }

      setParsedPapers([]);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      // Call completion callback if provided
      if (onImportComplete) {
        onImportComplete();
      }
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Import Failed",
        description: error.message || "Failed to import papers"
      });
    }
  });

  const resolveMetadata = (name: string, items: MetadataItem[]): string | undefined => {
    const found = items.find(item => item.name.toLowerCase() === name.toLowerCase().trim());
    return found?.id;
  };

  const parseCSV = (text: string): ParsedPaper[] => {
    // Parse CSV with proper handling of quoted fields
    const parsed = Papa.parse<Record<string, string>>(text, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header: string) => header.trim(),
      transform: (value: string) => value.trim()
    });

    if (parsed.errors && parsed.errors.length > 0) {
      setParseErrors(parsed.errors.map((e: Papa.ParseError) => `Row ${e.row}: ${e.message}`));
      return [];
    }

    if (!parsed.data || parsed.data.length === 0) {
      setParseErrors(["CSV file is empty"]);
      return [];
    }

    const headers = Object.keys(parsed.data[0]);
    const requiredHeaders = ['title', 'authors', 'presenter', 'duration', 'topicArea', 'genre', 'methodology', 'theme1'];
    
    const missingHeaders = requiredHeaders.filter(h => !headers.includes(h));
    if (missingHeaders.length > 0) {
      setParseErrors([`Missing required columns: ${missingHeaders.join(', ')}`]);
      return [];
    }

    const papers: ParsedPaper[] = [];
    const errors: string[] = [];

    parsed.data.forEach((row: Record<string, string>, index: number) => {

      const paperErrors: string[] = [];
      
      // Resolve metadata
      const topicAreaId = resolveMetadata(row.topicArea, topicAreas);
      if (!topicAreaId) {
        paperErrors.push(`Topic Area "${row.topicArea}" not found`);
      }

      const genreId = resolveMetadata(row.genre, genres);
      if (!genreId) {
        paperErrors.push(`Genre "${row.genre}" not found`);
      }

      const methodologyId = resolveMetadata(row.methodology, methodologies);
      if (!methodologyId) {
        paperErrors.push(`Methodology "${row.methodology}" not found`);
      }

      const theme1Id = resolveMetadata(row.theme1, themes);
      if (!theme1Id) {
        paperErrors.push(`Theme "${row.theme1}" not found`);
      }

      let theme2Id: string | undefined;
      if (row.theme2) {
        theme2Id = resolveMetadata(row.theme2, themes);
        if (!theme2Id) {
          paperErrors.push(`Theme 2 "${row.theme2}" not found`);
        }
      }

      let theme3Id: string | undefined;
      if (row.theme3) {
        theme3Id = resolveMetadata(row.theme3, themes);
        if (!theme3Id) {
          paperErrors.push(`Theme 3 "${row.theme3}" not found`);
        }
      }

      // Resolve session if provided
      let sessionId: string | undefined;
      if (row.sessionId) {
        const session = sessions.find(s => s.id === row.sessionId);
        if (!session) {
          paperErrors.push(`Session "${row.sessionId}" not found`);
        } else {
          sessionId = session.id;
        }
      }

      // Validate required fields
      if (!row.title) paperErrors.push("Title is required");
      if (!row.authors) paperErrors.push("Authors is required");
      if (!row.presenter) paperErrors.push("Presenter is required");

      // Validate duration (optional field - if blank, will use backend default)
      let duration: number | undefined;
      const durationValue = row.duration?.trim();
      if (durationValue && durationValue.length > 0) {
        const parsed = parseInt(durationValue, 10);
        if (isNaN(parsed) || parsed <= 0) {
          paperErrors.push(`Invalid duration "${durationValue}" - must be a positive number or left blank`);
        } else {
          duration = parsed;
        }
      }
      // If blank/empty, duration remains undefined and backend will use default

      const paper: InsertPaper = {
        conventionId,
        title: row.title,
        authors: row.authors,
        presenter: row.presenter,
        duration,
        topicAreaId: topicAreaId || '',
        genreId: genreId || '',
        methodologyId: methodologyId || '',
        theme1Id: theme1Id || '',
        theme2Id,
        theme3Id,
        sessionId
      };

      papers.push({
        row: index + 2, // +2 because index is 0-based and we skip header
        data: paper,
        errors: paperErrors
      });
    });

    setParseErrors(errors);
    return papers;
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check if metadata is loaded
    if (metadataLoading) {
      toast({
        variant: "destructive",
        title: "Please Wait",
        description: "Metadata is still loading. Please try again in a moment."
      });
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const parsed = parseCSV(text);
      setParsedPapers(parsed);
    };

    reader.readAsText(file);
  };

  const handleImport = () => {
    const validPapers = parsedPapers.filter(p => p.errors.length === 0);
    
    if (validPapers.length === 0) {
      toast({
        variant: "destructive",
        title: "No Valid Papers",
        description: "All papers have validation errors. Please fix them and try again."
      });
      return;
    }

    bulkImportMutation.mutate(validPapers.map(p => p.data));
  };

  const handleClear = () => {
    setParsedPapers([]);
    setParseErrors([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const validCount = parsedPapers.filter(p => p.errors.length === 0).length;
  const errorCount = parsedPapers.filter(p => p.errors.length > 0).length;

  return (
    <Card data-testid="card-paper-import">
      <CardHeader>
        <CardTitle>Import Papers</CardTitle>
        <CardDescription>
          Upload a CSV file with paper information. Required columns: title, authors, presenter, duration (minutes), topicArea, genre, methodology, theme1. Optional columns: theme2, theme3, sessionId.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            onChange={handleFileUpload}
            className="hidden"
            data-testid="input-file-papers"
          />
          <Button
            data-testid="button-upload-papers"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={bulkImportMutation.isPending || metadataLoading}
          >
            <Upload className="h-4 w-4 mr-2" />
            {metadataLoading ? "Loading Metadata..." : "Select CSV File"}
          </Button>

          {parsedPapers.length > 0 && (
            <>
              <Button
                data-testid="button-import-papers"
                onClick={handleImport}
                disabled={bulkImportMutation.isPending || validCount === 0}
              >
                <FileText className="h-4 w-4 mr-2" />
                {bulkImportMutation.isPending ? "Importing..." : `Import ${validCount} Papers`}
              </Button>
              <Button
                data-testid="button-clear-papers"
                variant="outline"
                onClick={handleClear}
                disabled={bulkImportMutation.isPending}
              >
                Clear
              </Button>
            </>
          )}
        </div>

        {parseErrors.length > 0 && (
          <Alert variant="destructive" data-testid="alert-parse-errors">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <div className="font-medium mb-2">Parsing Errors:</div>
              <ul className="list-disc list-inside space-y-1">
                {parseErrors.map((error, idx) => (
                  <li key={idx}>{error}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        {parsedPapers.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                <span className="text-sm font-medium">{validCount} valid</span>
              </div>
              {errorCount > 0 && (
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-destructive" />
                  <span className="text-sm font-medium">{errorCount} with errors</span>
                </div>
              )}
            </div>

            <div className="space-y-2 max-h-96 overflow-y-auto" data-testid="list-parsed-papers">
              {parsedPapers.map((paper, idx) => (
                <Card
                  key={idx}
                  className={paper.errors.length > 0 ? "border-destructive" : ""}
                  data-testid={`card-paper-${idx}`}
                >
                  <CardContent className="pt-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">Row {paper.row}:</span>
                          <span className="text-sm">{paper.data.title}</span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {paper.data.authors} ({paper.data.presenter})
                        </div>
                        {paper.errors.length > 0 && (
                          <div className="mt-2">
                            <Badge variant="destructive" className="text-xs">
                              {paper.errors.length} {paper.errors.length === 1 ? 'error' : 'errors'}
                            </Badge>
                            <ul className="list-disc list-inside mt-1 text-xs text-destructive space-y-1">
                              {paper.errors.map((error, errorIdx) => (
                                <li key={errorIdx}>{error}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                      {paper.errors.length === 0 && (
                        <CheckCircle2 className="h-4 w-4 text-green-600 flex-shrink-0" />
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {parsedPapers.length === 0 && parseErrors.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No file selected. Click "Select CSV File" to begin.</p>
            <p className="text-sm mt-2">
              Make sure you've imported Topic Areas, Genres, Methodologies, and Themes first.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
