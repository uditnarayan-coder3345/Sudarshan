import React from 'react';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useTheme, type Theme } from '@/hooks/themeContext';

interface ThemeToggleProps {
  isCollapsed?: boolean;
  language?: 'en' | 'hi';
}

const OPTIONS: { value: Theme; icon: React.ElementType; en: string; hi: string }[] = [
  { value: 'light', icon: Sun, en: 'Light', hi: 'लाइट' },
  { value: 'dark', icon: Moon, en: 'Dark', hi: 'डार्क' },
  { value: 'system', icon: Monitor, en: 'System', hi: 'सिस्टम' },
];

const ThemeToggle: React.FC<ThemeToggleProps> = ({ isCollapsed = false, language = 'en' }) => {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const ActiveIcon = resolvedTheme === 'dark' ? Moon : Sun;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size={isCollapsed ? 'icon' : 'sm'}
          className={`${isCollapsed ? 'w-full h-10' : 'w-full'} bg-gradient-to-r from-primary/10 to-accent/10 hover:from-primary/20 hover:to-accent/20 border-primary/30 hover:border-primary/50 transition-all duration-200`}
          aria-label="Change theme"
        >
          <ActiveIcon className={isCollapsed ? 'h-4 w-4' : 'h-4 w-4 mr-2'} />
          {!isCollapsed && (
            <span className="font-semibold text-xs">
              {language === 'en' ? 'Appearance' : 'रूप-रंग'}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="end" sideOffset={8} className="w-40">
        {OPTIONS.map((option) => (
          <DropdownMenuItem
            key={option.value}
            onClick={() => setTheme(option.value)}
            className="flex items-center gap-2 cursor-pointer"
          >
            <option.icon className="h-4 w-4" />
            <span className="flex-1">{language === 'en' ? option.en : option.hi}</span>
            {theme === option.value && <Check className="h-4 w-4 text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ThemeToggle;
