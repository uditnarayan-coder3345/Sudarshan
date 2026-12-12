import React, { useEffect } from 'react';
import {
  Activity,
  AlertTriangle,
  BellRing,
  Bot,
  Camera,
  Cloud,
  History,
  Hospital,
  HeartHandshake,
  Moon,
  Shield,
  ShieldCheck,
  Siren,
  Sun,
  Users,
  Wind,
} from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { useTheme } from '@/hooks/themeContext';

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate: (tab: string) => void;
}

const TAB_COMMANDS = [
  { id: 'overview', label: 'Live Heatmap', icon: Activity, keywords: 'map overview heatmap' },
  { id: 'windy-map', label: 'Windy Map', icon: Wind, keywords: 'windy wind weather layers' },
  { id: 'early-alerts', label: 'Early Warnings', icon: BellRing, keywords: 'alerts warnings' },
  { id: 'weather', label: 'Weather Alerts', icon: Cloud, keywords: 'weather forecast' },
  { id: 'disasters', label: 'Active Disasters', icon: AlertTriangle, keywords: 'disasters events' },
  { id: 'emergency-services', label: 'Emergency Hub', icon: Hospital, keywords: 'hospital shelter police' },
  { id: 'preparedness', label: 'Preparedness Hub', icon: ShieldCheck, keywords: 'checklist go bag readiness' },
  { id: 'drills', label: 'Drill Zone', icon: Siren, keywords: 'practice emergency training response' },
  { id: 'guidelines', label: 'Safety Guide', icon: Shield, keywords: 'guidelines safety' },
  { id: 'resource-coordination', label: 'Volunteer Hub', icon: Users, keywords: 'volunteer resources' },
  { id: 'recovery', label: 'Community Recovery', icon: HeartHandshake, keywords: 'missing found hazard relief reunification' },
  { id: 'ai-insights', label: 'AI Copilot', icon: Bot, keywords: 'copilot chat ai' },
  { id: 'image-analyzer', label: 'Image Analyzer', icon: Camera, keywords: 'image photo damage' },
  { id: 'alert-history', label: 'Alert History', icon: History, keywords: 'history notifications' },
];

const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onOpenChange, onNavigate }) => {
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onOpenChange]);

  const goTo = (tab: string) => {
    onNavigate(tab);
    onOpenChange(false);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      label="Quick navigation and actions"
    >
      <CommandInput placeholder="Jump to a screen or run an action..." />
      <CommandList>
        <CommandEmpty>No matching screen.</CommandEmpty>
        <CommandGroup heading="Screens">
          {TAB_COMMANDS.map((item) => (
            <CommandItem
              key={item.id}
              value={`${item.label} ${item.keywords}`}
              onSelect={() => goTo(item.id)}
            >
              <item.icon className="mr-2 h-4 w-4" />
              {item.label}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Theme">
          <CommandItem onSelect={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
            {resolvedTheme === 'dark' ? (
              <Sun className="mr-2 h-4 w-4" />
            ) : (
              <Moon className="mr-2 h-4 w-4" />
            )}
            Switch to {resolvedTheme === 'dark' ? 'light' : 'dark'} mode
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
};

export default CommandPalette;
