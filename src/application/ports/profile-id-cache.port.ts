import type UserId from "../../domain/user/value-objects/user-id.vo";

/** Кэш «пользователь → id профиля». Недоступный кэш — это промах, а не ошибка. */
export interface ProfileIdCache {
    get(userId: UserId): Promise<string | null>;

    set(userId: UserId, profileId: string): Promise<void>;
}

export default ProfileIdCache;
