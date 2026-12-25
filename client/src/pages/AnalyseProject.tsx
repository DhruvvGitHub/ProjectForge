import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  FiArrowRight,
  FiCheck,
  FiExternalLink,
  FiGitBranch,
  FiGithub,
  FiLock,
  FiRefreshCw,
  FiSearch,
  FiStar,
  FiLoader,
  FiAlertCircle,
} from 'react-icons/fi'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import Navbar from '@/components/shared/Navbar'
import Footer from '@/components/shared/Footer'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000'

interface GithubRepoItem {
  id: number
  name: string
  fullName: string
  url: string
  description: string | null
  language: string | null
  stars: number
  isFork: boolean
  updatedAt: string
  defaultBranch: string
}

interface GithubReposResponse {
  connected: boolean
  username: string | null
  repos: GithubRepoItem[]
}

const dimensions = [
  'Architecture & Design',
  'Code Quality & Style',
  'Testing & Coverage',
  'Documentation & Readme',
  'Security & Auth',
  'Deployment & CI/CD',
]

const AnalyseProject = () => {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const [repoUrl, setRepoUrl] = useState('')
  const [branch, setBranch] = useState('main')
  const [submitting, setSubmitting] = useState(false)
  const [submittingRepoUrl, setSubmittingRepoUrl] = useState<string | null>(null)
  const [activeSubmissionId, setActiveSubmissionId] = useState<number | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  // Repo picker filters
  const [repoSearch, setRepoSearch] = useState('')
  const [showForks, setShowForks] = useState(false)
  const [refreshingRepos, setRefreshingRepos] = useState(false)

  // Fetch public GitHub repos for GitHub-connected users
  const {
    data: reposData,
    isLoading: isLoadingRepos,
    error: reposError,
    refetch: refetchRepos,
  } = useQuery<GithubReposResponse>({
    queryKey: ['my-github-repos'],
    queryFn: async () => {
      const res = await apiFetch('/api/auth/github/repos')
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData?.error || 'Failed to load GitHub repositories')
      }
      return res.json()
    },
    enabled: !!user?.githubUsername,
    staleTime: 5 * 60 * 1000,
  })

  // Poll status endpoint while analysis is running
  const { data: statusData } = useQuery({
    queryKey: ['submission-status', activeSubmissionId],
    queryFn: async () => {
      if (!activeSubmissionId) return null
      const res = await apiFetch(`/api/submissions/${activeSubmissionId}`)
      if (!res.ok) throw new Error('Failed to fetch status')
      return res.json()
    },
    enabled: !!activeSubmissionId,
    refetchInterval: (query) => {
      const status = query.state.data?.submission?.status
      if (status === 'COMPLETED' || status === 'FAILED') {
        return false
      }
      return 2500
    },
  })

  const currentSubmission = statusData?.submission
  const isCompleted = currentSubmission?.status === 'COMPLETED'
  const isFailed = currentSubmission?.status === 'FAILED'
  const isAnalysisRunning = !!activeSubmissionId && !isCompleted && !isFailed

  const submitRepository = async (targetUrl: string, targetBranch?: string) => {
    setSubmitError(null)
    setSubmitting(true)
    setSubmittingRepoUrl(targetUrl)
    setRepoUrl(targetUrl)
    if (targetBranch) setBranch(targetBranch)

    try {
      const res = await apiFetch('/api/submissions', {
        method: 'POST',
        body: JSON.stringify({ repoUrl: targetUrl.trim() }),
      })

      const data = await res.json()

      if (!res.ok) {
        setSubmitError(data.error || 'Failed to submit repository')
        return
      }

      setActiveSubmissionId(data.submission.id)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setSubmitError('Network error connecting to analysis server')
    } finally {
      setSubmitting(false)
      setSubmittingRepoUrl(null)
    }
  }

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault()
    await submitRepository(repoUrl)
  }

  const handleForceRefreshRepos = async () => {
    setRefreshingRepos(true)
    try {
      const res = await apiFetch('/api/auth/github/repos?refresh=1')
      if (res.ok) {
        await refetchRepos()
      }
    } finally {
      setRefreshingRepos(false)
    }
  }

  const allRepos = reposData?.repos ?? []
  const filteredRepos = allRepos.filter((repo) => {
    if (!showForks && repo.isFork) return false
    const q = repoSearch.trim().toLowerCase()
    if (!q) return true
    return (
      repo.name.toLowerCase().includes(q) ||
      (repo.description?.toLowerCase().includes(q) ?? false) ||
      (repo.language?.toLowerCase().includes(q) ?? false)
    )
  })

  return (
    <div className="min-h-screen bg-[#fafbfc] text-slate-900">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="text-center">
          <Badge className="gap-2 text-xs font-semibold">
            <span className="h-2 w-2 rounded-full bg-blue-600" />
            LIVE REPO AUDIT
          </Badge>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Analyze a GitHub Repository
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm text-slate-500 sm:text-base">
            Paste a public repo URL or pick directly from your GitHub account. ProjectForge
            performs deep static verification and AI evaluation for a placement readiness score.
          </p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-5">
          <Card className="p-6 hover:shadow-md lg:col-span-3">
            <form className="space-y-5" onSubmit={handleAnalyze}>
              <label className="block text-sm font-semibold text-slate-800">
                GitHub repository URL
                <div className="relative mt-1.5">
                  <FiGithub className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="url"
                    required
                    value={repoUrl}
                    disabled={isAnalysisRunning}
                    onChange={(e) => {
                      setRepoUrl(e.target.value)
                      setSubmitError(null)
                    }}
                    placeholder="https://github.com/username/project"
                    className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 text-sm outline-none transition focus:border-blue-500 focus:bg-white disabled:opacity-60"
                  />
                </div>
              </label>

              <label className="block text-sm font-semibold text-slate-800">
                Target branch
                <div className="relative mt-1.5">
                  <FiGitBranch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={branch}
                    disabled={isAnalysisRunning}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="main"
                    className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 text-sm outline-none transition focus:border-blue-500 focus:bg-white disabled:opacity-60"
                  />
                </div>
              </label>

              <div className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
                <FiLock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                Public repositories only. Cloned temporarily and deleted right after analysis.
              </div>

              {submitError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
                  <FiAlertCircle className="h-4 w-4 shrink-0" />
                  {submitError}
                </div>
              )}

              {/* Live polling progress indicator */}
              {isAnalysisRunning && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                  <div className="flex items-center gap-3">
                    <FiLoader className="h-5 w-5 animate-spin text-blue-600" />
                    <div>
                      <p className="text-sm font-semibold text-blue-900">Auditing repository...</p>
                      <p className="text-xs text-blue-700">
                        Running multi-tier inspection: Git depth, architecture, testing, and security.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Success notification */}
              {isCompleted && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-emerald-900">Analysis Complete!</p>
                      <p className="text-xs text-emerald-700">
                        Score: <span className="font-bold">{currentSubmission.score}/100</span> • Badge:{' '}
                        <span className="font-bold">{currentSubmission.badge}</span>
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => navigate(`/report/${activeSubmissionId}`)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                    >
                      View Report <FiArrowRight className="ml-1.5 h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Failure notification */}
              {isFailed && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
                  <p className="text-sm font-bold text-rose-900">Analysis Failed</p>
                  <p className="text-xs text-rose-700 mt-1">
                    {currentSubmission.errorMessage || 'Failed to inspect this repository.'}
                  </p>
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                disabled={submitting || isAnalysisRunning}
                className="w-full gap-2 shadow-md shadow-blue-600/20"
              >
                {submitting && !submittingRepoUrl ? (
                  <>
                    <FiLoader className="h-4 w-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <FiSearch className="h-4 w-4" />
                    {activeSubmissionId && (isCompleted || isFailed)
                      ? 'Analyze Another Repository'
                      : 'Analyze Repository'}
                    <FiArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>
          </Card>

          <div className="space-y-4 lg:col-span-2">
            <Card className="p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
                What we evaluate
              </p>
              <h2 className="mt-1 text-lg font-bold text-slate-900">Six quality dimensions</h2>
              <ul className="mt-4 space-y-2.5">
                {dimensions.map((item) => (
                  <li key={item} className="flex items-center gap-2.5 text-sm text-slate-700">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                      <FiCheck className="h-3 w-3" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Typical output
              </p>
              <p className="mt-2 text-sm font-semibold text-slate-900">
                AI Readiness Score + action items
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                You get a 0–100 score, evidence-backed badges, security flags, and interview
                questions tailored specifically to your codebase.
              </p>
            </Card>
          </div>
        </div>

        {/* GitHub Public Repositories Picker */}
        <section className="mt-10">
          {user?.githubUsername ? (
            <Card className="p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <FiGithub className="h-5 w-5 text-slate-900" />
                    <h2 className="text-lg font-bold text-slate-900">
                      Your Public Repositories
                    </h2>
                    <Badge className="border-slate-200 bg-slate-100 text-slate-700 font-mono text-[11px]">
                      @{user.githubUsername}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Click <span className="font-semibold text-slate-700">Analyze</span> on any
                    repository to audit it immediately—no copy-pasting needed.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showForks}
                      onChange={(e) => setShowForks(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    Show forks
                  </label>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleForceRefreshRepos}
                    disabled={refreshingRepos || isLoadingRepos}
                    className="gap-1.5 cursor-pointer"
                  >
                    <FiRefreshCw
                      className={`h-3.5 w-3.5 ${refreshingRepos ? 'animate-spin' : ''}`}
                    />
                    Refresh
                  </Button>
                </div>
              </div>

              {/* Search bar */}
              <div className="relative mt-4">
                <FiSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={repoSearch}
                  onChange={(e) => setRepoSearch(e.target.value)}
                  placeholder="Filter repositories by name, description, or language..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 text-sm outline-none transition focus:border-blue-500 focus:bg-white"
                />
              </div>

              {/* Repo list states */}
              {isLoadingRepos ? (
                <div className="flex h-40 items-center justify-center gap-2.5 text-sm text-slate-500">
                  <FiLoader className="h-5 w-5 animate-spin text-blue-600" />
                  Loading your public repositories...
                </div>
              ) : reposError ? (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-700">
                  <FiAlertCircle className="h-4 w-4 shrink-0" />
                  {(reposError as Error).message}
                </div>
              ) : filteredRepos.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
                  <p className="text-sm font-semibold text-slate-700">
                    {allRepos.length === 0
                      ? 'No public repositories found on this GitHub account.'
                      : 'No repositories match your current filter.'}
                  </p>
                  {!showForks && allRepos.some((r) => r.isFork) && (
                    <button
                      type="button"
                      onClick={() => setShowForks(true)}
                      className="mt-2 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      Show forked repositories
                    </button>
                  )}
                </div>
              ) : (
                <div
                  data-lenis-prevent
                  className="mt-4 max-h-[28rem] divide-y divide-slate-100 overflow-y-auto overscroll-contain rounded-xl border border-slate-100"
                >
                  {filteredRepos.map((repo) => {
                    const isThisSubmitting = submitting && submittingRepoUrl === repo.url
                    return (
                      <div
                        key={repo.id}
                        className="flex flex-col gap-3 p-4 transition hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-bold text-slate-900">
                              {repo.name}
                            </span>
                            {repo.language && (
                              <Badge className="border-blue-100 bg-blue-50 text-blue-700 text-[10px] font-semibold">
                                {repo.language}
                              </Badge>
                            )}
                            {repo.isFork && (
                              <Badge className="border-slate-200 bg-slate-100 text-slate-500 text-[10px]">
                                Fork
                              </Badge>
                            )}
                            <a
                              href={repo.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-slate-400 hover:text-slate-600"
                              aria-label={`Open ${repo.name} on GitHub`}
                            >
                              <FiExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>

                          {repo.description && (
                            <p className="mt-1 line-clamp-1 text-xs text-slate-500">
                              {repo.description}
                            </p>
                          )}

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <FiStar className="h-3 w-3" /> {repo.stars}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <FiGitBranch className="h-3 w-3" /> {repo.defaultBranch}
                            </span>
                            <span>
                              Updated{' '}
                              {new Date(repo.updatedAt).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </span>
                          </div>
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          disabled={submitting || isAnalysisRunning}
                          onClick={() => submitRepository(repo.url, repo.defaultBranch)}
                          className="gap-1.5 shrink-0 cursor-pointer"
                        >
                          {isThisSubmitting ? (
                            <>
                              <FiLoader className="h-3.5 w-3.5 animate-spin" /> Starting...
                            </>
                          ) : (
                            <>
                              Analyze <FiArrowRight className="h-3.5 w-3.5" />
                            </>
                          )}
                        </Button>
                      </div>
                    )
                  })}
                </div>
              )}
            </Card>
          ) : (
            <Card className="flex flex-col items-center justify-between gap-4 border-dashed border-slate-300 bg-white/80 p-6 sm:flex-row">
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
                  <FiGithub className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Connect GitHub for one-click analysis
                  </h3>
                  <p className="text-xs text-slate-500">
                    Sign in with GitHub using the same email to automatically list all your public
                    repositories here.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  window.location.href = `${API_BASE}/api/auth/github`
                }}
                className="gap-2 shrink-0 cursor-pointer"
              >
                <FiGithub className="h-4 w-4" /> Connect GitHub
              </Button>
            </Card>
          )}
        </section>
      </main>

      <Footer />
    </div>
  )
}

export default AnalyseProject
