import authClient from "../../../infrastructure/grpc/clients/auth.client";
import * as authProto from "../../../contracts/proto/auth";
import logger from "@shared/logger";

export class AnonymousSignInUseCase {

    /** `legacyDeviceId` — прежний ID устройства для переноса аккаунта (см. auth.proto). */
    async execute(
        deviceId: string,
        legacyDeviceId = "",
    ): Promise<authProto.SessionResponse | null> {
        const request: authProto.AnonymousSignInRequest = {deviceId, legacyDeviceId};
        const result = await authClient.anonymousSignIn(request);
        // logger.log(result);
        return result;
    }
}

export default AnonymousSignInUseCase;
