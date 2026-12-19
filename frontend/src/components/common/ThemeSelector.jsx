import { createElement } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme.js';

const OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export function ThemeSelector({ compact = false }) {
  const { theme, setTheme } = useTheme();

  return (
    <div
      role="radiogroup"
      aria-label="Appearance theme"
      className="glu-theme-switcher inline-flex items-center gap-0.5 rounded-xl p-1"
    >
      {OPTIONS.map(({ value, label, icon }) => {
        const active = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`${label} theme`}
            title={`${label} theme`}
            onClick={() => setTheme(value)}
            className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
              active
                ? 'glu-theme-option-active shadow-xs'
                : 'glu-theme-option hover:opacity-90'
            }`}
          >
            {createElement(icon, { className: 'h-3.5 w-3.5 shrink-0', 'aria-hidden': true })}
            {!compact && <span>{label}</span>}
          </button>
        );
      })}
    </div>
  );
}
