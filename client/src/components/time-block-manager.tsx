import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Plus, Trash2, Clock, Calendar, Pencil } from "lucide-react";
import type { ConventionWithDetails, TimeSlot } from "@shared/schema";
import { formatTime12Hour } from "@/lib/schedule-utils";

interface TimeBlockManagerProps {
  convention: ConventionWithDetails;
}

interface TimeBlockFormData {
  day: number;
  label: string;
  startTime: string;
  endTime: string;
  maxConcurrentSessions: number;
  order: number;
}

export function TimeBlockManager({ convention }: TimeBlockManagerProps) {
  const { toast } = useToast();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [formData, setFormData] = useState<TimeBlockFormData>({
    day: 1,
    label: "",
    startTime: "09:00",
    endTime: "10:30",
    maxConcurrentSessions: 3,
    order: 1,
  });

  const isEditMode = editingBlockId !== null;

  // Fetch time blocks
  const { data: timeBlocks = [], isLoading } = useQuery<TimeSlot[]>({
    queryKey: ["/api/conventions", convention.id, "time-blocks"],
    select: (data: any) => {
      // The API returns TimeSlotWithSessions[], we just need the time slot data
      if (Array.isArray(data)) {
        return data.map((item: any) => ({
          id: item.id,
          conventionId: item.conventionId,
          day: item.day,
          label: item.label,
          startTime: item.startTime,
          endTime: item.endTime,
          order: item.order,
          maxConcurrentSessions: item.maxConcurrentSessions,
          createdAt: item.createdAt,
        }));
      }
      return [];
    },
  });

  // Group blocks by day
  const blocksByDay = timeBlocks.reduce((acc, block) => {
    if (!acc[block.day]) {
      acc[block.day] = [];
    }
    acc[block.day].push(block);
    return acc;
  }, {} as Record<number, TimeSlot[]>);

  // Sort blocks within each day by start time
  Object.keys(blocksByDay).forEach((day) => {
    blocksByDay[parseInt(day)].sort((a, b) => a.startTime.localeCompare(b.startTime));
  });

  const createBlock = useMutation({
    mutationFn: async (data: TimeBlockFormData) => {
      await apiRequest("POST", `/api/conventions/${convention.id}/time-blocks`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", convention.id, "time-blocks"] });
      toast({
        title: "Success",
        description: "Time block created",
      });
      closeDialog();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: "Failed to create time block",
        variant: "destructive",
      });
    },
  });

  const updateBlock = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<TimeBlockFormData> }) => {
      await apiRequest("PATCH", `/api/time-blocks/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", convention.id, "time-blocks"] });
      toast({
        title: "Success",
        description: "Time block updated",
      });
      closeDialog();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: "Failed to update time block",
        variant: "destructive",
      });
    },
  });

  const deleteBlock = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/time-blocks/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", convention.id, "time-blocks"] });
      toast({
        title: "Success",
        description: "Time block deleted",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: "Failed to delete time block",
        variant: "destructive",
      });
    },
  });

  const resetFormData = () => {
    setFormData({
      day: 1,
      label: "",
      startTime: "09:00",
      endTime: "10:30",
      maxConcurrentSessions: 3,
      order: 1,
    });
  };

  const closeDialog = () => {
    setIsDialogOpen(false);
    setEditingBlockId(null);
    resetFormData();
  };

  const openAddDialog = () => {
    resetFormData();
    setEditingBlockId(null);
    setIsDialogOpen(true);
  };

  const openEditDialog = (block: TimeSlot) => {
    setFormData({
      day: block.day,
      label: block.label,
      startTime: block.startTime,
      endTime: block.endTime,
      maxConcurrentSessions: block.maxConcurrentSessions || 1,
      order: block.order,
    });
    setEditingBlockId(block.id);
    setIsDialogOpen(true);
  };

  const handleSubmit = () => {
    if (!formData.label || !formData.startTime || !formData.endTime) {
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }
    
    if (isEditMode && editingBlockId) {
      updateBlock.mutate({ id: editingBlockId, data: formData });
    } else {
      createBlock.mutate(formData);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Time Blocks</h2>
          <p className="text-sm text-muted-foreground">
            Define time blocks for scheduling sessions via drag-and-drop
          </p>
        </div>
        <Button
          onClick={openAddDialog}
          data-testid="button-add-time-block"
        >
          <Plus className="w-4 h-4 mr-2" />
          Add Time Block
        </Button>
      </div>

      {isLoading ? (
        <Card className="p-8">
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 bg-muted rounded animate-pulse"></div>
            ))}
          </div>
        </Card>
      ) : timeBlocks.length === 0 ? (
        <Card className="p-12 text-center">
          <Clock className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-card-foreground mb-2">
            No Time Blocks Yet
          </h3>
          <p className="text-muted-foreground mb-6 max-w-md mx-auto">
            Create time blocks for each day to organize your schedule. Sessions can then be
            dragged into these blocks in the Visual Schedule.
          </p>
          <Button onClick={openAddDialog} data-testid="button-create-first-block">
            <Plus className="w-4 h-4 mr-2" />
            Create First Time Block
          </Button>
        </Card>
      ) : (
        <div className="space-y-6">
          {Array.from({ length: convention.days }, (_, i) => i + 1).map((day) => (
            <Card key={day} className="p-6">
              <div className="flex items-center gap-2 mb-4">
                <Badge variant="default" className="text-base px-4 py-1">
                  <Calendar className="w-4 h-4 mr-2" />
                  Day {day}
                </Badge>
                <span className="text-sm text-muted-foreground">
                  {blocksByDay[day]?.length || 0} time block{blocksByDay[day]?.length !== 1 ? 's' : ''}
                </span>
              </div>

              {blocksByDay[day] && blocksByDay[day].length > 0 ? (
                <div className="space-y-2">
                  {blocksByDay[day].map((block) => (
                    <div
                      key={block.id}
                      className="flex items-center justify-between p-4 bg-muted/50 rounded-md border border-border"
                      data-testid={`time-block-${block.id}`}
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-3">
                          <Clock className="w-4 h-4 text-muted-foreground" />
                          <span className="font-semibold text-foreground">
                            {formatTime12Hour(block.startTime)} - {formatTime12Hour(block.endTime)}
                          </span>
                          <span className="text-sm text-muted-foreground">
                            {block.label}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-1 ml-7">
                          Max {block.maxConcurrentSessions} concurrent session{block.maxConcurrentSessions !== 1 ? 's' : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEditDialog(block)}
                          data-testid={`button-edit-block-${block.id}`}
                        >
                          <Pencil className="w-4 h-4 text-muted-foreground" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => deleteBlock.mutate(block.id)}
                          disabled={deleteBlock.isPending}
                          data-testid={`button-delete-block-${block.id}`}
                        >
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-sm text-muted-foreground">
                  No time blocks for this day
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Add/Edit Time Block Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={(open) => { if (!open) closeDialog(); else setIsDialogOpen(true); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{isEditMode ? "Edit Time Block" : "Add Time Block"}</DialogTitle>
            <DialogDescription>
              {isEditMode ? "Update the time block settings" : "Create a new time block for organizing sessions"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label htmlFor="day">Day</Label>
              <Select
                value={formData.day.toString()}
                onValueChange={(value) => setFormData({ ...formData, day: parseInt(value) })}
              >
                <SelectTrigger id="day" data-testid="select-day">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: convention.days }, (_, i) => i + 1).map((day) => (
                    <SelectItem key={day} value={day.toString()}>
                      Day {day}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="label">Label</Label>
              <Input
                id="label"
                placeholder="e.g., Morning Session"
                value={formData.label}
                onChange={(e) => setFormData({ ...formData, label: e.target.value })}
                data-testid="input-label"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="startTime">Start Time</Label>
                <Input
                  id="startTime"
                  type="time"
                  value={formData.startTime}
                  onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                  data-testid="input-start-time"
                />
              </div>
              <div>
                <Label htmlFor="endTime">End Time</Label>
                <Input
                  id="endTime"
                  type="time"
                  value={formData.endTime}
                  onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                  data-testid="input-end-time"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="maxConcurrent">Max Concurrent Sessions</Label>
              <Input
                id="maxConcurrent"
                type="number"
                min={1}
                value={formData.maxConcurrentSessions}
                onChange={(e) => setFormData({ ...formData, maxConcurrentSessions: parseInt(e.target.value) })}
                data-testid="input-max-concurrent"
              />
            </div>

            <div>
              <Label htmlFor="order">Display Order</Label>
              <Input
                id="order"
                type="number"
                min={1}
                value={formData.order}
                onChange={(e) => setFormData({ ...formData, order: parseInt(e.target.value) })}
                data-testid="input-order"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={closeDialog}
              data-testid="button-cancel"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={createBlock.isPending || updateBlock.isPending}
              data-testid="button-confirm"
            >
              {createBlock.isPending || updateBlock.isPending 
                ? (isEditMode ? "Updating..." : "Creating...") 
                : (isEditMode ? "Save Changes" : "Add Time Block")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
