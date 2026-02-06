import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { isUnauthorizedError } from "@/lib/authUtils";
import { conventionTemplates, getTemplate, type ConventionTemplate } from "@/lib/convention-templates";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useLocation } from "wouter";
import * as LucideIcons from "lucide-react";

const formSchema = z.object({
  name: z.string().min(1, "Convention name is required").max(200),
  description: z.string().max(500).optional(),
  days: z.coerce.number().min(1).max(14).default(3),
  concurrentSessions: z.coerce.number().min(1).max(20).default(4),
  roomCapacity: z.coerce.number().min(10).max(10000).default(100),
});

type FormData = z.infer<typeof formSchema>;

interface CreateConventionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateConventionDialog({ open, onOpenChange }: CreateConventionDialogProps) {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [selectedTemplate, setSelectedTemplate] = useState<string>("blank");
  const [showForm, setShowForm] = useState(false);
  
  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      description: "",
      days: 3,
      concurrentSessions: 4,
      roomCapacity: 100,
    },
  });

  const handleTemplateSelect = (templateId: string) => {
    setSelectedTemplate(templateId);
    const template = getTemplate(templateId);
    if (template) {
      form.setValue("days", template.config.days);
      form.setValue("concurrentSessions", template.config.concurrentSessions);
      form.setValue("roomCapacity", template.config.roomCapacity);
    }
    setShowForm(true);
  };

  const handleBack = () => {
    setShowForm(false);
  };

  const handleDialogChange = (open: boolean) => {
    if (!open) {
      setShowForm(false);
      setSelectedTemplate("blank");
      form.reset();
    }
    onOpenChange(open);
  };

  const createConvention = useMutation({
    mutationFn: async (data: FormData) => {
      const response = await apiRequest("POST", "/api/conventions", data);
      return await response.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions"] });
      toast({
        title: "Success",
        description: "Convention created successfully",
      });
      form.reset();
      onOpenChange(false);
      // Navigate to the new convention
      setLocation(`/convention/${data.id}`);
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
        description: "Failed to create convention",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: FormData) => {
    createConvention.mutate(data);
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Create New Convention</DialogTitle>
          <DialogDescription>
            {!showForm 
              ? "Choose a template to get started quickly" 
              : "Configure your convention settings"}
          </DialogDescription>
        </DialogHeader>

        {!showForm ? (
          <div className="space-y-3">
            {conventionTemplates.map((template) => {
              const IconComponent = (LucideIcons as any)[template.icon] || LucideIcons.FileText;
              return (
                <Card
                  key={template.id}
                  className="p-4 cursor-pointer hover-elevate active-elevate-2"
                  onClick={() => handleTemplateSelect(template.id)}
                  data-testid={`template-${template.id}`}
                >
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-md bg-primary/10">
                      <IconComponent className="h-5 w-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium text-sm">{template.name}</h3>
                      <p className="text-xs text-muted-foreground mt-1">{template.description}</p>
                      <div className="flex gap-3 mt-2 text-xs text-muted-foreground">
                        <span>{template.config.days} days</span>
                        <span>•</span>
                        <span>{template.config.concurrentSessions} tracks</span>
                        <span>•</span>
                        <span>{template.config.roomCapacity} capacity</span>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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
                      data-testid="input-convention-name"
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
                  <FormLabel>Description (Optional)</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Brief description of your convention..."
                      {...field}
                      data-testid="input-convention-description"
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
                        data-testid="input-convention-days"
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
                        data-testid="input-convention-concurrent"
                      />
                    </FormControl>
                    <FormDescription className="text-xs">Max parallel tracks</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="roomCapacity"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Default Room Capacity</FormLabel>
                  <FormControl>
                    <Input 
                      type="number" 
                      min="10" 
                      max="10000"
                      {...field}
                      data-testid="input-convention-capacity"
                    />
                  </FormControl>
                  <FormDescription className="text-xs">
                    Typical room size for sessions
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleBack}
                  data-testid="button-back"
                >
                  Back
                </Button>
                <Button 
                  type="submit" 
                  disabled={createConvention.isPending}
                  data-testid="button-submit-create"
                >
                  {createConvention.isPending ? "Creating..." : "Create Convention"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}
