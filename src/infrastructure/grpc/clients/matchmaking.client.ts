import * as grpc from '@grpc/grpc-js';
import * as matchmakingProto from '../../../contracts/proto/matchmaking';
import * as battleProto from '../../../contracts/proto/battle';
import * as emptyProto from '../../../contracts/proto/common/empty';
import grpcConfig from '../config';
import {GrpcClientManager} from '@shared/grpc-client-manager';

export class MatchmakingClient {
    private readonly manager: GrpcClientManager<matchmakingProto.MatchmakingClient>;

    constructor(private readonly url: string) {
        this.manager = new GrpcClientManager(
            () => new matchmakingProto.MatchmakingClient(this.url, grpc.credentials.createInsecure()),
        );
    }

    async init(
        request: matchmakingProto.BattleInitRequest,
        metadata: grpc.Metadata = new grpc.Metadata(),
    ): Promise<battleProto.BattlePropertiesResponse | null> {
        return this.manager.call((client, callback) => client.init(request, metadata, callback));
    }

    async leave(
        request: matchmakingProto.BattleLeaveRequest,
        metadata: grpc.Metadata = new grpc.Metadata(),
    ): Promise<emptyProto.Empty | null> {
        return this.manager.call((client, callback) => client.leave(request, metadata, callback));
    }
}

const matchmakingClient = new MatchmakingClient(grpcConfig.serviceMatchmakingUrl);

export default matchmakingClient;
