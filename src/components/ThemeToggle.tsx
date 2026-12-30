import { Moon, Sun } from 'lucide-react';

export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'marketrizz_theme_v1';

export function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

export function applyTheme(theme: ThemeMode): void {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage write errors
  }
}

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
  variant?: 'navyHeader' | 'surfaceHeader' | 'sidebar';
  className?: string;
}

export function ThemeToggle({
  theme,
  onToggle,
  variant = 'surfaceHeader',
  className = '',
}: ThemeToggleProps) {
  const isDark = theme === 'dark';
  const nextLabel = isDark ? 'Switch to light mode' : 'Switch to dark mode';

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-label={nextLabel}
        aria-pressed={isDark}
        className={`w-full flex items-center gap-2 text-slate-300 hover:text-white py-1.5 cursor-pointer whitespace-nowrap transition-colors ${className}`}
      >
        {isDark ? (
          <>
            <Sun className="h-3.5 w-3.5 shrink-0 text-[#FF853D]" aria-hidden="true" />
            <span>Light mode</span>
          </>
        ) : (
          <>
            <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Dark mode</span>
          </>
        )}
      </button>
    );
  }

  if (variant === 'navyHeader') {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-label={nextLabel}
        aria-pressed={isDark}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${className}`}
      >
        {isDark ? (
          <>
            <Sun className="h-3.5 w-3.5 text-[#FF853D] shrink-0" aria-hidden="true" />
            <span>Light</span>
          </>
        ) : (
          <>
            <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Dark</span>
          </>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={nextLabel}
      aria-pressed={isDark}
      className={`inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#101B2E] px-2.5 sm:px-3 py-2 text-xs font-semibold text-[#0C1626] dark:text-[#F1F5F9] hover:bg-[#F4F6F9] dark:hover:bg-[#1B2B44] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${className}`}
    >
      {isDark ? (
        <>
          <Sun className="h-3.5 w-3.5 text-[#FF853D] shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Light</span>
        </>
      ) : (
        <>
          <Moon className="h-3.5 w-3.5 text-[#526071] shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Dark</span>
        </>
      )}
    </button>
  );
}
