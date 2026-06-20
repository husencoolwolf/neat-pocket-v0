import { describe, it, expect, vi, beforeEach } from 'vitest';
import { actions } from './+page.server.js';
import { apiFetch } from '$lib/api.js';

// Mock the $lib/api.js module
vi.mock('$lib/api.js', () => ({
  apiFetch: vi.fn()
}));

describe('settings actions', () => {
  let mockCookies;
  let mockRequest;

  beforeEach(() => {
    vi.clearAllMocks();
    mockCookies = {
      get: vi.fn(),
      set: vi.fn(),
      delete: vi.fn()
    };
  });

  describe('link action', () => {
    it('sends phone number and returns verification step', async () => {
      const formData = new FormData();
      formData.append('phone', '08123456789');

      mockRequest = {
        formData: async () => formData
      };

      apiFetch.mockResolvedValueOnce({ success: true, otp: '123456' });

      const result = await actions.link({ request: mockRequest, cookies: mockCookies });

      expect(apiFetch).toHaveBeenCalledWith('/api/auth/link-whatsapp', {
        method: 'POST',
        body: JSON.stringify({ phone: '08123456789' })
      }, mockCookies);

      expect(result).toEqual({
        success: true,
        phone: '08123456789',
        step: 'verify',
        otp: '123456'
      });
    });

    it('fails if phone number is missing', async () => {
      const formData = new FormData();
      mockRequest = {
        formData: async () => formData
      };

      const result = await actions.link({ request: mockRequest, cookies: mockCookies });

      expect(result.status).toBe(400);
      expect(result.data).toEqual({
        phone: null,
        missing: true
      });
      expect(apiFetch).not.toHaveBeenCalled();
    });

    it('fails if apiFetch throws an error', async () => {
      const formData = new FormData();
      formData.append('phone', '08123456789');

      mockRequest = {
        formData: async () => formData
      };

      apiFetch.mockRejectedValueOnce(new Error('Connection error'));

      const result = await actions.link({ request: mockRequest, cookies: mockCookies });

      expect(result.status).toBe(400);
      expect(result.data).toEqual({
        phone: '08123456789',
        error: 'Connection error'
      });
    });
  });

  describe('verify action', () => {
    it('submits code and returns verification status', async () => {
      const formData = new FormData();
      formData.append('phone', '08123456789');
      formData.append('otp', '123456');

      mockRequest = {
        formData: async () => formData
      };

      apiFetch.mockResolvedValueOnce({ success: true });

      const result = await actions.verify({ request: mockRequest, cookies: mockCookies });

      expect(apiFetch).toHaveBeenCalledWith('/api/auth/verify-whatsapp', {
        method: 'POST',
        body: JSON.stringify({ phone: '08123456789', otp: '123456' })
      }, mockCookies);

      expect(result).toEqual({
        success: true,
        verified: true
      });
    });

    it('fails if phone or otp code is missing', async () => {
      const formData = new FormData();
      formData.append('phone', '08123456789');
      // otp is missing

      mockRequest = {
        formData: async () => formData
      };

      const result = await actions.verify({ request: mockRequest, cookies: mockCookies });

      expect(result.status).toBe(400);
      expect(result.data).toEqual({
        phone: '08123456789',
        otp: null,
        missing: true
      });
      expect(apiFetch).not.toHaveBeenCalled();
    });

    it('fails if verify endpoint throws an error', async () => {
      const formData = new FormData();
      formData.append('phone', '08123456789');
      formData.append('otp', '123456');

      mockRequest = {
        formData: async () => formData
      };

      apiFetch.mockRejectedValueOnce(new Error('Invalid OTP'));

      const result = await actions.verify({ request: mockRequest, cookies: mockCookies });

      expect(result.status).toBe(400);
      expect(result.data).toEqual({
        phone: '08123456789',
        otp: '123456',
        error: 'Invalid OTP'
      });
    });
  });
});
