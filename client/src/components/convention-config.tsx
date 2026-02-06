import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { isUnauthorizedError } from "@/lib/authUtils";
import { Card } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import type { ConventionWithDetails } from "@shared/schema";
import { Save, Calendar } from "lucide-react";

const formSchema = z.object({
  name: z.string().min(1, "Convention name is required").max(200),
  description: z.string().max(500).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  days: z.coerce.number().min(1).max(14),
  concurrentSessions: z.coerce.number().min(1).max(20),
  roomCapacity: z.coerce.number().min(10).max(10000),
});

type FormData = z.infer<typeof formSchema>;

interface ConventionConfigProps {
  convention: ConventionWithDetails;
}

export function ConventionConfig({ convention }: ConventionConfigProps) {
  const { toast } = useToast();
  
  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: convention.name,
      description: convention.description || "",
      startDate: convention.startDate || "",
      endDate: convention.endDate || "",
      days: convention.days,
      concurrentSessions: convention.concurrentSessions,
      roomCapacity: convention.roomCapacity || 100,
    },
  });

  const updateConvention = useMutation({
    mutationFn: async (data: FormData) => {
      // Keep dates as strings - no timezone conversion
      const payload = {
        ...data,
        startDate: data.startDate && data.startDate.trim() ? data.startDate : null,
        endDate: data.endDate && data.endDate.trim() ? data.endDate : null,
      };
      await apiRequest("PATCH", `/api/conventions/${convention.id}`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", convention.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/conventions"] });
      toast({
        title: "Success",
        description: "Convention updated successfully",
      });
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
        description: "Failed to update convention",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: FormData) => {
    updateConvention.mutate(data);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground mb-2">Convention Settings</h2>
        <p className="text-muted-foreground">
          Configure your convention details and parameters
        </p>
      </div>

      <Card className="p-6">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Convention Name</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="e.g., International AI Conference 2024" 
                      {...field}
                      data-testid="input-name"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Brief description of your convention..."
                      {...field}
                      data-testid="input-description"
                      rows={3}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid md:grid-cols-2 gap-6">
              <FormField
                control={form.control}
                name="startDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Start Date</FormLabel>
                    <FormControl>
                      <Input 
                        type="date"
                        {...field}
                        data-testid="input-start-date"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="endDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>End Date</FormLabel>
                    <FormControl>
                      <Input 
                        type="date"
                        {...field}
                        data-testid="input-end-date"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              <FormField
                control={form.control}
                name="days"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Number of Days</FormLabel>
                    <FormControl>
                      <Input 
                        type="number" 
                        min="1" 
                        max="14"
                        {...field}
                        data-testid="input-days"
                      />
                    </FormControl>
                    <FormDescription className="text-xs">1-14 days</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="concurrentSessions"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Concurrent Sessions</FormLabel>
                    <FormControl>
                      <Input 
                        type="number" 
                        min="1" 
                        max="20"
                        {...field}
                        data-testid="input-concurrent"
                      />
                    </FormControl>
                    <FormDescription className="text-xs">Max parallel tracks</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="roomCapacity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Room Capacity</FormLabel>
                    <FormControl>
                      <Input 
                        type="number" 
                        min="10" 
                        max="10000"
                        {...field}
                        data-testid="input-capacity"
                      />
                    </FormControl>
                    <FormDescription className="text-xs">Default room size</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="flex items-center gap-4 pt-4">
              <Button 
                type="submit" 
                disabled={updateConvention.isPending}
                data-testid="button-save-config"
              >
                <Save className="w-4 h-4 mr-2" />
                {updateConvention.isPending ? "Saving..." : "Save Changes"}
              </Button>
              {form.formState.isDirty && (
                <p className="text-sm text-muted-foreground">You have unsaved changes</p>
              )}
            </div>
          </form>
        </Form>
      </Card>

      <Card className="p-6 bg-muted/30">
        <div className="flex items-start gap-4">
          <Calendar className="w-6 h-6 text-primary flex-shrink-0 mt-0.5" />
          <div>
            <h3 className="font-semibold text-foreground mb-2">Quick Stats</h3>
            <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground">Duration</p>
                <p className="text-lg font-semibold text-foreground">{convention.days} days</p>
              </div>
              <div>
                <p className="text-muted-foreground">Max Concurrent</p>
                <p className="text-lg font-semibold text-foreground">{convention.concurrentSessions} tracks</p>
              </div>
              <div>
                <p className="text-muted-foreground">Sessions</p>
                <p className="text-lg font-semibold text-foreground">{convention.sessionCount || 0}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Papers</p>
                <p className="text-lg font-semibold text-foreground">{convention.paperCount || 0}</p>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
