import { useState, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Upload, FileText, AlertCircle, CheckCircle2, Download } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { InsertPaper } from "@shared/schema";
import Papa from "papaparse";

interface MetadataItem {
  id: string;
  name: string;
}

interface UnifiedSubmissionImporterProps {
  conventionId: string;
  onImportComplete?: () => void;
}

type ImportType = "papers" | "roundtables";

interface ParsedSubmission {
  row: number;
  type: ImportType;
  data: any;
  errors: string[];
}

export function UnifiedSubmissionImporter({ conventionId, onImportComplete }: UnifiedSubmissionImporterProps) {
  const [importType, setImportType] = useState<ImportType>("papers");
  const [parsedSubmissions, setParsedSubmissions] = useState<ParsedSubmission[]>([]);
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

  const metadataLoading = topicAreasLoading || genresLoading || methodologiesLoading || themesLoading;

  const bulkImportPapersMutation = useMutation({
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

      handleClear();
      if (onImportComplete) onImportComplete();
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Import Failed",
        description: error.message || "Failed to import papers"
      });
    }
  });

  const bulkImportRoundtablesMutation = useMutation({
    mutationFn: async (roundtables: any[]) => {
      const response = await apiRequest("POST", `/api/conventions/${conventionId}/roundtables/bulk`, { roundtables });
      return response.json();
    },
    onSuccess: (result: any) => {
      queryClient.invalidateQueries({ queryKey: [`/api/conventions/${conventionId}/sessions`] });
      
      const successCount = result.created?.length || 0;
      const errorCount = result.errors?.length || 0;

      toast({
        title: "Import Complete",
        description: `Successfully imported ${successCount} roundtables${errorCount > 0 ? `, ${errorCount} errors` : ""}`
      });

      if (errorCount > 0) {
        console.error("Import errors:", result.errors);
      }

      handleClear();
      if (onImportComplete) onImportComplete();
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Import Failed",
        description: error.message || "Failed to import roundtables"
      });
    }
  });

  const resolveMetadata = (name: string, items: MetadataItem[]): string | undefined => {
    if (!name || name.trim() === '') return undefined;
    const found = items.find(item => item.name.toLowerCase() === name.toLowerCase().trim());
    return found?.id;
  };

  const isRoundtableFormat = (submissionFormat: string): boolean => {
    const format = submissionFormat?.toLowerCase() || '';
    return format.includes('roundtable') || format.includes('research in the round');
  };

  const parseCSV = (text: string): ParsedSubmission[] => {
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

    const submissions: ParsedSubmission[] = [];

    parsed.data.forEach((row: Record<string, string>, index: number) => {
      const errors: string[] = [];
      const submissionFormat = row['Submission Format'] || '';
      const isRoundtable = isRoundtableFormat(submissionFormat);

      // Skip if import type doesn't match
      if (importType === 'papers' && isRoundtable) return;
      if (importType === 'roundtables' && !isRoundtable) return;

      if (importType === 'papers') {
        // Parse as paper
        const firstName = row['Presenting Author 1 First Name'];
        const lastName = row['Presenting Author 1 Last Name'];
        const presenter = `${firstName} ${lastName}`.trim();
        const school = row['Presenting Author 1 Affiliation'];
        const title = row['Title'];

        // Extract metadata using actual column names from the CSV
        // Normalize spacing in theme columns (collapse multiple spaces)
        const topicAreaName = (row['Topic 1'] || '').trim();
        const genreName = (row['Genre'] || '').trim();
        const methodologyName = (row['Critical Methodology'] || '').trim();
        const theme1Name = (row['Theme  One (1)'] || row['Theme One (1)'] || '').trim();
        const theme2Name = (row['Theme Two (2)'] || row['Theme  Two (2)'] || '').trim();
        const theme3Name = (row['Theme Three (3)'] || row['Theme  Three (3)'] || '').trim();

        // Validate required fields
        if (!title) errors.push("Title is required");
        if (!presenter || presenter === ' ') errors.push("Presenter name is required");

        // Resolve metadata - require successful resolution
        const topicAreaId = resolveMetadata(topicAreaName, topicAreas);
        const genreId = resolveMetadata(genreName, genres);
        const methodologyId = resolveMetadata(methodologyName, methodologies);
        const theme1Id = resolveMetadata(theme1Name, themes);
        const theme2Id = theme2Name ? resolveMetadata(theme2Name, themes) : undefined;
        const theme3Id = theme3Name ? resolveMetadata(theme3Name, themes) : undefined;

        // Validate required metadata - fail if not found
        if (!topicAreaId) errors.push(topicAreaName ? `Topic Area "${topicAreaName}" not found` : "Topic Area is required");
        if (!genreId) errors.push(genreName ? `Genre "${genreName}" not found` : "Genre is required");
        if (!methodologyId) errors.push(methodologyName ? `Methodology "${methodologyName}" not found` : "Methodology is required");
        if (!theme1Id) errors.push(theme1Name ? `Theme "${theme1Name}" not found` : "Theme is required");
        
        // Validate optional metadata if provided
        if (theme2Name && !theme2Id) errors.push(`Theme 2 "${theme2Name}" not found`);
        if (theme3Name && !theme3Id) errors.push(`Theme 3 "${theme3Name}" not found`);

        const paper: InsertPaper = {
          conventionId,
          title,
          authors: presenter, // For now, use presenter as authors
          presenter,
          school,
          duration: 20, // Default duration
          topicAreaId: topicAreaId || '',
          genreId: genreId || '',
          methodologyId: methodologyId || '',
          theme1Id: theme1Id || '',
          theme2Id,
          theme3Id,
        };

        submissions.push({
          row: index + 2,
          type: 'papers',
          data: paper,
          errors
        });

      } else {
        // Parse as roundtable
        const title = row['Title'];
        const presenters: Array<{ name: string; school?: string; isOrganizer: boolean }> = [];

        // Extract all presenters (check up to 10 possible presenters)
        for (let i = 1; i <= 10; i++) {
          const firstName = (row[`Presenting Author ${i} First Name`] || '').trim();
          const lastName = (row[`Presenting Author ${i} Last Name`] || '').trim();
          const affiliation = (row[`Presenting Author ${i} Affiliation`] || '').trim();

          // Skip completely empty slots
          if (!firstName && !lastName) {
            continue;
          }

          // Build full name
          const name = `${firstName} ${lastName}`.trim();
          if (name) {
            // First presenter added to the array becomes the organizer
            presenters.push({
              name,
              school: affiliation || undefined,
              isOrganizer: presenters.length === 0
            });
          }
        }

        if (!title || !title.trim()) errors.push("Title is required");
        if (presenters.length === 0) errors.push("At least one presenter is required");

        submissions.push({
          row: index + 2,
          type: 'roundtables',
          data: { title, presenters },
          errors
        });
      }
    });

    return submissions;
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (metadataLoading && importType === 'papers') {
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
      setParsedSubmissions(parsed);
    };

    reader.readAsText(file);
  };

  const handleImport = () => {
    const validSubmissions = parsedSubmissions.filter(s => s.errors.length === 0);
    
    if (validSubmissions.length === 0) {
      toast({
        variant: "destructive",
        title: "No Valid Submissions",
        description: "All submissions have validation errors. Please fix them and try again."
      });
      return;
    }

    if (importType === 'papers') {
      bulkImportPapersMutation.mutate(validSubmissions.map(s => s.data));
    } else {
      bulkImportRoundtablesMutation.mutate(validSubmissions.map(s => s.data));
    }
  };

  const handleClear = () => {
    setParsedSubmissions([]);
    setParseErrors([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const generateSampleCSV = (): string => {
    if (importType === 'papers') {
      const sampleRow = {
        'Title': 'Sample Paper Title: The Impact of Digital Learning',
        'Presenting Author 1 First Name': 'Jane',
        'Presenting Author 1 Last Name': 'Smith',
        'Presenting Author 1 Affiliation': 'University of Example',
        'Topic 1': topicAreas.length > 0 ? topicAreas[0].name : 'Educational Technology',
        'Genre': genres.length > 0 ? genres[0].name : 'Research',
        'Critical Methodology': methodologies.length > 0 ? methodologies[0].name : 'Qualitative',
        'Theme One (1)': themes.length > 0 ? themes[0].name : 'Innovation',
        'Theme Two (2)': themes.length > 1 ? themes[1].name : '',
        'Theme Three (3)': themes.length > 2 ? themes[2].name : '',
        'Submission Format': 'Paper Presentation'
      };
      return Papa.unparse([sampleRow]);
    } else {
      const sampleRow = {
        'Title': 'Sample Roundtable: Future Directions in Educational Research',
        'Submission Format': 'Roundtable',
        'Presenting Author 1 First Name': 'John',
        'Presenting Author 1 Last Name': 'Doe',
        'Presenting Author 1 Affiliation': 'State University',
        'Presenting Author 2 First Name': 'Mary',
        'Presenting Author 2 Last Name': 'Johnson',
        'Presenting Author 2 Affiliation': 'Community College',
        'Presenting Author 3 First Name': 'Robert',
        'Presenting Author 3 Last Name': 'Williams',
        'Presenting Author 3 Affiliation': 'Research Institute',
        'Presenting Author 4 First Name': 'Sarah',
        'Presenting Author 4 Last Name': 'Davis',
        'Presenting Author 4 Affiliation': 'Technical College',
        'Presenting Author 5 First Name': 'Michael',
        'Presenting Author 5 Last Name': 'Brown',
        'Presenting Author 5 Affiliation': 'International University',
        'Presenting Author 6 First Name': 'Emily',
        'Presenting Author 6 Last Name': 'Wilson',
        'Presenting Author 6 Affiliation': 'Academy of Sciences',
        'Presenting Author 7 First Name': '',
        'Presenting Author 7 Last Name': '',
        'Presenting Author 7 Affiliation': ''
      };
      return Papa.unparse([sampleRow]);
    }
  };

  const handleDownloadSample = () => {
    const csv = generateSampleCSV();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sample-${importType}-import.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast({
      title: "Sample Downloaded",
      description: `Sample CSV for ${importType} downloaded. Replace example values with your data, ensuring metadata names match your convention's entries.`
    });
  };

  const validCount = parsedSubmissions.filter(s => s.errors.length === 0).length;
  const errorCount = parsedSubmissions.filter(s => s.errors.length > 0).length;

  return (
    <Card data-testid="card-submission-import">
      <CardHeader>
        <CardTitle>Import Submissions</CardTitle>
        <CardDescription>
          Upload a CSV file with paper or roundtable information. Choose the import type below.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <label className="text-sm font-medium">Import Type:</label>
            <Select value={importType} onValueChange={(value) => setImportType(value as ImportType)}>
              <SelectTrigger className="w-48" data-testid="select-import-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="papers">Papers</SelectItem>
                <SelectItem value="roundtables">Roundtables</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={handleFileUpload}
                className="hidden"
                data-testid="input-file-submissions"
              />
              <Button
                data-testid="button-download-sample"
                variant="outline"
                onClick={handleDownloadSample}
                disabled={metadataLoading && importType === 'papers'}
              >
                <Download className="h-4 w-4 mr-2" />
                Download Sample CSV
              </Button>
              <Button
                data-testid="button-upload-submissions"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={bulkImportPapersMutation.isPending || bulkImportRoundtablesMutation.isPending || (metadataLoading && importType === 'papers')}
              >
                <Upload className="h-4 w-4 mr-2" />
                {metadataLoading && importType === 'papers' ? "Loading Metadata..." : "Select CSV File"}
              </Button>

              {parsedSubmissions.length > 0 && (
                <>
                  <Button
                    data-testid="button-import-submissions"
                    onClick={handleImport}
                    disabled={bulkImportPapersMutation.isPending || bulkImportRoundtablesMutation.isPending || validCount === 0}
                  >
                    <FileText className="h-4 w-4 mr-2" />
                    {bulkImportPapersMutation.isPending || bulkImportRoundtablesMutation.isPending ? "Importing..." : `Import ${validCount} ${importType === 'papers' ? 'Papers' : 'Roundtables'}`}
                  </Button>
                  <Button
                    data-testid="button-clear-submissions"
                    variant="outline"
                    onClick={handleClear}
                    disabled={bulkImportPapersMutation.isPending || bulkImportRoundtablesMutation.isPending}
                  >
                    Clear
                  </Button>
                </>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Download the sample CSV to see the correct format. Replace example values with your data, ensuring metadata names match your convention's entries.
            </p>
          </div>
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

        {parsedSubmissions.length > 0 && (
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

            <div className="space-y-2 max-h-96 overflow-y-auto" data-testid="list-parsed-submissions">
              {parsedSubmissions.map((submission, idx) => (
                <Card
                  key={idx}
                  className={submission.errors.length > 0 ? "border-destructive" : ""}
                  data-testid={`card-submission-${idx}`}
                >
                  <CardContent className="pt-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">Row {submission.row}:</span>
                          <span className="text-sm">{submission.data.title}</span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {submission.type === 'papers' 
                            ? `${submission.data.presenter}` 
                            : `${submission.data.presenters?.length || 0} presenters`
                          }
                        </div>
                        {submission.errors.length > 0 && (
                          <div className="mt-2">
                            <Badge variant="destructive" className="text-xs">
                              {submission.errors.length} {submission.errors.length === 1 ? 'error' : 'errors'}
                            </Badge>
                            <ul className="list-disc list-inside mt-1 text-xs text-destructive space-y-1">
                              {submission.errors.map((error, errorIdx) => (
                                <li key={errorIdx}>{error}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                      {submission.errors.length === 0 && (
                        <CheckCircle2 className="h-4 w-4 text-green-600 flex-shrink-0" />
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {parsedSubmissions.length === 0 && parseErrors.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No file selected. Choose an import type and click "Select CSV File" to begin.</p>
            {importType === 'papers' && (
              <p className="text-sm mt-2">
                Make sure you've imported Topic Areas, Genres, Methodologies, and Themes first.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
