import {ExpiringCacheStore, type ExpiringCacheStoreOptions} from "@shared/cache-store";
import logger from "@shared/logger";
import type ProfileIdCache from "../../application/ports/profile-id-cache.port";
import type UserId from "../../domain/user/value-objects/user-id.vo";

type ProfileIdRecord = { id: { value: string }; profileId: string };

/**
 * Id профилей в Redis (TASK-29), ключ — id пользователя. Redis недоступен — get даёт
 * промах, set ничего не делает: вход в бой от кэша не зависит.
 */
export class RedisProfileIdCache implements ProfileIdCache {
    private readonly store: ExpiringCacheStore<ProfileIdRecord>;
    private failing = false;

    constructor(client: unknown, options: ExpiringCacheStoreOptions, now: () => number = Date.now) {
        this.store = new ExpiringCacheStore<ProfileIdRecord>(
            "orchestration:profile-id:",
            "orchestration:profile-ids",
            {
                toPersistence: ({id, profileId}) => ({userId: id.value, profileId}),
                toDomain: (data) => {
                    const {userId, profileId} = data as { userId: string; profileId: string };

                    return {id: {value: userId}, profileId};
                },
            },
            options,
            now,
        );
        this.store.setClient(client);
    }

    async get(userId: UserId): Promise<string | null> {
        const record = await this.safe(() => this.store.get(userId));

        return record?.id.value === userId.value ? record.profileId : null;
    }

    async set(userId: UserId, profileId: string): Promise<void> {
        await this.safe(() => this.store.set({id: {value: userId.value}, profileId}));
    }

    /** Ошибка пишется один раз за сбой, а не на каждый запрос. */
    private async safe<T>(operation: () => Promise<T>): Promise<T | null> {
        try {
            const result = await operation();

            this.failing = false;
            return result;
        } catch (err) {
            if (!this.failing) {
                this.failing = true;
                logger.warn({err}, "profile id cache is unavailable, using profile service");
            }
            return null;
        }
    }
}

export default RedisProfileIdCache;
