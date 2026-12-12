export const cacheConfig = {
    host: process.env.REDIS_HOST || "redis",
    port: Number(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    profileId: {
        /** Сколько секунд помнить id профиля пользователя. */
        ttlSeconds: Number(process.env.PROFILE_ID_CACHE_TTL_SECONDS) || 3600,
        /** Сколько пользователей помнить. */
        maxSize: Number(process.env.PROFILE_ID_CACHE_MAX_SIZE) || 10000,
    },
};

export type CacheConfig = typeof cacheConfig;

export default cacheConfig;
