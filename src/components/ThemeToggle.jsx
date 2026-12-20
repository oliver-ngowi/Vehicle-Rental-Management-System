'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/lib/providers';

export default function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return (
    <button className="btn btn-ghost btn-icon" onClick={toggle} aria-label="Toggle dark mode" title="Toggle dark mode">
      {theme === 'dark' ? <Sun /> : <Moon />}
    </button>
  );
}
