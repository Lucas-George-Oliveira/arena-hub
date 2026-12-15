"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  KeyRound,
  LifeBuoy,
  Loader2,
  Lock,
  Monitor,
  Moon,
  Scale,
  ShieldAlert,
  Sun,
  Trash2,
} from "lucide-react";
import {
  deleteOwnAccountAction,
  exportPersonalDataAction,
  updatePrivacySettingsAction,
} from "@/actions/settings.actions";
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
import { MessagePermission, ProfileVisibility } from "@/generated/prisma/client";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface SettingsClientProps {
  userId: string;
  email: string;
  initialProfileVisibility: ProfileVisibility;
  initialAllowMessagesFrom: MessagePermission;
  initialShowStatsPublicly: boolean;
}

export function SettingsClient({
  userId,
  email,
  initialProfileVisibility,
  initialAllowMessagesFrom,
  initialShowStatsPublicly,
}: SettingsClientProps) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  // Privacidade
  const [profileVisibility, setProfileVisibility] = useState<ProfileVisibility>(
    initialProfileVisibility
  );
  const [allowMessagesFrom, setAllowMessagesFrom] = useState<MessagePermission>(
    initialAllowMessagesFrom
  );
  const [showStatsPublicly, setShowStatsPublicly] = useState(
    initialShowStatsPublicly
  );
  const [isSavingPrivacy, setIsSavingPrivacy] = useState(false);

  // Segurança / Senha
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // LGPD
  const [isExporting, setIsExporting] = useState(false);
  const [confirmDeleteText, setConfirmDeleteText] = useState("");
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleSavePrivacy(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSavingPrivacy(true);

    try {
      const res = await updatePrivacySettingsAction({
        profileVisibility,
        allowMessagesFrom,
        showStatsPublicly,
      });

      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }

      setSuccessMessage("Preferências de privacidade atualizadas!");
      router.refresh();
    } finally {
      setIsSavingPrivacy(false);
    }
  }

  async function handleUpdatePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (newPassword.length < 6) {
      setErrorMessage("A nova senha deve ter pelo menos 6 caracteres.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage("As senhas digitadas não conferem.");
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setNewPassword("");
      setConfirmPassword("");
      setSuccessMessage("Senha alterada com sucesso!");
    } finally {
      setIsUpdatingPassword(false);
    }
  }

  async function handleExportLgpdData() {
    setErrorMessage(null);
    setIsExporting(true);
    try {
      const res = await exportPersonalDataAction();
      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }

      const blob = new Blob([res.data], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `arena-hub-meus-dados-${userId.slice(0, 8)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setSuccessMessage(
        "Cópia dos seus dados pessoais exportada em formato JSON!"
      );
    } finally {
      setIsExporting(false);
    }
  }

  async function handleDeleteAccount() {
    setErrorMessage(null);
    if (confirmDeleteText.trim().toUpperCase() !== "EXCLUIR") {
      setErrorMessage(
        'Digite "EXCLUIR" no campo de confirmação para prosseguir.'
      );
      return;
    }

    setIsDeletingAccount(true);
    try {
      const res = await deleteOwnAccountAction();
      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }

      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.replace("/login");
      router.refresh();
    } finally {
      setIsDeletingAccount(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          Configurações da Conta
        </h1>
        <p className="text-sm text-muted-foreground">
          Personalize a aparência do aplicativo, gerencie segurança, privacidade
          (LGPD), suporte e documentos legais.
        </p>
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

      {/* 1. Aparência & Tema */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Sun className="h-5 w-5 text-primary" />
            Aparência do Aplicativo
          </CardTitle>
          <CardDescription>
            Escolha entre o tema claro, escuro ou acompanhar automaticamente a
            preferência do seu dispositivo.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-3">
            {[
              { value: "light", label: "Claro", icon: Sun },
              { value: "dark", label: "Escuro", icon: Moon },
              { value: "system", label: "Sistema", icon: Monitor },
            ].map((option) => {
              const Icon = option.icon;
              const isSelected = mounted && theme === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setTheme(option.value)}
                  className={`flex flex-col items-center justify-center gap-2 rounded-xl border p-4 text-xs font-semibold transition-all ${
                    isSelected
                      ? "border-primary bg-primary/10 text-primary"
                      : "bg-muted/20 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 2. Privacidade e Comunicações */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Lock className="h-5 w-5 text-primary" />
            Privacidade e Visibilidade
          </CardTitle>
          <CardDescription>
            Defina quem pode encontrar seu perfil, visualizar estatísticas e
            iniciar conversas diretas com você.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSavePrivacy} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="profileVisibility">
                  Visibilidade no Diretório
                </Label>
                <select
                  id="profileVisibility"
                  value={profileVisibility}
                  onChange={(e) =>
                    setProfileVisibility(e.target.value as ProfileVisibility)
                  }
                  disabled={isSavingPrivacy}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value={ProfileVisibility.PUBLIC}>
                    Público (todos na plataforma)
                  </option>
                  <option value={ProfileVisibility.FRIENDS_ONLY}>
                    Somente amigos aceitos
                  </option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="allowMessagesFrom">
                  Quem pode enviar mensagens diretas
                </Label>
                <select
                  id="allowMessagesFrom"
                  value={allowMessagesFrom}
                  onChange={(e) =>
                    setAllowMessagesFrom(e.target.value as MessagePermission)
                  }
                  disabled={isSavingPrivacy}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value={MessagePermission.EVERYONE}>
                    Qualquer usuário
                  </option>
                  <option value={MessagePermission.FRIENDS_ONLY}>
                    Apenas amigos
                  </option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={showStatsPublicly}
                onChange={(e) => setShowStatsPublicly(e.target.checked)}
                disabled={isSavingPrivacy}
                className="h-4 w-4 rounded border-input accent-primary"
              />
              <span>
                Exibir minhas estatísticas (gols, jogos, títulos) publicamente no
                perfil
              </span>
            </label>

            <Button type="submit" disabled={isSavingPrivacy} size="sm">
              {isSavingPrivacy ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : null}
              Salvar Privacidade
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* 3. Segurança & Alteração de Senha */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <KeyRound className="h-5 w-5 text-primary" />
            Segurança da Conta
          </CardTitle>
          <CardDescription>
            Conta vinculada a <strong>{email}</strong>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleUpdatePassword} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="newPassword">Nova Senha</Label>
                <Input
                  id="newPassword"
                  type="password"
                  minLength={6}
                  placeholder="Mínimo 6 caracteres"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={isUpdatingPassword}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword">Confirmar Nova Senha</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  minLength={6}
                  placeholder="Repita a nova senha"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isUpdatingPassword}
                />
              </div>
            </div>

            <Button
              type="submit"
              variant="outline"
              size="sm"
              disabled={isUpdatingPassword}
            >
              {isUpdatingPassword ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : null}
              Atualizar Senha
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* 4. Suporte e Normas Legais */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Scale className="h-5 w-5 text-primary" />
            Suporte, Normas e Documentação Legal
          </CardTitle>
          <CardDescription>
            Acesse nossos canais de mediação e os documentos oficiais em
            conformidade com a legislação brasileira (CDC e LGPD).
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Link
            href="/support"
            className={buttonVariants({
              variant: "outline",
              className: "h-auto justify-start gap-2.5 p-3 text-left",
            })}
          >
            <LifeBuoy className="h-4 w-4 shrink-0 text-primary" />
            <div>
              <p className="text-xs font-bold">Central de Suporte</p>
              <p className="text-[11px] text-muted-foreground">
                Abrir chamados, disputas e denúncias
              </p>
            </div>
          </Link>

          <Link
            href="/legal/payments-and-refunds"
            className={buttonVariants({
              variant: "outline",
              className: "h-auto justify-start gap-2.5 p-3 text-left",
            })}
          >
            <FileText className="h-4 w-4 shrink-0 text-emerald-500" />
            <div>
              <p className="text-xs font-bold">
                Pagamentos em Custódia & Reembolso
              </p>
              <p className="text-[11px] text-muted-foreground">
                Regras CDC Art. 49 e repasse pós-torneio
              </p>
            </div>
          </Link>

          <Link
            href="/legal/privacy-lgpd"
            className={buttonVariants({
              variant: "outline",
              className: "h-auto justify-start gap-2.5 p-3 text-left",
            })}
          >
            <Lock className="h-4 w-4 shrink-0 text-primary" />
            <div>
              <p className="text-xs font-bold">Privacidade & LGPD</p>
              <p className="text-[11px] text-muted-foreground">
                Lei nº 13.709/2018 e tratamento de dados
              </p>
            </div>
          </Link>

          <Link
            href="/legal/terms"
            className={buttonVariants({
              variant: "outline",
              className: "h-auto justify-start gap-2.5 p-3 text-left",
            })}
          >
            <FileText className="h-4 w-4 shrink-0 text-primary" />
            <div>
              <p className="text-xs font-bold">Termos de Uso</p>
              <p className="text-[11px] text-muted-foreground">
                Elegibilidade, equipes e conduta esportiva
              </p>
            </div>
          </Link>
        </CardContent>
      </Card>

      {/* 5. Seus Direitos LGPD (Portabilidade e Exclusão) */}
      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldAlert className="h-5 w-5 text-destructive" />
            Titularidade de Dados (LGPD Art. 18)
          </CardTitle>
          <CardDescription>
            Exporte uma cópia estruturada dos seus dados ou solicite o
            encerramento/anonimização definitiva da conta.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/20 p-3">
            <div>
              <p className="text-sm font-semibold">Exportar Meus Dados (JSON)</p>
              <p className="text-xs text-muted-foreground">
                Inclui perfil, fichas técnicas, mensagens, pagamentos e chamados.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportLgpdData}
              disabled={isExporting}
              className="gap-1.5"
            >
              {isExporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Baixar JSON
            </Button>
          </div>

          <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3.5">
            <div>
              <p className="text-sm font-bold text-destructive">
                Encerrar e Anonimizar Minha Conta
              </p>
              <p className="text-xs text-muted-foreground">
                Seus dados pessoais serão anonimizados e o acesso encerrado.
                Registros financeiros exigidos por lei permanecem vinculados ao
                ID anônimo.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder='Digite "EXCLUIR" para confirmar'
                value={confirmDeleteText}
                onChange={(e) => setConfirmDeleteText(e.target.value)}
                disabled={isDeletingAccount}
                className="max-w-xs text-xs"
              />
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleDeleteAccount}
                disabled={
                  isDeletingAccount ||
                  confirmDeleteText.trim().toUpperCase() !== "EXCLUIR"
                }
                className="gap-1.5"
              >
                {isDeletingAccount ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                Excluir Minha Conta
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
