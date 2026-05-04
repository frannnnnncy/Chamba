import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../services/api';

interface UseApiState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

interface UseApiOptions {
  /** Si true, ejecuta el fetch automáticamente al montar. Default: true */
  immediate?: boolean;
}

/**
 * Hook para hacer llamadas al backend con manejo automático de loading/error.
 *
 * Uso típico:
 *   const { data, loading, error, refetch } = useApi(
 *     () => api.get<Habitacion[]>('/habitaciones')
 *   );
 *
 * Uso lazy (solo cuando se invoca manualmente):
 *   const { data, loading, error, refetch } = useApi(
 *     () => api.get<...>('...'),
 *     { immediate: false }
 *   );
 *   // luego: refetch() cuando quieras
 */
export function useApi<T>(
  fetcher: () => Promise<T>,
  options: UseApiOptions = {}
): UseApiState<T> & { refetch: () => Promise<void> } {
  const { immediate = true } = options;

  const [state, setState] = useState<UseApiState<T>>({
    data: null,
    loading: immediate,
    error: null,
  });

  const refetch = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetcher();
      setState({ data, loading: false, error: null });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Error desconocido';
      setState({ data: null, loading: false, error: message });
    }
    // fetcher omitido a propósito — refetch debe ser estable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (immediate) {
      refetch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { ...state, refetch };
}
