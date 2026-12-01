// WEB VERSION (owner, 2026-11-30): the links from the letters (confirm your email, forgot password) and the way back
// from Google open the site with the login in the address, after "#": access_token=…&refresh_token=…&type=recovery.
// No "@/" imports: tested with plain Node.

export type HashLogin = {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  type: string; // 'signup' | 'recovery' | 'magiclink' | '' (Google)
  error: string; // the reason when the link didn't work (old, used…)
};

/** "#access_token=a&refresh_token=r&expires_at=9&type=recovery" → its parts ('' / 0 when missing). */
export function readHashLogin(hash: string): HashLogin {
  const p = new URLSearchParams((hash ?? '').replace(/^#/, ''));
  const expiresIn = Number(p.get('expires_in')) || 0;
  return {
    access_token: p.get('access_token') ?? '',
    refresh_token: p.get('refresh_token') ?? '',
    expires_at: Number(p.get('expires_at')) || (expiresIn ? Math.floor(Date.now() / 1000) + expiresIn : 0),
    type: p.get('type') ?? '',
    error: p.get('error_description') ?? p.get('error') ?? '',
  };
}
