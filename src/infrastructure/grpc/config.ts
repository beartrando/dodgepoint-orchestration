export const grpcConfig = {
    port: Number(process.env.GRPC_PORT ?? 50051),

    serviceAuthUrl: process.env.SERVICE_AUTH_URL ?? 'auth:50051',
    serviceProfileUrl: process.env.SERVICE_PROFILE_URL ?? 'profile:50051',
    serviceMatchmakingUrl: process.env.SERVICE_MATCHMAKING_URL ?? 'matchmaking:50051',
    serviceBattleUrl: process.env.SERVICE_BATTLE_URL ?? 'battle:50051',
};

export default grpcConfig;
