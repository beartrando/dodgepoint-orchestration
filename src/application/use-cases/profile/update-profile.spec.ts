jest.mock('../../../infrastructure/grpc/clients/profile.client', () => ({__esModule: true, default: {}, ProfileClient: class {}}));
jest.mock('../../../infrastructure/grpc/clients/auth.client', () => ({__esModule: true, default: {}, AuthClient: class {}}));

import {createHash} from 'crypto';
import UpdateProfileUseCase from './update-profile';
import SessionAccessToken from '../../../domain/session/value-objects/session-access-token.vo';
import * as errorProto from '../../../contracts/proto/common/error';

describe('UpdateProfileUseCase', () => {
    const token = new SessionAccessToken('token');
    const profileObject = {id: 'p1', nickname: 'NewName'} as any;
    let profile: {update: jest.Mock};
    let auth: {updateEmail: jest.Mock};
    let useCase: UpdateProfileUseCase;

    beforeEach(() => {
        profile = {update: jest.fn().mockResolvedValue({profile: profileObject})};
        auth = {updateEmail: jest.fn()};
        useCase = new UpdateProfileUseCase(profile as any, auth as any);
    });

    it('passes preset avatar to profile without touching auth', async () => {
        const result = await useCase.execute({nickname: 'NewName', avatar: 'preset:2'}, token);

        expect(auth.updateEmail).not.toHaveBeenCalled();
        expect(profile.update).toHaveBeenCalledWith(
            expect.objectContaining({nickname: 'NewName', avatar: 'preset:2'}),
            expect.anything(),
        );
        expect(result).toEqual({profile: profileObject});
    });

    it('for gravatar saves email in auth and stores only its sha256 in profile', async () => {
        auth.updateEmail.mockResolvedValue({user: {email: 'me@example.com'}});

        await useCase.execute({nickname: 'NewName', avatar: 'gravatar', email: ' Me@Example.com '}, token);

        expect(auth.updateEmail).toHaveBeenCalledWith(expect.objectContaining({email: 'Me@Example.com'}), expect.anything());
        const hash = createHash('sha256').update('me@example.com').digest('hex');
        expect(profile.update).toHaveBeenCalledWith(
            expect.objectContaining({avatar: `gravatar:${hash}`}),
            expect.anything(),
        );
    });

    it('returns validation error when gravatar is requested without email', async () => {
        const result = await useCase.execute({nickname: 'NewName', avatar: 'gravatar', email: '  '}, token);

        expect(result.error?.code).toBe(errorProto.ErrorCode.VALIDATION_FAILED);
        expect(auth.updateEmail).not.toHaveBeenCalled();
        expect(profile.update).not.toHaveBeenCalled();
    });

    it('returns auth error and does not update profile', async () => {
        const error = {code: errorProto.ErrorCode.VALIDATION_FAILED, details: 'Invalid email'};
        auth.updateEmail.mockResolvedValue({error});

        const result = await useCase.execute({nickname: 'NewName', avatar: 'gravatar', email: 'bad'}, token);

        expect(result).toEqual({error});
        expect(profile.update).not.toHaveBeenCalled();
    });

    it('gravatarHash normalizes email', () => {
        expect(UpdateProfileUseCase.gravatarHash(' A@B.com ')).toBe(UpdateProfileUseCase.gravatarHash('a@b.com'));
    });
});
