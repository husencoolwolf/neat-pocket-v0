import { apiFetch } from '$lib/api.js';
import { fail } from '@sveltejs/kit';

/**
 * SvelteKit Page Server Actions for the Settings route.
 * Handles the linking of WhatsApp number and OTP code verification.
 */
export const actions = {
  link: async ({ request, cookies }) => {
    const data = await request.formData();
    const phone = data.get('phone');
    if (!phone) {
      return fail(400, { phone, missing: true });
    }

    try {
      const res = await apiFetch('/api/auth/link-whatsapp', {
        method: 'POST',
        body: JSON.stringify({ phone })
      }, cookies);
      return { success: true, phone, step: 'verify', otp: res.otp };
    } catch (err) {
      return fail(400, { phone, error: err.message });
    }
  },

  verify: async ({ request, cookies }) => {
    const data = await request.formData();
    const phone = data.get('phone');
    const otp = data.get('otp');
    if (!phone || !otp) {
      return fail(400, { phone, otp, missing: true });
    }

    try {
      await apiFetch('/api/auth/verify-whatsapp', {
        method: 'POST',
        body: JSON.stringify({ phone, otp })
      }, cookies);
      return { success: true, verified: true };
    } catch (err) {
      return fail(400, { phone, otp, error: err.message });
    }
  },

  resync: async ({ cookies }) => {
    console.log('=== SVELTEKIT ACTION: RESYNC CALLED ===');
    try {
      const userRes = await apiFetch('/api/auth/me', {}, cookies);
      console.log('[Resync Server Action] User profile fetched:', userRes);
      const phone = userRes.phone;
      if (!phone) {
        console.error('[Resync Server Action] Error: No verified phone number found.');
        return fail(400, { error: 'No verified phone number found to resync.' });
      }

      console.log('[Resync Server Action] Requesting link-whatsapp for phone:', phone);
      const res = await apiFetch('/api/auth/link-whatsapp', {
        method: 'POST',
        body: JSON.stringify({ phone })
      }, cookies);

      console.log('[Resync Server Action] OTP generated successfully:', res.otp);
      return { success: true, phone, step: 'verify', otp: res.otp };
    } catch (err) {
      console.error('[Resync Server Action] Exception caught:', err.message);
      return fail(400, { error: err.message });
    }
  }
};
