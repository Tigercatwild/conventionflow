import { useMutation } from "@tanstack/react-query";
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
import { Button } from "@/components/ui/button";
import { Copy } from "lucide-react";
import type { ConventionWithDetails } from "@shared/schema";
import { sessionTypeEnum } from "@shared/schema";

const SESSION_TYPE_LABELS: Record<string, string> = {
  paper: "Paper Session",
  poster: "Poster Session",
  workshop: "Workshop",
  keynote: "Keynote",
  ceremony: "Ceremony",
  plenary: "Plenary",
  roundtable: "Roundtable",
};

const createFormSchema = (conventionDays: number) => z.object({
  count: z.number().int().min(1, "Must create at least 1 session").max(50, "Maximum 50 sessions at once"),
  baseTitle: z.string().min(1, "Base title is required").max(150),
  letterPrefix: z.string().min(1, "Letter prefix is required").max(5),
  startNumber: z.number().int().min(0, "Start number must be 0 or greater"),
  type: sessionTypeEnum,
  day: z.number().int().min(1).max(conventionDays, `Day must be between 1 and ${conventionDays}`),
  startTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Must be in HH:mm format"),
  endTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Must be in HH:mm format"),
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
});

type FormData = z.infer<ReturnType<typeof createFormSchema>>;

interface BulkCreateSessionsDialogProps {
  convention: ConventionWithDetails;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function BulkCreateSessionsDialog({ convention, open, onOpenChange }: BulkCreateSessionsDialogProps) {
  const { toast } = useToast();
  
  const formSchema = createFormSchema(convention.days || 3);

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      count: 5,
      baseTitle: "Session",
      letterPrefix: "A",
      startNumber: 1,
      type: "paper",
      day: 1,
      startTime: "09:00",
      endTime: "10:30",
    },
  });

  const bulkCreateSessions = useMutation({
    mutationFn: async (data: FormData) => {
      const response = await apiRequest("POST", `/api/conventions/${convention.id}/sessions/bulk-create`, {
        count: data.count,
        baseTitle: data.baseTitle,
        letterPrefix: data.letterPrefix,
        startNumber: data.startNumber,
        type: data.type,
        day: data.day,
        startTime: data.startTime,
        endTime: data.endTime,
      });
      return await response.json();
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", convention.id, "sessions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", convention.id] });
      toast({
        title: "Success",
        description: `Created ${result.created} sessions successfully`,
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
        return;
      }
      toast({
        title: "Error",
        description: "Failed to create sessions",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: FormData) => {
    bulkCreateSessions.mutate(data);
  };

  const watchedType = form.watch("type");
  const watchedBaseTitle = form.watch("baseTitle");
  const watchedLetterPrefix = form.watch("letterPrefix");
  const watchedStartNumber = form.watch("startNumber");
  const watchedCount = form.watch("count");
  
  const formatSessionTitle = (index: number) => {
    const num = (watchedStartNumber || 1) + index;
    const paddedNum = num.toString().padStart(2, '0');
    return `${watchedBaseTitle} ${watchedLetterPrefix}-${paddedNum}`;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Copy className="w-5 h-5" />
            Create Multiple Sessions
          </DialogTitle>
          <DialogDescription>
            Quickly create multiple concurrent sessions with default names. You can edit each session individually afterward.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="count"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Number of Sessions *</FormLabel>
                    <FormControl>
                      <Input 
                        type="number"
                        min={1}
                        max={50}
                        {...field}
                        onChange={(e) => field.onChange(parseInt(e.target.value) || 1)}
                        data-testid="input-session-count"
                      />
                    </FormControl>
                    <FormDescription>1-50 sessions</FormDescription>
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
                        <SelectTrigger data-testid="select-bulk-session-type">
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
            </div>

            <div className="grid grid-cols-3 gap-3">
              <FormField
                control={form.control}
                name="baseTitle"
                render={({ field }) => (
                  <FormItem className="col-span-1">
                    <FormLabel>Base Title *</FormLabel>
                    <FormControl>
                      <Input 
                        placeholder="e.g., Session" 
                        {...field}
                        data-testid="input-base-title"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="letterPrefix"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Letter *</FormLabel>
                    <FormControl>
                      <Input 
                        placeholder="A" 
                        maxLength={5}
                        {...field}
                        data-testid="input-letter-prefix"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="startNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Start #</FormLabel>
                    <FormControl>
                      <Input 
                        type="number"
                        min={0}
                        placeholder="1"
                        {...field}
                        onChange={(e) => field.onChange(parseInt(e.target.value) || 1)}
                        data-testid="input-start-number"
                      />
                    </FormControl>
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
                  <FormLabel>Day *</FormLabel>
                  <Select 
                    onValueChange={(value) => field.onChange(parseInt(value))} 
                    value={field.value?.toString()}
                  >
                    <FormControl>
                      <SelectTrigger data-testid="select-bulk-day">
                        <SelectValue placeholder="Select day" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {Array.from({ length: convention.days || 3 }, (_, i) => (
                        <SelectItem key={i + 1} value={(i + 1).toString()}>
                          Day {i + 1}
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
                        data-testid="input-bulk-start-time"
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
                        data-testid="input-bulk-end-time"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Preview */}
            <div className="p-3 bg-muted rounded-md">
              <p className="text-sm font-medium mb-2">Preview:</p>
              <p className="text-sm text-muted-foreground">
                This will create <span className="font-semibold">{watchedCount}</span> {SESSION_TYPE_LABELS[watchedType] || watchedType} sessions:
              </p>
              <ul className="text-sm text-muted-foreground mt-1 list-disc list-inside">
                {Array.from({ length: Math.min(watchedCount || 0, 3) }, (_, i) => (
                  <li key={i}>{formatSessionTitle(i)}</li>
                ))}
                {(watchedCount || 0) > 3 && <li>...and {watchedCount - 3} more</li>}
              </ul>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={bulkCreateSessions.isPending}
                data-testid="button-bulk-create-sessions"
              >
                {bulkCreateSessions.isPending ? "Creating..." : `Create ${watchedCount} Sessions`}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
