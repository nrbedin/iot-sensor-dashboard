import { useEffect, useState } from 'react';
import {
  applyTheme,
  DARK_QUERY,
  readStoredPreference,
  resolveTheme,
  storePreference,
  type ThemePreference,
} from './theme';

/** Keeps <html data-theme> in sync with the saved choice and, for "system", with the OS. */
export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(readStoredPreference);

  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const update = () => applyTheme(resolveTheme(preference, media.matches));
    update();
    if (preference !== 'system') return;
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [preference]);

  const choose = (next: ThemePreference) => {
    storePreference(next);
    setPreference(next);
  };

  return { preference, choose };
}
