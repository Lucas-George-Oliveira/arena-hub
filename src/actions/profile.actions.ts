"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import {
  UserRole,
  VerificationStatus,
  type User,
} from "@/generated/prisma/client";
import {
  AuthError,
  getSessionAuthUser,
  hasRole,
  requireUser,
} from "@/lib/auth/rbac";
import { resolveOfficialCityName } from "@/lib/geo/brazil-locations";
import { prisma } from "@/lib/prisma";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";
import {
  getGamifiedAthleteProfile,
  getLocalRankings,
} from "@/services/gamification.service";
import {
  completeOnboardingSchema,
  localRankingsQuerySchema,
  manageUserRoleSchema,
  submitFederationVerificationSchema,
  updateProfileSchema,
  upsertPlayerSportProfileSchema,
  type CompleteOnboardingInput,
  type LocalRankingsQueryInput,
  type ManageUserRoleInput,
  type SubmitFederationVerificationInput,
  type UpdateProfileInput,
  type UpsertPlayerSportProfileInput,
} from "@/validations/profile.schema";

export type ActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      error: string;
      fieldErrors?: Record<string, string[]>;
    };

function handleActionError<T>(error: unknown): ActionResult<T> {
  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of error.issues) {
      const path = issue.path.join(".") || "form";
      if (!fieldErrors[path]) {
        fieldErrors[path] = [];
      }
      fieldErrors[path].push(issue.message);
    }
    return {
      success: false,
      error: "Verifique os campos destacados e tente novamente.",
      fieldErrors,
    };
  }

  if (error instanceof AuthError) {
    return {
      success: false,
      error: error.message,
    };
  }

  if (error instanceof Error) {
    return {
      success: false,
      error: error.message,
    };
  }

  return {
    success: false,
    error: "Ocorreu um erro inesperado ao processar sua solicitação.",
  };
}

/**
 * Conclui o onboarding inicial do usuário após o cadastro no Supabase Auth,
 * criando seu registro relacional, papéis iniciais e modalidades praticadas.
 */
export async function completeOnboardingAction(
  rawInput: CompleteOnboardingInput
): Promise<ActionResult<User>> {
  try {
    const authUser = await getSessionAuthUser();
    if (!authUser || !authUser.email) {
      throw new AuthError(
        "UNAUTHENTICATED",
        "Sessão expirada. Faça login novamente para concluir seu cadastro."
      );
    }

    const input = completeOnboardingSchema.parse(rawInput);

    const existingUserById = await prisma.user.findUnique({
      where: { id: authUser.id },
    });

    if (existingUserById) {
      return {
        success: true,
        data: existingUserById,
      };
    }

    const existingUsername = await prisma.user.findUnique({
      where: { username: input.username },
      select: { id: true },
    });

    if (existingUsername) {
      return {
        success: false,
        error: "Este nome de usuário já está em uso.",
        fieldErrors: {
          username: ["Escolha outro nome de usuário disponível."],
        },
      };
    }

    // Novos cadastros iniciam apenas como PLAYER; papéis de Organizador e Dono de Arena exigem credenciamento aprovado
    const uniqueRolesSet = new Set<UserRole>([UserRole.PLAYER]);

    const activeSports =
      input.sportProfiles.length > 0
        ? await prisma.sport.findMany({
            where: {
              id: { in: input.sportProfiles.map((sp) => sp.sportId) },
              isActive: true,
            },
            select: { id: true },
          })
        : [];

    const validSportIds = new Set(activeSports.map((s) => s.id));
    const validProfiles = input.sportProfiles.filter((sp) =>
      validSportIds.has(sp.sportId)
    );

    const resolvedLocation = await resolveOfficialCityName(
      input.city,
      input.state
    );

    const createdUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          id: authUser.id,
          email: authUser.email!,
          fullName: input.fullName,
          username: input.username,
          city: resolvedLocation.city,
          state: resolvedLocation.state,
          bio: input.bio ?? null,
          avatarUrl: input.avatarUrl ?? null,
          role: UserRole.PLAYER,
          roles: Array.from(uniqueRolesSet),
        },
      });

      if (validProfiles.length > 0) {
        await tx.playerSportProfile.createMany({
          data: validProfiles.map((sp) => ({
            userId: user.id,
            sportId: sp.sportId,
            position: sp.position ?? null,
            dominantSide: sp.dominantSide ?? null,
            skillLevel: sp.skillLevel,
          })),
          skipDuplicates: true,
        });
      }

      return user;
    });

    // Sincroniza flag de onboarding no metadata do Supabase Auth para leitura rápida no middleware
    const supabase = await createSupabaseServerClient();
    await supabase.auth.updateUser({
      data: {
        onboardingCompleted: true,
        fullName: createdUser.fullName,
      },
    });

    revalidatePath("/feed");
    revalidatePath(`/profile/${createdUser.id}`);

    return {
      success: true,
      data: createdUser,
    };
  } catch (error) {
    return handleActionError<User>(error);
  }
}

/**
 * Atualiza os dados cadastrais básicos do usuário autenticado.
 */
export async function updateProfileAction(
  rawInput: UpdateProfileInput
): Promise<ActionResult<User>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = updateProfileSchema.parse(rawInput);

    if (input.username !== currentUser.username) {
      const usernameTaken = await prisma.user.findUnique({
        where: { username: input.username },
        select: { id: true },
      });

      if (usernameTaken) {
        return {
          success: false,
          error: "Este nome de usuário já está em uso.",
          fieldErrors: {
            username: ["Escolha outro nome de usuário."],
          },
        };
      }
    }

    const resolvedLocation = await resolveOfficialCityName(
      input.city,
      input.state
    );

    const updatedUser = await prisma.user.update({
      where: { id: currentUser.id },
      data: {
        fullName: input.fullName,
        username: input.username,
        bio: input.bio ?? null,
        city: resolvedLocation.city,
        state: resolvedLocation.state,
        avatarUrl:
          input.avatarUrl !== undefined
            ? input.avatarUrl
            : currentUser.avatarUrl,
      },
    });

    revalidatePath(`/profile/${currentUser.id}`);
    revalidatePath("/feed");
    revalidatePath("/rankings");

    return {
      success: true,
      data: updatedUser,
    };
  } catch (error) {
    return handleActionError<User>(error);
  }
}

/**
 * Adiciona ou atualiza a ficha técnica do atleta em uma modalidade esportiva
 * sem sobrescrever suas estatísticas históricas acumuladas.
 */
export async function upsertPlayerSportProfileAction(
  rawInput: UpsertPlayerSportProfileInput
): Promise<ActionResult<{ id: string; sportId: string }>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = upsertPlayerSportProfileSchema.parse(rawInput);

    const sport = await prisma.sport.findFirst({
      where: {
        id: input.sportId,
        isActive: true,
      },
      select: { id: true },
    });

    if (!sport) {
      return {
        success: false,
        error: "A modalidade selecionada não existe ou está inativa.",
      };
    }

    const updatedRoles = new Set<UserRole>([
      currentUser.role,
      ...currentUser.roles,
      UserRole.PLAYER,
    ]);

    const profile = await prisma.$transaction(async (tx) => {
      if (!currentUser.roles.includes(UserRole.PLAYER)) {
        await tx.user.update({
          where: { id: currentUser.id },
          data: {
            roles: Array.from(updatedRoles),
          },
        });
      }

      return tx.playerSportProfile.upsert({
        where: {
          userId_sportId: {
            userId: currentUser.id,
            sportId: input.sportId,
          },
        },
        update: {
          position: input.position ?? null,
          dominantSide: input.dominantSide ?? null,
          skillLevel: input.skillLevel,
        },
        create: {
          userId: currentUser.id,
          sportId: input.sportId,
          position: input.position ?? null,
          dominantSide: input.dominantSide ?? null,
          skillLevel: input.skillLevel,
        },
        select: {
          id: true,
          sportId: true,
        },
      });
    });

    revalidatePath(`/profile/${currentUser.id}`);
    revalidatePath("/rankings");

    return {
      success: true,
      data: profile,
    };
  } catch (error) {
    return handleActionError<{ id: string; sportId: string }>(error);
  }
}

/**
 * Habilita um novo papel operacional (ex.: Jogador que passa a Organizar Campeonatos
 * ou cadastrar uma Arena) ou alterna o perfil ativo principal.
 */
export async function manageUserRoleAction(
  rawInput: ManageUserRoleInput
): Promise<ActionResult<User>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = manageUserRoleSchema.parse(rawInput);
    const targetRole = input.role as UserRole;
    const isAdmin = hasRole(currentUser, UserRole.ADMIN, {
      allowAdminOverride: false,
    });
    const currentRoles = Array.from(
      new Set<UserRole>([currentUser.role, ...currentUser.roles])
    );
    const alreadyHasRole = currentRoles.includes(targetRole);
    const shouldDisable =
      input.action === "DISABLE" ||
      (input.action === "TOGGLE" && alreadyHasRole);

    if (shouldDisable) {
      if (!alreadyHasRole) {
        return {
          success: false,
          error: "Este perfil já está desativado na sua conta.",
        };
      }

      const remainingRoles = currentRoles.filter((r) => r !== targetRole);
      if (remainingRoles.length < 1) {
        return {
          success: false,
          error:
            "Você precisa manter pelo menos um perfil ativo na plataforma.",
        };
      }

      const nextPrimaryRole =
        currentUser.role === targetRole ? remainingRoles[0] : currentUser.role;

      const updatedUser = await prisma.user.update({
        where: { id: currentUser.id },
        data: {
          role: nextPrimaryRole,
          roles: remainingRoles,
        },
      });

      revalidatePath("/", "layout");
      revalidatePath("/feed");
      revalidatePath(`/profile/${currentUser.id}`);

      return {
        success: true,
        data: updatedUser,
      };
    }

    if (
      (targetRole === UserRole.ORGANIZER ||
        targetRole === UserRole.VENUE_OWNER) &&
      !alreadyHasRole &&
      !isAdmin
    ) {
      const approvedVerification = await prisma.verificationRequest.findFirst({
        where: {
          userId: currentUser.id,
          type: targetRole === UserRole.ORGANIZER ? "ORGANIZER" : "VENUE_OWNER",
          status: "APPROVED",
        },
        select: { id: true },
      });

      if (!approvedVerification) {
        return {
          success: false,
          error:
            "Para habilitar o perfil de Organizador ou Proprietário de Arena, envie sua solicitação de credenciamento com CPF/CNPJ e comprovante.",
        };
      }
    }

    const rolesSet = new Set<UserRole>([...currentRoles, targetRole]);

    const updatedUser = await prisma.user.update({
      where: { id: currentUser.id },
      data: {
        role:
          input.action === "SET_PRIMARY" || input.setAsPrimary
            ? targetRole
            : currentUser.role,
        roles: Array.from(rolesSet),
      },
    });

    revalidatePath("/", "layout");
    revalidatePath("/feed");
    revalidatePath(`/profile/${currentUser.id}`);

    return {
      success: true,
      data: updatedUser,
    };
  } catch (error) {
    return handleActionError<User>(error);
  }
}

/**
 * Carrega o perfil gamificado completo de um atleta (estatísticas, histórico e badges).
 */
export async function getAthleteProfileAction(userId: string) {
  try {
    await requireUser({ mode: "throw" });

    if (!userId || !userId.trim()) {
      return {
        success: false as const,
        error: "Identificador de atleta inválido.",
      };
    }

    const profileData = await getGamifiedAthleteProfile(userId.trim());

    if (!profileData) {
      return {
        success: false as const,
        error: "Perfil de atleta não encontrado.",
      };
    }

    return {
      success: true as const,
      data: profileData,
    };
  } catch (error) {
    return handleActionError<
      NonNullable<Awaited<ReturnType<typeof getGamifiedAthleteProfile>>>
    >(error);
  }
}

/**
 * Consulta os rankings locais (Atletas, Equipes e Organizadores) filtrados por cidade, UF e modalidade.
 */
export async function getLocalRankingsAction(
  rawQuery: LocalRankingsQueryInput
) {
  try {
    await requireUser({ mode: "throw" });
    const query = localRankingsQuerySchema.parse(rawQuery);
    const rankings = await getLocalRankings(query);

    return {
      success: true as const,
      data: rankings,
    };
  } catch (error) {
    return handleActionError<Awaited<ReturnType<typeof getLocalRankings>>>(
      error
    );
  }
}

/**
 * Envia uma solicitação de verificação de Atleta Federado (com carteirinha privada).
 */
export async function submitFederationVerificationAction(
  rawInput: SubmitFederationVerificationInput
): Promise<ActionResult<{ requestId: string }>> {
  try {
    const user = await requireUser({ mode: "throw" });
    const input = submitFederationVerificationSchema.parse(rawInput);

    if (user.isFederated) {
      return {
        success: false,
        error: "Seu perfil já possui o selo oficial de Atleta Federado.",
      };
    }

    const existingPending = await prisma.federationVerificationRequest.findFirst(
      {
        where: {
          userId: user.id,
          status: VerificationStatus.PENDING,
        },
        select: { id: true },
      }
    );

    if (existingPending) {
      return {
        success: false,
        error:
          "Você já possui uma solicitação de Atleta Federado em análise. Aguarde a moderação.",
      };
    }

    const created = await prisma.federationVerificationRequest.create({
      data: {
        userId: user.id,
        sportId: input.sportId?.trim() || null,
        federationName: input.federationName,
        federationCode: input.federationCode,
        documentUrl: input.documentUrl,
        status: VerificationStatus.PENDING,
      },
      select: { id: true },
    });

    revalidatePath(`/profile/${user.id}`);
    revalidatePath("/admin");

    return {
      success: true,
      data: { requestId: created.id },
    };
  } catch (error) {
    return handleActionError<{ requestId: string }>(error);
  }
}

/**
 * Gera URL assinada temporária para visualizar a carteirinha enviada no bucket privado `federation-docs`.
 */
export async function getFederationDocSignedUrlAction(
  requestId: string
): Promise<ActionResult<{ signedUrl: string }>> {
  try {
    const user = await requireUser({ mode: "throw" });

    const req = await prisma.federationVerificationRequest.findUnique({
      where: { id: requestId },
      select: { id: true, userId: true, documentUrl: true },
    });

    if (!req || !req.documentUrl) {
      return { success: false, error: "Documento não encontrado." };
    }

    const isAdmin = hasRole(user, UserRole.ADMIN, { allowAdminOverride: false });
    if (!isAdmin && req.userId !== user.id) {
      return {
        success: false,
        error: "Sem permissão para acessar este documento.",
      };
    }

    if (req.documentUrl.startsWith("http")) {
      return { success: true, data: { signedUrl: req.documentUrl } };
    }

    const adminSupabase = createSupabaseAdminClient();
    const { data, error } = await adminSupabase.storage
      .from("federation-docs")
      .createSignedUrl(req.documentUrl, 300);

    if (error || !data?.signedUrl) {
      return {
        success: false,
        error:
          "Não foi possível gerar o link temporário da carteirinha. Verifique o Storage.",
      };
    }

    return {
      success: true,
      data: { signedUrl: data.signedUrl },
    };
  } catch (error) {
    return handleActionError<{ signedUrl: string }>(error);
  }
}