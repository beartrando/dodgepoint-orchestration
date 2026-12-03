import * as grpc from '@grpc/grpc-js';
import * as battleProto from '../../../contracts/proto/battle';
import grpcConfig from '../config';
import {GrpcClientManager} from '@shared/grpc-client-manager';

export class BattleClient {
    private readonly manager: GrpcClientManager<battleProto.BattleClient>;

    constructor(private readonly url: string) {
        this.manager = new GrpcClientManager(
            () => new battleProto.BattleClient(this.url, grpc.credentials.createInsecure()),
        );
    }

    async get(
        request: battleProto.BattleIdRequest,
        metadata: grpc.Metadata = new grpc.Metadata(),
    ): Promise<battleProto.BattlesResponse | null> {
        return this.manager.call((client, callback) => client.get(request, metadata, callback));
    }

    async getProperties(
        request: battleProto.BattleIdRequest,
        metadata: grpc.Metadata = new grpc.Metadata(),
    ): Promise<battleProto.BattlePropertiesResponse | null> {
        return this.manager.call((client, callback) => client.getProperties(request, metadata, callback));
    }

    async findActiveProperties(
        request: battleProto.BattleFindActiveRequest,
        metadata: grpc.Metadata = new grpc.Metadata(),
    ): Promise<battleProto.BattlePropertiesResponse | null> {
        return this.manager.call((client, callback) => client.findActiveProperties(request, metadata, callback));
    }
}

const battleClient = new BattleClient(grpcConfig.serviceBattleUrl);

export default battleClient;
