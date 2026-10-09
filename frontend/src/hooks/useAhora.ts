import { useEffect, useState } from 'react';

/** Devuelve la hora actual (ms) y la actualiza cada `cadaMs`, para que lo que depende del reloj se refresque solo. */
export function useAhora(cadaMs: number = 60000): number {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), cadaMs);
    return () => clearInterval(id);
  }, [cadaMs]);
  return ahora;
}
