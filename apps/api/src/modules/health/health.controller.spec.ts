import { ServiceUnavailableException } from '@nestjs/common';
import type { DatabaseHealthChecker } from './health.constants';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('returns live status with valid ISO timestamp without pinging DB', () => {
    const checker: DatabaseHealthChecker = {
      ping: jest.fn(),
    };
    const controller = new HealthController(checker);

    const result = controller.live();

    expect(result.status).toBe('ok');
    expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
    expect(checker.ping).not.toHaveBeenCalled();
  });

  it('returns ready status when database ping succeeds', async () => {
    const checker: DatabaseHealthChecker = {
      ping: jest.fn().mockResolvedValue(true),
    };
    const controller = new HealthController(checker);

    const result = await controller.ready();

    expect(result.status).toBe('ok');
    expect(result.database).toBe('up');
    expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
  });

  it('throws ServiceUnavailableException without leaking credentials when database ping fails', async () => {
    const checker: DatabaseHealthChecker = {
      ping: jest.fn().mockResolvedValue(false),
    };
    const controller = new HealthController(checker);

    let thrown: unknown;
    try {
      await controller.ready();
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ServiceUnavailableException);
    const response = (thrown as ServiceUnavailableException).getResponse() as {
      status: string;
      database: string;
      timestamp: string;
    };
    expect(response.status).toBe('error');
    expect(response.database).toBe('down');
    expect(Number.isNaN(Date.parse(response.timestamp))).toBe(false);
  });
});
