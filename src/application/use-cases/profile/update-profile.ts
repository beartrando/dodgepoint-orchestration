import {createHash} from "crypto";
import * as profileProto from "../../../contracts/proto/profile";
import * as authProto from "../../../contracts/proto/auth";
import * as errorProto from "../../../contracts/proto/common/error";
import profileClient, {ProfileClient} from "../../../infrastructure/grpc/clients/profile.client";
import authClient, {AuthClient} from "../../../infrastructure/grpc/clients/auth.client";
import AuthHelper from "../../../infrastructure/grpc/helpers/auth.helper";
import SessionAccessToken from "../../../domain/session/value-objects/session-access-token.vo";
import {ServiceUnavailableError} from "@shared/errors";

/** Значение avatar от клиента, означающее «использовать Gravatar по email». */
export const GRAVATAR_REQUEST = "gravatar";
export const GRAVATAR_PREFIX = "gravatar:";

export type UpdateProfileInput = {
    nickname: string;
    avatar: string;
    email?: string;
};

/**
 * Обновление ника и аватарки текущего пользователя.
 * Для Gravatar: email сохраняется в auth, в профиль пишется только sha256 от email
 * (`gravatar:<hash>`), чтобы email не уходил другим игрокам.
 */
export class UpdateProfileUseCase {
    constructor(
        private readonly profile: Pick<ProfileClient, "update"> = profileClient,
        private readonly auth: Pick<AuthClient, "updateEmail"> = authClient,
    ) {
    }

    async execute(
        input: UpdateProfileInput,
        accessToken: SessionAccessToken,
    ): Promise<profileProto.ProfileResponse> {
        const metadata = AuthHelper.getMetadata(accessToken);

        let avatar = input.avatar.trim();

        if (avatar === GRAVATAR_REQUEST) {
            const email = (input.email ?? "").trim();

            if (!email) {
                return UpdateProfileUseCase.validationError("Email is required for Gravatar");
            }

            const userResp = await this.auth.updateEmail(authProto.UpdateEmailRequest.create({email}), metadata);

            if (!userResp) {
                throw new ServiceUnavailableError("Auth");
            }

            if (userResp.error) {
                return {error: userResp.error};
            }

            avatar = GRAVATAR_PREFIX + UpdateProfileUseCase.gravatarHash(userResp.user?.email ?? email);
        }

        const profileResp = await this.profile.update(
            profileProto.UpdateProfileRequest.create({nickname: input.nickname, avatar}),
            metadata,
        );

        if (!profileResp) {
            throw new ServiceUnavailableError("Profile");
        }

        return profileResp;
    }

    /** Gravatar: sha256 от обрезанного email в нижнем регистре. */
    static gravatarHash(email: string): string {
        return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
    }

    private static validationError(details: string): profileProto.ProfileResponse {
        return {
            error: errorProto.ErrorObject.create({code: errorProto.ErrorCode.VALIDATION_FAILED, details}),
        };
    }
}

export default UpdateProfileUseCase;
