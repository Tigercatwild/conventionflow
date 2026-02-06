import { useState, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Trash2, Plus, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";

type MetadataType = "topic-areas" | "genres" | "methodologies" | "themes" | "authors";

interface MetadataItem {
  id: string;
  conventionId: string;
  name: string;
}

interface MetadataManagerProps {
  conventionId: string;
  type: MetadataType;
  title: string;
  description: string;
}

const labels: Record<MetadataType, { singular: string; plural: string }> = {
  "topic-areas": { singular: "Topic Area", plural: "Topic Areas" },
  "genres": { singular: "Genre", plural: "Genres" },
  "methodologies": { singular: "Methodology", plural: "Methodologies" },
  "themes": { singular: "Theme", plural: "Themes" },
  "authors": { singular: "Author", plural: "Authors" }
};

export function MetadataManager({ conventionId, type, title, description }: MetadataManagerProps) {
  const [newItemName, setNewItemName] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const { data: items = [], isLoading } = useQuery<MetadataItem[]>({
    queryKey: [`/api/conventions/${conventionId}/${type}`]
  });

  const createMutation = useMutation({
    mutationFn: async (name: string) => {
      return apiRequest("POST", `/api/conventions/${conventionId}/${type}`, { name });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/conventions/${conventionId}/${type}`] });
      setNewItemName("");
      toast({
        title: "Success",
        description: `${labels[type].singular} created successfully`
      });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || `Failed to create ${labels[type].singular.toLowerCase()}`
      });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/conventions/${conventionId}/${type}/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/conventions/${conventionId}/${type}`] });
      toast({
        title: "Success",
        description: `${labels[type].singular} deleted successfully`
      });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || `Failed to delete ${labels[type].singular.toLowerCase()}`
      });
    }
  });

  const bulkImportMutation = useMutation({
    mutationFn: async (names: string[]) => {
      return apiRequest("POST", `/api/conventions/${conventionId}/${type}/bulk`, { names });
    },
    onSuccess: (result: any) => {
      queryClient.invalidateQueries({ queryKey: [`/api/conventions/${conventionId}/${type}`] });
      const successCount = result.created?.length || 0;
      const duplicateCount = result.duplicates?.length || 0;
      const errorCount = result.errors?.length || 0;

      toast({
        title: "Import Complete",
        description: `Created: ${successCount}, Skipped (duplicates): ${duplicateCount}, Errors: ${errorCount}`
      });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Import Failed",
        description: error.message || "Failed to import data"
      });
    }
  });

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (newItemName.trim()) {
      createMutation.mutate(newItemName.trim());
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const lines = text.split('\n').map(line => line.trim()).filter(line => line.length > 0);
      
      if (lines.length === 0) {
        toast({
          variant: "destructive",
          title: "Error",
          description: "CSV file is empty"
        });
        return;
      }

      bulkImportMutation.mutate(lines);
    };

    reader.readAsText(file);
    
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <Card data-testid={`card-metadata-${type}`}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form onSubmit={handleAddItem} className="flex gap-2">
          <Input
            data-testid={`input-new-${type}`}
            placeholder={`Enter ${labels[type].singular.toLowerCase()} name`}
            value={newItemName}
            onChange={(e) => setNewItemName(e.target.value)}
            disabled={createMutation.isPending}
          />
          <Button
            data-testid={`button-add-${type}`}
            type="submit"
            disabled={!newItemName.trim() || createMutation.isPending}
          >
            <Plus className="h-4 w-4 mr-2" />
            Add
          </Button>
        </form>

        <div className="flex gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt"
            onChange={handleFileUpload}
            className="hidden"
            data-testid={`input-file-${type}`}
          />
          <Button
            data-testid={`button-upload-${type}`}
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={bulkImportMutation.isPending}
          >
            <Upload className="h-4 w-4 mr-2" />
            {bulkImportMutation.isPending ? "Importing..." : "Import CSV"}
          </Button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-medium">
              {labels[type].plural} ({items.length})
            </h4>
          </div>

          {isLoading ? (
            <div className="text-sm text-muted-foreground">Loading...</div>
          ) : items.length === 0 ? (
            <div className="text-sm text-muted-foreground">
              No {labels[type].plural.toLowerCase()} yet. Add one above or import from CSV.
            </div>
          ) : (
            <div className="flex flex-wrap gap-2" data-testid={`list-${type}`}>
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-1"
                  data-testid={`item-${type}-${item.id}`}
                >
                  <Badge variant="secondary" className="pr-1">
                    <span>{item.name}</span>
                    <Button
                      data-testid={`button-delete-${type}-${item.id}`}
                      variant="ghost"
                      size="icon"
                      className="h-4 w-4 ml-1 hover:bg-destructive hover:text-destructive-foreground"
                      onClick={() => deleteMutation.mutate(item.id)}
                      disabled={deleteMutation.isPending}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
