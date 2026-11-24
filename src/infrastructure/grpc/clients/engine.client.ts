import * as grpc from '@grpc/grpc-js';
import * as engineProto from '../../../contracts/proto/engine';
import * as battleProto from '../../../contracts/proto/battle';
import grpcConfig from '../config';
import {GrpcClientManager} from '@shared/grpc-client-manager';

export class EngineClient {
    private readonly manager: GrpcClientManager<engineProto.EngineClient>;

    constructor(
        private readonly url: string,
    ) {
        this.manager = new GrpcClientManager(
            () =>
                new engineProto.EngineClient(
                    this.url,
                    grpc.credentials.createInsecure(),
                ),
        );
    }

    async join(
        request: engineProto.BattleJoinRequest,
        metadata: grpc.Metadata = new grpc.Metadata(),
    ): Promise<battleProto.BattleResponse | null> {
        return this.manager.call((client, callback) => client.join(request, metadata, callback));
    }
}

const engineClient = new EngineClient(grpcConfig.serviceEngineUrl);

export default engineClient;
