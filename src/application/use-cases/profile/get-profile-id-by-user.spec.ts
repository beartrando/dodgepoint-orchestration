import GetProfileIdByUserUseCase from "./get-profile-id-by-user";
import type GetProfileByUserUseCase from "./get-profile-by-user";
import RedisProfileIdCache from "../../../infrastructure/cache/profile-id.cache";
import UserId from "../../../domain/user/value-objects/user-id.vo";
import SessionAccessToken from "../../../domain/session/value-objects/session-access-token.vo";

const TOKEN = new SessionAccessToken("token");
const U1 = new UserId("u1");
const U2 = new UserId("u2");
const U3 = new UserId("u3");

/** Redis в памяти: только команды ExpiringCacheStore, время — ручное. */
class FakeRedis {
    now = 0;
    down = false;
    private readonly values = new Map<string, { value: string; expiresAt: number }>();
    private readonly scores = new Map<string, number>();

    async get(key: string) {
        this.check();
        const entry = this.values.get(key);

        return entry && entry.expiresAt > this.now ? entry.value : null;
    }

    async set(key: string, value: string, _ex: "EX", seconds: number) {
        this.check();
        this.values.set(key, {value, expiresAt: this.now + seconds * 1000});
    }

    async del(...keys: string[]) {
        keys.forEach(key => this.values.delete(key));
    }

    async zadd(_index: string, score: number, id: string) {
        this.scores.set(id, score);
    }

    async zremrangebyscore(_index: string, _min: string, max: number) {
        [...this.scores].filter(([, score]) => score <= max).forEach(([id]) => this.scores.delete(id));
    }

    async zcard() {
        return this.scores.size;
    }

    async zpopmin(_index: string, count: number) {
        const popped = [...this.scores].sort((a, b) => a[1] - b[1]).slice(0, count);

        popped.forEach(([id]) => this.scores.delete(id));
        return popped.flatMap(([id, score]) => [id, String(score)]);
    }

    private check() {
        if (this.down) throw new Error("redis is down");
    }
}

function build(options = {ttlSeconds: 60, maxSize: 100}) {
    const redis = new FakeRedis();
    const profile = {execute: jest.fn(async (userId: UserId): Promise<any> => ({profile: {id: `profile-${userId.value}`}}))};
    const observer = {lookup: jest.fn()};
    const useCase = new GetProfileIdByUserUseCase(
        profile as unknown as GetProfileByUserUseCase,
        new RedisProfileIdCache(redis, options, () => redis.now),
        observer,
    );

    return {redis, profile, observer, useCase, results: () => observer.lookup.mock.calls.map(([result]) => result)};
}

describe("GetProfileIdByUserUseCase: кэш id профиля (TASK-29)", () => {
    it("первый запрос идёт в profile, повторные — из кэша", async () => {
        const {useCase, profile, results} = build();

        for (let i = 0; i < 3; i++) {
            expect(await useCase.execute(U1, TOKEN)).toBe("profile-u1");
        }

        expect(profile.execute).toHaveBeenCalledTimes(1);
        expect(profile.execute).toHaveBeenCalledWith(U1, TOKEN);
        expect(results()).toEqual(["miss", "hit", "hit"]);
    });

    it("после TTL id запрашивается заново", async () => {
        const {useCase, profile, redis} = build();

        await useCase.execute(U1, TOKEN);
        redis.now = 59_999;
        await useCase.execute(U1, TOKEN);
        expect(profile.execute).toHaveBeenCalledTimes(1);

        redis.now = 60_000;
        await useCase.execute(U1, TOKEN);
        expect(profile.execute).toHaveBeenCalledTimes(2);
    });

    it("сверх maxSize вытесняется запись, истекающая раньше других", async () => {
        const {useCase, profile, redis} = build({ttlSeconds: 60, maxSize: 2});

        for (const user of [U1, U2, U3]) {
            await useCase.execute(user, TOKEN);
            redis.now += 1;
        }
        profile.execute.mockClear();

        await useCase.execute(U2, TOKEN);
        await useCase.execute(U3, TOKEN);
        expect(profile.execute).not.toHaveBeenCalled();

        await useCase.execute(U1, TOKEN);
        expect(profile.execute).toHaveBeenCalledTimes(1);
    });

    it("каждый пользователь получает только свой профиль", async () => {
        const {useCase} = build();

        for (let i = 0; i < 2; i++) {
            expect(await useCase.execute(U1, TOKEN)).toBe("profile-u1");
            expect(await useCase.execute(U2, TOKEN)).toBe("profile-u2");
        }
    });

    it("ошибка profile и отсутствие профиля не кэшируются", async () => {
        const {useCase, profile, results} = build();

        profile.execute.mockRejectedValueOnce(new Error("UNAVAILABLE"));
        await expect(useCase.execute(U1, TOKEN)).rejects.toThrow("UNAVAILABLE");

        profile.execute.mockResolvedValueOnce(null);
        await expect(useCase.execute(U1, TOKEN)).rejects.toThrow("Profile not found");

        expect(await useCase.execute(U1, TOKEN)).toBe("profile-u1");
        expect(results()).toEqual(["failed", "failed", "miss"]);
    });

    it("Redis недоступен — id берётся из profile", async () => {
        const {useCase, profile, redis} = build();

        redis.down = true;

        expect(await useCase.execute(U1, TOKEN)).toBe("profile-u1");
        expect(await useCase.execute(U1, TOKEN)).toBe("profile-u1");
        expect(profile.execute).toHaveBeenCalledTimes(2);
    });
});
