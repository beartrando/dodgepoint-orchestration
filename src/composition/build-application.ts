import battleClient from "../infrastructure/grpc/clients/battle.client";
import matchmakingClient from "../infrastructure/grpc/clients/matchmaking.client";
import BattleController from "../infrastructure/proxy/controllers/battle.controller";
import BattleRoutes from "../infrastructure/proxy/routes/battle.routes";
import DbService from "../infrastructure/db/service";
import MessageService from "../infrastructure/message/service";
import JobService from "../infrastructure/job/service";
import AnonymousSignInUseCase from "../application/use-cases/auth/anonymous-sign-in";
import GetUserUseCase from "../application/use-cases/auth/get-user";
import LogoutUseCase from "../application/use-cases/auth/logout";
import RefreshTokensUseCase from "../application/use-cases/auth/refresh-tokens";
import HealthUseCase from "../application/use-cases/health/health";
import StatusUseCase from "../application/use-cases/health/status";
import LivezUseCase from "../application/use-cases/health/livez";
import ReadyzUseCase from "../application/use-cases/health/readyz";
import HealthHandler from "../infrastructure/grpc/handlers/health.handler";
import GrpcService from "../infrastructure/grpc/service";
import GetOrCreateProfileUseCase from "../application/use-cases/profile/get-or-create-profile";
import GetProfileUseCase from "../application/use-cases/profile/get-profile";
import AuthController from "../infrastructure/proxy/controllers/auth.controller";
import ProfileController from "../infrastructure/proxy/controllers/profile.controller";
import AuthRoutes from "../infrastructure/proxy/routes/auth.routes";
import UpdateProfileUseCase from "../application/use-cases/profile/update-profile";
import ProfileRoutes from "../infrastructure/proxy/routes/profile.routes";
import Router from "../infrastructure/proxy/router";
import OrchestrationHandler from "../infrastructure/grpc/handlers/orchestration.handler";
import grpcConfig from "../infrastructure/grpc/config";
import Application from "../application/application";
import jobConfig from "../infrastructure/job/config";
import authConfig from "../infrastructure/auth/config";
import AuthService from "../infrastructure/auth/service";
import GetProfileByUserUseCase from "../application/use-cases/profile/get-profile-by-user";
import GetProfileIdByUserUseCase from "../application/use-cases/profile/get-profile-id-by-user";
import CacheService from "../infrastructure/cache/service";
import cacheConfig from "../infrastructure/cache/config";
import RedisProfileIdCache from "../infrastructure/cache/profile-id.cache";
import ProfileIdMetrics from "../infrastructure/telemetry/profile-id.metrics";
import messageConfig from "../infrastructure/message/configs/message.config";
import messageProducersConfig from "../infrastructure/message/configs/producers.config";
import ResponseAdapter from "../infrastructure/proxy/adapter/response";

function buildApplication() {
    const authService = new AuthService(authConfig);

    const messageService = new MessageService(messageConfig);
    const jobService = new JobService(jobConfig, messageConfig, messageProducersConfig)
    const dbService = new DbService();
    const cacheService = new CacheService(cacheConfig);

    const anonymousSignInUseCase = new AnonymousSignInUseCase();
    const getOrCreateProfileUseCase = new GetOrCreateProfileUseCase();
    const getUserUseCase = new GetUserUseCase();
    const refreshTokensUseCase = new RefreshTokensUseCase();
    const logoutUseCase = new LogoutUseCase();

    const responseAdapter = new ResponseAdapter();

    const healthUseCase = new HealthUseCase(dbService, messageService, jobService);
    const statusUseCase = new StatusUseCase;
    const livezUseCase = new LivezUseCase;
    const readyzUseCase = new ReadyzUseCase;

    const authController = new AuthController(
        responseAdapter,
        authService,
        anonymousSignInUseCase,
        getOrCreateProfileUseCase,
        getUserUseCase,
        refreshTokensUseCase,
        logoutUseCase
    );

    const getProfileUseCase = new GetProfileUseCase();
    const getProfileByUserUseCase = new GetProfileByUserUseCase();
    const getProfileIdByUserUseCase = new GetProfileIdByUserUseCase(
        getProfileByUserUseCase,
        new RedisProfileIdCache(cacheService.client, cacheConfig.profileId),
        new ProfileIdMetrics(),
    );
    const updateProfileUseCase = new UpdateProfileUseCase();

    const profileController = new ProfileController(
        responseAdapter,
        authService,
        getProfileByUserUseCase,
        getProfileUseCase,
        updateProfileUseCase,
    );

    const authRoutes = new AuthRoutes(authController);
    const profileRoutes = new ProfileRoutes(profileController);

    const battleController = new BattleController(
        responseAdapter,
        authService,
        getProfileIdByUserUseCase,
        battleClient,
        matchmakingClient,
        jobService,
        messageProducersConfig.botConnectingRequest,
    );
    const battleRoutes = new BattleRoutes(battleController);

    const router = new Router(authRoutes, profileRoutes, battleRoutes);

    const orchestrationHandler = new OrchestrationHandler(router);
    const healthHandler = new HealthHandler(healthUseCase, statusUseCase, livezUseCase, readyzUseCase);

    const grpcService = new GrpcService(grpcConfig.port, orchestrationHandler, healthHandler);
    return new Application(grpcService, dbService, jobService, messageService, cacheService);
}


export default buildApplication;
