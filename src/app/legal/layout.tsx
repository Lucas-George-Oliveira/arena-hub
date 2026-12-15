import Link from "next/link";
import { ArrowLeft, FileText, Lock, ShieldCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export default function LegalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Link
              href="/settings"
              className={buttonVariants({
                variant: "ghost",
                size: "sm",
                className: "gap-1.5 text-xs",
              })}
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar
            </Link>
            <span className="text-sm font-extrabold tracking-tight text-primary">
              Arena Hub • Jurídico & Transparência
            </span>
          </div>

          <nav className="hidden items-center gap-4 text-xs font-medium sm:flex">
            <Link
              href="/legal/payments-and-refunds"
              className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Pagamentos & Reembolso
            </Link>
            <Link
              href="/legal/privacy-lgpd"
              className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
            >
              <Lock className="h-3.5 w-3.5" />
              Privacidade (LGPD)
            </Link>
            <Link
              href="/legal/terms"
              className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
            >
              <FileText className="h-3.5 w-3.5" />
              Termos de Uso
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8">{children}</main>

      <footer className="border-t py-6 text-center text-xs text-muted-foreground">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-4 px-4">
          <Link href="/legal/payments-and-refunds" className="hover:underline">
            Pagamentos & Custódia
          </Link>
          <span>•</span>
          <Link href="/legal/privacy-lgpd" className="hover:underline">
            Privacidade & LGPD
          </Link>
          <span>•</span>
          <Link href="/legal/terms" className="hover:underline">
            Termos de Uso
          </Link>
          <span>•</span>
          <Link href="/support" className="hover:underline">
            Central de Suporte
          </Link>
        </div>
      </footer>
    </div>
  );
}
