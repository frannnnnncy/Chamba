import { forwardRef, useEffect, useState, type InputHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: string;
}

/**
 * Campo de texto del sistema. Los campos numéricos controlados (value={número}) se podían
 * "atascar" en 0: al borrar, el valor volvía a 0 y no se podía escribir un precio. Aquí el
 * texto escrito se conserva mientras se edita, se selecciona todo al entrar y se ordena al salir.
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, error, ...props }, ref) => {
    const numerico = props.type === 'number' && typeof props.value === 'number';
    const [texto, setTexto] = useState(numerico ? String(props.value) : '');

    // Si el valor cambia desde fuera (no por lo que se está escribiendo), se refleja
    useEffect(() => {
      if (!numerico) return;
      const actual = Number(props.value);
      const coincide = texto === '' ? actual === 0 : Number(texto) === actual;
      if (!coincide) setTexto(String(props.value));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [props.value, numerico]);

    const extra = numerico
      ? {
          value: texto,
          onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
            setTexto(e.target.value);
            props.onChange?.(e);
          },
          onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
            e.target.select();
            props.onFocus?.(e);
          },
          onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
            setTexto(texto === '' ? String(props.value ?? 0) : String(Number(texto)));
            props.onBlur?.(e);
          },
        }
      : {};

    return (
      <div className="w-full">
        <input
          ref={ref}
          className={cn(
            'w-full h-10 px-3 rounded-md',
            'bg-bg-elevated border border-border-color text-text-primary',
            'placeholder:text-text-muted',
            'hover:border-border-hover',
            'focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent',
            'disabled:opacity-50',
            error && 'border-danger focus:border-danger focus:ring-danger',
            className
          )}
          {...props}
          {...extra}
        />
        {error && <p className="text-danger text-xs mt-1">{error}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';
