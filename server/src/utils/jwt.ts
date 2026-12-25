import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET as string;

export function signToken(payload: { userId: number; role: string }) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token: string) {
  return jwt.verify(token, JWT_SECRET) as { userId: number; role: string };
}

export interface GithubPendingPayload {
  githubId: string;
  githubUsername: string;
  name: string;
  email: string;
  purpose: 'github_signup';
}

export function signGithubPendingToken(payload: Omit<GithubPendingPayload, 'purpose'>) {
  return jwt.sign({ ...payload, purpose: 'github_signup' }, JWT_SECRET, { expiresIn: '15m' });
}

export function verifyGithubPendingToken(token: string): GithubPendingPayload {
  const decoded = jwt.verify(token, JWT_SECRET) as GithubPendingPayload;
  if (decoded.purpose !== 'github_signup') {
    throw new Error('Invalid token purpose');
  }
  return decoded;
}

export interface GithubPendingPayload {
  githubId: string;
  name: string;
  email: string;
  purpose: 'github_signup';
}

export function signGithubPendingToken(payload: Omit<GithubPendingPayload, 'purpose'>) {
  return jwt.sign({ ...payload, purpose: 'github_signup' }, JWT_SECRET, { expiresIn: '15m' });
}

export function verifyGithubPendingToken(token: string): GithubPendingPayload {
  const decoded = jwt.verify(token, JWT_SECRET) as GithubPendingPayload;
  if (decoded.purpose !== 'github_signup') {
    throw new Error('Invalid token purpose');
  }
  return decoded;
}