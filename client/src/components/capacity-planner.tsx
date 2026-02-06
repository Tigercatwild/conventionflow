import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Calculator, CheckCircle2, AlertCircle, Settings, ChevronDown, Plus, Trash2, Calendar } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { ConventionWithDetails, PlanningSettings } from "@shared/schema";
import { planningSettingsSchema, DEFAULT_PLANNING_SETTINGS } from "@shared/schema";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, ResponsiveContainer } from "recharts";

interface CapacityPlannerProps {
  convention: ConventionWithDetails;
}

interface CapacityResponse {
  calculations: {
    totalSessionsNeeded: number;
    paperSessionsNeeded: number;
    roundtableSessionsNeeded: number;
    peakConcurrentSessions: number;
    minimumRoomsRequired: number;
    totalRoomSlots: number;
    availableRoomSlots: number;
    roomUtilizationPercent: number;
    feasibilityStatus: "feasible" | "over-capacity" | "warnings";
    feasibilityMessages: string[];
    sessionBreakdown: Array<{type: string; count: number; percentage: number}>;
    perDayMetrics: Array<{
      day: number;
      availableSlots: number;
      concurrentCapacity: number;
      recommendedSessions: number;
      utilizationPercent: number;
    }>;
  };
  planningSettings: PlanningSettings;
}

export function CapacityPlanner({ convention }: CapacityPlannerProps) {
  const { toast } = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [expandedDays, setExpandedDays] = useState<Set<number>>(new Set());

  const { data: capacityData, isLoading, refetch } = useQuery<CapacityResponse>({
    queryKey: ["/api/conventions", convention.id, "capacity"],
  });

  const form = useForm<PlanningSettings>({
    resolver: zodResolver(planningSettingsSchema),
    defaultValues: DEFAULT_PLANNING_SETTINGS,
  });

  useEffect(() => {
    if (capacityData?.planningSettings) {
      const settings = capacityData.planningSettings;
      
      const existingOverrides = settings.supply.dailyCapacityOverrides || [];
      
      const allDaysOverrides = Array.from({ length: convention.days }, (_, i) => {
        const day = i + 1;
        const existing = existingOverrides.find(o => o.day === day);
        
        if (existing) {
          // Ensure existing override has valid slots array
          return {
            ...existing,
            slots: existing.slots && existing.slots.length > 0 
              ? existing.slots 
              : [
                  { label: "Morning Session", targetConcurrentSessions: 3 },
                  { label: "Afternoon Session", targetConcurrentSessions: 3 },
                ],
          };
        }
        
        return {
          day,
          availableRooms: 0,
          sessionLengthMinutes: 90,
          slots: [
            { label: "Morning Session", targetConcurrentSessions: 3 },
            { label: "Afternoon Session", targetConcurrentSessions: 3 },
          ],
        };
      });
      
      const updatedSettings = {
        ...settings,
        supply: {
          ...settings.supply,
          dailyCapacityOverrides: allDaysOverrides,
        },
      };
      
      form.reset(updatedSettings);
      setExpandedDays(new Set(allDaysOverrides.map(o => o.day)));
    }
  }, [capacityData, convention.days, form]);

  const updateSettings = useMutation({
    mutationFn: async (data: PlanningSettings) => {
      await apiRequest("PATCH", `/api/conventions/${convention.id}/planning-settings`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conventions", convention.id, "capacity"] });
      toast({
        title: "Success",
        description: "Planning settings updated successfully",
      });
      setIsEditing(false);
      refetch();
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update planning settings",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: PlanningSettings) => {
    const cleanedData = {
      ...data,
      supply: {
        ...data.supply,
        dailyCapacityOverrides: data.supply.dailyCapacityOverrides?.filter(
          override => override.slots && override.slots.length > 0
        ) || []
      }
    };
    updateSettings.mutate(cleanedData);
  };

  const calculations = capacityData?.calculations;

  const { fields: overrideFields, append: appendOverride, remove: removeOverride } = useFieldArray({
    control: form.control,
    name: "supply.dailyCapacityOverrides",
  });

  const toggleDay = (day: number) => {
    const newExpanded = new Set(expandedDays);
    if (newExpanded.has(day)) {
      newExpanded.delete(day);
    } else {
      newExpanded.add(day);
    }
    setExpandedDays(newExpanded);
  };

  const addDayOverride = (day: number) => {
    const existingIndex = overrideFields.findIndex((o: any) => o.day === day);
    
    if (existingIndex === -1) {
      appendOverride({
        day,
        availableRooms: 0,
        sessionLengthMinutes: 90,
        slots: [
          { label: "Morning Session", targetConcurrentSessions: 3 },
          { label: "Afternoon Session", targetConcurrentSessions: 3 },
        ]
      });
      setExpandedDays(new Set(expandedDays).add(day));
    }
  };

  const removeDayOverride = (day: number) => {
    const index = overrideFields.findIndex((o: any) => o.day === day);
    if (index !== -1) {
      removeOverride(index);
    }
  };

  if (isLoading) {
    return (
      <div className="text-center py-12">
        <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
        <p className="text-muted-foreground">Loading capacity calculator...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground mb-2">Convention Room Calculator</h2>
          <p className="text-muted-foreground">
            Plan your convention capacity and validate feasibility
          </p>
        </div>
        <Button
          variant={isEditing ? "outline" : "default"}
          onClick={() => setIsEditing(!isEditing)}
          data-testid="button-toggle-edit"
        >
          <Settings className="w-4 h-4 mr-2" />
          {isEditing ? "Cancel" : "Configure"}
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="w-5 h-5" />
              Convention Details
            </CardTitle>
            <CardDescription>
              Configure your convention parameters and paper demand
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <div className="space-y-4">
                  <h3 className="font-semibold text-foreground">Basic Information</h3>
                  
                  <div className="space-y-2">
                    <Label>Convention Days</Label>
                    <div className="text-2xl font-bold">{convention.days}</div>
                    <p className="text-sm text-muted-foreground">
                      Configure rooms, time slots, and session length for each day below
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-foreground flex items-center gap-2">
                      <Calendar className="w-4 h-4" />
                      Day-by-Day Configuration
                    </h3>
                    <Badge variant="default">Required</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Configure available rooms, session length, and time slots for each day.
                  </p>

                    <div className="space-y-2">
                      {(() => {
                        const dayToIndexMap = new Map<number, number>();
                        overrideFields.forEach((field: any, index: number) => {
                          dayToIndexMap.set(field.day, index);
                        });
                        
                        return Array.from({ length: convention.days }, (_, i) => i + 1).map((day) => {
                          const overrideIndex = dayToIndexMap.get(day) ?? -1;
                          const hasOverride = overrideIndex !== -1;
                          const dayOverride = hasOverride ? overrideFields[overrideIndex] : null;

                          return (
                            <Card key={day} className="border-2">
                              <CardHeader className="py-3 px-4">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => toggleDay(day)}
                                      data-testid={`button-toggle-day-${day}`}
                                    >
                                      <ChevronDown className={`w-4 h-4 transition-transform ${expandedDays.has(day) ? 'rotate-180' : ''}`} />
                                    </Button>
                                    <div>
                                      <div className="font-semibold">Day {day}</div>
                                      <div className="text-xs text-muted-foreground">
                                        {(dayOverride as any)?.availableRooms || 0} rooms, {(dayOverride as any)?.slots?.length || 0} slots, {(dayOverride as any)?.sessionLengthMinutes || 90}min
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </CardHeader>
                              {expandedDays.has(day) && (
                                <CardContent className="pt-0 px-4 pb-4">
                                  <DayOverrideEditor
                                    key={`day-${day}-${(dayOverride as any)?.slots?.length || 0}-${JSON.stringify((dayOverride as any)?.slots || [])}`}
                                    day={day}
                                    overrideIndex={overrideIndex}
                                    form={form}
                                    isEditing={isEditing}
                                  />
                                </CardContent>
                              )}
                            </Card>
                          );
                        });
                      })()}
                    </div>
                </div>

                <div className="space-y-4">
                  <h3 className="font-semibold text-foreground">Paper Presentations</h3>
                  
                  <FormField
                    control={form.control}
                    name="paperDemand.totalPapers"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Total Papers</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            {...field}
                            onChange={(e) => field.onChange(Number(e.target.value))}
                            disabled={!isEditing}
                            data-testid="input-total-papers"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="paperDemand.averagePapersPerSession"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Papers per Session</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            {...field}
                            onChange={(e) => field.onChange(Number(e.target.value))}
                            disabled={!isEditing}
                            data-testid="input-papers-per-session"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="paperDemand.concurrentPresentationsPerRoom"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Papers per Room (concurrent presentations)</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            {...field}
                            onChange={(e) => field.onChange(Number(e.target.value))}
                            disabled={!isEditing}
                            data-testid="input-papers-per-room"
                          />
                        </FormControl>
                        <FormDescription>
                          Number of papers presented simultaneously in one room
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="space-y-4">
                  <h3 className="font-semibold text-foreground">Roundtable Sessions</h3>
                  
                  <FormField
                    control={form.control}
                    name="sessionDemand.roundtableSessions.totalExpected"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Total Roundtable Sessions</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            {...field}
                            onChange={(e) => field.onChange(Number(e.target.value))}
                            disabled={!isEditing}
                            data-testid="input-roundtable-sessions"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {isEditing && (
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        form.reset(capacityData?.planningSettings);
                        setIsEditing(false);
                      }}
                      data-testid="button-cancel-settings"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={updateSettings.isPending}
                      data-testid="button-save-settings"
                    >
                      {updateSettings.isPending ? "Saving..." : "Save & Calculate"}
                    </Button>
                  </div>
                )}
              </form>
            </Form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calculator className="w-5 h-5" />
              Results
            </CardTitle>
            <CardDescription>
              Feasibility analysis and capacity metrics
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {calculations && (
              <>
                <div className={`p-4 rounded-lg border-2 ${
                  calculations.feasibilityStatus === "feasible"
                    ? "bg-green-50 dark:bg-green-950/30 border-green-500"
                    : calculations.feasibilityStatus === "over-capacity"
                    ? "bg-red-50 dark:bg-red-950/30 border-red-500"
                    : "bg-yellow-50 dark:bg-yellow-950/30 border-yellow-500"
                }`} data-testid="feasibility-status">
                  <div className="flex items-start gap-3">
                    {calculations.feasibilityStatus === "feasible" ? (
                      <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1">
                      <div className="font-semibold mb-1">
                        {calculations.feasibilityStatus === "feasible" ? "Feasible" : 
                         calculations.feasibilityStatus === "over-capacity" ? "Over Capacity" : "Warnings"}
                      </div>
                      {calculations.feasibilityMessages.map((msg, idx) => (
                        <p key={idx} className="text-sm">{msg}</p>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center p-4 bg-primary/5 rounded-lg">
                    <div className="text-3xl font-bold text-primary">
                      {calculations.roomUtilizationPercent}%
                    </div>
                    <div className="text-sm text-muted-foreground mt-1">
                      Room Utilization
                    </div>
                  </div>

                  <div className="text-center p-4 bg-muted rounded-lg">
                    <div className="text-3xl font-bold text-foreground">
                      {calculations.minimumRoomsRequired}
                    </div>
                    <div className="text-sm text-muted-foreground mt-1">
                      Minimum Rooms Needed
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="font-semibold text-sm">Session Capacity Overview</h4>
                  <ChartContainer
                    config={{
                      maxSessions: {
                        label: "Max Sessions",
                        color: "hsl(142 71% 45%)",
                      },
                      paperSessions: {
                        label: "Paper Sessions",
                        color: "hsl(var(--primary))",
                      },
                      roundtableSessions: {
                        label: "Roundtable Sessions",
                        color: "hsl(24 70% 50%)",
                      },
                    }}
                    className="h-[250px]"
                  >
                    <BarChart
                      data={[
                        {
                          category: "Max Sessions",
                          value: calculations.availableRoomSlots,
                          fill: "hsl(142 71% 45%)",
                        },
                        {
                          category: "Paper Sessions",
                          value: calculations.paperSessionsNeeded,
                          fill: "hsl(var(--primary))",
                        },
                        {
                          category: "Roundtable Sessions",
                          value: calculations.roundtableSessionsNeeded,
                          fill: "hsl(24 70% 50%)",
                        },
                      ]}
                      margin={{ top: 20, right: 20, bottom: 60, left: 20 }}
                      data-testid="chart-capacity-usage"
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis 
                        dataKey="category" 
                        angle={-45}
                        textAnchor="end"
                        height={80}
                      />
                      <YAxis />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Bar dataKey="value" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ChartContainer>
                  <div className="flex justify-center gap-4 text-xs text-muted-foreground flex-wrap">
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: "hsl(142 71% 45%)" }}></div>
                      <span>Max Sessions ({calculations.availableRoomSlots})</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-3 rounded-sm bg-primary"></div>
                      <span>Paper Sessions ({calculations.paperSessionsNeeded})</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: "hsl(24 70% 50%)" }}></div>
                      <span>Roundtable Sessions ({calculations.roundtableSessionsNeeded})</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Total Sessions</span>
                    <span className="font-semibold">{calculations.totalSessionsNeeded} sessions</span>
                  </div>
                </div>

                {calculations.sessionBreakdown.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="font-semibold text-sm">Session Breakdown</h4>
                    {calculations.sessionBreakdown.map((item) => (
                      <div key={item.type} className="flex justify-between items-center text-sm">
                        <span className="text-muted-foreground capitalize">{item.type} Sessions:</span>
                        <span className="font-medium">{item.count} sessions</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function DayOverrideEditor({ day, overrideIndex, form, isEditing }: { day: number; overrideIndex: number; form: any; isEditing: boolean }) {
  if (overrideIndex === -1) return null;

  const { fields: slotFields, append, remove } = useFieldArray({
    control: form.control,
    name: `supply.dailyCapacityOverrides.${overrideIndex}.slots` as const,
  });

  const addSlot = () => {
    append({ label: `Slot ${slotFields.length + 1}`, targetConcurrentSessions: 1 });
  };

  return (
    <div className="space-y-4">
      <FormField
        control={form.control}
        name={`supply.dailyCapacityOverrides.${overrideIndex}.day`}
        render={({ field }) => (
          <input type="hidden" {...field} value={day} />
        )}
      />
      
      <div className="grid grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name={`supply.dailyCapacityOverrides.${overrideIndex}.availableRooms`}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Available Rooms</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  type="number"
                  min={0}
                  disabled={!isEditing}
                  onChange={(e) => field.onChange(e.target.value === '' ? 0 : parseInt(e.target.value, 10))}
                  data-testid={`input-day-${day}-available-rooms`}
                />
              </FormControl>
              <FormDescription>Rooms available on this day</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        
        <FormField
          control={form.control}
          name={`supply.dailyCapacityOverrides.${overrideIndex}.sessionLengthMinutes`}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Session Length (min)</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  type="number"
                  min={15}
                  disabled={!isEditing}
                  onChange={(e) => field.onChange(e.target.value === '' ? 90 : parseInt(e.target.value, 10))}
                  data-testid={`input-day-${day}-session-length`}
                />
              </FormControl>
              <FormDescription>Length per session on this day</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      
      <div className="space-y-2">
        <Label className="text-sm font-semibold">Time Slots</Label>
        <p className="text-xs text-muted-foreground">Configure time slots and concurrent sessions for this day</p>
      
      {slotFields.map((slot, slotIndex) => (
        <div key={slot.id} className="flex gap-2 items-start">
          <FormField
            control={form.control}
            name={`supply.dailyCapacityOverrides.${overrideIndex}.slots.${slotIndex}.label`}
            render={({ field }) => (
              <FormItem className="flex-1">
                <FormControl>
                  <Input
                    {...field}
                    placeholder={`Slot ${slotIndex + 1}`}
                    disabled={!isEditing}
                    data-testid={`input-day-${day}-slot-${slotIndex}-label`}
                  />
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name={`supply.dailyCapacityOverrides.${overrideIndex}.slots.${slotIndex}.targetConcurrentSessions`}
            render={({ field }) => (
              <FormItem className="w-32">
                <FormControl>
                  <Input
                    {...field}
                    type="number"
                    placeholder="Concurrent"
                    min={0}
                    disabled={!isEditing}
                    onChange={(e) => field.onChange(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                    data-testid={`input-day-${day}-slot-${slotIndex}-concurrent`}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {isEditing && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => remove(slotIndex)}
                    disabled={slotFields.length === 1}
                    data-testid={`button-remove-day-${day}-slot-${slotIndex}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </span>
              </TooltipTrigger>
              {slotFields.length === 1 && (
                <TooltipContent>
                  <p>Cannot remove the last slot. Use "Remove Day" button instead.</p>
                </TooltipContent>
              )}
            </Tooltip>
          )}
        </div>
      ))}

      {isEditing && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addSlot}
          className="w-full"
          data-testid={`button-add-slot-day-${day}`}
        >
          <Plus className="w-4 h-4 mr-1" />
          Add Time Slot
        </Button>
      )}
      </div>
    </div>
  );
}
