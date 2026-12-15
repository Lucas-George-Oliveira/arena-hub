"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  HelpCircle,
  LifeBuoy,
  Loader2,
  Send,
} from "lucide-react";
import { createSupportTicketAction } from "@/actions/support.actions";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SupportCategory } from "@/generated/prisma/client";

export interface SupportTicketItem {
  id: string;
  category: string;
  subject: string;
  description: string;
  status: string;
  adminResponse: string | null;
  championshipId: string | null;
  transactionId: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface UserTransactionOption {
  id: string;
  label: string;
}

export interface UserChampionshipOption {
  id: string;
  name: string;
}

interface SupportClientProps {
  tickets: SupportTicketItem[];
  transactions: UserTransactionOption[];
  championships: UserChampionshipOption[];
}

const CATEGORY_LABELS: Record<SupportCategory, string> = {
  PAYMENT_DISPUTE: "Disputa de Pagamento / Reembolso",
  CHAMPIONSHIP_ISSUE: "Problema em Campeonato / Súmula",
  ABUSE_REPORT: "Denúncia de Conduta / Fraude",
  VERIFICATION: "Dúvida sobre Credenciamento",
  TECHNICAL: "Erro Técnico / Bug",
  LGPD_REQUEST: "Solicitação de Dados / Privacidade (LGPD)",
  OTHER: "Outros Assuntos",
};

const STATUS_BADGE: Record<
  string,
  { label: string; variant: "default" | "secondary" | "outline" }
> = {
  OPEN: { label: "Aberto", variant: "default" },
  IN_REVIEW: { label: "Em Análise", variant: "secondary" },
  RESOLVED: { label: "Resolvido", variant: "outline" },
  CLOSED: { label: "Encerrado", variant: "outline" },
};

export function SupportClient({
  tickets,
  transactions,
  championships,
}: SupportClientProps) {
  const router = useRouter();
  const [category, setCategory] = useState<SupportCategory>(
    SupportCategory.PAYMENT_DISPUTE
  );
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [championshipId, setChampionshipId] = useState("");
  const [transactionId, setTransactionId] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      const res = await createSupportTicketAction({
        category,
        subject,
        description,
        championshipId: championshipId || null,
        transactionId: transactionId || null,
      });

      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }

      setSubject("");
      setDescription("");
      setChampionshipId("");
      setTransactionId("");
      setSuccessMessage(
        "Chamado registrado com sucesso! Nossa equipe responderá nesta página."
      );
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Central de Suporte & Mediação
          </h1>
          <p className="text-sm text-muted-foreground">
            Solicite reembolso em custódia, reporte problemas em campeonatos ou
            fale com a moderação.
          </p>
        </div>

        <Link
          href="/legal/payments-and-refunds"
          className={buttonVariants({
            variant: "outline",
            size: "sm",
            className: "gap-1.5 text-xs",
          })}
        >
          <FileText className="h-4 w-4" />
          Regras de Pagamento & Reembolso
        </Link>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Abrir Novo Chamado */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <LifeBuoy className="h-5 w-5 text-primary" />
              Abrir Novo Chamado
            </CardTitle>
            <CardDescription>
              Em disputas de pagamento, o saldo em custódia é congelado até a
              análise da administração.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="supportCategory">Categoria *</Label>
                <select
                  id="supportCategory"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as SupportCategory)
                  }
                  disabled={isSubmitting}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="supportSubject">Assunto *</Label>
                <Input
                  id="supportSubject"
                  placeholder="Ex.: Solicitação de reembolso - Torneio X"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  minLength={5}
                  maxLength={120}
                  required
                  disabled={isSubmitting}
                />
              </div>

              {championships.length > 0 && (
                <div className="space-y-1.5">
                  <Label htmlFor="supportChampionship">
                    Campeonato Relacionado (Opcional)
                  </Label>
                  <select
                    id="supportChampionship"
                    value={championshipId}
                    onChange={(e) => setChampionshipId(e.target.value)}
                    disabled={isSubmitting}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="">Nenhum selecionado</option>
                    {championships.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {transactions.length > 0 && (
                <div className="space-y-1.5">
                  <Label htmlFor="supportTransaction">
                    Transação / Pagamento (Opcional)
                  </Label>
                  <select
                    id="supportTransaction"
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    disabled={isSubmitting}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="">Nenhuma selecionada</option>
                    {transactions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="supportDescription">
                  Detalhamento Completo *
                </Label>
                <textarea
                  id="supportDescription"
                  rows={5}
                  placeholder="Informe datas, nomes de equipes/usuários e o que ocorreu..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  minLength={15}
                  maxLength={3000}
                  required
                  disabled={isSubmitting}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>

              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full gap-1.5 font-semibold"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Enviar Solicitação
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Meus Chamados */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <HelpCircle className="h-5 w-5 text-primary" />
              Meus Chamados ({tickets.length})
            </CardTitle>
            <CardDescription>
              Acompanhe o andamento e as respostas da moderação.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {tickets.length === 0 ? (
              <div className="rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground">
                Você ainda não abriu nenhum chamado de suporte.
              </div>
            ) : (
              tickets.map((t) => {
                const badge = STATUS_BADGE[t.status] ?? {
                  label: t.status,
                  variant: "outline" as const,
                };
                return (
                  <div
                    key={t.id}
                    className="space-y-2 rounded-lg border bg-muted/20 p-3.5 text-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-bold">{t.subject}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {CATEGORY_LABELS[t.category as SupportCategory] ??
                            t.category}{" "}
                          •{" "}
                          {new Intl.DateTimeFormat("pt-BR", {
                            dateStyle: "short",
                            timeStyle: "short",
                          }).format(new Date(t.createdAt))}
                        </p>
                      </div>
                      <Badge variant={badge.variant} className="text-[10px]">
                        {badge.label}
                      </Badge>
                    </div>

                    <p className="whitespace-pre-wrap text-xs text-muted-foreground">
                      {t.description}
                    </p>

                    {t.adminResponse && (
                      <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-2.5 text-xs">
                        <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                          Resposta da Administração:
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-foreground">
                          {t.adminResponse}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
