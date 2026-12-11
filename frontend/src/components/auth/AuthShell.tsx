// Marco de las pantallas de acceso: fondo claro y fresco + tarjeta de cristal con el logo del hotel.
import type { ReactNode } from 'react';

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth-fondo relative min-h-screen overflow-hidden flex flex-col items-center justify-center p-4">
      <div aria-hidden="true" className="auth-mancha auth-mancha-a -left-24 top-1/4 size-80 bg-[#f6d77a]/40" />
      <div aria-hidden="true" className="auth-mancha auth-mancha-b -right-20 bottom-10 size-96 bg-[#9fbde8]/35" />

      <main className="relative w-full max-w-[420px] rounded-[28px] border border-white/80 bg-white/60 px-6 py-8 shadow-[0_24px_70px_-24px_rgba(11,34,80,0.3)] backdrop-blur-xl sm:px-9">
        {/* logo con fondo transparente: se integra con el cristal */}
        <img
          src="/logo-sol-de-mayo.webp"
          alt="Hotel Sol de Mayo"
          width={900}
          height={528}
          className="mx-auto mb-3 h-32 w-auto select-none"
          draggable={false}
        />
        {children}
      </main>

      <p className="relative mt-6 text-xs text-[#5b6680]">Hotel Sol de Mayo · Sistema de gestión</p>
    </div>
  );
}

export const COLOR = { azul: '#0B2250', dorado: '#E5A50A', texto: '#5b6680' } as const;
export const TITULO = { fontFamily: 'Georgia, "Times New Roman", serif' } as const;
