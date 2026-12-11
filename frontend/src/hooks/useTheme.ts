// ============================================================================
// useTheme.ts — modo claro/oscuro con persistencia
// UBICACIÓN: frontend/src/hooks/useTheme.ts
// ============================================================================

import { useCallback, useEffect, useState } from 'react';

type Theme = 'dark' | 'light';

// v2: el modo claro es el predeterminado; quien prefiera el oscuro lo activa una vez desde el menú
const STORAGE_KEY = 'hotel_theme_v2';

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
    return guardado === 'dark' ? 'dark' : 'light';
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
