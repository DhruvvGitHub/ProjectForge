import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  FiArrowRight,
  FiAward,
  FiBarChart2,
  FiCalendar,
  FiCheckCircle,
  FiCode,
  FiEdit2,
  FiExternalLink,
  FiFolder,
  FiLoader,
  FiLogOut,
  FiMail,
  FiMapPin,
  FiPlus,
  FiSearch,
  FiTrendingUp,
  FiX,
} from 'react-icons/fi'
import { FaGraduationCap } from 'react-icons/fa'
import Navbar from '@/components/shared/Navbar'
import Footer from '@/components/shared/Footer'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'

type BadgeTier = 'ELITE' | 'GOLD' | 'SILVER' | 'BRONZE' | 'NEEDS_WORK'

interface SubmissionItem {
  id: number
  repoUrl: string
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED'
  score: number | null
  badge: BadgeTier | null
  createdAt: string
}

interface TpoStatsResponse {
  university: { id: number; name: string; state: string; district: string }
  stats: {
    totalSubmissions: number
    completedAudits: number
    uniqueStudents: number
    averageScore: number
  }
}

const badgeColorMap: Record<BadgeTier, string> = {
  ELITE: 'bg-purple-100 text-purple-800 border-purple-300',
  GOLD: 'bg-amber-100 text-amber-800 border-amber-300',
  SILVER: 'bg-slate-100 text-slate-800 border-slate-300',
  BRONZE: 'bg-orange-100 text-orange-800 border-orange-300',
  NEEDS_WORK: 'bg-rose-100 text-rose-800 border-rose-300',
}

const badgeBarColorMap: Record<BadgeTier, string> = {
  ELITE: 'bg-purple-600',
  GOLD: 'bg-amber-500',
  SILVER: 'bg-slate-400',
  BRONZE: 'bg-orange-500',
  NEEDS_WORK: 'bg-rose-500',
}

const badgeRank: Record<BadgeTier, number> = {
  ELITE: 5,
  GOLD: 4,
  SILVER: 3,
  BRONZE: 2,
  NEEDS_WORK: 1,
}

const BADGE_ORDER: BadgeTier[] = ['ELITE', 'GOLD', 'SILVER', 'BRONZE', 'NEEDS_WORK']

const getInitials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'PF'

const formatRepoName = (url: string) => {
  try {
    const clean = url.replace(/\.git$/, '').replace(/\/$/, '')
    const parts = clean.split('/')
    return parts.slice(-2).join('/')
  } catch {
    return url
  }
}

interface UniversityItem {
  id: number
  name: string
  state: string
  district: string
}

const Profile = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useAuthStore((state) => state.user)
  const setUser = useAuthStore((state) => state.setUser)
  const clearUser = useAuthStore((state) => state.clearUser)

  const isStudent = user?.role === 'STUDENT'
  const isTpo = user?.role === 'TPO'

  // Edit profile state
  const [isEditing, setIsEditing] = useState(false)
  const [editName, setEditName] = useState('')
  const [editGradYear, setEditGradYear] = useState('')
  const [editUniversity, setEditUniversity] = useState('')
  const [selectedUniversity, setSelectedUniversity] = useState<UniversityItem | null>(null)
  const [universitiesList, setUniversitiesList] = useState<UniversityItem[]>([])
  const [isSearchingUni, setIsSearchingUni] = useState(false)
  const [showUniDropdown, setShowUniDropdown] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editError, setEditError] = useState('')
  const [saveSuccess, setSaveSuccess] = useState('')
  const uniDropdownRef = useRef<HTMLDivElement>(null)

  const currentYear = new Date().getFullYear()
  const gradYears = Array.from({ length: 8 }, (_, i) => currentYear - 2 + i)

  const openEdit = () => {
    setEditName(user?.name || '')
    setEditGradYear(user?.graduationYear ? String(user.graduationYear) : '')
    setEditUniversity(user?.university?.name || '')
    setSelectedUniversity(
      user?.university
        ? {
            id: user.university.id,
            name: user.university.name,
            state: user.university.state || '',
            district: user.university.district || '',
          }
        : null
    )
    setEditError('')
    setSaveSuccess('')
    setIsEditing(true)
  }

  useEffect(() => {
    if (!isEditing) return
    const query = editUniversity.trim()
    if (query.length < 2) {
      setUniversitiesList([])
      setShowUniDropdown(false)
      return
    }
    if (selectedUniversity && selectedUniversity.name === editUniversity) {
      return
    }

    const timer = setTimeout(async () => {
      setIsSearchingUni(true)
      try {
        const res = await apiFetch(`/api/universities?q=${encodeURIComponent(query)}`)
        if (res.ok) {
          const data = await res.json()
          setUniversitiesList(data)
          setShowUniDropdown(true)
        }
      } catch {
        // Ignore transient search errors
      } finally {
        setIsSearchingUni(false)
      }
    }, 200)

    return () => clearTimeout(timer)
  }, [editUniversity, selectedUniversity, isEditing])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (uniDropdownRef.current && !uniDropdownRef.current.contains(e.target as Node)) {
        setShowUniDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedName = editName.trim()
    if (!trimmedName) {
      setEditError('Name cannot be empty.')
      return
    }
    if (!selectedUniversity) {
      setEditError('Please select a university from the dropdown list.')
      return
    }

    setSaving(true)
    setEditError('')
    setSaveSuccess('')
    try {
      const payload: {
        name: string
        universityId: number
        graduationYear?: number | null
      } = {
        name: trimmedName,
        universityId: selectedUniversity.id,
      }
      if (isStudent) {
        payload.graduationYear = editGradYear ? Number(editGradYear) : null
      }

      const res = await apiFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        setEditError(data?.error || 'Failed to update profile')
        return
      }
      setUser(data.user)
      queryClient.invalidateQueries({ queryKey: ['university-leaderboard'] })
      setIsEditing(false)
      setSaveSuccess('Profile updated successfully.')
      setTimeout(() => setSaveSuccess(''), 4000)
    } catch {
      setEditError('Unable to connect to server')
    } finally {
      setSaving(false)
    }
  }

  const { data: submissionsData, isLoading: isLoadingSubmissions } = useQuery<{
    submissions: SubmissionItem[]
  }>({
    queryKey: ['my-submissions'],
    queryFn: async () => {
      const res = await apiFetch('/api/submissions/mine')
      if (!res.ok) throw new Error('Failed to load submissions')
      return res.json()
    },
    enabled: isStudent,
  })

  const { data: tpoData, isLoading: isLoadingTpo } = useQuery<TpoStatsResponse>({
    queryKey: ['tpo-profile-stats'],
    queryFn: async () => {
      const res = await apiFetch('/api/submissions/tpo/dashboard')
      if (!res.ok) throw new Error('Failed to load TPO stats')
      return res.json()
    },
    enabled: isTpo,
  })

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' })
    } catch {
      // Ignore network errors on logout
    } finally {
      clearUser()
      navigate('/login')
    }
  }

  const submissions = submissionsData?.submissions ?? []
  const completedSubmissions = submissions.filter((s) => s.status === 'COMPLETED')
  const scoredSubmissions = completedSubmissions.filter((s) => s.score !== null)

  const bestScore =
    scoredSubmissions.length > 0
      ? Math.max(...scoredSubmissions.map((s) => s.score as number))
      : null

  const avgScore =
    scoredSubmissions.length > 0
      ? Math.round(
          scoredSubmissions.reduce((sum, s) => sum + (s.score as number), 0) /
            scoredSubmissions.length
        )
      : null

  const highestBadge = completedSubmissions.reduce<BadgeTier | null>((best, sub) => {
    if (!sub.badge) return best
    if (!best) return sub.badge
    return badgeRank[sub.badge] > badgeRank[best] ? sub.badge : best
  }, null)

  const badgeCounts = BADGE_ORDER.reduce<Record<BadgeTier, number>>(
    (acc, tier) => {
      acc[tier] = completedSubmissions.filter((s) => s.badge === tier).length
      return acc
    },
    { ELITE: 0, GOLD: 0, SILVER: 0, BRONZE: 0, NEEDS_WORK: 0 }
  )

  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
      })
    : null

  const locationText = [user?.university?.district, user?.university?.state]
    .filter(Boolean)
    .join(', ')

  return (
    <div className="min-h-screen flex flex-col bg-[#fafbfc] text-slate-900">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        {/* Profile Header Card */}
        <Card className="overflow-hidden border-slate-200/90 bg-white shadow-sm">
          {/* Subtle top banner */}
          <div className="h-24 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700" />

          <div className="px-6 pb-6 sm:px-8 sm:pb-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
                <div className="relative -mt-12 w-fit">
                  <Avatar className="h-24 w-24 border-4 border-white shadow-md">
                    <AvatarFallback className="bg-gradient-to-tr from-blue-600 to-indigo-600 text-2xl font-bold text-white">
                      {getInitials(user?.name || 'User')}
                    </AvatarFallback>
                  </Avatar>
                  <span
                    title="Active"
                    className="absolute bottom-1.5 right-1.5 h-4 w-4 rounded-full border-2 border-white bg-emerald-500"
                  />
                </div>

                <div className="pt-1 sm:pb-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-2xl font-black tracking-tight text-slate-900">
                      {user?.name || 'User'}
                    </h1>
                    <Badge
                      className={
                        isTpo
                          ? 'border-purple-200 bg-purple-50 text-purple-700'
                          : 'border-blue-200 bg-blue-50 text-blue-700'
                      }
                    >
                      {isTpo ? 'TPO Officer' : 'Student'}
                    </Badge>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                    {user?.university?.name && (
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                        <FaGraduationCap className="h-4 w-4 text-blue-600" />
                        {user.university.name}
                      </span>
                    )}
                    {locationText && (
                      <span className="inline-flex items-center gap-1.5 text-slate-500">
                        <FiMapPin className="h-3.5 w-3.5 text-slate-400" />
                        {locationText}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 sm:pb-1">
                {isStudent ? (
                  <Link
                    to="/analyse"
                    className={buttonVariants({ className: 'gap-2 shadow-sm shadow-blue-600/20' })}
                  >
                    <FiPlus className="h-4 w-4" /> Analyze Repo
                  </Link>
                ) : (
                  <Link
                    to="/tpo-dashboard"
                    className={buttonVariants({ className: 'gap-2 shadow-sm shadow-blue-600/20' })}
                  >
                    <FiBarChart2 className="h-4 w-4" /> TPO Dashboard
                  </Link>
                )}
                <Button
                  variant="outline"
                  onClick={openEdit}
                  className="gap-2 text-slate-700 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
                >
                  <FiEdit2 className="h-4 w-4" /> Edit Profile
                </Button>
                <Button
                  variant="outline"
                  onClick={handleLogout}
                  className="gap-2 text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                >
                  <FiLogOut className="h-4 w-4" /> Sign Out
                </Button>
              </div>
            </div>

            {saveSuccess && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
                <FiCheckCircle className="h-4 w-4 shrink-0" />
                {saveSuccess}
              </div>
            )}

            {/* Metadata strip */}
            {(user?.email || (isStudent && user?.graduationYear) || memberSince) && (
              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                {user?.email && (
                  <span className="inline-flex items-center gap-1.5 font-mono text-slate-600">
                    <FiMail className="h-3.5 w-3.5 text-slate-400" />
                    {user.email}
                  </span>
                )}
                {isStudent && user?.graduationYear && (
                  <span className="inline-flex items-center gap-1.5">
                    <FiCalendar className="h-3.5 w-3.5 text-slate-400" />
                    Class of {user.graduationYear}
                  </span>
                )}
                {memberSince && (
                  <span className="inline-flex items-center gap-1.5">
                    <FiCheckCircle className="h-3.5 w-3.5 text-emerald-500" />
                    Joined {memberSince}
                  </span>
                )}
              </div>
            )}
          </div>
        </Card>

        {/* Inline Edit Profile Form */}
        {isEditing && (
          <Card className="mt-6 border-blue-200/80 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Edit Profile</h2>
                <p className="text-xs text-slate-500">
                  Update your display name, university, and graduation details
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                aria-label="Close edit form"
              >
                <FiX className="h-5 w-5" />
              </button>
            </div>

            {editError && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-600">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-slate-800 sm:col-span-2">
                Full Name
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                  maxLength={100}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-blue-500 focus:bg-white transition"
                />
              </label>

              <div className="relative" ref={uniDropdownRef}>
                <label className="block text-sm font-semibold text-slate-800">
                  University
                  <div className="relative mt-1.5">
                    <FiSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={editUniversity}
                      onChange={(e) => {
                        setEditUniversity(e.target.value)
                        setSelectedUniversity(null)
                      }}
                      placeholder="Search university..."
                      required
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 text-sm outline-none focus:border-blue-500 focus:bg-white transition"
                    />
                  </div>
                </label>

                {showUniDropdown && (
                  <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                    {isSearchingUni ? (
                      <div className="px-4 py-3 text-xs text-slate-500">Searching...</div>
                    ) : universitiesList.length === 0 ? (
                      <div className="px-4 py-3 text-xs text-slate-500">No universities found</div>
                    ) : (
                      universitiesList.map((uni) => (
                        <button
                          key={uni.id}
                          type="button"
                          onClick={() => {
                            setSelectedUniversity(uni)
                            setEditUniversity(uni.name)
                            setShowUniDropdown(false)
                          }}
                          className="block w-full px-4 py-2.5 text-left hover:bg-blue-50 transition cursor-pointer"
                        >
                          <p className="text-sm font-medium text-slate-900">{uni.name}</p>
                          <p className="text-xs text-slate-500">
                            {uni.district}, {uni.state}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {isStudent && (
                <label className="block text-sm font-semibold text-slate-800">
                  Graduation Year
                  <select
                    value={editGradYear}
                    onChange={(e) => setEditGradYear(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-blue-500 focus:bg-white transition"
                  >
                    <option value="">Not specified</option>
                    {gradYears.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 sm:col-span-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsEditing(false)}
                  className="cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="gap-2 cursor-pointer"
                >
                  {saving ? (
                    <>
                      <FiLoader className="h-4 w-4 animate-spin" /> Saving...
                    </>
                  ) : (
                    'Save Changes'
                  )}
                </Button>
              </div>
            </form>
          </Card>
        )}

        {/* Student View */}
        {isStudent && (
          <>
            {/* KPI Stats */}
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-5 border-slate-200/90 bg-white">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Best Score
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <FiTrendingUp className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black text-slate-900">
                  {bestScore !== null ? bestScore : '—'}
                  <span className="ml-1 text-sm font-medium text-slate-400">/ 100</span>
                </p>
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all duration-500"
                    style={{ width: `${bestScore ?? 0}%` }}
                  />
                </div>
              </Card>

              <Card className="p-5 border-slate-200/90 bg-white">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Average Score
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                    <FiBarChart2 className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black text-slate-900">
                  {avgScore !== null ? avgScore : '—'}
                  <span className="ml-1 text-sm font-medium text-slate-400">/ 100</span>
                </p>
                <p className="mt-2 text-xs text-slate-500">Across completed audits</p>
              </Card>

              <Card className="p-5 border-slate-200/90 bg-white">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Projects Audited
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <FiFolder className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black text-slate-900">
                  {completedSubmissions.length}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  {submissions.length} total {submissions.length === 1 ? 'submission' : 'submissions'}
                </p>
              </Card>

              <Card className="p-5 border-slate-200/90 bg-white">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Top Badge
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-500">
                    <FiAward className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3.5">
                  {highestBadge ? (
                    <Badge className={`px-2.5 py-1 text-sm font-bold ${badgeColorMap[highestBadge]}`}>
                      {highestBadge.replace('_', ' ')}
                    </Badge>
                  ) : (
                    <span className="text-2xl font-black text-slate-400">—</span>
                  )}
                </div>
                <p className="mt-2.5 text-xs text-slate-500">Highest tier achieved</p>
              </Card>
            </div>

            {/* Two-column body: Recent Audits + Badge Breakdown */}
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Recent Audits */}
              <Card className="border-slate-200/90 bg-white p-6 lg:col-span-2">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Recent Audits</h2>
                    <p className="text-xs text-slate-500">
                      Your latest GitHub repository evaluations
                    </p>
                  </div>
                  <Link
                    to="/analysedprojects"
                    className={buttonVariants({ variant: 'outline', size: 'sm', className: 'gap-1.5' })}
                  >
                    View All <FiArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {isLoadingSubmissions ? (
                  <div className="flex h-44 items-center justify-center">
                    <FiLoader className="h-6 w-6 animate-spin text-blue-600" />
                  </div>
                ) : submissions.length === 0 ? (
                  <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-10 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                      <FiCode className="h-6 w-6" />
                    </div>
                    <p className="mt-3 text-sm font-bold text-slate-800">
                      No repositories audited yet
                    </p>
                    <p className="mx-auto mt-1 max-w-xs text-xs text-slate-500">
                      Submit your first public GitHub repository to get your readiness score and AI interview feedback.
                    </p>
                    <Link to="/analyse" className={buttonVariants({ size: 'sm', className: 'mt-4 gap-1.5' })}>
                      <FiPlus className="h-3.5 w-3.5" /> Analyze First Repo
                    </Link>
                  </div>
                ) : (
                  <div className="mt-4 divide-y divide-slate-100">
                    {submissions.slice(0, 5).map((sub) => (
                      <div
                        key={sub.id}
                        className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <FiCode className="h-4 w-4 shrink-0 text-blue-600" />
                            <span className="truncate text-sm font-semibold text-slate-900">
                              {formatRepoName(sub.repoUrl)}
                            </span>
                            <a
                              href={sub.repoUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-slate-400 hover:text-slate-600"
                              aria-label="Open GitHub repository"
                            >
                              <FiExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>
                          <p className="mt-0.5 pl-6 text-xs text-slate-500">
                            {new Date(sub.createdAt).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </p>
                        </div>

                        <div className="flex items-center gap-2.5 pl-6 sm:pl-0">
                          {sub.status === 'COMPLETED' ? (
                            <>
                              {sub.badge && (
                                <Badge className={badgeColorMap[sub.badge]}>
                                  {sub.badge.replace('_', ' ')}
                                </Badge>
                              )}
                              <span className="w-14 text-right text-sm font-bold text-slate-900">
                                {sub.score ?? '—'}/100
                              </span>
                              <Link
                                to={`/report/${sub.id}`}
                                className={buttonVariants({ variant: 'outline', size: 'sm' })}
                              >
                                Report
                              </Link>
                            </>
                          ) : (
                            <Badge
                              className={
                                sub.status === 'FAILED'
                                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                                  : 'border-amber-200 bg-amber-50 text-amber-700'
                              }
                            >
                              {sub.status}
                            </Badge>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Badge Breakdown + Quick Links */}
              <Card className="border-slate-200/90 bg-white p-6">
                <h2 className="text-lg font-bold text-slate-900">Badge Breakdown</h2>
                <p className="text-xs text-slate-500">Earned across completed audits</p>

                <div className="mt-5 space-y-3.5">
                  {BADGE_ORDER.map((tier) => {
                    const count = badgeCounts[tier]
                    const pct =
                      completedSubmissions.length > 0
                        ? Math.round((count / completedSubmissions.length) * 100)
                        : 0
                    return (
                      <div key={tier}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-700">
                            {tier.replace('_', ' ')}
                          </span>
                          <span className="font-bold text-slate-900">{count}</span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${badgeBarColorMap[tier]}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>

                <div className="mt-6 border-t border-slate-100 pt-4 space-y-1.5">
                  <Link
                    to="/leaderboard"
                    className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-blue-600"
                  >
                    <span className="inline-flex items-center gap-2">
                      <FiAward className="h-4 w-4 text-amber-500" />
                      University Leaderboard
                    </span>
                    <FiArrowRight className="h-3.5 w-3.5 text-slate-400" />
                  </Link>
                  <Link
                    to="/analyse"
                    className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-blue-600"
                  >
                    <span className="inline-flex items-center gap-2">
                      <FiPlus className="h-4 w-4 text-blue-600" />
                      Submit New Repository
                    </span>
                    <FiArrowRight className="h-3.5 w-3.5 text-slate-400" />
                  </Link>
                </div>
              </Card>
            </div>
          </>
        )}

        {/* TPO View */}
        {isTpo && (
          <div className="mt-6">
            {isLoadingTpo ? (
              <div className="flex h-40 items-center justify-center">
                <FiLoader className="h-6 w-6 animate-spin text-blue-600" />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="p-5 border-slate-200/90 bg-white">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Campus Avg Score
                  </span>
                  <p className="mt-3 text-3xl font-black text-slate-900">
                    {tpoData?.stats.averageScore ?? 0}
                    <span className="ml-1 text-sm font-medium text-slate-400">/ 100</span>
                  </p>
                </Card>
                <Card className="p-5 border-slate-200/90 bg-white">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Students Audited
                  </span>
                  <p className="mt-3 text-3xl font-black text-slate-900">
                    {tpoData?.stats.uniqueStudents ?? 0}
                  </p>
                </Card>
                <Card className="p-5 border-slate-200/90 bg-white">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Completed Audits
                  </span>
                  <p className="mt-3 text-3xl font-black text-slate-900">
                    {tpoData?.stats.completedAudits ?? 0}
                  </p>
                </Card>
                <Card className="p-5 border-slate-200/90 bg-white">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Total Submissions
                  </span>
                  <p className="mt-3 text-3xl font-black text-slate-900">
                    {tpoData?.stats.totalSubmissions ?? 0}
                  </p>
                </Card>
              </div>
            )}
          </div>
        )}
      </main>

      <Footer />
    </div>
  )
}

export default Profile
