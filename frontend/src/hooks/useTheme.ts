// ============================================================================
// useTheme.ts — modo claro/oscuro con persistencia
// UBICACIÓN: frontend/src/hooks/useTheme.ts
// ============================================================================

import { useCallback, useEffect, useState } from 'react';

type Theme = 'dark' | 'light';

const STORAGE_KEY = 'hotel_theme';

function aplicarTema(theme: Theme) {
  if (theme === 'light') {
    document.documentElement.setAttribute('data-theme', 'light');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    const guardado = localStorage.getItem(STORAGE_KEY);
    return guardado === 'light' ? 'light' : 'dark';
  });

  useEffect(() => {
    aplicarTema(theme);
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  return { theme, toggleTheme };
}
