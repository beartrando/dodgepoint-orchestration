import * as orchestrationProto from "../../../contracts/proto/orchestration";
import * as battleProto from "../../../contracts/proto/battle";
import ResponseAdapter from "../adapter/response";
import parseQueryParams from "../utils/parse-query-params";
import parseBody from "../utils/parse-body";
import jwtFromProxyRequest from "../utils/jwt-from-proxy-request";
import type AuthService from "../../auth/service";
import type GetProfileByUserUseCase from "../../../application/use-cases/profile/get-profile-by-user";
import type {BattleClient} from "../../grpc/clients/battle.client";
import type {MatchmakingClient} from "../../grpc/clients/matchmaking.client";
import type JobService from "../../job/service";

type BattleIdBody = { battleId?: string };

/** Сообщение bot.connecting-request: подключить бота к битве. */
export type BotConnectingRequest = { battleId: string };

/**
 * Битва по HTTP. initBattle — вход в бой и heartbeat очереди: идущая битва, где
 * игрок активен (battle), иначе matchmaking (очередь, формирующаяся или идущая
 * битва, куда игрок принят). Свойства и состояние — по id битвы.
 */
export class BattleController {

    constructor(
        private readonly responseAdapter: ResponseAdapter,
        private readonly authService: AuthService,
        private readonly getProfileByUserUseCase: GetProfileByUserUseCase,
        private readonly battleClient: BattleClient,
        private readonly matchmakingClient: MatchmakingClient,
        private readonly jobService: JobService,
        private readonly botConnectingRequestTopic: string,
    ) {
    }

    async init(
        request: orchestrationProto.ProxyRequest,
    ): Promise<orchestrationProto.ProxyResponse> {
        const profileId = await this.profileId(request);
        const {battleId = ""} = parseBody<BattleIdBody>(request.body);

        const active = await this.battleClient.findActiveProperties({profileId, battleId});

        if (active?.properties) {
            return this.responseAdapter.ok(active);
        }

        return this.responseAdapter.ok(await this.matchmakingClient.init({profileId, battleId}));
    }

    async get(
        request: orchestrationProto.ProxyRequest,
    ): Promise<orchestrationProto.ProxyResponse> {
        await this.profileId(request);
        const {battleId} = parseQueryParams<battleProto.BattleIdRequest>(request.queryParams);

        return this.responseAdapter.ok(await this.battleClient.get({battleId}));
    }

    async getProperties(
        request: orchestrationProto.ProxyRequest,
    ): Promise<orchestrationProto.ProxyResponse> {
        await this.profileId(request);
        const {battleId} = parseQueryParams<battleProto.BattleIdRequest>(request.queryParams);

        return this.responseAdapter.ok(await this.battleClient.getProperties({battleId}));
    }

    async connectBot(
        request: orchestrationProto.ProxyRequest,
    ): Promise<orchestrationProto.ProxyResponse> {
        await this.profileId(request);
        const {battleId} = parseBody<BattleIdBody>(request.body);

        if (battleId) {
            const message: BotConnectingRequest = {battleId};

            await this.jobService.enqueue(this.botConnectingRequestTopic, message);
        }

        return this.responseAdapter.ok({});
    }

    async leave(
        request: orchestrationProto.ProxyRequest,
    ): Promise<orchestrationProto.ProxyResponse> {
        const profileId = await this.profileId(request);
        const {battleId} = parseBody<BattleIdBody>(request.body);

        if (battleId) {
            await this.matchmakingClient.leave({profileId, battleId});
        }

        return this.responseAdapter.ok({});
    }

    private async profileId(request: orchestrationProto.ProxyRequest): Promise<string> {
        const accessToken = jwtFromProxyRequest(request);
        const userId = this.authService.verifyAccessToken(accessToken);
        const response = await this.getProfileByUserUseCase.execute(userId, accessToken);

        if (!response?.profile?.id) {
            throw new Error("Profile not found");
        }

        return response.profile.id;
    }
}

export default BattleController;
