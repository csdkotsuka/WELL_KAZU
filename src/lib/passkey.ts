import type { Me } from '../../shared/types';
import { api } from './api';

function b64urlToBuf(b64url: string): ArrayBuffer {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function bufToB64url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i] ?? 0);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function isPasskeySupported(): boolean {
  return typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined';
}

export async function registerPasskey(label?: string): Promise<void> {
  if (!isPasskeySupported()) throw new Error('このブラウザは Passkey に対応していません');

  const { challengeId, options } = await api.post<{
    challengeId: string;
    options: {
      challenge: string;
      rp: { name: string; id: string };
      user: { id: string; name: string; displayName: string };
      pubKeyCredParams: PublicKeyCredentialParameters[];
      authenticatorSelection: AuthenticatorSelectionCriteria;
      excludeCredentials: { id: string; type: 'public-key' }[];
      timeout: number;
    };
  }>('/auth/passkey/register/options');

  const cred = (await navigator.credentials.create({
    publicKey: {
      ...options,
      challenge: b64urlToBuf(options.challenge),
      user: { ...options.user, id: b64urlToBuf(options.user.id) },
      excludeCredentials: options.excludeCredentials.map((c) => ({ id: b64urlToBuf(c.id), type: 'public-key' })),
    },
  })) as PublicKeyCredential | null;

  if (!cred) throw new Error('Passkey の作成がキャンセルされました');
  const res = cred.response as AuthenticatorAttestationResponse;
  const pubKeyBuf = res.getPublicKey?.();
  if (!pubKeyBuf) throw new Error('公開鍵の取得に対応していないブラウザです');

  await api.post('/auth/passkey/register/verify', {
    challengeId,
    credentialId: cred.id,
    publicKey: bufToB64url(pubKeyBuf),
    clientDataJSON: bufToB64url(res.clientDataJSON),
    label,
  });
}

export async function loginWithPasskey(): Promise<Me> {
  if (!isPasskeySupported()) throw new Error('このブラウザは Passkey に対応していません');

  const { challengeId, options } = await api.post<{
    challengeId: string;
    options: { challenge: string; rpId: string; userVerification: UserVerificationRequirement; timeout: number };
  }>('/auth/passkey/login/options');

  const cred = (await navigator.credentials.get({
    publicKey: {
      ...options,
      challenge: b64urlToBuf(options.challenge),
    },
  })) as PublicKeyCredential | null;

  if (!cred) throw new Error('Passkey での認証がキャンセルされました');
  const res = cred.response as AuthenticatorAssertionResponse;

  return api.post<Me>('/auth/passkey/login/verify', {
    challengeId,
    credentialId: cred.id,
    clientDataJSON: bufToB64url(res.clientDataJSON),
    authenticatorData: bufToB64url(res.authenticatorData),
    signature: bufToB64url(res.signature),
  });
}
