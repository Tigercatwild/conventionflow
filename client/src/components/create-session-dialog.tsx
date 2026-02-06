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
import { AlertTriangle } from "lucide-react";
import type { ConventionWithDetails, Person, Room } from "@shared/schema";
import { sessionTypeEnum } from "@shared/schema";

const createFormSchema = (conventionDays: number) => z.object({
  title: z.string().min(1, "Title is required").max(200),
  type: sessionTypeEnum,
  description: z.string().max(500).optional(),
  roomId: z.string().optional(),
  day: z.number().int().min(1).max(conventionDays, `Day must be between 1 and ${conventionDays}`),
  startTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Must be in HH:mm format"),
  endTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Must be in HH:mm format"),
  isNonConcurrent: z.boolean().default(false),
  moderatorId: z.string().optional(),
  chairId: z.string().optional(),
}).refine((val) => {
  const [startHours, startMins] = val.startTime.split(':').map(Number);
  const [endHours, endMins] = val.endTime.split(':').map(Number);
  const startMinutes = startHours * 60 + startMins;
  const endMinutes = endHours * 60 + endMins;
  return startMinutes < endMinutes;
}, {
  message: "Start time must be before end time",
  path: ["startTime"],
}).refine((val) => {
  const [hours, mins] = val.startTime.split(':').map(Number);
  const startMinutes = hours * 60 + mins;
  return startMinutes >= 6 * 60 && startMinutes <= 22 * 60;
}, {
  message: "Sessions should start between 6:00 AM and 10:00 PM",
  path: ["startTime"],
}).refine((val) => {
  if (val.type === "paper") {
    return val.moderatorId && val.moderatorId.length > 0;
  }
  return true;
}, {
  message: "Moderator is required for paper sessions",
  path: ["moderatorId"],
});

type FormData = z.infer<ReturnType<typeof createFormSchema>>;

interface CreateSessionDialogProps {
  convention: ConventionWithDetails;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateSessionDialog({ convention, open, onOpenChange }: CreateSessionDialogProps) {
  const { toast } = useToast();
  
  const { data: people = [] } = useQuery<Person[]>({
    queryKey: ["/api/conventions", convention.id, "people"],
    enabled: open,
  });

  const { data: rooms = [] } = useQuery<Room[]>({
    queryKey: ["/api/conventions", convention.id, "rooms"],
    enabled: open,
  });
  
  const formSchema = React.useMemo(() => createFormSchema(convention.days || 3), [convention.days]);

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      type: "paper",
      description: "",
      roomId: "",
      day: 1,
      startTime: "09:00",
      endTime: "10:30",
      isNonConcurrent: false,
      moderatorId: "",
      chairId: "",
    },
  });

  const createSession = useMutation({
    mutationFn: async (data: FormData) => {
      // Create session with moderator and chair IDs
      const sessionData = {
        conventionId: convention.id,
        title: data.title,
        type: data.type,
        description: data.description,
        roomId: data.roomId || null,
        day: data.day,
        startTime: data.startTime,
        endTime: data.endTime,
        isNonConcurrent: data.isNonConcurrent,
        moderatorId: data.moderatorId || null,
        chairId: data.chairId || null,
      };
      
      const response = await apiRequest("POST", `/api/conventions/${convention.id}/sessions`, sessionData);
      return await response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", convention.id, "sessions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", convention.id] });
      toast({
        title: "Success",
        description: "Session created successfully",
      });
      form.reset();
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
        description: "Failed to create session. Make sure you've added people to your directory first.",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: FormData) => {
    createSession.mutate(data);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create New Session</DialogTitle>
          <DialogDescription>
            Add a session to your convention schedule
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Session Title *</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="e.g., Medieval Studies Panel" 
                      {...field}
                      data-testid="input-session-title"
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
                  <FormLabel>Session Type *</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger data-testid="select-session-type">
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
                      placeholder="Session description or abstract"
                      {...field}
                      data-testid="input-session-description"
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
                        <SelectTrigger data-testid="select-moderator">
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
                    <FormDescription>
                      {form.watch("type") === "paper" 
                        ? "Required for paper sessions" 
                        : "Optional"}
                    </FormDescription>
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
                        <SelectTrigger data-testid="select-chair">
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
                    <FormDescription>
                      Assists with session logistics
                    </FormDescription>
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
                  <FormLabel>Convention Day *</FormLabel>
                  <Select 
                    onValueChange={(value) => field.onChange(Number(value))} 
                    value={String(field.value)}
                  >
                    <FormControl>
                      <SelectTrigger data-testid="select-session-day">
                        <SelectValue placeholder="Select day..." />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {Array.from({ length: convention.days || 3 }, (_, i) => i + 1).map((day) => (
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
                    <FormLabel>Start Time *</FormLabel>
                    <FormControl>
                      <Input 
                        type="time" 
                        {...field}
                        data-testid="input-session-start-time"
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
                    <FormLabel>End Time *</FormLabel>
                    <FormControl>
                      <Input 
                        type="time" 
                        {...field}
                        data-testid="input-session-end-time"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {form.watch("startTime") && form.watch("endTime") && (() => {
              const start = form.watch("startTime");
              const end = form.watch("endTime");
              const [startH, startM] = start.split(':').map(Number);
              const [endH, endM] = end.split(':').map(Number);
              const duration = (endH * 60 + endM) - (startH * 60 + startM);
              if (duration > 0) {
                const hours = Math.floor(duration / 60);
                const mins = duration % 60;
                const isUnusualDuration = duration < 30 || duration > 180;
                return (
                  <div className="space-y-1">
                    <div 
                      className="text-sm text-muted-foreground" 
                      data-testid="text-session-duration"
                    >
                      Duration: {hours > 0 && `${hours}h `}{mins > 0 && `${mins}m`}
                    </div>
                    {isUnusualDuration && (
                      <div 
                        className="text-sm text-orange-600 dark:text-orange-400 flex items-center gap-1"
                        data-testid="text-duration-warning"
                      >
                        <AlertTriangle className="h-3 w-3" />
                        <span>Unusual duration (typical sessions are 1-3 hours)</span>
                      </div>
                    )}
                  </div>
                );
              }
              return null;
            })()}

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
                      <SelectTrigger data-testid="select-session-room">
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
                      data-testid="checkbox-non-concurrent"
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
                data-testid="button-cancel-session"
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={createSession.isPending}
                data-testid="button-submit-session"
              >
                {createSession.isPending ? "Creating..." : "Create Session"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

