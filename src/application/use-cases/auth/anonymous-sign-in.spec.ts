import AnonymousSignInUseCase from "./anonymous-sign-in";
import authClient from "../../../infrastructure/grpc/clients/auth.client";

jest.mock("../../../infrastructure/grpc/clients/auth.client", () => ({
    __esModule: true,
    default: {anonymousSignIn: jest.fn()},
}));

describe("AnonymousSignInUseCase (TASK-1)", () => {
    const call = authClient.anonymousSignIn as jest.Mock;

    beforeEach(() => call.mockReset().mockResolvedValue({session: {accessToken: "a"}}));

    it("передаёт в auth и новый, и прежний ID устройства", async () => {
        await new AnonymousSignInUseCase().execute("uuid-1", "TP1A.220624.014");

        expect(call).toHaveBeenCalledWith({deviceId: "uuid-1", legacyDeviceId: "TP1A.220624.014"});
    });

    it("без прежнего ID — пустая строка (переноса нет)", async () => {
        await new AnonymousSignInUseCase().execute("uuid-1");

        expect(call).toHaveBeenCalledWith({deviceId: "uuid-1", legacyDeviceId: ""});
    });
});
