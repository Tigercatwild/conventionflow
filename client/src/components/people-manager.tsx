import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Plus, Search, Edit, Trash2, Users, Upload } from "lucide-react";
import type { Person } from "@shared/schema";
import { CSVPeopleImportDialog } from "./csv-people-import-dialog";

interface PeopleManagerProps {
  conventionId: string;
}

export function PeopleManager({ conventionId }: PeopleManagerProps) {
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [personToDelete, setPersonToDelete] = useState<Person | null>(null);
  const [personToEdit, setPersonToEdit] = useState<Person | null>(null);

  const { data: people = [], isLoading } = useQuery<Person[]>({
    queryKey: ["/api/conventions", conventionId, "people"],
  });

  const createMutation = useMutation({
    mutationFn: async (data: { fullName: string; email: string; affiliation?: string; role: "moderator" | "chair" }) => {
      return apiRequest("POST", `/api/conventions/${conventionId}/people`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "people"] });
      setIsCreateDialogOpen(false);
      toast({
        title: "Person created",
        description: "Person has been added to your directory.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create person.",
        variant: "destructive",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: { id: string; fullName?: string; email?: string; affiliation?: string }) => {
      const { id, ...updateData } = data;
      return apiRequest("PATCH", `/api/conventions/${conventionId}/people/${id}`, updateData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "people"] });
      setIsEditDialogOpen(false);
      setPersonToEdit(null);
      toast({
        title: "Person updated",
        description: "Person information has been updated.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update person.",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (personId: string) => {
      return apiRequest("DELETE", `/api/conventions/${conventionId}/people/${personId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "people"] });
      setPersonToDelete(null);
      toast({
        title: "Person deleted",
        description: "Person has been removed from your directory.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete person. They may be assigned to sessions.",
        variant: "destructive",
      });
      setPersonToDelete(null);
    },
  });

  const filteredPeople = people.filter((person) => {
    const query = searchQuery.toLowerCase();
    return (
      person.fullName.toLowerCase().includes(query) ||
      (person.email || '').toLowerCase().includes(query) ||
      person.affiliation?.toLowerCase().includes(query)
    );
  });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-4">
            <div className="flex-1 min-w-0">
              <CardTitle className="flex items-center gap-2">
                <Users className="w-5 h-5" />
                People Directory
              </CardTitle>
              <CardDescription>
                Manage moderators and chairs for your convention sessions
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setIsImportDialogOpen(true)}
                data-testid="button-import-csv"
              >
                <Upload className="w-4 h-4 mr-2" />
                Import CSV
              </Button>
              <CreatePersonDialog
                open={isCreateDialogOpen}
                onOpenChange={setIsCreateDialogOpen}
                onSubmit={(data) => createMutation.mutate(data)}
                isPending={createMutation.isPending}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, email, or affiliation..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
                data-testid="input-search-people"
              />
            </div>

            {isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 bg-muted rounded animate-pulse" />
                ))}
              </div>
            ) : filteredPeople.length === 0 ? (
              <div className="text-center py-12">
                <Users className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-medium text-foreground mb-2">
                  {searchQuery ? "No people found" : "No people yet"}
                </h3>
                <p className="text-muted-foreground mb-4">
                  {searchQuery
                    ? "Try adjusting your search query"
                    : "Add people to assign them as moderators or chairs for sessions"}
                </p>
                {!searchQuery && (
                  <Button onClick={() => setIsCreateDialogOpen(true)} data-testid="button-create-first-person">
                    <Plus className="w-4 h-4 mr-2" />
                    Add Person
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {filteredPeople.map((person) => (
                  <Card key={person.id} className="hover-elevate">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="font-medium text-foreground" data-testid={`text-person-name-${person.id}`}>
                              {person.fullName}
                            </h4>
                            <Badge variant={person.role === "moderator" ? "default" : "secondary"} data-testid={`badge-person-role-${person.id}`}>
                              {person.role === "moderator" ? "Moderator" : "Chair"}
                            </Badge>
                          </div>
                          {person.email && (
                            <p className="text-sm text-muted-foreground" data-testid={`text-person-email-${person.id}`}>
                              {person.email}
                            </p>
                          )}
                          {person.affiliation && (
                            <p className="text-sm text-muted-foreground" data-testid={`text-person-affiliation-${person.id}`}>
                              {person.affiliation}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setPersonToEdit(person);
                              setIsEditDialogOpen(true);
                            }}
                            data-testid={`button-edit-person-${person.id}`}
                          >
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setPersonToDelete(person)}
                            data-testid={`button-delete-person-${person.id}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {personToEdit && (
        <EditPersonDialog
          person={personToEdit}
          open={isEditDialogOpen}
          onOpenChange={(open) => {
            setIsEditDialogOpen(open);
            if (!open) setPersonToEdit(null);
          }}
          onSubmit={(data) => updateMutation.mutate({ id: personToEdit.id, ...data })}
          isPending={updateMutation.isPending}
        />
      )}

      <AlertDialog open={!!personToDelete} onOpenChange={(open) => !open && setPersonToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Person</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete {personToDelete?.fullName}? This action cannot be undone.
              {personToDelete && " This will fail if the person is assigned to any sessions."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => personToDelete && deleteMutation.mutate(personToDelete.id)}
              className="bg-destructive hover:bg-destructive/90"
              data-testid="button-confirm-delete"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CSVPeopleImportDialog
        conventionId={conventionId}
        open={isImportDialogOpen}
        onClose={() => setIsImportDialogOpen(false)}
      />
    </div>
  );
}

interface CreatePersonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: { fullName: string; email: string; affiliation?: string; role: "moderator" | "chair" }) => void;
  isPending: boolean;
}

function CreatePersonDialog({ open, onOpenChange, onSubmit, isPending }: CreatePersonDialogProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [affiliation, setAffiliation] = useState("");
  const [role, setRole] = useState<"moderator" | "chair">("moderator");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      fullName: fullName.trim(),
      email: email.trim(),
      affiliation: affiliation.trim() || undefined,
      role,
    });
    setFullName("");
    setEmail("");
    setAffiliation("");
    setRole("moderator");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button data-testid="button-create-person">
          <Plus className="w-4 h-4 mr-2" />
          Add Person
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Person</DialogTitle>
          <DialogDescription>
            Add a new person to your convention directory
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="role">Role *</Label>
            <ToggleGroup
              type="single"
              value={role}
              onValueChange={(value) => value && setRole(value as "moderator" | "chair")}
              className="justify-start"
              data-testid="toggle-person-role"
            >
              <ToggleGroupItem value="moderator" aria-label="Select moderator role" data-testid="toggle-role-moderator">
                Moderator
              </ToggleGroupItem>
              <ToggleGroupItem value="chair" aria-label="Select chair role" data-testid="toggle-role-chair">
                Chair
              </ToggleGroupItem>
            </ToggleGroup>
            <p className="text-sm text-muted-foreground">
              {role === "moderator" ? "Primary session overseer (required for sessions)" : "Session helper (optional for sessions)"}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="fullName">Full Name *</Label>
            <Input
              id="fullName"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Dr. Jane Smith"
              required
              data-testid="input-person-name"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jane.smith@university.edu"
              data-testid="input-person-email"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="affiliation">Affiliation</Label>
            <Input
              id="affiliation"
              value={affiliation}
              onChange={(e) => setAffiliation(e.target.value)}
              placeholder="University of Example"
              data-testid="input-person-affiliation"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} data-testid="button-cancel-create">
              Cancel
            </Button>
            <Button type="submit" disabled={isPending || !fullName.trim()} data-testid="button-submit-create">
              {isPending ? "Creating..." : "Create Person"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface EditPersonDialogProps {
  person: Person;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: { fullName?: string; email?: string; affiliation?: string }) => void;
  isPending: boolean;
}

function EditPersonDialog({ person, open, onOpenChange, onSubmit, isPending }: EditPersonDialogProps) {
  const [fullName, setFullName] = useState(person.fullName);
  const [email, setEmail] = useState(person.email || "");
  const [affiliation, setAffiliation] = useState(person.affiliation || "");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const updates: any = {};
    if (fullName.trim() !== person.fullName) updates.fullName = fullName.trim();
    if (email.trim() !== (person.email || "")) updates.email = email.trim() || undefined;
    if (affiliation.trim() !== (person.affiliation || "")) updates.affiliation = affiliation.trim() || undefined;
    
    if (Object.keys(updates).length > 0) {
      onSubmit(updates);
    } else {
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Person</DialogTitle>
          <DialogDescription>
            Update person information
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Role</Label>
            <div className="flex items-center gap-2">
              <Badge variant={person.role === "moderator" ? "default" : "secondary"}>
                {person.role === "moderator" ? "Moderator" : "Chair"}
              </Badge>
              <span className="text-sm text-muted-foreground">(Cannot be changed)</span>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-fullName">Full Name *</Label>
            <Input
              id="edit-fullName"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Dr. Jane Smith"
              required
              data-testid="input-edit-person-name"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-email">Email</Label>
            <Input
              id="edit-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jane.smith@university.edu"
              data-testid="input-edit-person-email"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-affiliation">Affiliation</Label>
            <Input
              id="edit-affiliation"
              value={affiliation}
              onChange={(e) => setAffiliation(e.target.value)}
              placeholder="University of Example"
              data-testid="input-edit-person-affiliation"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} data-testid="button-cancel-edit">
              Cancel
            </Button>
            <Button type="submit" disabled={isPending || !fullName.trim()} data-testid="button-submit-edit">
              {isPending ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
