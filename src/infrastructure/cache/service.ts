import Redis from "ioredis";
import logger from "@shared/logger";
import type {CacheConfig} from "./config";

/**
 * Подключение к Redis для кэшей. Запуск сервиса его не ждёт и в health он не входит:
 * без Redis сервис работает, только обращается к profile чаще. Команды при обрыве не
 * копятся и не висят — сразу ошибка.
 */
export class CacheService {
    readonly client: Redis;

    constructor(config: Pick<CacheConfig, "host" | "port" | "password">) {
        this.client = new Redis({
            host: config.host,
            port: config.port,
            password: config.password,
            lazyConnect: true,
            enableOfflineQueue: false,
            maxRetriesPerRequest: 1,
            commandTimeout: 300,
            retryStrategy: attempt => Math.min(attempt * 500, 5000),
        });

        let down = false;

        this.client.on("error", err => {
            if (!down) {
                down = true;
                logger.warn({err}, "Redis unavailable, reconnecting in background");
            }
        });
        this.client.on("ready", () => {
            down = false;
            logger.info("✅ Redis initialized");
        });
    }

    start(): void {
        // Ошибку первого подключения пишет обработчик error, дальше — retryStrategy.
        this.client.connect().catch(() => undefined);
    }

    stop(): void {
        this.client.disconnect();
    }
}

export default CacheService;
