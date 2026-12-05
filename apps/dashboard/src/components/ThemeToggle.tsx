import { THEME_OPTIONS } from '../lib/theme';
import { useTheme } from '../lib/useTheme';

export function ThemeToggle() {
  const { preference, choose } = useTheme();
  return (
    <div className="segmented" role="radiogroup" aria-label="Tema">
      {THEME_OPTIONS.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={option.id === preference}
          onClick={() => choose(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
