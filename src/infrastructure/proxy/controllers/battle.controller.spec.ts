import BattleController from "./battle.controller";
import ResponseAdapter from "../adapter/response";
import type AuthService from "../../auth/service";
import type GetProfileByUserUseCase from "../../../application/use-cases/profile/get-profile-by-user";
import type {BattleClient} from "../../grpc/clients/battle.client";
import type {MatchmakingClient} from "../../grpc/clients/matchmaking.client";
import type JobService from "../../job/service";
import * as orchestrationProto from "../../../contracts/proto/orchestration";
import * as battleProto from "../../../contracts/proto/battle";

const PROPERTIES = (id: string, status: number) => ({properties: {id, status, playerIds: ["p1"], botIds: []}});

function build() {
    const battleClient = {
        findActiveProperties: jest.fn().mockResolvedValue({}),
        getProperties: jest.fn().mockResolvedValue(PROPERTIES("b1", 4)),
        get: jest.fn().mockResolvedValue({battles: {items: []}}),
    };
    const matchmakingClient = {
        init: jest.fn().mockResolvedValue(PROPERTIES("queued", 1)),
        leave: jest.fn().mockResolvedValue({}),
    };
    const jobService = {enqueue: jest.fn().mockResolvedValue(1)};
    const authService = {verifyAccessToken: jest.fn().mockReturnValue({value: "u1"})};
    const getProfileByUser = {execute: jest.fn().mockResolvedValue({profile: {id: "p1"}})};

    const controller = new BattleController(
        new ResponseAdapter(),
        authService as unknown as AuthService,
        getProfileByUser as unknown as GetProfileByUserUseCase,
        battleClient as unknown as BattleClient,
        matchmakingClient as unknown as MatchmakingClient,
        jobService as unknown as JobService,
        "bot.connecting-request",
    );

    return {controller, battleClient, matchmakingClient, jobService};
}

const request = (body?: object, query: Record<string, string> = {}): orchestrationProto.ProxyRequest => ({
    method: "POST",
    path: "",
    headers: [{key: "Authorization", value: "Bearer token"}],
    queryParams: Object.entries(query).map(([key, value]) => ({key, value})),
    body: Buffer.from(body ? JSON.stringify(body) : ""),
} as orchestrationProto.ProxyRequest);

const json = (response: orchestrationProto.ProxyResponse) => JSON.parse(Buffer.from(response.body).toString());

describe("BattleController", () => {
    test("initBattle: игрок активен в идущей битве — её свойства, matchmaking не вызывается", async () => {
        const {controller, battleClient, matchmakingClient} = build();

        battleClient.findActiveProperties.mockResolvedValueOnce(PROPERTIES("b1", 4));

        const body = json(await controller.init(request({battleId: "b1"})));

        expect(body.properties.id).toBe("b1");
        expect(battleClient.findActiveProperties).toHaveBeenCalledWith({profileId: "p1", battleId: "b1"});
        expect(matchmakingClient.init).not.toHaveBeenCalled();
    });

    test("initBattle: в battle ничего — matchmaking (очередь и heartbeat)", async () => {
        const {controller, matchmakingClient} = build();

        const body = json(await controller.init(request()));

        expect(body.properties.id).toBe("queued");
        expect(matchmakingClient.init).toHaveBeenCalledWith({
            profileId: "p1",
            battleId: "",
            type: battleProto.ParticipantType.PARTICIPANT_TYPE_UNSPECIFIED,
            rejoin: false,
            noBots: false,
            training: false,
        });
    });

    test("initBattle: добор в идущую битву — статус из battle, остальное из matchmaking (DODGEPOINT-35)", async () => {
        const {controller, battleClient, matchmakingClient} = build();

        matchmakingClient.init.mockResolvedValueOnce({properties: {id: "b1", status: 2, playerIds: ["p1", "p2"], botIds: []}});
        battleClient.getProperties.mockResolvedValueOnce(PROPERTIES("b1", 4));

        const body = json(await controller.init(request({battleId: "b1"})));

        expect(battleClient.getProperties).toHaveBeenCalledWith({battleId: "b1"});
        expect(body.properties.status).toBe(battleProto.BattleStatus.STARTED);
        expect(body.properties.playerIds).toEqual(["p1", "p2"]);
    });

    test("initBattle: только что сформированная битва, battle её не знает — MATCHED", async () => {
        const {controller, battleClient, matchmakingClient} = build();

        matchmakingClient.init.mockResolvedValueOnce(PROPERTIES("new", 2));
        battleClient.getProperties.mockResolvedValueOnce({});

        expect(json(await controller.init(request())).properties.status).toBe(battleProto.BattleStatus.MATCHED);
    });

    test("initBattle: battle не ответил — ответ matchmaking без изменений", async () => {
        const {controller, battleClient, matchmakingClient} = build();

        matchmakingClient.init.mockResolvedValueOnce(PROPERTIES("b1", 2));
        battleClient.getProperties.mockRejectedValueOnce(new Error("UNAVAILABLE"));

        expect(json(await controller.init(request())).properties.status).toBe(battleProto.BattleStatus.MATCHED);
    });

    test("initBattle: очередь (не MATCHED) — battle не спрашиваем", async () => {
        const {controller, battleClient} = build();

        await controller.init(request());

        expect(battleClient.getProperties).not.toHaveBeenCalled();
    });

    test.each([
        ["PARTICIPANT_TYPE_BOT", battleProto.ParticipantType.PARTICIPANT_TYPE_BOT],
        [1, battleProto.ParticipantType.PARTICIPANT_TYPE_BOT],
        ["garbage", battleProto.ParticipantType.PARTICIPANT_TYPE_UNSPECIFIED],
    ])("initBattle: type = %p передаётся в matchmaking", async (type, expected) => {
        const {controller, matchmakingClient} = build();

        await controller.init(request({battleId: "b1", type}));

        expect(matchmakingClient.init).toHaveBeenCalledWith({profileId: "p1", battleId: "b1", type: expected, rejoin: false, noBots: false, training: false});
    });

    test("initBattle: rejoin = true передаётся в matchmaking (TASK-19)", async () => {
        const {controller, matchmakingClient} = build();

        await controller.init(request({battleId: "b1", rejoin: true}));

        expect(matchmakingClient.init).toHaveBeenCalledWith(expect.objectContaining({battleId: "b1", rejoin: true}));
    });

    test("initBattle: training = true передаётся в matchmaking (TASK-2)", async () => {
        const {controller, matchmakingClient} = build();

        await controller.init(request({training: true}));

        expect(matchmakingClient.init).toHaveBeenCalledWith(expect.objectContaining({battleId: "", training: true}));
    });

    test("initBattle: noBots = true передаётся в matchmaking (TASK-21)", async () => {
        const {controller, matchmakingClient} = build();

        await controller.init(request({noBots: true}));

        expect(matchmakingClient.init).toHaveBeenCalledWith(expect.objectContaining({battleId: "", noBots: true}));
    });

    test("getProperties по id битвы", async () => {
        const {controller, battleClient} = build();

        const body = json(await controller.getProperties(request(undefined, {battleId: "b1"})));

        expect(body.properties.id).toBe("b1");
        expect(battleClient.getProperties).toHaveBeenCalledWith({battleId: "b1"});
    });

    test("connectBot ставит bot.connecting-request", async () => {
        const {controller, jobService} = build();

        await controller.connectBot(request({battleId: "b1"}));

        expect(jobService.enqueue).toHaveBeenCalledWith("bot.connecting-request", {battleId: "b1"});
    });

    test("leave уходит в matchmaking от имени игрока", async () => {
        const {controller, matchmakingClient} = build();

        await controller.leave(request({battleId: "b1"}));

        expect(matchmakingClient.leave).toHaveBeenCalledWith({profileId: "p1", battleId: "b1"});
    });

    test("без токена — ошибка, сервисы не вызываются", async () => {
        const {controller, matchmakingClient, battleClient} = build();

        await expect(controller.init({...request(), headers: []})).rejects.toThrow("Authorization header is missing");
        expect(battleClient.findActiveProperties).not.toHaveBeenCalled();
        expect(matchmakingClient.init).not.toHaveBeenCalled();
    });
});
