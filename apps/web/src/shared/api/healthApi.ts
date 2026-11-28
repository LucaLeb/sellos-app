import {
  defaultHttpClient,
  type HttpClient,
} from './httpClient';
import type { HealthLiveResponse, HealthReadyResponse } from './types';

export function createHealthApi(client: HttpClient = defaultHttpClient) {
  return {
    getHealthLive(): Promise<HealthLiveResponse> {
      return client.request<HealthLiveResponse>('/health/live', {
        method: 'GET',
        skipAuthRefresh: true,
      });
    },

    async getHealthReady(): Promise<{ httpStatus: number; body: HealthReadyResponse }> {
      const result = await client.requestWithMeta<HealthReadyResponse>('/health/ready', {
        method: 'GET',
        skipAuthRefresh: true,
        acceptStatuses: [503],
      });
      return {
        httpStatus: result.status,
        body: result.data,
      };
    },
  };
}

export const healthApi = createHealthApi();
