import React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { isUnauthorizedError } from "@/lib/authUtils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { SessionWithPapers, Room, Person } from "@shared/schema";
import { sessionTypeEnum } from "@shared/schema";

const createFormSchema = (conventionDays: number) => z.object({
  title: z.string().min(1, "Title is required").max(200),
  type: sessionTypeEnum,
  description: z.string().max(500).optional(),
  chairId: z.string().optional(),
  moderatorId: z.string().optional(),
  roomId: z.string().optional(),
  day: z.number().int().min(1).max(conventionDays, `Day must be between 1 and ${conventionDays}`).nullable().optional(),
  startTime: z.string()
    .transform(val => val === "" ? undefined : val)
    .optional()
    .refine(val => !val || /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(val), "Must be in HH:mm format"),
  endTime: z.string()
    .transform(val => val === "" ? undefined : val)
    .optional()
    .refine(val => !val || /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(val), "Must be in HH:mm format"),
  isNonConcurrent: z.boolean().default(false),
}).refine((val) => {
  // Only validate times if both are provided
  if (!val.startTime || !val.endTime) return true;
  const [startHours, startMins] = val.startTime.split(':').map(Number);
  const [endHours, endMins] = val.endTime.split(':').map(Number);
  const startMinutes = startHours * 60 + startMins;
  const endMinutes = endHours * 60 + endMins;
  return startMinutes < endMinutes;
}, {
  message: "Start time must be before end time",
  path: ["startTime"],
}).refine((val) => {
  // Moderator is required for paper sessions
  if (val.type === "paper" && !val.moderatorId) {
    return false;
  }
  return true;
}, {
  message: "Moderator is required for paper sessions",
  path: ["moderatorId"],
});

type FormData = z.infer<ReturnType<typeof createFormSchema>>;

interface EditSessionDialogProps {
  session: SessionWithPapers;
  conventionDays: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditSessionDialog({ session, conventionDays, open, onOpenChange }: EditSessionDialogProps) {
  const { toast } = useToast();

  const { data: rooms = [] } = useQuery<Room[]>({
    queryKey: ["/api/conventions", session.conventionId, "rooms"],
    enabled: open,
  });

  const { data: people = [] } = useQuery<Person[]>({
    queryKey: ["/api/conventions", session.conventionId, "people"],
    enabled: open,
  });

  // Use the greater of conventionDays or the session's current day to avoid validation errors
  const maxDays = React.useMemo(() => {
    if (session.day && session.day > conventionDays) {
      return session.day;
    }
    return conventionDays;
  }, [conventionDays, session.day]);

  const formSchema = React.useMemo(() => createFormSchema(maxDays), [maxDays]);
  
  // Extract moderator and chair IDs from roleAssignments
  const moderatorAssignment = session.roleAssignments?.find(r => r.role === "moderator");
  const chairAssignment = session.roleAssignments?.find(r => r.role === "chair");

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: session.title,
      type: session.type as any,
      description: session.description || "",
      chairId: chairAssignment?.personId || "",
      moderatorId: moderatorAssignment?.personId || "",
      roomId: session.roomId || "",
      day: session.day ?? undefined, // Preserve unscheduled sessions
      startTime: session.startTime || "",
      endTime: session.endTime || "",
      isNonConcurrent: session.isNonConcurrent || false,
    },
  });

  const updateSession = useMutation({
    mutationFn: async (data: FormData) => {
      // Convert empty strings to null for proper backend handling
      const payload = {
        ...data,
        roomId: data.roomId || null,
        moderatorId: data.moderatorId || null,
        chairId: data.chairId || null,
      };
      await apiRequest("PATCH", `/api/sessions/${session.id}`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", session.conventionId, "sessions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", session.conventionId] });
      toast({
        title: "Success",
        description: "Session updated successfully",
      });
      onOpenChange(false);
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to update session",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: FormData) => {
    updateSession.mutate(data);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Edit Session</DialogTitle>
          <DialogDescription>
            Update session details
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Session Title</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="e.g., Machine Learning Applications" 
                      {...field}
                      data-testid="input-edit-title"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Session Type</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger data-testid="select-edit-type">
                        <SelectValue placeholder="Select session type" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="paper">Paper Session</SelectItem>
                      <SelectItem value="poster">Poster Session</SelectItem>
                      <SelectItem value="workshop">Workshop</SelectItem>
                      <SelectItem value="keynote">Keynote</SelectItem>
                      <SelectItem value="ceremony">Ceremony</SelectItem>
                      <SelectItem value="plenary">Plenary</SelectItem>
                      <SelectItem value="roundtable">Roundtable</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description (Optional)</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Brief description..."
                      {...field}
                      data-testid="input-edit-description"
                      rows={3}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="moderatorId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Moderator {form.watch("type") === "paper" && <span className="text-destructive">*</span>}
                    </FormLabel>
                    <Select onValueChange={(value) => field.onChange(value === "_none" ? "" : value)} value={field.value || "_none"}>
                      <FormControl>
                        <SelectTrigger data-testid="select-edit-moderator">
                          <SelectValue placeholder="Select moderator" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="_none">None</SelectItem>
                        {people.filter(p => p.role === 'moderator').map(person => (
                          <SelectItem key={person.id} value={person.id}>
                            {person.fullName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="chairId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Session Chair (Optional)</FormLabel>
                    <Select onValueChange={(value) => field.onChange(value === "_none" ? "" : value)} value={field.value || "_none"}>
                      <FormControl>
                        <SelectTrigger data-testid="select-edit-chair">
                          <SelectValue placeholder="Select chair" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="_none">None</SelectItem>
                        {people.filter(p => p.role === 'chair').map(person => (
                          <SelectItem key={person.id} value={person.id}>
                            {person.fullName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="day"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Convention Day</FormLabel>
                  <Select 
                    onValueChange={(value) => field.onChange(value === "_unscheduled" ? null : Number(value))} 
                    value={field.value != null ? String(field.value) : "_unscheduled"}
                  >
                    <FormControl>
                      <SelectTrigger data-testid="select-edit-day">
                        <SelectValue placeholder="Select day..." />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="_unscheduled">Unscheduled</SelectItem>
                      {Array.from({ length: maxDays }, (_, i) => i + 1).map((day) => (
                        <SelectItem key={day} value={String(day)}>
                          Day {day}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="startTime"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Start Time</FormLabel>
                    <FormControl>
                      <Input 
                        type="time" 
                        {...field}
                        data-testid="input-edit-start-time"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="endTime"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>End Time</FormLabel>
                    <FormControl>
                      <Input 
                        type="time" 
                        {...field}
                        data-testid="input-edit-end-time"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="roomId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Room (Optional)</FormLabel>
                  <Select 
                    onValueChange={(value) => field.onChange(value === "_none" ? "" : value)} 
                    value={field.value || "_none"}
                  >
                    <FormControl>
                      <SelectTrigger data-testid="select-edit-room">
                        <SelectValue placeholder={rooms.length === 0 ? "No rooms available - add rooms in Rooms tab" : "Select a room..."} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {rooms.length === 0 ? (
                        <div className="text-sm text-muted-foreground p-2">
                          No rooms available
                        </div>
                      ) : (
                        <>
                          <SelectItem value="_none">No room assigned</SelectItem>
                          {rooms.map((room) => (
                            <SelectItem key={room.id} value={room.id}>
                              {room.name}
                              {room.building && ` (${room.building})`}
                            </SelectItem>
                          ))}
                        </>
                      )}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="isNonConcurrent"
              render={({ field }) => (
                <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border border-border p-4">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      data-testid="checkbox-edit-non-concurrent"
                    />
                  </FormControl>
                  <div className="space-y-1 leading-none">
                    <FormLabel>
                      All-Attendee Event
                    </FormLabel>
                    <FormDescription>
                      This session requires all attendees (e.g., keynote, opening ceremony).
                      It won't run concurrently with other sessions.
                    </FormDescription>
                  </div>
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                data-testid="button-cancel-edit"
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={updateSession.isPending}
                data-testid="button-submit-edit"
              >
                {updateSession.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
