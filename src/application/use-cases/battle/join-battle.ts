import * as engineProto from "../../../contracts/proto/engine";
import * as battleProto from "../../../contracts/proto/battle";
import {EngineClient} from "../../../infrastructure/grpc/clients/engine.client";

/**
 * Добор игрока в идущую битву: matchmaking решил, куда посадить игрока,
 * orchestration передаёт это в engine.
 */
export class JoinBattleUseCase {
    constructor(
        private readonly engineClient: EngineClient,
    ) {
    }

    async execute(request: engineProto.BattleJoinRequest): Promise<battleProto.BattleResponse> {
        const response = await this.engineClient.join(request);

        if (!response) {
            throw new Error("Engine returned empty response on join");
        }

        return response;
    }
}

export default JoinBattleUseCase;
