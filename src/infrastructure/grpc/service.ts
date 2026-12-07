import GrpcServer from "@shared/grpc-server";
import * as healthProto from '../../contracts/proto/common/health';
import * as orchestrationProto from "../../contracts/proto/orchestration";
import OrchestrationHandler from "./handlers/orchestration.handler";
import HealthHandler from "./handlers/health.handler";

export class GrpcService extends GrpcServer {
    constructor(
        port: number,
        orchestrationHandler: OrchestrationHandler,
        healthHandler: HealthHandler,
    ) {
        super({port});

        this.register(orchestrationProto.OrchestrationService, {
            proxy: orchestrationHandler.proxy.bind(orchestrationHandler),
        });

        this.register(healthProto.HealthService, {
            check: healthHandler.check.bind(healthHandler),
            status: healthHandler.status.bind(healthHandler),
            livez: healthHandler.livez.bind(healthHandler),
            readyz: healthHandler.readyz.bind(healthHandler),
        });
    }
}

export default GrpcService;
