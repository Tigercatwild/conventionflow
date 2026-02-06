import { addDays, format } from "date-fns";
import type { SessionWithPapers } from "@shared/schema";

/**
 * Natural alphanumeric sort comparator for session titles
 * Handles cases like "Session A-01", "Session A-10" correctly
 */
export function naturalSort(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * Sort sessions by title using natural alphanumeric ordering
 */
export function sortSessionsByTitle<T extends { title: string }>(sessions: T[]): T[] {
  return [...sessions].sort((a, b) => naturalSort(a.title, b.title));
}

export interface TimeBlock {
  startTime: string; // HH:mm format
  endTime: string;   // HH:mm format
  startMinutes: number; // Minutes from midnight (for sorting)
  endMinutes: number;   // Minutes from midnight
  sessions: SessionWithPapers[];
  label: string; // Human-readable like "9:00 AM - 10:30 AM"
}

export interface DaySchedule {
  day: number;
  dateLabel: string; // Human-readable like "Day 1 • Monday, Mar 15"
  blocks: TimeBlock[];
}

/**
 * Convert HH:mm time string to minutes from midnight
 */
export function timeToMinutes(time: string): number {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
}

/**
 * Format minutes from midnight to human-readable time (12-hour format)
 */
export function minutesToTimeString(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
  return `${displayHours}:${mins.toString().padStart(2, '0')} ${period}`;
}

/**
 * Convert HH:mm format to 12-hour format (e.g., "13:00" -> "1:00 PM")
 */
export function formatTime12Hour(time: string): string {
  if (!time) return '';
  const [hoursStr, minsStr] = time.split(':');
  const hours = parseInt(hoursStr);
  const mins = parseInt(minsStr);
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
  return `${displayHours}:${minsStr} ${period}`;
}

/**
 * Create a unique key for a time range
 */
function timeRangeKey(startTime: string, endTime: string): string {
  return `${startTime}-${endTime}`;
}

/**
 * Group sessions into time blocks based on their actual start/end times.
 * Sessions with the same start AND end time are concurrent and grouped together.
 */
export function deriveTimeBlocks(
  sessions: SessionWithPapers[],
  conventionStartDate?: string | null
): DaySchedule[] {
  // Filter only scheduled sessions (those with day and times)
  const scheduledSessions = sessions.filter(
    s => s.day != null && s.startTime && s.endTime
  );

  // Group by day
  const byDay: Record<number, SessionWithPapers[]> = {};
  scheduledSessions.forEach(session => {
    const day = session.day!;
    if (!byDay[day]) byDay[day] = [];
    byDay[day].push(session);
  });

  // Convert to DaySchedule array
  const daySchedules: DaySchedule[] = [];

  Object.keys(byDay).forEach(dayStr => {
    const day = Number(dayStr);
    const daySessions = byDay[day];

    // Calculate date label
    let dateLabel = `Day ${day}`;
    if (conventionStartDate) {
      try {
        // Extract date portion (handles both "YYYY-MM-DD" and "YYYY-MM-DDTHH:mm:ssZ" formats)
        const dateOnlyStr = conventionStartDate.split('T')[0];
        const [year, month, dayOfMonth] = dateOnlyStr.split('-').map(Number);
        
        // Validate parsed values
        if (isNaN(year) || isNaN(month) || isNaN(dayOfMonth)) {
          throw new Error('Invalid date components');
        }
        
        // Create date in local timezone at noon to avoid timezone issues
        const baseDate = new Date(year, month - 1, dayOfMonth, 12, 0, 0, 0);
        
        // Verify the date is valid
        if (isNaN(baseDate.getTime())) {
          throw new Error('Invalid date');
        }
        
        const actualDate = addDays(baseDate, day - 1);
        dateLabel = `Day ${day} • ${format(actualDate, 'EEEE, MMM d')}`;
      } catch (e) {
        // If date parsing fails, use default label
        dateLabel = `Day ${day}`;
      }
    }

    // Group sessions by exact time match (same start AND end time)
    const blockMap: Record<string, TimeBlock> = {};

    daySessions.forEach(session => {
      const key = timeRangeKey(session.startTime!, session.endTime!);
      
      if (!blockMap[key]) {
        const startMinutes = timeToMinutes(session.startTime!);
        const endMinutes = timeToMinutes(session.endTime!);
        
        blockMap[key] = {
          startTime: session.startTime!,
          endTime: session.endTime!,
          startMinutes,
          endMinutes,
          sessions: [],
          label: `${minutesToTimeString(startMinutes)} - ${minutesToTimeString(endMinutes)}`,
        };
      }

      blockMap[key].sessions.push(session);
    });

    // Convert to array, sort sessions within each block by title, then sort blocks by start time
    const blocks = Object.values(blockMap).map(block => ({
      ...block,
      sessions: sortSessionsByTitle(block.sessions),
    })).sort((a, b) => a.startMinutes - b.startMinutes);

    daySchedules.push({ day, dateLabel, blocks });
  });

  // Sort by day
  return daySchedules.sort((a, b) => a.day - b.day);
}
