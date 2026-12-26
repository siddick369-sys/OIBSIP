import type { ReactNode } from 'react';
import { AppHeader } from './AppHeader';
import { Footer } from './Footer';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader />
      <main
        id="main-content"
        className="flex-1 max-w-[540px] w-full mx-auto px-gutter-md py-gutter-xl md:py-section flex flex-col gap-gutter-md justify-center"
      >
        <section className="bg-surface border border-border rounded-lg p-gutter-lg md:p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-background">
              {title}
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">{subtitle}</p>
          </div>
          {children}
        </section>
      </main>
      <Footer />
    </div>
  );
}
