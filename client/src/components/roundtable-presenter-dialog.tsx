import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { isUnauthorizedError } from "@/lib/authUtils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Plus, Trash2, Edit2, ChevronUp, ChevronDown, Crown } from "lucide-react";
import type { SessionWithPapers, RoundtablePresenter } from "@shared/schema";

interface RoundtablePresenterDialogProps {
  session: SessionWithPapers;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RoundtablePresenterDialog({
  session,
  open,
  onOpenChange,
}: RoundtablePresenterDialogProps) {
  const { toast } = useToast();
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ name: "", school: "", isOrganizer: false });

  const { data: presenters = [], isLoading } = useQuery<RoundtablePresenter[]>({
    queryKey: ["/api/sessions", session.id, "roundtable-presenters"],
    enabled: open,
  });

  const createPresenter = useMutation({
    mutationFn: async (data: { name: string; school?: string; isOrganizer: boolean }) => {
      return await apiRequest("POST", `/api/sessions/${session.id}/roundtable-presenters`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/sessions", session.id, "roundtable-presenters"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", session.conventionId, "sessions"] });
      setFormData({ name: "", school: "", isOrganizer: false });
      setIsAdding(false);
      toast({ title: "Success", description: "Presenter added successfully" });
    },
    onError: (error: any) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Error",
        description: error.message || "Failed to add presenter",
        variant: "destructive",
      });
    },
  });

  const updatePresenter = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<RoundtablePresenter> }) => {
      return await apiRequest("PATCH", `/api/roundtable-presenters/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/sessions", session.id, "roundtable-presenters"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", session.conventionId, "sessions"] });
      setEditingId(null);
      setFormData({ name: "", school: "", isOrganizer: false });
      toast({ title: "Success", description: "Presenter updated successfully" });
    },
    onError: (error: any) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Error",
        description: error.message || "Failed to update presenter",
        variant: "destructive",
      });
    },
  });

  const deletePresenter = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/roundtable-presenters/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/sessions", session.id, "roundtable-presenters"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", session.conventionId, "sessions"] });
      toast({ title: "Success", description: "Presenter deleted successfully" });
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Error",
        description: "Failed to delete presenter",
        variant: "destructive",
      });
    },
  });

  const reorderPresenters = useMutation({
    mutationFn: async (presenterIds: string[]) => {
      await apiRequest("PUT", `/api/sessions/${session.id}/roundtable-presenters/reorder`, {
        presenterIds,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/sessions", session.id, "roundtable-presenters"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", session.conventionId, "sessions"] });
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Error",
        description: "Failed to reorder presenters",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast({ title: "Error", description: "Name is required", variant: "destructive" });
      return;
    }

    if (editingId) {
      updatePresenter.mutate({
        id: editingId,
        data: {
          name: formData.name,
          school: formData.school || null,
          isOrganizer: formData.isOrganizer,
        },
      });
    } else {
      createPresenter.mutate({
        name: formData.name,
        school: formData.school || undefined,
        isOrganizer: formData.isOrganizer,
      });
    }
  };

  const handleEdit = (presenter: RoundtablePresenter) => {
    setEditingId(presenter.id);
    setFormData({
      name: presenter.name,
      school: presenter.school || "",
      isOrganizer: presenter.isOrganizer || false,
    });
    setIsAdding(true);
  };

  const handleMoveUp = (index: number) => {
    if (index === 0) return;
    const newOrder = [...presenters];
    [newOrder[index - 1], newOrder[index]] = [newOrder[index], newOrder[index - 1]];
    reorderPresenters.mutate(newOrder.map(p => p.id));
  };

  const handleMoveDown = (index: number) => {
    if (index === presenters.length - 1) return;
    const newOrder = [...presenters];
    [newOrder[index], newOrder[index + 1]] = [newOrder[index + 1], newOrder[index]];
    reorderPresenters.mutate(newOrder.map(p => p.id));
  };

  const handleSetOrganizer = (presenter: RoundtablePresenter) => {
    if (presenter.isOrganizer) return; // Already organizer
    updatePresenter.mutate({
      id: presenter.id,
      data: { isOrganizer: true },
    });
  };

  const currentOrganizer = presenters.find(p => p.isOrganizer);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Manage Roundtable Presenters</DialogTitle>
          <DialogDescription>
            Add and manage presenters for "{session.title}". One presenter must be designated as the organizer.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Add/Edit Form */}
          {isAdding && (
            <Card className="p-4">
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Name *</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Presenter name"
                    data-testid="input-presenter-name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="school">School/Affiliation</Label>
                  <Input
                    id="school"
                    value={formData.school}
                    onChange={(e) => setFormData({ ...formData, school: e.target.value })}
                    placeholder="Optional school or institution"
                    data-testid="input-presenter-school"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="isOrganizer"
                    checked={formData.isOrganizer}
                    onChange={(e) => setFormData({ ...formData, isOrganizer: e.target.checked })}
                    disabled={!editingId && !!currentOrganizer}
                    data-testid="checkbox-is-organizer"
                  />
                  <Label htmlFor="isOrganizer" className="cursor-pointer">
                    Designate as Organizer
                    {!editingId && currentOrganizer && (
                      <span className="text-xs text-muted-foreground ml-2">
                        (Already have an organizer)
                      </span>
                    )}
                  </Label>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="submit"
                    disabled={createPresenter.isPending || updatePresenter.isPending}
                    data-testid="button-save-presenter"
                  >
                    {editingId ? "Update" : "Add"} Presenter
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setIsAdding(false);
                      setEditingId(null);
                      setFormData({ name: "", school: "", isOrganizer: false });
                    }}
                    data-testid="button-cancel-presenter"
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {/* Add Button */}
          {!isAdding && (
            <Button
              onClick={() => setIsAdding(true)}
              variant="outline"
              className="w-full"
              data-testid="button-add-presenter"
            >
              <Plus className="w-4 h-4 mr-2" />
              Add Presenter
            </Button>
          )}

          {/* Presenters List */}
          {isLoading ? (
            <div className="text-center py-8 text-muted-foreground">Loading presenters...</div>
          ) : presenters.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No presenters yet. Add your first presenter above.
            </div>
          ) : (
            <div className="space-y-2">
              {presenters.map((presenter, index) => (
                <Card
                  key={presenter.id}
                  className="p-3 hover-elevate"
                  data-testid={`card-presenter-${presenter.id}`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className="font-medium text-card-foreground truncate">
                          {presenter.name}
                        </h4>
                        {presenter.isOrganizer && (
                          <Badge variant="default" className="flex items-center gap-1">
                            <Crown className="w-3 h-3" />
                            Organizer
                          </Badge>
                        )}
                      </div>
                      {presenter.school && (
                        <p className="text-sm text-muted-foreground truncate">
                          {presenter.school}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 ml-2">
                      {/* Reorder buttons */}
                      <div className="flex flex-col">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-5 w-5 p-0"
                          onClick={() => handleMoveUp(index)}
                          disabled={index === 0 || reorderPresenters.isPending}
                          data-testid={`button-move-up-${presenter.id}`}
                        >
                          <ChevronUp className="w-3 h-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-5 w-5 p-0"
                          onClick={() => handleMoveDown(index)}
                          disabled={index === presenters.length - 1 || reorderPresenters.isPending}
                          data-testid={`button-move-down-${presenter.id}`}
                        >
                          <ChevronDown className="w-3 h-3" />
                        </Button>
                      </div>

                      {/* Set as organizer button */}
                      {!presenter.isOrganizer && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleSetOrganizer(presenter)}
                          disabled={updatePresenter.isPending}
                          title="Set as organizer"
                          data-testid={`button-set-organizer-${presenter.id}`}
                        >
                          <Crown className="w-4 h-4" />
                        </Button>
                      )}

                      {/* Edit button */}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleEdit(presenter)}
                        data-testid={`button-edit-presenter-${presenter.id}`}
                      >
                        <Edit2 className="w-4 h-4" />
                      </Button>

                      {/* Delete button */}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          if (confirm("Are you sure you want to delete this presenter?")) {
                            deletePresenter.mutate(presenter.id);
                          }
                        }}
                        data-testid={`button-delete-presenter-${presenter.id}`}
                      >
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
