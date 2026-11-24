import * as grpc from '@grpc/grpc-js';
import * as orchestrationProto from '../../../contracts/proto/orchestration';
import callbackError from './callback.error';
import logger from '@shared/logger';
import Router from "../../proxy/router";
import * as engineProto from '../../../contracts/proto/engine';
import * as battleProto from '../../../contracts/proto/battle';
import JoinBattleUseCase from "../../../application/use-cases/battle/join-battle";

export class OrchestrationHandler {
    constructor(
        private readonly router: Router,
        private readonly joinBattleUseCase: JoinBattleUseCase,
    ) {
    }

    /** Добор игрока в идущую битву (matchmaking → orchestration → engine.Join). */
    joinBattle = async (
        call: grpc.ServerUnaryCall<engineProto.BattleJoinRequest, battleProto.BattleResponse>,
        callback: grpc.sendUnaryData<battleProto.BattleResponse>,
    ) => {
        try {
            callback(null, await this.joinBattleUseCase.execute(call.request));
        } catch (err: any) {
            logger.error({err}, "join battle failed");
            callbackError(callback, err);
        }
    };

    proxy = async (
        call: grpc.ServerUnaryCall<
            orchestrationProto.ProxyRequest,
            orchestrationProto.ProxyResponse
        >,
        callback: grpc.sendUnaryData<orchestrationProto.ProxyResponse>,
    ) => {
        try {
            const response = await this.router.handle(call.request);

            callback(null, response);
        } catch (err: any) {
            logger.log(call.request);
            // logger.log(err);
            callbackError(callback, err);
        }
    };

}

export default OrchestrationHandler;
