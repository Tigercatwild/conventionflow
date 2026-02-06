import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import type { Collaborator, User, ConventionWithDetails } from "@shared/schema";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Trash2, UserPlus } from "lucide-react";

const formSchema = z.object({
  email: z.string().email("Invalid email address"),
  role: z.enum(["viewer", "editor"]),
});

type FormData = z.infer<typeof formSchema>;

interface CollaboratorsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conventionId: string;
}

type CollaboratorWithUser = Collaborator & { user: User };

export function CollaboratorsDialog({ open, onOpenChange, conventionId }: CollaboratorsDialogProps) {
  const { toast } = useToast();
  const { user } = useAuth();
  const [showAddForm, setShowAddForm] = useState(false);

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: "",
      role: "viewer",
    },
  });

  const { data: convention } = useQuery<ConventionWithDetails>({
    queryKey: ["/api/conventions", conventionId],
    enabled: open,
  });

  const { data: collaborators = [], isLoading } = useQuery<CollaboratorWithUser[]>({
    queryKey: ["/api/conventions", conventionId, "collaborators"],
    enabled: open,
  });
  
  const isOwner = convention && user && convention.userId === user.id;

  const addCollaborator = useMutation({
    mutationFn: async (data: FormData) => {
      const response = await apiRequest("POST", `/api/conventions/${conventionId}/collaborators`, data);
      return await response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "collaborators"] });
      toast({
        title: "Success",
        description: "Collaborator added successfully",
      });
      form.reset();
      setShowAddForm(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add collaborator",
        variant: "destructive",
      });
    },
  });

  const removeCollaborator = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/collaborators/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "collaborators"] });
      toast({
        title: "Success",
        description: "Collaborator removed",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: "Failed to remove collaborator",
        variant: "destructive",
      });
    },
  });

  const updateRole = useMutation({
    mutationFn: async ({ id, role }: { id: string; role: string }) => {
      await apiRequest("PATCH", `/api/collaborators/${id}/role`, { role });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "collaborators"] });
      toast({
        title: "Success",
        description: "Role updated",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: "Failed to update role",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: FormData) => {
    addCollaborator.mutate(data);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Manage Collaborators</DialogTitle>
          <DialogDescription>
            Invite team members to view or edit this convention
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading...</p>
          ) : collaborators.length === 0 ? (
            <p className="text-sm text-muted-foreground">No collaborators yet. Invite someone to get started.</p>
          ) : (
            <div className="space-y-2">
              {collaborators.map((collab) => (
                <div key={collab.id} className="flex items-center justify-between gap-3 p-3 rounded-md border">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">
                      {collab.user.firstName} {collab.user.lastName}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">{collab.user.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {isOwner ? (
                      <>
                        <Select
                          value={collab.role}
                          onValueChange={(role) => updateRole.mutate({ id: collab.id, role })}
                        >
                          <SelectTrigger className="h-8 w-24" data-testid={`select-role-${collab.id}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="viewer">Viewer</SelectItem>
                            <SelectItem value="editor">Editor</SelectItem>
                          </SelectContent>
                        </Select>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => removeCollaborator.mutate(collab.id)}
                          data-testid={`button-remove-${collab.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </>
                    ) : (
                      <>
                        <Badge variant="secondary" className="text-xs">
                          {collab.role === "viewer" ? "Viewer" : "Editor"}
                        </Badge>
                        {user && collab.userId === user.id && (
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => removeCollaborator.mutate(collab.id)}
                            data-testid={`button-remove-${collab.id}`}
                            title="Leave team"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {isOwner && !showAddForm ? (
            <Button
              onClick={() => setShowAddForm(true)}
              variant="outline"
              className="w-full"
              data-testid="button-show-add-form"
            >
              <UserPlus className="h-4 w-4 mr-2" />
              Add Collaborator
            </Button>
          ) : isOwner && showAddForm ? (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3 p-3 rounded-md border">
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="colleague@example.com" 
                          {...field}
                          data-testid="input-collaborator-email"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="role"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Role</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-collaborator-role">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="viewer">Viewer (read-only)</SelectItem>
                          <SelectItem value="editor">Editor (can modify)</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setShowAddForm(false);
                      form.reset();
                    }}
                    data-testid="button-cancel-add"
                  >
                    Cancel
                  </Button>
                  <Button 
                    type="submit" 
                    disabled={addCollaborator.isPending}
                    data-testid="button-submit-add"
                  >
                    {addCollaborator.isPending ? "Adding..." : "Add"}
                  </Button>
                </div>
              </form>
            </Form>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
