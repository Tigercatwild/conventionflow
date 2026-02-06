import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
import { Plus, Search, Edit, Trash2, Home, Upload, Map, FileText } from "lucide-react";
import type { Room } from "@shared/schema";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertRoomSchema } from "@shared/schema";
import { z } from "zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

interface RoomsManagerProps {
  conventionId: string;
}

const formSchema = insertRoomSchema.omit({ conventionId: true }).extend({
  capacity: z.coerce.number().min(1),
  building: z.string().optional().default(""),
  floor: z.string().optional().default(""),
  notes: z.string().optional().default(""),
});

export function RoomsManager({ conventionId }: RoomsManagerProps) {
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [roomToDelete, setRoomToDelete] = useState<Room | null>(null);
  const [roomToEdit, setRoomToEdit] = useState<Room | null>(null);

  const { data: rooms = [], isLoading } = useQuery<Room[]>({
    queryKey: ["/api/conventions", conventionId, "rooms"],
  });

  // Check if room map exists
  const { data: roomMapExists } = useQuery<boolean>({
    queryKey: ["/api/conventions", conventionId, "room-map-exists"],
    queryFn: async () => {
      try {
        const response = await fetch(`/api/conventions/${conventionId}/room-map`, {
          credentials: 'include'
        });
        return response.ok;
      } catch {
        return false;
      }
    },
  });

  const uploadRoomMapMutation = useMutation({
    mutationFn: async (file: File) => {
      const response = await fetch(`/api/conventions/${conventionId}/room-map`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/pdf',
        },
        credentials: 'include',
        body: file,
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to upload room map');
      }
      
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "room-map-exists"] });
      toast({
        title: "Room map uploaded",
        description: "Your venue floor plan has been saved successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Upload failed",
        description: error.message || "Failed to upload room map.",
        variant: "destructive",
      });
    },
  });

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.type !== 'application/pdf') {
      toast({
        title: "Invalid file type",
        description: "Please select a PDF file.",
        variant: "destructive",
      });
      return;
    }

    uploadRoomMapMutation.mutate(file);
    event.target.value = '';
  };

  const handleViewRoomMap = () => {
    window.open(`/api/conventions/${conventionId}/room-map`, '_blank');
  };

  const createForm = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      capacity: 100,
      type: "concurrent",
      building: "",
      floor: "",
      notes: "",
    },
  });

  const editForm = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      capacity: 100,
      type: "concurrent",
      building: "",
      floor: "",
      notes: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: z.infer<typeof formSchema>) => {
      const response = await apiRequest("POST", `/api/conventions/${conventionId}/rooms`, data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "rooms"] });
      setIsCreateDialogOpen(false);
      createForm.reset();
      toast({
        title: "Room created",
        description: "Room has been added to your venue inventory.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create room.",
        variant: "destructive",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: { id: string } & z.infer<typeof formSchema>) => {
      const { id, ...updateData } = data;
      const response = await apiRequest("PATCH", `/api/conventions/${conventionId}/rooms/${id}`, updateData);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "rooms"] });
      setIsEditDialogOpen(false);
      setRoomToEdit(null);
      editForm.reset();
      toast({
        title: "Room updated",
        description: "Room information has been updated.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update room.",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (roomId: string) => {
      return apiRequest("DELETE", `/api/conventions/${conventionId}/rooms/${roomId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", conventionId, "rooms"] });
      setRoomToDelete(null);
      toast({
        title: "Room deleted",
        description: "Room has been removed from your venue inventory.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete room. It may be assigned to sessions.",
        variant: "destructive",
      });
      setRoomToDelete(null);
    },
  });

  const filteredRooms = rooms.filter((room) => {
    const query = searchQuery.toLowerCase();
    return (
      room.name.toLowerCase().includes(query) ||
      room.building?.toLowerCase().includes(query) ||
      room.floor?.toLowerCase().includes(query)
    );
  });

  const handleEditClick = (room: Room) => {
    setRoomToEdit(room);
    editForm.reset({
      name: room.name,
      capacity: room.capacity || 100,
      type: room.type,
      building: room.building || "",
      floor: room.floor || "",
      notes: room.notes || "",
    });
    setIsEditDialogOpen(true);
  };

  const handleCreateSubmit = (data: z.infer<typeof formSchema>) => {
    createMutation.mutate(data);
  };

  const handleEditSubmit = (data: z.infer<typeof formSchema>) => {
    if (roomToEdit) {
      updateMutation.mutate({ id: roomToEdit.id, ...data });
    }
  };

  const concurrentRooms = rooms.filter(r => r.type === "concurrent");
  const singleEventRooms = rooms.filter(r => r.type === "single-event");

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Home className="w-5 h-5" />
                Rooms & Venues
              </CardTitle>
              <CardDescription className="mt-1">
                Manage your convention venue inventory. Designate rooms for concurrent sessions or single events like keynotes.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              {roomMapExists && (
                <Button 
                  variant="outline" 
                  onClick={handleViewRoomMap}
                  data-testid="button-view-room-map"
                >
                  <FileText className="w-4 h-4 mr-2" />
                  View Room Map
                </Button>
              )}
              <Button 
                variant="outline" 
                asChild
                data-testid="button-upload-room-map"
              >
                <label className="cursor-pointer">
                  <Upload className="w-4 h-4 mr-2" />
                  {roomMapExists ? "Update" : "Upload"} Room Map
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </label>
              </Button>
              <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
                <DialogTrigger asChild>
                  <Button data-testid="button-create-room">
                    <Plus className="w-4 h-4 mr-2" />
                    Add Room
                  </Button>
                </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add New Room</DialogTitle>
                  <DialogDescription>
                    Create a new room or venue for your convention.
                  </DialogDescription>
                </DialogHeader>
                <Form {...createForm}>
                  <form onSubmit={createForm.handleSubmit(handleCreateSubmit)} className="space-y-4">
                    <FormField
                      control={createForm.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Room Name</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g., Ballroom 1-2, Kings Garden 1" {...field} data-testid="input-room-name" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={createForm.control}
                      name="capacity"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Capacity</FormLabel>
                          <FormControl>
                            <Input type="number" placeholder="100" {...field} data-testid="input-room-capacity" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={createForm.control}
                      name="type"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Room Type</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl>
                              <SelectTrigger data-testid="select-room-type">
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="concurrent">Concurrent Sessions</SelectItem>
                              <SelectItem value="single-event">Single Event (Keynotes/Ceremonies)</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div className="grid grid-cols-2 gap-4">
                      <FormField
                        control={createForm.control}
                        name="building"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Building (Optional)</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g., Main Hall" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={createForm.control}
                        name="floor"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Floor (Optional)</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g., 2nd Floor" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <FormField
                      control={createForm.control}
                      name="notes"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Notes (Optional)</FormLabel>
                          <FormControl>
                            <Textarea placeholder="Additional information about this room..." {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <DialogFooter>
                      <Button type="submit" disabled={createMutation.isPending} data-testid="button-submit-room">
                        {createMutation.isPending ? "Creating..." : "Create Room"}
                      </Button>
                    </DialogFooter>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
          </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search rooms..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
                data-testid="input-search-rooms"
              />
            </div>

            {isLoading ? (
              <div className="text-center py-8 text-muted-foreground">Loading rooms...</div>
            ) : filteredRooms.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                {searchQuery ? "No rooms match your search." : "No rooms yet. Add your first room to get started."}
              </div>
            ) : (
              <div className="space-y-6">
                {concurrentRooms.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold mb-3">Concurrent Session Rooms ({concurrentRooms.length})</h3>
                    <div className="grid gap-3">
                      {concurrentRooms.map((room) => (
                        <Card key={room.id} className="hover-elevate" data-testid={`card-room-${room.id}`}>
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4 className="font-semibold text-base" data-testid={`text-room-name-${room.id}`}>{room.name}</h4>
                                  <Badge variant="secondary" className="text-xs">
                                    Capacity: {room.capacity}
                                  </Badge>
                                </div>
                                {(room.building || room.floor) && (
                                  <p className="text-sm text-muted-foreground mt-1">
                                    {[room.building, room.floor].filter(Boolean).join(" · ")}
                                  </p>
                                )}
                                {room.notes && (
                                  <p className="text-sm text-muted-foreground mt-2">{room.notes}</p>
                                )}
                              </div>
                              <div className="flex gap-2">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleEditClick(room)}
                                  data-testid={`button-edit-room-${room.id}`}
                                >
                                  <Edit className="w-4 h-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setRoomToDelete(room)}
                                  data-testid={`button-delete-room-${room.id}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </div>
                )}

                {singleEventRooms.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold mb-3">Single Event Venues ({singleEventRooms.length})</h3>
                    <div className="grid gap-3">
                      {singleEventRooms.map((room) => (
                        <Card key={room.id} className="hover-elevate" data-testid={`card-room-${room.id}`}>
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4 className="font-semibold text-base" data-testid={`text-room-name-${room.id}`}>{room.name}</h4>
                                  <Badge variant="default" className="text-xs">
                                    Capacity: {room.capacity}
                                  </Badge>
                                </div>
                                {(room.building || room.floor) && (
                                  <p className="text-sm text-muted-foreground mt-1">
                                    {[room.building, room.floor].filter(Boolean).join(" · ")}
                                  </p>
                                )}
                                {room.notes && (
                                  <p className="text-sm text-muted-foreground mt-2">{room.notes}</p>
                                )}
                              </div>
                              <div className="flex gap-2">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleEditClick(room)}
                                  data-testid={`button-edit-room-${room.id}`}
                                >
                                  <Edit className="w-4 h-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setRoomToDelete(room)}
                                  data-testid={`button-delete-room-${room.id}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Room</DialogTitle>
            <DialogDescription>
              Update room information.
            </DialogDescription>
          </DialogHeader>
          <Form {...editForm}>
            <form onSubmit={editForm.handleSubmit(handleEditSubmit)} className="space-y-4">
              <FormField
                control={editForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Room Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Ballroom 1-2" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={editForm.control}
                name="capacity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Capacity</FormLabel>
                    <FormControl>
                      <Input type="number" placeholder="100" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={editForm.control}
                name="type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Room Type</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="concurrent">Concurrent Sessions</SelectItem>
                        <SelectItem value="single-event">Single Event (Keynotes/Ceremonies)</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={editForm.control}
                  name="building"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Building (Optional)</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., Main Hall" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={editForm.control}
                  name="floor"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Floor (Optional)</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., 2nd Floor" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={editForm.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Notes (Optional)</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Additional information..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? "Updating..." : "Update Room"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!roomToDelete} onOpenChange={() => setRoomToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Room</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{roomToDelete?.name}"? This action cannot be undone.
              {" "}Sessions assigned to this room will need to be reassigned.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => roomToDelete && deleteMutation.mutate(roomToDelete.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
