import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import Papa from "papaparse";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Upload, Download, AlertCircle, CheckCircle2, X } from "lucide-react";

interface CSVPeopleImportDialogProps {
  conventionId: string;
  open: boolean;
  onClose: () => void;
}

interface ImportResult {
  successful: number;
  failed: number;
  failures: Array<{
    row: number;
    data: any;
    error: any;
  }>;
}

export function CSVPeopleImportDialog({ conventionId, open, onClose }: CSVPeopleImportDialogProps) {
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any[]>([]);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  const importPeople = useMutation({
    mutationFn: async (people: any[]) => {
      const response = await apiRequest("POST", `/api/conventions/${conventionId}/people/bulk-import`, { people });
      return await response.json() as ImportResult;
    },
    onSuccess: (data: ImportResult) => {
      setImportResult(data);
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "people"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId] });
      
      if (data.failed === 0) {
        toast({
          title: "Success",
          description: `${data.successful} people imported successfully`,
        });
      } else {
        toast({
          title: "Import Complete",
          description: `${data.successful} successful, ${data.failed} failed`,
          variant: data.failed > 0 ? "destructive" : "default",
        });
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: "Failed to import people",
        variant: "destructive",
      });
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    if (!selectedFile.name.endsWith('.csv')) {
      toast({
        title: "Invalid file",
        description: "Please upload a CSV file",
        variant: "destructive",
      });
      return;
    }

    // Check file size (max 5MB)
    if (selectedFile.size > 5 * 1024 * 1024) {
      toast({
        title: "File too large",
        description: "Maximum file size is 5MB",
        variant: "destructive",
      });
      return;
    }

    setFile(selectedFile);
    setImportResult(null);

    Papa.parse(selectedFile, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => {
        const normalized = header.toLowerCase().trim();
        const mapping: Record<string, string> = {
          'full name': 'fullName',
          'fullname': 'fullName',
          'name': 'fullName',
          'email': 'email',
          'affiliation': 'affiliation',
          'notes': 'notes',
          'role': 'role',
        };
        return mapping[normalized] || normalized;
      },
      complete: (results) => {
        const data = results.data.filter((row: any) => {
          return row.fullName && row.fullName.trim() !== '';
        });
        
        if (data.length === 0) {
          toast({
            title: "No valid data",
            description: "CSV file must contain at least one person with a full name",
            variant: "destructive",
          });
          setFile(null);
          return;
        }
        
        if (data.length > 1000) {
          toast({
            title: "Too many rows",
            description: "Maximum 1000 people per import",
            variant: "destructive",
          });
          setFile(null);
          return;
        }
        
        setPreview(data.slice(0, 5));
      },
      error: (error) => {
        toast({
          title: "Error parsing CSV",
          description: error.message,
          variant: "destructive",
        });
      },
    });
  };

  const handleImport = () => {
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => {
        const normalized = header.toLowerCase().trim();
        const mapping: Record<string, string> = {
          'full name': 'fullName',
          'fullname': 'fullName',
          'name': 'fullName',
          'email': 'email',
          'affiliation': 'affiliation',
          'notes': 'notes',
          'role': 'role',
        };
        return mapping[normalized] || normalized;
      },
      complete: (results) => {
        const people = results.data.filter((row: any) => {
          return row.fullName && row.fullName.trim() !== '';
        }).map((row: any) => {
          const role = row.role?.toLowerCase().trim();
          // Validate role: only allow 'moderator' or 'chair', default to 'moderator'
          const validRole = role === 'chair' ? 'chair' : 'moderator';
          
          return {
            fullName: row.fullName?.trim(),
            email: row.email?.trim() || undefined,
            affiliation: row.affiliation?.trim() || undefined,
            notes: row.notes?.trim() || undefined,
            role: validRole,
          };
        });
        
        importPeople.mutate(people);
      },
    });
  };

  const handleDownloadTemplate = () => {
    const template = `fullName,role,email,affiliation,notes
Dr. Jane Smith,moderator,jsmith@university.edu,University of Example,Available all days
Dr. John Doe,chair,jdoe@college.edu,Example College,Prefers morning sessions`;
    
    const blob = new Blob([template], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'people-import-template.csv';
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const handleClose = () => {
    setFile(null);
    setPreview([]);
    setImportResult(null);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import People from CSV</DialogTitle>
          <DialogDescription>
            Upload a CSV file to bulk import moderators and chairs to your convention directory
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={handleDownloadTemplate}
              data-testid="button-download-template"
            >
              <Download className="w-4 h-4 mr-2" />
              Download Template
            </Button>
            <span className="text-sm text-muted-foreground">
              Download a sample CSV to see the required format
            </span>
          </div>

          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <strong>CSV Format:</strong>
              <ul className="list-disc list-inside mt-2 space-y-1">
                <li><strong>Required:</strong> fullName, role (moderator or chair)</li>
                <li><strong>Optional:</strong> email, affiliation, notes</li>
              </ul>
            </AlertDescription>
          </Alert>

          <div className="border-2 border-dashed rounded-lg p-6 text-center">
            <input
              type="file"
              accept=".csv"
              onChange={handleFileChange}
              className="hidden"
              id="csv-upload"
              data-testid="input-csv-file"
            />
            <label
              htmlFor="csv-upload"
              className="cursor-pointer flex flex-col items-center gap-2"
            >
              <Upload className="w-8 h-8 text-muted-foreground" />
              <div>
                <p className="font-medium">
                  {file ? file.name : 'Click to upload CSV file'}
                </p>
                <p className="text-sm text-muted-foreground">
                  CSV files only
                </p>
              </div>
            </label>
          </div>

          {preview.length > 0 && !importResult && (
            <div className="space-y-2">
              <h3 className="font-medium">Preview (first 5 rows)</h3>
              <div className="border rounded-lg overflow-x-auto">
                <table className="w-full text-sm" data-testid="table-preview">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-4 py-2 text-left">Full Name</th>
                      <th className="px-4 py-2 text-left">Role</th>
                      <th className="px-4 py-2 text-left">Email</th>
                      <th className="px-4 py-2 text-left">Affiliation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((person, idx) => (
                      <tr key={idx} className="border-t">
                        <td className="px-4 py-2">{person.fullName || '-'}</td>
                        <td className="px-4 py-2">{person.role || 'moderator'}</td>
                        <td className="px-4 py-2">{person.email || '-'}</td>
                        <td className="px-4 py-2">{person.affiliation || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {importResult && (
            <div className="space-y-3">
              <Alert variant={importResult.failed > 0 ? "destructive" : "default"}>
                {importResult.failed === 0 ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <AlertCircle className="h-4 w-4" />
                )}
                <AlertDescription>
                  <div className="font-medium">
                    Import Complete: {importResult.successful} successful, {importResult.failed} failed
                  </div>
                </AlertDescription>
              </Alert>

              {importResult.failures.length > 0 && (
                <div className="space-y-2">
                  <h3 className="font-medium text-destructive">Failed Imports</h3>
                  <div className="border rounded-lg overflow-hidden">
                    <div className="max-h-60 overflow-y-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-muted sticky top-0">
                          <tr>
                            <th className="px-4 py-2 text-left">Row</th>
                            <th className="px-4 py-2 text-left">Name</th>
                            <th className="px-4 py-2 text-left">Error</th>
                          </tr>
                        </thead>
                        <tbody>
                          {importResult.failures.map((failure, idx) => (
                            <tr key={idx} className="border-t">
                              <td className="px-4 py-2">{failure.row}</td>
                              <td className="px-4 py-2">{failure.data?.fullName || '-'}</td>
                              <td className="px-4 py-2 text-destructive">{failure.error}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={handleClose}
            data-testid="button-cancel"
          >
            {importResult ? 'Close' : 'Cancel'}
          </Button>
          {!importResult && (
            <Button
              onClick={handleImport}
              disabled={!file || preview.length === 0 || importPeople.isPending}
              data-testid="button-import-people"
            >
              {importPeople.isPending ? 'Importing...' : 'Import People'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
