import { defaultHttpClient, type HttpClient } from './httpClient';
import type {
  ConsumerProfileResponse,
  IssueQrResult,
  UpdateConsumerProfileInput,
} from './types';

export function createConsumerApi(client: HttpClient = defaultHttpClient) {
  return {
    getProfile(): Promise<ConsumerProfileResponse> {
      return client.request<ConsumerProfileResponse>('/consumer/profile');
    },

    updateProfile(
      payload: UpdateConsumerProfileInput,
    ): Promise<ConsumerProfileResponse> {
      return client.request<ConsumerProfileResponse>('/consumer/profile', {
        method: 'PUT',
        body: payload,
      });
    },

    issueQr(): Promise<IssueQrResult> {
      return client.request<IssueQrResult>('/consumer/qr', {
        method: 'POST',
      });
    },
  };
}

export type ConsumerApi = ReturnType<typeof createConsumerApi>;
