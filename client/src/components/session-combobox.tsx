import { useState } from "react";
import { Check, ChevronsUpDown, Calendar } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { ConventionSession } from "@shared/schema";

interface SessionComboboxProps {
  sessions: ConventionSession[];
  value?: string;
  onSelect: (sessionId: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  "data-testid"?: string;
}

export function SessionCombobox({
  sessions,
  value,
  onSelect,
  placeholder = "Select a session...",
  disabled = false,
  className,
  "data-testid": testId,
}: SessionComboboxProps) {
  const [open, setOpen] = useState(false);

  const selectedSession = sessions.find((session) => session.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn("justify-between", className)}
          data-testid={testId}
        >
          <span className="truncate">
            {selectedSession ? selectedSession.title : placeholder}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[300px] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search sessions..." />
          <CommandList>
            <CommandEmpty>No session found.</CommandEmpty>
            <CommandGroup>
              {sessions.map((session) => (
                <CommandItem
                  key={session.id}
                  value={session.title}
                  onSelect={() => {
                    onSelect(session.id);
                    setOpen(false);
                  }}
                  data-testid={`option-session-${session.id}`}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4",
                      value === session.id ? "opacity-100" : "opacity-0"
                    )}
                  />
                  <Calendar className="mr-2 h-3 w-3 text-muted-foreground" />
                  <span className="truncate">{session.title}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
