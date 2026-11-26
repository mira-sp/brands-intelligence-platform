// frontend/src/services/api.ts

/** All API calls go through this app's /backend proxy (see next.config.ts). */
export const API_BASE = '/backend';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

class ApiService {
  /**
   * Authenticated request. The session lives in an httpOnly cookie the browser sends by itself;
   * writes add the CSRF header the backend requires for cookie sessions.
   */
  request(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    const method = (init.method ?? 'GET').toUpperCase();
    if (!SAFE_METHODS.has(method)) headers.set('X-CSRF-Protection', '1');
    return fetch(`${API_BASE}${path}`, { ...init, headers, credentials: 'same-origin' });
  }

  async login(email: string, password: string): Promise<void> {
    const response = await this.request('/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!response.ok) throw new Error('Login failed');
  }

  async logout(): Promise<void> {
    await this.request('/auth/logout', { method: 'POST' }).catch(() => undefined);
  }
}

export const apiService = new ApiService();
