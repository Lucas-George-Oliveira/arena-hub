import Link from "next/link";
import { Lock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = {
  title: "Política de Privacidade e Proteção de Dados (LGPD)",
};

export default function PrivacyLgpdPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <Lock className="h-3.5 w-3.5" />
          Conformidade com a Lei nº 13.709/2018 (LGPD)
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight">
          Política de Privacidade e LGPD
        </h1>
        <p className="text-sm text-muted-foreground">
          Última atualização: Dezembro de 2026 • Descreve como a Arena Hub
          coleta, trata, armazena e protege seus dados pessoais.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            1. Dados Pessoais Tratados e Finalidades (Art. 7º da LGPD)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong className="text-foreground">
                Identificação e Perfil Esportivo:
              </strong>{" "}
              nome completo, @username, e-mail, foto de avatar, município/UF
              padronizado via IBGE, modalidade e estatísticas esportivas — para
              execução dos serviços de campeonatos, equipes e rankings
              (execução contratual, Art. 7º, V).
            </li>
            <li>
              <strong className="text-foreground">
                Credenciamento de Organizadores e Arenas:
              </strong>{" "}
              CPF ou CNPJ, telefone de contato, endereço comercial e documento
              comprobatório — tratados em ambiente restrito (bucket privado)
              exclusivamente para prevenção à fraude, verificação de identidade e
              segurança financeira (legítimo interesse e cumprimento regulatório,
              Art. 7º, II e IX).
            </li>
            <li>
              <strong className="text-foreground">
                Comunicações e Transações:
              </strong>{" "}
              histórico de mensagens diretas, solicitações de suporte e registros
              de pagamento em custódia — mantidos para atendimento, resolução de
              disputas e cumprimento de obrigações fiscais legais.
            </li>
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            2. Compartilhamento e Segurança dos Documentos
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <p>
            A Arena Hub não comercializa dados pessoais. Os documentos enviados no
            fluxo de credenciamento de organizadores ou proprietários de arenas
            são armazenados em repositório privado com acesso restrito por URL
            assinada temporária, acessível apenas ao titular e à administração
            autorizada para validação cadastral.
          </p>
          <p>
            Você pode configurar livremente a visibilidade do seu perfil, quem
            pode enviar mensagens diretas e a exibição pública de suas
            estatísticas na aba{" "}
            <Link href="/settings" className="font-semibold text-primary underline">
              Configurações &gt; Privacidade
            </Link>
            .
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            3. Seus Direitos como Titular (Art. 18 da LGPD)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <p>
            A qualquer momento você pode exercer diretamente na página{" "}
            <Link href="/settings" className="font-semibold text-primary underline">
              Configurações
            </Link>{" "}
            ou via{" "}
            <Link href="/support" className="font-semibold text-primary underline">
              Suporte
            </Link>
            :
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong className="text-foreground">Acesso e Portabilidade:</strong>{" "}
              exportação completa dos seus dados cadastrais e histórico em
              formato JSON com um clique.
            </li>
            <li>
              <strong className="text-foreground">Retificação:</strong> edição
              direta de dados cadastrais no seu perfil.
            </li>
            <li>
              <strong className="text-foreground">
                Eliminação / Anonimização:
              </strong>{" "}
              solicitação de encerramento e anonimização dos seus dados pessoais,
              preservados apenas os registros fiscais/financeiros exigidos por lei
              pelo prazo legal aplicável, caso não existam campeonatos ativos ou
              valores pendentes de custódia.
            </li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
