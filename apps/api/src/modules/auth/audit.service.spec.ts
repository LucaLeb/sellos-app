import type { PrismaService } from '../../core/prisma/prisma.service';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  it('sanitizes sensitive keys and credential/token patterns from metadata', async () => {
    const createMock = jest.fn().mockResolvedValue({ id: 'audit-1' });
    const prisma = {
      auditLog: {
        create: createMock,
      },
    } as unknown as PrismaService;

    const service = new AuditService(prisma);

    await service.record({
      actorUserId: 'user-1',
      action: 'AUTH_LOGIN_FAILED',
      outcome: 'FAILURE',
      metadata: {
        password: 'PlaintextPassword!',
        wrongPassword: 'AnotherBadPassword!',
        otpCode: '123456',
        refreshToken: 'secret_refresh_token',
        codeHash: 'deadbeef',
        nested: {
          secret: 'top-secret',
          argonHash: '$argon2id$v=19$m=65536,t=3,p=4$salt$hash',
          dbConn: 'mysql://user:pass@localhost:3306/sellos_app',
          jwtLike: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signaturepart',
        },
        purpose: 'AUTH',
        phoneTail: '5678',
      },
    });

    expect(createMock).toHaveBeenCalledTimes(1);
    const callArg = createMock.mock.calls[0]?.[0] as {
      data: { metadata: Record<string, unknown> };
    };
    const serialized = JSON.stringify(callArg.data.metadata);

    expect(serialized).not.toContain('PlaintextPassword!');
    expect(serialized).not.toContain('AnotherBadPassword!');
    expect(serialized).not.toContain('123456');
    expect(serialized).not.toContain('secret_refresh_token');
    expect(serialized).not.toContain('deadbeef');
    expect(serialized).not.toContain('top-secret');
    expect(serialized).not.toContain('$argon2id$');
    expect(serialized).not.toContain('mysql://');
    expect(serialized).not.toContain('eyJhbGciOiJIUzI1NiJ9');

    expect(callArg.data.metadata.purpose).toBe('AUTH');
    expect(callArg.data.metadata.phoneTail).toBe('5678');
  });
});
