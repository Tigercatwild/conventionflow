import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CalendarDays, Users, Trash2, UserPlus, ArrowLeft } from "lucide-react";
import { useLocation } from "wouter";
import type { User, ConventionWithDetails, Collaborator } from "@shared/schema";
import AuthPage from "./auth";

type ConventionWithCollaborators = ConventionWithDetails & {
  owner: User | undefined;
  collaborators: (Collaborator & { user: User })[];
};

export default function AdminDashboard() {
  const { user: currentUser, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [selectedConvention, setSelectedConvention] = useState<string>("");
  const [selectedUser, setSelectedUser] = useState<string>("");
  const [selectedRole, setSelectedRole] = useState<string>("editor");

  const { data: users = [], isLoading: loadingUsers } = useQuery<User[]>({
    queryKey: ["/api/admin/users"],
    enabled: !!currentUser?.isAdmin,
  });

  const { data: conventions = [], isLoading: loadingConventions } = useQuery<ConventionWithCollaborators[]>({
    queryKey: ["/api/admin/conventions"],
    enabled: !!currentUser?.isAdmin,
  });

  // Authentication guard
  if (authLoading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }

  if (!currentUser) {
    return <AuthPage />;
  }

  // Admin-only guard
  if (!currentUser.isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <p className="text-lg text-muted-foreground">You don't have permission to access this page.</p>
        <Button onClick={() => setLocation("/")} data-testid="button-go-home">Go to Home</Button>
      </div>
    );
  }

  const assignUser = useMutation({
    mutationFn: async (data: { userId: string; conventionId: string; role: string }) => {
      await apiRequest("POST", "/api/admin/assign", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/conventions"] });
      toast({
        title: "Success",
        description: "User assigned to convention",
      });
      setSelectedUser("");
      setSelectedConvention("");
      setSelectedRole("editor");
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to assign user",
        variant: "destructive",
      });
    },
  });

  const removeCollaborator = useMutation({
    mutationFn: async (collaboratorId: string) => {
      await apiRequest("DELETE", `/api/admin/unassign/${collaboratorId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/conventions"] });
      toast({
        title: "Success",
        description: "User removed from convention",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: "Failed to remove user",
        variant: "destructive",
      });
    },
  });

  const handleAssign = () => {
    if (!selectedUser || !selectedConvention) {
      toast({
        title: "Error",
        description: "Please select both a user and a convention",
        variant: "destructive",
      });
      return;
    }

    assignUser.mutate({
      userId: selectedUser,
      conventionId: selectedConvention,
      role: selectedRole,
    });
  };

  if (loadingUsers || loadingConventions) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading admin dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setLocation("/")}
                data-testid="button-back-home"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div className="flex items-center gap-2">
                <Users className="w-8 h-8 text-primary" />
                <span className="text-xl font-bold text-card-foreground">Admin Dashboard</span>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              {currentUser?.profileImageUrl ? (
                <img 
                  src={currentUser.profileImageUrl} 
                  alt={currentUser.firstName || "User"} 
                  className="w-8 h-8 rounded-full object-cover"
                />
              ) : (
                <div className="w-8 h-8 bg-primary/20 rounded-full flex items-center justify-center">
                  <span className="text-sm font-medium text-primary">
                    {currentUser?.firstName?.[0] || currentUser?.email?.[0] || "U"}
                  </span>
                </div>
              )}
              <span className="text-sm font-medium text-card-foreground hidden sm:block">
                {currentUser?.firstName || currentUser?.email}
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Assign User Section */}
        <Card className="p-6 mb-8">
          <h2 className="text-xl font-bold text-foreground mb-4">Assign User to Convention</h2>
          <div className="grid md:grid-cols-4 gap-4">
            <div>
              <label className="text-sm font-medium text-foreground mb-2 block">User</label>
              <Select value={selectedUser} onValueChange={setSelectedUser}>
                <SelectTrigger data-testid="select-user">
                  <SelectValue placeholder="Select user" />
                </SelectTrigger>
                <SelectContent>
                  {users.map((user) => (
                    <SelectItem key={user.id} value={user.id}>
                      {user.firstName} {user.lastName} ({user.email})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground mb-2 block">Convention</label>
              <Select value={selectedConvention} onValueChange={setSelectedConvention}>
                <SelectTrigger data-testid="select-convention">
                  <SelectValue placeholder="Select convention" />
                </SelectTrigger>
                <SelectContent>
                  {conventions.map((conv) => (
                    <SelectItem key={conv.id} value={conv.id}>
                      {conv.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground mb-2 block">Role</label>
              <Select value={selectedRole} onValueChange={setSelectedRole}>
                <SelectTrigger data-testid="select-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="viewer">Viewer</SelectItem>
                  <SelectItem value="editor">Editor</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-end">
              <Button
                onClick={handleAssign}
                disabled={assignUser.isPending || !selectedUser || !selectedConvention}
                className="w-full"
                data-testid="button-assign"
              >
                <UserPlus className="w-4 h-4 mr-2" />
                {assignUser.isPending ? "Assigning..." : "Assign"}
              </Button>
            </div>
          </div>
        </Card>

        {/* Users Table */}
        <Card className="p-6 mb-8">
          <h2 className="text-xl font-bold text-foreground mb-4">All Users ({users.length})</h2>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Joined</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">
                      {user.firstName} {user.lastName}
                    </TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>
                      {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'N/A'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>

        {/* Conventions Table */}
        <Card className="p-6">
          <h2 className="text-xl font-bold text-foreground mb-4">All Conventions ({conventions.length})</h2>
          <div className="space-y-6">
            {conventions.map((conv) => (
              <Card key={conv.id} className="p-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-lg font-semibold text-foreground">{conv.name}</h3>
                    <p className="text-sm text-muted-foreground">
                      Owner: {conv.owner?.firstName} {conv.owner?.lastName} ({conv.owner?.email})
                    </p>
                  </div>
                  <Badge variant="secondary">
                    {conv.collaborators.length} collaborator{conv.collaborators.length !== 1 ? 's' : ''}
                  </Badge>
                </div>

                {conv.collaborators.length > 0 && (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>User</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Added</TableHead>
                          <TableHead className="w-[100px]">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {conv.collaborators.map((collab) => (
                          <TableRow key={collab.id}>
                            <TableCell>
                              {collab.user.firstName} {collab.user.lastName} ({collab.user.email})
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary" className="capitalize">
                                {collab.role}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {collab.createdAt ? new Date(collab.createdAt).toLocaleDateString() : 'N/A'}
                            </TableCell>
                            <TableCell>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => removeCollaborator.mutate(collab.id)}
                                data-testid={`button-remove-${collab.id}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </Card>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
