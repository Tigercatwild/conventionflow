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

interface CSVSessionImportDialogProps {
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

export function CSVSessionImportDialog({ conventionId, open, onClose }: CSVSessionImportDialogProps) {
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any[]>([]);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  const importSessions = useMutation({
    mutationFn: async (sessions: any[]) => {
      const response = await apiRequest("POST", `/api/conventions/${conventionId}/sessions/bulk-import`, { sessions });
      return await response.json() as ImportResult;
    },
    onSuccess: (data: ImportResult) => {
      setImportResult(data);
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "sessions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId] });
      
      if (data.failed === 0) {
        toast({
          title: "Success",
          description: `${data.successful} sessions imported successfully`,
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
        description: "Failed to import sessions",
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
        description: "Please select a CSV file",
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
      complete: (results) => {
        const sessions = results.data.map((row: any) => {
          // Parse time fields - allow empty/undefined for unscheduled sessions
          const day = row.day || row.Day;
          const startTime = row.startTime || row.StartTime || row.start_time;
          const endTime = row.endTime || row.EndTime || row.end_time;
          
          return {
            title: row.title || row.Title,
            type: (row.type || row.Type || '').toLowerCase(),
            // Only include day/times if they have values (support unscheduled sessions)
            ...(day && day !== '' ? { day: parseInt(day) } : {}),
            ...(startTime && startTime !== '' ? { startTime } : {}),
            ...(endTime && endTime !== '' ? { endTime } : {}),
            description: row.description || row.Description || undefined,
            code: row.code || row.Code || undefined,
          };
        });
        
        if (sessions.length === 0) {
          toast({
            title: "No valid data",
            description: "CSV file must contain at least one session",
            variant: "destructive",
          });
          setFile(null);
          return;
        }
        
        if (sessions.length > 1000) {
          toast({
            title: "Too many rows",
            description: "Maximum 1000 sessions per import",
            variant: "destructive",
          });
          setFile(null);
          return;
        }
        
        setPreview(sessions.slice(0, 5)); // Show first 5 rows as preview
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
      complete: (results) => {
        const sessions = results.data.map((row: any) => {
          // Parse time fields - allow empty/undefined for unscheduled sessions
          const day = row.day || row.Day;
          const startTime = row.startTime || row.StartTime || row.start_time;
          const endTime = row.endTime || row.EndTime || row.end_time;
          
          return {
            title: row.title || row.Title,
            type: (row.type || row.Type || '').toLowerCase(),
            // Only include day/times if they have values (support unscheduled sessions)
            ...(day && day !== '' ? { day: parseInt(day) } : {}),
            ...(startTime && startTime !== '' ? { startTime } : {}),
            ...(endTime && endTime !== '' ? { endTime } : {}),
            description: row.description || row.Description || undefined,
            code: row.code || row.Code || undefined,
          };
        });
        importSessions.mutate(sessions);
      },
    });
  };

  const downloadTemplate = () => {
    const template = [
      {
        title: "Opening Keynote",
        type: "keynote",
        day: 1,
        startTime: "09:00",
        endTime: "10:00",
        description: "Welcome address and opening remarks",
        code: "KN-01",
      },
      {
        title: "Paper Session 1A",
        type: "paper",
        day: 1,
        startTime: "10:15",
        endTime: "11:45",
        description: "Contemporary Literature",
        code: "PS-1A",
      },
      {
        title: "Unscheduled Paper Session",
        type: "paper",
        day: "",
        startTime: "",
        endTime: "",
        description: "Will be scheduled later via drag-and-drop",
        code: "PS-TBD",
      },
    ];

    const csv = Papa.unparse(template);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'session-import-template.csv';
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
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import Sessions from CSV</DialogTitle>
          <DialogDescription>
            Upload a CSV file to bulk import sessions. Download the template to see the required format.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={downloadTemplate}
              data-testid="button-download-template"
            >
              <Download className="w-4 h-4 mr-2" />
              Download Template
            </Button>
          </div>

          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <strong>Required columns:</strong> title, type, day, startTime, endTime
              <br />
              <strong>Optional columns:</strong> description, code
              <br />
              <strong>Valid types:</strong> paper, poster, workshop, keynote, ceremony, plenary, roundtable
              <br />
              <strong>Time format:</strong> HH:mm (e.g., 09:00, 14:30)
            </AlertDescription>
          </Alert>

          <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-6">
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
              className="flex flex-col items-center justify-center cursor-pointer"
            >
              <Upload className="w-12 h-12 text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground">
                {file ? file.name : "Click to select CSV file"}
              </p>
            </label>
          </div>

          {preview.length > 0 && (
            <div className="space-y-2">
              <h4 className="font-medium">Preview (first 5 rows):</h4>
              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-2 py-1 text-left">Title</th>
                      <th className="px-2 py-1 text-left">Type</th>
                      <th className="px-2 py-1 text-left">Day</th>
                      <th className="px-2 py-1 text-left">Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((row, i) => (
                      <tr key={i} className="border-t">
                        <td className="px-2 py-1">{row.title}</td>
                        <td className="px-2 py-1">{row.type}</td>
                        <td className="px-2 py-1">{row.day}</td>
                        <td className="px-2 py-1">{row.startTime} - {row.endTime}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {importResult && (
            <div className="space-y-2">
              <Alert variant={importResult.failed === 0 ? "default" : "destructive"}>
                {importResult.failed === 0 ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <AlertCircle className="h-4 w-4" />
                )}
                <AlertDescription>
                  <strong>{importResult.successful}</strong> sessions imported successfully
                  {importResult.failed > 0 && (
                    <>, <strong>{importResult.failed}</strong> failed</>
                  )}
                </AlertDescription>
              </Alert>

              {importResult.failures && importResult.failures.length > 0 && (
                <div className="border rounded-lg p-3 max-h-48 overflow-y-auto">
                  <h4 className="font-medium mb-2">Errors:</h4>
                  {importResult.failures.map((failure, i) => (
                    <div key={i} className="text-sm text-destructive mb-2">
                      <strong>Row {failure.row}:</strong>{" "}
                      {JSON.stringify(failure.error)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={handleClose}
            data-testid="button-cancel-import"
          >
            <X className="w-4 h-4 mr-2" />
            {importResult ? "Close" : "Cancel"}
          </Button>
          {!importResult && (
            <Button
              onClick={handleImport}
              disabled={!file || importSessions.isPending}
              data-testid="button-import-sessions"
            >
              <Upload className="w-4 h-4 mr-2" />
              {importSessions.isPending ? "Importing..." : "Import Sessions"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
