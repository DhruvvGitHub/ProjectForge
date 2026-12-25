import { Router } from "express";
import {
  login,
  signup,
  logout,
  getMe,
  updateMe,
  githubAuthStart,
  githubAuthCallback,
  getGithubPending,
  completeGithubSignup,
  getMyGithubRepos,
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middlewares/requireAuth.js";

const router = Router();

router.post("/signup", signup);
router.post("/login", login);
router.post("/logout", logout);
router.get("/me", requireAuth, getMe);
router.patch("/me", requireAuth, updateMe);

// GitHub OAuth routes
router.get("/github", githubAuthStart);
router.get("/github/callback", githubAuthCallback);
router.get("/github/pending", getGithubPending);
router.post("/github/complete", completeGithubSignup);
router.get("/github/repos", requireAuth, getMyGithubRepos);

// GitHub OAuth routes
router.get("/github", githubAuthStart);
router.get("/github/callback", githubAuthCallback);
router.get("/github/pending", getGithubPending);
router.post("/github/complete", completeGithubSignup);

export default router;