import type { PlanningSettings } from "@shared/schema";

export interface CapacityCalculation {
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
  sessionBreakdown: {
    type: string;
    count: number;
    percentage: number;
  }[];
  perDayMetrics: {
    day: number;
    availableSlots: number;
    concurrentCapacity: number;
    recommendedSessions: number;
    utilizationPercent: number;
  }[];
}

interface TimeSlotInfo {
  day: number;
  maxConcurrentSessions: number;
}

interface RoomInfo {
  type: "concurrent" | "single-event";
}

export function calculateCapacity(
  settings: PlanningSettings,
  timeSlots: TimeSlotInfo[],
  rooms: RoomInfo[]
): CapacityCalculation {
  const overflowRooms = settings.supply.overflowRooms || 0;
  const concurrentPresentationsPerRoom = settings.paperDemand.concurrentPresentationsPerRoom || 1;
  const effectivePapersPerSession = settings.paperDemand.averagePapersPerSession / concurrentPresentationsPerRoom;
  
  const paperSessionsNeeded = settings.paperDemand.totalPapers > 0
    ? Math.ceil(settings.paperDemand.totalPapers / effectivePapersPerSession)
    : 0;

  const roundtableSessionsNeeded = settings.sessionDemand.roundtableSessions.totalExpected;
  const totalSessionsNeeded = paperSessionsNeeded + roundtableSessionsNeeded;

  let totalRoomSlots = 0;
  let peakConcurrentSessions = 0;
  const perDayMetrics: CapacityCalculation["perDayMetrics"] = [];
  
  const numDays = settings.supply.dailyCapacityOverrides.length;

  for (const dayConfig of settings.supply.dailyCapacityOverrides) {
    const dayAvailableRooms = dayConfig.availableRooms + overflowRooms;
    const daySlotsCount = dayConfig.slots.length;
    
    let dayRoomSlots = 0;
    let maxConcurrentForDay = 0;

    for (const slot of dayConfig.slots) {
      const slotConcurrency = Math.min(
        slot.targetConcurrentSessions,
        dayAvailableRooms
      );
      dayRoomSlots += slotConcurrency;
      maxConcurrentForDay = Math.max(maxConcurrentForDay, slotConcurrency);
    }

    totalRoomSlots += dayRoomSlots;
    peakConcurrentSessions = Math.max(peakConcurrentSessions, maxConcurrentForDay);
    
    const evenDistributionSessions = totalSessionsNeeded > 0 
      ? Math.floor(totalSessionsNeeded / numDays) 
      : 0;
    const recommendedForDay = Math.min(dayRoomSlots, evenDistributionSessions);

    perDayMetrics.push({
      day: dayConfig.day,
      availableSlots: daySlotsCount,
      concurrentCapacity: maxConcurrentForDay,
      recommendedSessions: recommendedForDay,
      utilizationPercent: dayRoomSlots > 0
        ? Math.round((recommendedForDay / dayRoomSlots) * 100)
        : 0,
    });
  }

  perDayMetrics.sort((a, b) => a.day - b.day);

  const maxDayAvailableRooms = Math.max(
    ...settings.supply.dailyCapacityOverrides.map(d => d.availableRooms)
  ) + overflowRooms;
  
  const minimumRoomsRequired = peakConcurrentSessions;

  const availableRoomSlots = totalRoomSlots;
  const roomUtilizationPercent = availableRoomSlots > 0
    ? Math.round((totalSessionsNeeded / availableRoomSlots) * 100)
    : 0;

  const feasibilityMessages: string[] = [];
  let feasibilityStatus: CapacityCalculation["feasibilityStatus"] = "feasible";

  if (totalSessionsNeeded === 0) {
    feasibilityMessages.push("No sessions configured yet - enter your paper and roundtable counts to begin planning");
    feasibilityStatus = "warnings";
  } else if (totalSessionsNeeded > availableRoomSlots) {
    const shortfall = totalSessionsNeeded - availableRoomSlots;
    feasibilityMessages.push(
      `Over capacity by ${shortfall} sessions: ${totalSessionsNeeded} needed but only ${availableRoomSlots} room slots available`
    );
    if (overflowRooms === 0) {
      feasibilityMessages.push("Consider adding overflow rooms or reducing session count");
    }
    feasibilityStatus = "over-capacity";
  } else if (roomUtilizationPercent > 95) {
    feasibilityMessages.push(
      `High utilization (${roomUtilizationPercent}%) - consider adding overflow rooms for flexibility`
    );
    feasibilityStatus = "warnings";
  } else if (roomUtilizationPercent > 85) {
    feasibilityMessages.push(
      `Good utilization (${roomUtilizationPercent}%) - your plan efficiently uses available rooms`
    );
  }

  if (feasibilityStatus === "feasible" && feasibilityMessages.length === 0) {
    const avgRooms = Math.round(
      settings.supply.dailyCapacityOverrides.reduce((sum, d) => sum + d.availableRooms, 0) / numDays
    );
    feasibilityMessages.push(
      `Your convention fits comfortably with an average of ${avgRooms} rooms per day (${roomUtilizationPercent}% utilization)`
    );
  }

  const sessionBreakdown: CapacityCalculation["sessionBreakdown"] = [];
  
  if (paperSessionsNeeded > 0) {
    sessionBreakdown.push({
      type: "paper",
      count: paperSessionsNeeded,
      percentage: totalSessionsNeeded > 0
        ? Math.round((paperSessionsNeeded / totalSessionsNeeded) * 100)
        : 0,
    });
  }

  if (roundtableSessionsNeeded > 0) {
    sessionBreakdown.push({
      type: "roundtable",
      count: roundtableSessionsNeeded,
      percentage: totalSessionsNeeded > 0
        ? Math.round((roundtableSessionsNeeded / totalSessionsNeeded) * 100)
        : 0,
    });
  }

  return {
    totalSessionsNeeded,
    paperSessionsNeeded,
    roundtableSessionsNeeded,
    peakConcurrentSessions,
    minimumRoomsRequired,
    totalRoomSlots,
    availableRoomSlots,
    roomUtilizationPercent,
    feasibilityStatus,
    feasibilityMessages,
    sessionBreakdown,
    perDayMetrics,
  };
}
