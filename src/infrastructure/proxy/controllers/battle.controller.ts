import * as orchestrationProto from "../../../contracts/proto/orchestration";
import * as battleProto from "../../../contracts/proto/battle";
import ResponseAdapter from "../adapter/response";
import parseQueryParams from "../utils/parse-query-params";
import parseBody from "../utils/parse-body";
import jwtFromProxyRequest from "../utils/jwt-from-proxy-request";
import type AuthService from "../../auth/service";
import type GetProfileIdByUserUseCase from "../../../application/use-cases/profile/get-profile-id-by-user";
import type UserId from "../../../domain/user/value-objects/user-id.vo";
import type SessionAccessToken from "../../../domain/session/value-objects/session-access-token.vo";
import type {BattleClient} from "../../grpc/clients/battle.client";
import type {MatchmakingClient} from "../../grpc/clients/matchmaking.client";
import type JobService from "../../job/service";

type BattleIdBody = { battleId?: string };

/**
 * Тело initBattle: бот сообщает о себе сам (type = PARTICIPANT_TYPE_BOT или 1);
 * rejoin — вернуться в battleId после своего выхода (TASK-19);
 * noBots — кнопка «без ботов»: новая битва, в которую боты не заходят (TASK-21);
 * training — кнопка «тренировка»: личная битва с ботами, которые не стреляют (TASK-2).
 */
type BattleInitBody = BattleIdBody & { type?: string | number; rejoin?: boolean; noBots?: boolean; training?: boolean };

/** Сообщение bot.connecting-request: подключить бота к битве. */
export type BotConnectingRequest = { battleId: string };

/**
 * Битва по HTTP. initBattle — вход в бой и heartbeat очереди: идущая битва, где
 * игрок активен (battle), иначе matchmaking (очередь, формирующаяся или идущая
 * битва, куда игрок принят; статус битвы — из battle, если она там уже есть).
 * Свойства и состояние — по id битвы: нужен верный токен, профиль не запрашивается (TASK-29).
 */
export class BattleController {

    constructor(
        private readonly responseAdapter: ResponseAdapter,
        private readonly authService: AuthService,
        private readonly getProfileIdByUserUseCase: GetProfileIdByUserUseCase,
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
        const {battleId = "", type, rejoin, noBots, training} = parseBody<BattleInitBody>(request.body);

        const active = await this.battleClient.findActiveProperties({profileId, battleId});

        if (active?.properties) {
            return this.responseAdapter.ok(active);
        }

        const matched = await this.matchmakingClient.init({
            profileId,
            battleId,
            type: participantType(type),
            rejoin: rejoin === true,
            noBots: noBots === true,
            training: training === true,
        });

        return this.responseAdapter.ok(await this.withBattleStatus(matched));
    }

    async get(
        request: orchestrationProto.ProxyRequest,
    ): Promise<orchestrationProto.ProxyResponse> {
        this.authorize(request);
        const {battleId} = parseQueryParams<battleProto.BattleIdRequest>(request.queryParams);

        return this.responseAdapter.ok(await this.battleClient.get({battleId}));
    }

    async getProperties(
        request: orchestrationProto.ProxyRequest,
    ): Promise<orchestrationProto.ProxyResponse> {
        this.authorize(request);
        const {battleId} = parseQueryParams<battleProto.BattleIdRequest>(request.queryParams);

        return this.responseAdapter.ok(await this.battleClient.getProperties({battleId}));
    }

    async connectBot(
        request: orchestrationProto.ProxyRequest,
    ): Promise<orchestrationProto.ProxyResponse> {
        this.authorize(request);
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

    /**
     * Источник истины для статуса битвы — battle (DODGEPOINT-35). Matchmaking называет
     * MATCHED и битву, которую только что сформировал, и идущую, куда добрал игрока
     * (перезаход выбывшего). Если battle битву уже знает, статус берётся из battle;
     * не знает (engine её ещё не принял) или не ответил — остаётся MATCHED.
     */
    private async withBattleStatus(
        response: battleProto.BattlePropertiesResponse | null,
    ): Promise<battleProto.BattlePropertiesResponse | null> {
        const properties = response?.properties;

        if (!properties?.id || properties.status !== battleProto.BattleStatus.MATCHED) {
            return response;
        }

        const status = await this.battleClient.getProperties({battleId: properties.id})
            .then((known) => known?.properties?.status)
            .catch(() => undefined);

        if (!status) {
            return response;
        }

        return {...response, properties: {...properties, status}};
    }

    /** Проверка токена — на каждый запрос, кэш id профиля её не заменяет. */
    private authorize(request: orchestrationProto.ProxyRequest): { userId: UserId; accessToken: SessionAccessToken } {
        const accessToken = jwtFromProxyRequest(request);

        return {userId: this.authService.verifyAccessToken(accessToken), accessToken};
    }

    private async profileId(request: orchestrationProto.ProxyRequest): Promise<string> {
        const {userId, accessToken} = this.authorize(request);

        return this.getProfileIdByUserUseCase.execute(userId, accessToken);
    }
}

/** Неизвестное или пустое значение — человек (UNSPECIFIED). */
function participantType(type: string | number | undefined): battleProto.ParticipantType {
    if (type === undefined || type === null || type === "") {
        return battleProto.ParticipantType.PARTICIPANT_TYPE_UNSPECIFIED;
    }

    const value = battleProto.participantTypeFromJSON(type);

    return value === battleProto.ParticipantType.UNRECOGNIZED
        ? battleProto.ParticipantType.PARTICIPANT_TYPE_UNSPECIFIED
        : value;
}

export default BattleController;
