import type UserId from "../../../domain/user/value-objects/user-id.vo";
import type SessionAccessToken from "../../../domain/session/value-objects/session-access-token.vo";
import type ProfileIdCache from "../../ports/profile-id-cache.port";
import type GetProfileByUserUseCase from "./get-profile-by-user";

/** Откуда взят id профиля: hit — из кэша; miss — из profile; failed — profile не ответил или профиля нет. */
export type ProfileIdLookupResult = "hit" | "miss" | "failed";

export interface ProfileIdLookupObserver {
    lookup(result: ProfileIdLookupResult): void;
}

/**
 * Id профиля пользователя (TASK-29). Он не меняется, поэтому кэшируется; остальные
 * поля профиля меняются и сюда не входят. userId — только из проверенного токена:
 * токен проверяется на каждый запрос до обращения сюда. Отсутствие профиля и ошибки
 * profile не кэшируются.
 */
export class GetProfileIdByUserUseCase {
    constructor(
        private readonly getProfileByUser: GetProfileByUserUseCase,
        private readonly cache: ProfileIdCache,
        private readonly observer?: ProfileIdLookupObserver,
    ) {
    }

    async execute(userId: UserId, accessToken: SessionAccessToken): Promise<string> {
        const cached = await this.cache.get(userId);

        if (cached) {
            this.observer?.lookup("hit");
            return cached;
        }

        let profileId: string | undefined;

        try {
            profileId = (await this.getProfileByUser.execute(userId, accessToken))?.profile?.id;
        } finally {
            this.observer?.lookup(profileId ? "miss" : "failed");
        }

        if (!profileId) {
            throw new Error("Profile not found");
        }

        await this.cache.set(userId, profileId);

        return profileId;
    }
}

export default GetProfileIdByUserUseCase;
