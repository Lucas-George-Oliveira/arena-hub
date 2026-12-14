import Link from "next/link";
import { redirect } from "next/navigation";
import { MapPin, ShieldCheck, Swords, Trophy, Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/feed");
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {/* Cabeçalho */}
      <header className="border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 font-bold tracking-tight"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Trophy className="h-5 w-5" />
            </div>
            <span className="text-lg">Arena Hub</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "font-semibold"
              )}
            >
              Entrar
            </Link>
            <Link
              href="/register"
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "font-semibold"
              )}
            >
              Criar Conta
            </Link>
          </div>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-12 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-6 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border bg-muted/50 px-3.5 py-1 text-xs font-semibold text-primary">
            <Trophy className="h-3.5 w-3.5" />
            <span>Plataforma Esportiva Regional</span>
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
            Organize times, marque amistosos e dispute campeonatos na sua cidade.
          </h1>

          <p className="mx-auto max-w-2xl text-sm text-muted-foreground sm:text-base">
            Conecte atletas, atléticas universitárias, organizadores de
            torneios e arenas esportivas em um só lugar com súmulas digitais e
            rankings regionais.
          </p>

          <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
            <Link
              href="/register"
              className={cn(
                buttonVariants({ size: "lg" }),
                "w-full font-semibold sm:w-auto"
              )}
            >
              Começar Agora
            </Link>
            <Link
              href="/login"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "w-full font-semibold sm:w-auto"
              )}
            >
              Já tenho conta
            </Link>
          </div>
        </div>

        {/* Destaques */}
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border bg-card p-5 text-left shadow-xs">
            <Users className="h-6 w-6 text-primary" />
            <h2 className="mt-3 text-sm font-bold">Gestão de Elencos</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Crie sua equipe ou atlética, convide jogadores e gerencie
              capitães e posições.
            </p>
          </div>

          <div className="rounded-xl border bg-card p-5 text-left shadow-xs">
            <Swords className="h-6 w-6 text-primary" />
            <h2 className="mt-3 text-sm font-bold">Amistosos & Súmulas</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Desafie equipes da mesma modalidade na sua região e registre
              placares e MVPs.
            </p>
          </div>

          <div className="rounded-xl border bg-card p-5 text-left shadow-xs">
            <Trophy className="h-6 w-6 text-primary" />
            <h2 className="mt-3 text-sm font-bold">Campeonatos Oficiais</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Inscreva seu time em torneios locais e acompanhe tabelas e
              classificações.
            </p>
          </div>

          <div className="rounded-xl border bg-card p-5 text-left shadow-xs">
            <div className="flex items-center gap-1.5 text-primary">
              <MapPin className="h-6 w-6" />
              <ShieldCheck className="h-4 w-4" />
            </div>
            <h2 className="mt-3 text-sm font-bold">Arenas Verificadas</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Encontre quadras e campos credenciados na sua cidade para mandar
              seus jogos.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}