import { Request, Response } from "express";
import crypto from "crypto";
import bcrypt from "bcrypt";
import { z } from "zod";
import { prisma } from "../db.js";
import {
  signToken,
  signGithubPendingToken,
  verifyGithubPendingToken,
} from "../utils/jwt.js";

// Cookie configuration
export const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: (process.env.NODE_ENV === "production" ? "none" : "lax") as "none" | "lax",
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in milliseconds
  path: "/",
};

export const setAuthCookie = (res: Response, token: string) => {
  res.cookie("token", token, COOKIE_OPTIONS);
};

export const clearAuthCookie = (res: Response) => {
  res.clearCookie("token", {
    httpOnly: COOKIE_OPTIONS.httpOnly,
    secure: COOKIE_OPTIONS.secure,
    sameSite: COOKIE_OPTIONS.sameSite,
    maxAge: COOKIE_OPTIONS.maxAge,
    path: COOKIE_OPTIONS.path,
  });
};

const signupSchema = z.object({
  name: z.string().optional(),
  fullName: z.string().optional(),
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum(["STUDENT", "TPO"]).optional().default("STUDENT"),
  tpoInviteCode: z.string().optional(),
  universityId: z.number().optional(),
  university: z.union([z.string(), z.number()]).optional(),
  graduationYear: z.number().optional(),
});

const loginSchema = z.object({
  email: z.string().email("Invalid credentials"),
  password: z.string().min(1, "Invalid credentials"),
});

// SIGNUP CONTROLLER
export const signup = async (req: Request, res: Response) => {
  try {
    const parseResult = signupSchema.safeParse(req.body);
    if (!parseResult.success) {
      const errorMsg = parseResult.error.issues[0]?.message || "Invalid input";
      return res.status(400).json({ error: errorMsg });
    }

    const { name, fullName, email, password, role, tpoInviteCode, universityId, university, graduationYear } = parseResult.data;
    const userName = (name || fullName)?.trim();

    if (!userName) {
      return res.status(400).json({ error: "Name is required" });
    }

    // Gate TPO Registration: require valid TPO Passcode
    const assignedRole = role === "TPO" ? "TPO" : "STUDENT";
    if (assignedRole === "TPO") {
      const validTpoSecret = process.env.TPO_INVITE_CODE || "TPO_CAMPUS_2026";
      if (!tpoInviteCode || tpoInviteCode.trim() !== validTpoSecret) {
        return res.status(403).json({ error: "Invalid TPO verification code" });
      }
    }

    // Check if user already exists
    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return res.status(400).json({ error: "User already exists with this email" });
    }

    // Resolve university ID
    let resolvedUniId: number | null = universityId ? Number(universityId) : null;
    if (!resolvedUniId && university) {
      const num = Number(university);
      if (!isNaN(num) && num > 0) {
        resolvedUniId = num;
      } else {
        const found = await prisma.university.findFirst({
          where: {
            name: {
              contains: String(university).trim(),
              mode: "insensitive",
            },
          },
        });
        if (found) {
          resolvedUniId = found.id;
        }
      }
    }

    if (!resolvedUniId) {
      const firstUni = await prisma.university.findFirst();
      if (firstUni) resolvedUniId = firstUni.id;
    }

    if (!resolvedUniId) {
      return res.status(400).json({ error: "Please select a valid university" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name: userName,
        email: normalizedEmail,
        password: hashedPassword,
        role: assignedRole,
        universityId: resolvedUniId,
        graduationYear: assignedRole === "STUDENT" && graduationYear ? Number(graduationYear) : null,
      },
      include: {
        university: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    const token = signToken({ userId: user.id, role: user.role });
    setAuthCookie(res, token);

    return res.status(201).json({
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        university: user.university,
      },
    });
  } catch (error) {
    console.error("Signup error:", error);
    return res.status(500).json({ error: "Server error during signup" });
  }
};

// LOGIN CONTROLLER
export const login = async (req: Request, res: Response) => {
  try {
    const parseResult = loginSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const { email, password } = parseResult.data;
    const normalizedEmail = email.toLowerCase().trim();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        university: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(401).json({ error: "Invalid username or password" });
    }

    if (!user.password) {
      return res
        .status(401)
        .json({ error: "This account uses GitHub sign-in. Please continue with GitHub." });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ error: "Invalid username or password" });
    }

    const token = signToken({ userId: user.id, role: user.role });
    setAuthCookie(res, token);

    return res.status(200).json({
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        university: user.university,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ error: "Server error during login" });
  }
};

// LOGOUT CONTROLLER
export const logout = (_req: Request, res: Response) => {
  clearAuthCookie(res);
  return res.status(204).send();
};

// GET CURRENT AUTHENTICATED USER
export const getMe = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        university: {
          select: {
            id: true,
            name: true,
            state: true,
            district: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(401).json({ error: "User no longer exists" });
    }

    return res.status(200).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        githubUsername: user.githubUsername,
        role: user.role,
        graduationYear: user.graduationYear,
        createdAt: user.createdAt,
        university: user.university,
      },
    });
  } catch (error) {
    console.error("getMe error:", error);
    return res.status(500).json({ error: "Server error" });
  }
};

const updateProfileSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100, "Name is too long").optional(),
  universityId: z.number().int().positive("Invalid university").optional(),
  graduationYear: z.number().int().min(2000).max(2040).nullable().optional(),
});

// UPDATE CURRENT AUTHENTICATED USER PROFILE
export const updateMe = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const parseResult = updateProfileSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: parseResult.error.issues[0]?.message || "Invalid input",
      });
    }

    const { name, universityId, graduationYear } = parseResult.data;

    if (universityId !== undefined) {
      const uniExists = await prisma.university.findUnique({ where: { id: universityId } });
      if (!uniExists) {
        return res.status(400).json({ error: "Selected university was not found" });
      }
    }

    const existing = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!existing) {
      return res.status(401).json({ error: "User no longer exists" });
    }

    const data: {
      name?: string;
      universityId?: number;
      graduationYear?: number | null;
    } = {};

    if (name !== undefined) data.name = name;
    if (universityId !== undefined) data.universityId = universityId;
    if (graduationYear !== undefined && existing.role === "STUDENT") {
      data.graduationYear = graduationYear;
    }

    const user = await prisma.user.update({
      where: { id: userId },
      data,
      include: {
        university: {
          select: {
            id: true,
            name: true,
            state: true,
            district: true,
          },
        },
      },
    });

    return res.status(200).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        githubUsername: user.githubUsername,
        role: user.role,
        graduationYear: user.graduationYear,
        createdAt: user.createdAt,
        university: user.university,
      },
    });
  } catch (error) {
    console.error("updateMe error:", error);
    return res.status(500).json({ error: "Failed to update profile" });
  }
};

// --- GITHUB OAUTH CONTROLLERS ---

const getPrimaryFrontendUrl = () => {
  const raw = (process.env.FRONTEND_URL || "http://localhost:5173").split(",")[0];
  return (raw || "http://localhost:5173").trim().replace(/\/+$/, "");
};

const getGithubCallbackUrl = () => {
  if (process.env.GITHUB_CALLBACK_URL) {
    return process.env.GITHUB_CALLBACK_URL.trim();
  }
  const port = process.env.PORT || 5000;
  return `http://localhost:${port}/api/auth/github/callback`;
};

const SHORT_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: (process.env.NODE_ENV === "production" ? "none" : "lax") as "none" | "lax",
  path: "/",
};

// GET /api/auth/github — redirect user to GitHub OAuth consent screen
export const githubAuthStart = (_req: Request, res: Response) => {
  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) {
    return res.redirect(`${getPrimaryFrontendUrl()}/login?error=github_not_configured`);
  }

  const state = crypto.randomBytes(16).toString("hex");
  res.cookie("github_oauth_state", state, {
    ...SHORT_COOKIE_OPTIONS,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getGithubCallbackUrl(),
    scope: "read:user user:email",
    state,
  });

  return res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
};

// GET /api/auth/github/callback — exchange code, link/login existing user or start onboarding
export const githubAuthCallback = async (req: Request, res: Response) => {
  const frontendUrl = getPrimaryFrontendUrl();
  const redirectWithError = (code: string) =>
    res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(code)}`);

  try {
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const storedState = req.cookies?.github_oauth_state as string | undefined;

    res.clearCookie("github_oauth_state", SHORT_COOKIE_OPTIONS);

    if (!code || !state || !storedState || state !== storedState) {
      return redirectWithError("github_invalid_state");
    }

    const clientId = process.env.GITHUB_CLIENT_ID;
    const clientSecret = process.env.GITHUB_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return redirectWithError("github_not_configured");
    }

    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: getGithubCallbackUrl(),
      }),
    });

    if (!tokenRes.ok) {
      return redirectWithError("github_token_exchange_failed");
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    const accessToken = tokenData.access_token;
    if (!accessToken) {
      return redirectWithError("github_token_missing");
    }

    const ghHeaders = {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "ProjectForge",
    };

    const userRes = await fetch("https://api.github.com/user", { headers: ghHeaders });
    if (!userRes.ok) {
      return redirectWithError("github_profile_failed");
    }
    const ghUser = (await userRes.json()) as {
      id: number;
      login: string;
      name: string | null;
      email: string | null;
    };

    let email = ghUser.email?.toLowerCase().trim() || "";
    if (!email) {
      const emailsRes = await fetch("https://api.github.com/user/emails", { headers: ghHeaders });
      if (emailsRes.ok) {
        const emails = (await emailsRes.json()) as Array<{
          email: string;
          primary: boolean;
          verified: boolean;
        }>;
        const primaryVerified = emails.find((e) => e.primary && e.verified);
        const anyVerified = emails.find((e) => e.verified);
        email = (primaryVerified || anyVerified)?.email?.toLowerCase().trim() || "";
      }
    }

    if (!email) {
      return redirectWithError("github_email_unavailable");
    }

    const githubId = String(ghUser.id);
    const githubUsername = (ghUser.login || "").trim();
    const displayName = (ghUser.name || ghUser.login || "GitHub User").trim();

    let user = await prisma.user.findUnique({ where: { githubId } });
    if (user && githubUsername && user.githubUsername !== githubUsername) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { githubUsername },
      });
    }
    if (!user) {
      const byEmail = await prisma.user.findUnique({ where: { email } });
      if (byEmail) {
        user = await prisma.user.update({
          where: { id: byEmail.id },
          data: { githubId, githubUsername: githubUsername || null },
        });
      }
    }

    if (user) {
      const token = signToken({ userId: user.id, role: user.role });
      setAuthCookie(res, token);
      const target = user.role === "TPO" ? "/tpo-dashboard" : "/dashboard";
      return res.redirect(`${frontendUrl}${target}`);
    }

    const pendingToken = signGithubPendingToken({
      githubId,
      githubUsername,
      name: displayName,
      email,
    });
    res.cookie("github_pending", pendingToken, {
      ...SHORT_COOKIE_OPTIONS,
      maxAge: 15 * 60 * 1000,
    });

    return res.redirect(`${frontendUrl}/login?github=setup`);
  } catch (error) {
    console.error("GitHub OAuth callback error:", error);
    return redirectWithError("github_auth_failed");
  }
};

// GET /api/auth/github/pending — return prefilled GitHub info for onboarding step
export const getGithubPending = (req: Request, res: Response) => {
  const token = req.cookies?.github_pending as string | undefined;
  if (!token) {
    return res.status(401).json({ error: "GitHub sign-up session expired. Please try again." });
  }

  try {
    const pending = verifyGithubPendingToken(token);
    return res.status(200).json({
      name: pending.name,
      email: pending.email,
    });
  } catch {
    res.clearCookie("github_pending", SHORT_COOKIE_OPTIONS);
    return res.status(401).json({ error: "GitHub sign-up session expired. Please try again." });
  }
};

const completeGithubSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100, "Name is too long").optional(),
  universityId: z.number().int().positive("Please select a valid university"),
  graduationYear: z.number().int().min(2000).max(2040).optional(),
});

// POST /api/auth/github/complete — finish creating a new STUDENT account after GitHub OAuth
export const completeGithubSignup = async (req: Request, res: Response) => {
  try {
    const token = req.cookies?.github_pending as string | undefined;
    if (!token) {
      return res.status(401).json({ error: "GitHub sign-up session expired. Please try again." });
    }

    let pending;
    try {
      pending = verifyGithubPendingToken(token);
    } catch {
      res.clearCookie("github_pending", SHORT_COOKIE_OPTIONS);
      return res.status(401).json({ error: "GitHub sign-up session expired. Please try again." });
    }

    const parseResult = completeGithubSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: parseResult.error.issues[0]?.message || "Invalid input",
      });
    }

    const { name, universityId, graduationYear } = parseResult.data;
    const finalName = name?.trim() || pending.name;

    const uni = await prisma.university.findUnique({ where: { id: universityId } });
    if (!uni) {
      return res.status(400).json({ error: "Selected university was not found" });
    }

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ githubId: pending.githubId }, { email: pending.email }],
      },
      include: {
        university: {
          select: { id: true, name: true, state: true, district: true },
        },
      },
    });

    const user =
      existing ||
      (await prisma.user.create({
        data: {
          name: finalName,
          email: pending.email,
          password: null,
          githubId: pending.githubId,
          githubUsername: pending.githubUsername || null,
          role: "STUDENT",
          universityId: uni.id,
          graduationYear: graduationYear ?? null,
        },
        include: {
          university: {
            select: { id: true, name: true, state: true, district: true },
          },
        },
      }));

    res.clearCookie("github_pending", SHORT_COOKIE_OPTIONS);

    const authToken = signToken({ userId: user.id, role: user.role });
    setAuthCookie(res, authToken);

    return res.status(201).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        githubUsername: user.githubUsername,
        role: user.role,
        graduationYear: user.graduationYear,
        createdAt: user.createdAt,
        university: user.university,
      },
    });
  } catch (error) {
    console.error("completeGithubSignup error:", error);
    return res.status(500).json({ error: "Failed to complete GitHub sign-up" });
  }
};

// Simple in-memory cache for GitHub public repo listings (5 min TTL)
interface CachedRepo {
  id: number;
  name: string;
  fullName: string;
  url: string;
  description: string | null;
  language: string | null;
  stars: number;
  isFork: boolean;
  updatedAt: string;
  defaultBranch: string;
}

const githubReposCache = new Map<string, { expiresAt: number; repos: CachedRepo[] }>();
const REPOS_CACHE_TTL_MS = 5 * 60 * 1000;

// GET /api/auth/github/repos — fetch public repos for the logged-in GitHub user
export const getMyGithubRepos = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { githubUsername: true },
    });

    if (!user?.githubUsername) {
      return res.status(200).json({ connected: false, username: null, repos: [] });
    }

    const username = user.githubUsername;
    const forceRefresh = req.query.refresh === "1";
    const cached = githubReposCache.get(username);

    if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
      return res.status(200).json({ connected: true, username, repos: cached.repos });
    }

    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": "ProjectForge",
    };
    if (process.env.GITHUB_PAT) {
      headers.Authorization = `Bearer ${process.env.GITHUB_PAT}`;
    }

    const ghRes = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=100&type=owner`,
      { headers }
    );

    if (ghRes.status === 403 || ghRes.status === 429) {
      return res.status(429).json({
        error: "GitHub API rate limit reached. Please paste the repo URL manually or try again shortly.",
      });
    }

    if (!ghRes.ok) {
      return res.status(502).json({ error: "Failed to fetch repositories from GitHub." });
    }

    const rawRepos = (await ghRes.json()) as Array<{
      id: number;
      name: string;
      full_name: string;
      html_url: string;
      description: string | null;
      language: string | null;
      stargazers_count: number;
      fork: boolean;
      private: boolean;
      updated_at: string;
      default_branch: string;
    }>;

    const repos: CachedRepo[] = rawRepos
      .filter((r) => !r.private)
      .map((r) => ({
        id: r.id,
        name: r.name,
        fullName: r.full_name,
        url: r.html_url,
        description: r.description,
        language: r.language,
        stars: r.stargazers_count,
        isFork: r.fork,
        updatedAt: r.updated_at,
        defaultBranch: r.default_branch || "main",
      }));

    githubReposCache.set(username, { expiresAt: Date.now() + REPOS_CACHE_TTL_MS, repos });

    return res.status(200).json({ connected: true, username, repos });
  } catch (error) {
    console.error("getMyGithubRepos error:", error);
    return res.status(500).json({ error: "Failed to load GitHub repositories" });
  }
};

// --- GITHUB OAUTH CONTROLLERS ---

const getPrimaryFrontendUrl = () => {
  const raw = (process.env.FRONTEND_URL || "http://localhost:5173").split(",")[0];
  return (raw || "http://localhost:5173").trim().replace(/\/+$/, "");
};

const getGithubCallbackUrl = () => {
  if (process.env.GITHUB_CALLBACK_URL) {
    return process.env.GITHUB_CALLBACK_URL.trim();
  }
  const port = process.env.PORT || 5000;
  return `http://localhost:${port}/api/auth/github/callback`;
};

const SHORT_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: (process.env.NODE_ENV === "production" ? "none" : "lax") as "none" | "lax",
  path: "/",
};

// GET /api/auth/github — redirect user to GitHub OAuth consent screen
export const githubAuthStart = (_req: Request, res: Response) => {
  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) {
    return res.redirect(`${getPrimaryFrontendUrl()}/login?error=github_not_configured`);
  }

  const state = crypto.randomBytes(16).toString("hex");
  res.cookie("github_oauth_state", state, {
    ...SHORT_COOKIE_OPTIONS,
    maxAge: 10 * 60 * 1000, // 10 minutes
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getGithubCallbackUrl(),
    scope: "read:user user:email",
    state,
  });

  return res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
};

// GET /api/auth/github/callback — exchange code, link/login existing user or start onboarding
export const githubAuthCallback = async (req: Request, res: Response) => {
  const frontendUrl = getPrimaryFrontendUrl();
  const redirectWithError = (code: string) =>
    res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(code)}`);

  try {
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const storedState = req.cookies?.github_oauth_state as string | undefined;

    res.clearCookie("github_oauth_state", SHORT_COOKIE_OPTIONS);

    if (!code || !state || !storedState || state !== storedState) {
      return redirectWithError("github_invalid_state");
    }

    const clientId = process.env.GITHUB_CLIENT_ID;
    const clientSecret = process.env.GITHUB_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return redirectWithError("github_not_configured");
    }

    // 1. Exchange authorization code for GitHub access token
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: getGithubCallbackUrl(),
      }),
    });

    if (!tokenRes.ok) {
      return redirectWithError("github_token_exchange_failed");
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
    const accessToken = tokenData.access_token;
    if (!accessToken) {
      return redirectWithError("github_token_missing");
    }

    const ghHeaders = {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "ProjectForge",
    };

    // 2. Fetch GitHub profile
    const userRes = await fetch("https://api.github.com/user", { headers: ghHeaders });
    if (!userRes.ok) {
      return redirectWithError("github_profile_failed");
    }
    const ghUser = (await userRes.json()) as {
      id: number;
      login: string;
      name: string | null;
      email: string | null;
    };

    // 3. Fetch verified primary email if not public on profile
    let email = ghUser.email?.toLowerCase().trim() || "";
    if (!email) {
      const emailsRes = await fetch("https://api.github.com/user/emails", { headers: ghHeaders });
      if (emailsRes.ok) {
        const emails = (await emailsRes.json()) as Array<{
          email: string;
          primary: boolean;
          verified: boolean;
        }>;
        const primaryVerified = emails.find((e) => e.primary && e.verified);
        const anyVerified = emails.find((e) => e.verified);
        email = (primaryVerified || anyVerified)?.email?.toLowerCase().trim() || "";
      }
    }

    if (!email) {
      return redirectWithError("github_email_unavailable");
    }

    const githubId = String(ghUser.id);
    const displayName = (ghUser.name || ghUser.login || "GitHub User").trim();

    // 4. Find existing user by githubId or email
    let user = await prisma.user.findUnique({ where: { githubId } });
    if (!user) {
      const byEmail = await prisma.user.findUnique({ where: { email } });
      if (byEmail) {
        // Link GitHub account to existing email account
        user = await prisma.user.update({
          where: { id: byEmail.id },
          data: { githubId },
        });
      }
    }

    if (user) {
      const token = signToken({ userId: user.id, role: user.role });
      setAuthCookie(res, token);
      const target = user.role === "TPO" ? "/tpo-dashboard" : "/dashboard";
      return res.redirect(`${frontendUrl}${target}`);
    }

    // 5. New user — store signed pending signup cookie and ask them to pick their university
    const pendingToken = signGithubPendingToken({
      githubId,
      name: displayName,
      email,
    });
    res.cookie("github_pending", pendingToken, {
      ...SHORT_COOKIE_OPTIONS,
      maxAge: 15 * 60 * 1000, // 15 minutes
    });

    return res.redirect(`${frontendUrl}/login?github=setup`);
  } catch (error) {
    console.error("GitHub OAuth callback error:", error);
    return redirectWithError("github_auth_failed");
  }
};

// GET /api/auth/github/pending — return prefilled GitHub info for university onboarding step
export const getGithubPending = (req: Request, res: Response) => {
  const token = req.cookies?.github_pending as string | undefined;
  if (!token) {
    return res.status(401).json({ error: "GitHub sign-up session expired. Please try again." });
  }

  try {
    const pending = verifyGithubPendingToken(token);
    return res.status(200).json({
      name: pending.name,
      email: pending.email,
    });
  } catch {
    res.clearCookie("github_pending", SHORT_COOKIE_OPTIONS);
    return res.status(401).json({ error: "GitHub sign-up session expired. Please try again." });
  }
};

const completeGithubSchema = z.object({
  universityId: z.number().int().positive("Please select a valid university"),
  graduationYear: z.number().int().min(2000).max(2040).optional(),
});

// POST /api/auth/github/complete — finish creating a new STUDENT account after GitHub OAuth
export const completeGithubSignup = async (req: Request, res: Response) => {
  try {
    const token = req.cookies?.github_pending as string | undefined;
    if (!token) {
      return res.status(401).json({ error: "GitHub sign-up session expired. Please try again." });
    }

    let pending;
    try {
      pending = verifyGithubPendingToken(token);
    } catch {
      res.clearCookie("github_pending", SHORT_COOKIE_OPTIONS);
      return res.status(401).json({ error: "GitHub sign-up session expired. Please try again." });
    }

    const parseResult = completeGithubSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: parseResult.error.issues[0]?.message || "Invalid input",
      });
    }

    const { universityId, graduationYear } = parseResult.data;

    const uni = await prisma.university.findUnique({ where: { id: universityId } });
    if (!uni) {
      return res.status(400).json({ error: "Selected university was not found" });
    }

    // Double-check account wasn't already created in the meantime
    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ githubId: pending.githubId }, { email: pending.email }],
      },
      include: {
        university: {
          select: { id: true, name: true, state: true, district: true },
        },
      },
    });

    const user =
      existing ||
      (await prisma.user.create({
        data: {
          name: pending.name,
          email: pending.email,
          password: null,
          githubId: pending.githubId,
          role: "STUDENT",
          universityId: uni.id,
          graduationYear: graduationYear ?? null,
        },
        include: {
          university: {
            select: { id: true, name: true, state: true, district: true },
          },
        },
      }));

    res.clearCookie("github_pending", SHORT_COOKIE_OPTIONS);

    const authToken = signToken({ userId: user.id, role: user.role });
    setAuthCookie(res, authToken);

    return res.status(201).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        graduationYear: user.graduationYear,
        createdAt: user.createdAt,
        university: user.university,
      },
    });
  } catch (error) {
    console.error("completeGithubSignup error:", error);
    return res.status(500).json({ error: "Failed to complete GitHub sign-up" });
  }
};