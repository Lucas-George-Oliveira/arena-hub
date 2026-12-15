import { z } from "zod";
import { MessagePermission, ProfileVisibility } from "@/generated/prisma/client";

export const updatePrivacySettingsSchema = z.object({
  profileVisibility: z.nativeEnum(ProfileVisibility),
  allowMessagesFrom: z.nativeEnum(MessagePermission),
  showStatsPublicly: z.boolean(),
});

export type UpdatePrivacySettingsInput = z.infer<
  typeof updatePrivacySettingsSchema
>;
