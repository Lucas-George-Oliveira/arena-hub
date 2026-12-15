import Link from "next/link";
import { FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = {
  title: "Termos de Uso da Plataforma",
};

export default function TermsPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border bg-muted px-3 py-1 text-xs font-semibold">
          <FileText className="h-3.5 w-3.5 text-primary" />
          Regras de Utilização • Arena Hub
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight">
          Termos de Uso
        </h1>
        <p className="text-sm text-muted-foreground">
          Última atualização: Dezembro de 2026 • Ao utilizar a Arena Hub, você
          concorda com as condições abaixo.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            1. Elegibilidade Esportiva, Equipes e Técnicos
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
          <p>
            Cada usuário pode atuar como <strong className="text-foreground">atleta</strong> em no máximo
            1 (uma) equipe ativa por modalidade esportiva. Usuários designados
            como <strong className="text-foreground">técnico (COACH)</strong>{" "}
            podem integrar comissões técnicas de múltiplas equipes na mesma
            modalidade, respeitado o limite máximo de 1 vínculo como atleta e a
            vedação absoluta de participar (como técnico ou atleta) de mais de
            uma equipe no mesmo campeonato.
          </p>
          <p>
            Inscrições em campeonatos respeitam automaticamente a abrangência
            geográfica definida pelo torneio (Municipal, Intermunicipal,
            Estadual, Regional ou Nacional) com base na cidade/UF oficial (IBGE)
            da equipe.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            2. Credenciamento de Organizadores e Arenas
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
          <p>
            A criação de campeonatos e o cadastro oficial de arenas exigem
            validação cadastral prévia (CPF/CNPJ, telefone e comprovante)
            aprovada pela equipe administrativa da plataforma, garantindo
            rastreabilidade jurídica e segurança aos participantes.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            3. Conduta, Avaliações e Mediação
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
          <p>
            É proibido publicar conteúdo ofensivo, discriminatório, fraudulento ou
            manipular resultados de súmulas e avaliações de organizadores/arenas.
            Publicações que violem estes termos podem ser removidas pela
            moderação, sujeitando a conta a suspensão ou banimento.
          </p>
          <p>
            Dúvidas, denúncias ou conflitos financeiros devem ser formalizados na{" "}
            <Link href="/support" className="font-semibold text-primary underline">
              Central de Suporte
            </Link>{" "}
            em conjunto com a{" "}
            <Link
              href="/legal/payments-and-refunds"
              className="font-semibold text-primary underline"
            >
              Política de Pagamentos e Reembolso
            </Link>{" "}
            e a{" "}
            <Link
              href="/legal/privacy-lgpd"
              className="font-semibold text-primary underline"
            >
              Política de Privacidade (LGPD)
            </Link>
            .
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
