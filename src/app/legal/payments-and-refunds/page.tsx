import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = {
  title: "Política de Pagamentos, Custódia e Reembolso",
};

export default function PaymentsAndRefundsPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          Pagamento Protegido em Custódia (Escrow)
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight">
          Política de Pagamentos, Custódia e Reembolso
        </h1>
        <p className="text-sm text-muted-foreground">
          Última atualização: Dezembro de 2026 • Em conformidade com o Código de
          Defesa do Consumidor (Lei nº 8.078/1990) e normas do Banco Central do
          Brasil para arranjos de pagamento.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            1. Retenção em Custódia (Escrow) até a Conclusão do Campeonato
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <p>
            Para proteger atletas, equipes e organizadores idôneos contra
            fraudes ou cancelamentos unilaterais,{" "}
            <strong className="text-foreground">
              todo valor pago a título de inscrição em campeonatos permanece
              retido sob custódia da plataforma Arena Hub
            </strong>{" "}
            desde a confirmação do pagamento (status{" "}
            <code>HELD_IN_ESCROW</code>).
          </p>
          <p>
            O repasse líquido ao organizador credenciado ocorre exclusivamente
            após a{" "}
            <strong className="text-foreground">
              conclusão oficial do campeonato no sistema
            </strong>{" "}
            (transição para o status <code>FINISHED</code>), ocasião em que a
            plataforma libera automaticamente os valores retidos (status{" "}
            <code>RELEASED</code>), descontada apenas a taxa de intermediação e
            processamento previamente informada no checkout.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            2. Direito de Arrependimento (CDC Art. 49) e Cancelamentos Voluntários
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <p>
            Nos termos do{" "}
            <strong className="text-foreground">
              artigo 49 do Código de Defesa do Consumidor (Lei nº 8.078/1990)
            </strong>
            , o pagador que realizar a inscrição online poderá exercer o direito
            de arrependimento no prazo de{" "}
            <strong className="text-foreground">
              7 (sete) dias corridos
            </strong>{" "}
            a contar da confirmação do pagamento, desde que o torneio ainda não
            tenha iniciado sua execução esportiva (início da tabela de jogos /
            status <code>IN_PROGRESS</code>).
          </p>
          <p>
            Após o decurso dos 7 dias ou após a publicação da tabela/início das
            partidas, pedidos de desistência ficam sujeitos ao regulamento
            específico do campeonato, salvo falha na prestação do serviço pelo
            organizador.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            3. Cancelamento do Campeonato, Abandono ou Descumprimento pelo Organizador
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <p>
            Conforme os{" "}
            <strong className="text-foreground">
              artigos 20 e 35 do Código de Defesa do Consumidor
            </strong>
            , caso o campeonato seja cancelado antes da conclusão, não atinja o
            número mínimo de equipes sem realização ou haja abandono comprovado
            por parte do organizador:
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              Se o cancelamento for registrado no sistema antes da conclusão,
              todas as transações em custódia (<code>HELD_IN_ESCROW</code>) são
              marcadas automaticamente para estorno integral (
              <code>REFUNDED</code>).
            </li>
            <li>
              Em caso de abandono, fraude ou divergência não resolvida
              amigavelmente, qualquer capitão ou atleta inscrito deve abrir um
              chamado na{" "}
              <Link href="/support" className="font-semibold text-primary underline">
                Central de Suporte
              </Link>{" "}
              na categoria &ldquo;Disputa de Pagamento / Reembolso&rdquo;.
            </li>
            <li>
              Durante a análise de disputa, os valores permanecem bloqueados pela
              moderação administrativa da Arena Hub até decisão final e eventual
              devolução integral aos pagadores afetados.
            </li>
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            4. Prazos e Meios de Restituição
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <p>
            Uma vez aprovado o estorno pela plataforma ou cancelado o evento:
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong className="text-foreground">Pix:</strong> devolução em até
              3 (três) dias úteis para a mesma conta de origem da chave/CPF/CNPJ
              pagador.
            </li>
            <li>
              <strong className="text-foreground">Cartão de Crédito:</strong>{" "}
              solicitação enviada imediatamente à operadora do cartão, podendo o
              crédito constar em até 1 a 2 faturas subsequentes, conforme regra da
              emissora.
            </li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
