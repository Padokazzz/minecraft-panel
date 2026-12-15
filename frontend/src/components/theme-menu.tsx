'use client';

import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { DropdownMenu as Menu } from 'radix-ui';

const options = [
  { value: 'system', label: 'Seguir navegador', icon: Monitor },
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Escuro', icon: Moon },
];

export function ThemeMenu() {
  const { theme, setTheme } = useTheme();
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger className="theme-button" aria-label="Aparência" title="Aparência">
        <Sun className="sun-icon" size={18} />
        <Moon className="moon-icon" size={18} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="theme-menu" align="end" sideOffset={7} collisionPadding={10}>
          <Menu.Label>Aparência</Menu.Label>
          <Menu.RadioGroup value={theme} onValueChange={setTheme}>
            {options.map(({ value, label, icon: Icon }) => (
              <Menu.RadioItem key={value} value={value}>
                <Icon size={16} />{label}
                <Menu.ItemIndicator><Check size={16} /></Menu.ItemIndicator>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
