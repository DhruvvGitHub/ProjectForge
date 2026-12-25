import { useEffect, useRef, useState } from 'react';
import { FaGithub } from 'react-icons/fa';
import { FiSearch } from 'react-icons/fi';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { apiFetch } from '../lib/api';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

interface UniversityItem {
  id: number;
  name: string;
  state: string;
  district: string;
}

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  github_not_configured: 'GitHub login is not configured on the server yet.',
  github_invalid_state: 'GitHub sign-in session expired or was invalid. Please try again.',
  github_token_exchange_failed: 'Could not verify with GitHub. Please try again.',
  github_token_missing: 'GitHub did not return an access token. Please try again.',
  github_profile_failed: 'Could not load your GitHub profile. Please try again.',
  github_email_unavailable:
    'No verified email was found on your GitHub account. Please verify an email on GitHub and try again.',
  github_auth_failed: 'GitHub sign-in failed. Please try again.',
};

const Login = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const setUser = useAuthStore((state) => state.setUser);

  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // GitHub new-user onboarding state
  const isGithubSetup = searchParams.get('github') === 'setup';
  const [pendingGithub, setPendingGithub] = useState<{ name: string; email: string } | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [loadingPending, setLoadingPending] = useState(false);
  const [university, setUniversity] = useState('');
  const [selectedUniversity, setSelectedUniversity] = useState<UniversityItem | null>(null);
  const [universitiesList, setUniversitiesList] = useState<UniversityItem[]>([]);
  const [isSearchingUni, setIsSearchingUni] = useState(false);
  const [showUniDropdown, setShowUniDropdown] = useState(false);
  const [gradYear, setGradYear] = useState('');
  const uniDropdownRef = useRef<HTMLDivElement>(null);

  const currentYear = new Date().getFullYear();
  const gradYears = Array.from({ length: 6 }, (_, i) => currentYear - 1 + i);

  useEffect(() => {
    const oauthError = searchParams.get('error');
    if (oauthError) {
      setError(OAUTH_ERROR_MESSAGES[oauthError] || 'Sign-in failed. Please try again.');
    }
  }, [searchParams]);

  useEffect(() => {
    if (!isGithubSetup) return;
    let active = true;
    const loadPending = async () => {
      setLoadingPending(true);
      setError('');
      try {
        const res = await apiFetch('/api/auth/github/pending');
        const data = await res.json();
        if (!active) return;
        if (res.ok && data?.email) {
          setPendingGithub({ name: data.name, email: data.email });
          setDisplayName(data.name || '');
        } else {
          setError(data?.error || 'GitHub sign-up session expired. Please try again.');
          setSearchParams({});
        }
      } catch {
        if (active) {
          setError('Unable to connect to server');
          setSearchParams({});
        }
      } finally {
        if (active) setLoadingPending(false);
      }
    };
    loadPending();
    return () => {
      active = false;
    };
  }, [isGithubSetup, setSearchParams]);

  useEffect(() => {
    if (!isGithubSetup) return;
    const query = university.trim();
    if (query.length < 2) {
      setUniversitiesList([]);
      setShowUniDropdown(false);
      return;
    }
    if (selectedUniversity && selectedUniversity.name === university) {
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingUni(true);
      try {
        const res = await apiFetch(`/api/universities?q=${encodeURIComponent(query)}`);
        if (res.ok) {
          const data = await res.json();
          setUniversitiesList(data);
          setShowUniDropdown(true);
        }
      } catch (err) {
        console.error('Error fetching universities:', err);
      } finally {
        setIsSearchingUni(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [university, selectedUniversity, isGithubSetup]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (uniDropdownRef.current && !uniDropdownRef.current.contains(e.target as Node)) {
        setShowUniDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // GitHub new-user onboarding state
  const isGithubSetup = searchParams.get('github') === 'setup';
  const [pendingGithub, setPendingGithub] = useState<{ name: string; email: string } | null>(null);
  const [loadingPending, setLoadingPending] = useState(false);
  const [university, setUniversity] = useState('');
  const [selectedUniversity, setSelectedUniversity] = useState<UniversityItem | null>(null);
  const [universitiesList, setUniversitiesList] = useState<UniversityItem[]>([]);
  const [isSearchingUni, setIsSearchingUni] = useState(false);
  const [showUniDropdown, setShowUniDropdown] = useState(false);
  const [gradYear, setGradYear] = useState('');
  const uniDropdownRef = useRef<HTMLDivElement>(null);

  const currentYear = new Date().getFullYear();
  const gradYears = Array.from({ length: 6 }, (_, i) => currentYear - 1 + i);

  // Surface OAuth errors from redirect query params
  useEffect(() => {
    const oauthError = searchParams.get('error');
    if (oauthError) {
      setError(OAUTH_ERROR_MESSAGES[oauthError] || 'Sign-in failed. Please try again.');
    }
  }, [searchParams]);

  // Load pending GitHub profile when completing first-time GitHub sign-up
  useEffect(() => {
    if (!isGithubSetup) return;
    let active = true;
    const loadPending = async () => {
      setLoadingPending(true);
      setError('');
      try {
        const res = await apiFetch('/api/auth/github/pending');
        const data = await res.json();
        if (!active) return;
        if (res.ok && data?.email) {
          setPendingGithub({ name: data.name, email: data.email });
        } else {
          setError(data?.error || 'GitHub sign-up session expired. Please try again.');
          setSearchParams({});
        }
      } catch {
        if (active) {
          setError('Unable to connect to server');
          setSearchParams({});
        }
      } finally {
        if (active) setLoadingPending(false);
      }
    };
    loadPending();
    return () => {
      active = false;
    };
  }, [isGithubSetup, setSearchParams]);

  // University autocomplete search
  useEffect(() => {
    if (!isGithubSetup) return;
    const query = university.trim();
    if (query.length < 2) {
      setUniversitiesList([]);
      setShowUniDropdown(false);
      return;
    }
    if (selectedUniversity && selectedUniversity.name === university) {
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingUni(true);
      try {
        const res = await apiFetch(`/api/universities?q=${encodeURIComponent(query)}`);
        if (res.ok) {
          const data = await res.json();
          setUniversitiesList(data);
          setShowUniDropdown(true);
        }
      } catch (err) {
        console.error('Error fetching universities:', err);
      } finally {
        setIsSearchingUni(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [university, selectedUniversity, isGithubSetup]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (uniDropdownRef.current && !uniDropdownRef.current.contains(e.target as Node)) {
        setShowUniDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (res.ok && data?.user) {
        setUser(data.user);
        if (data.user.role === 'TPO') {
          navigate('/tpo-dashboard');
        } else {
          navigate('/dashboard');
        }
        return;
      } else {
        setError(data?.error || 'Invalid credentials');
      }
    } catch {
      setError('Unable to connect to server');
    } finally {
      setLoading(false);
    }
  };

  const handleGithubLogin = () => {
    setError('');
    window.location.href = `${API_BASE}/api/auth/github`;
  };

  const handleCompleteGithubSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setError('Please enter your display name.');
      return;
    }
    if (!selectedUniversity) {
      setError('Please select a university from the suggestion list.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/github/complete', {
        method: 'POST',
        body: JSON.stringify({
          name: trimmedName,
          universityId: selectedUniversity.id,
          graduationYear: gradYear ? Number(gradYear) : undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.user) {
        setUser(data.user);
        navigate('/dashboard');
        return;
      }
      setError(data?.error || 'Failed to complete GitHub sign-up');
    } catch {
      setError('Unable to connect to server');
    } finally {
      setLoading(false);
    }
  };

  const handleGithubLogin = () => {
    setError('');
    window.location.href = `${API_BASE}/api/auth/github`;
  };

  const handleCompleteGithubSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUniversity) {
      setError('Please select a university from the suggestion list.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/github/complete', {
        method: 'POST',
        body: JSON.stringify({
          universityId: selectedUniversity.id,
          graduationYear: gradYear ? Number(gradYear) : undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.user) {
        setUser(data.user);
        navigate('/dashboard');
        return;
      }
      setError(data?.error || 'Failed to complete GitHub sign-up');
    } catch {
      setError('Unable to connect to server');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-100">
      <main className="flex-1 flex items-center justify-center p-5 py-12">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-lg p-8">
          {isGithubSetup && (pendingGithub || loadingPending) ? (
            <>
              <div className="flex items-center gap-2 text-slate-900">
                <FaGithub className="h-6 w-6" />
                <h1 className="text-2xl font-bold">Finish sign-up</h1>
              </div>
              <p className="mt-1 mb-6 text-sm text-slate-500">
                Confirm your name and select your university to link your GitHub account.
              </p>

              {error && (
                <div className="p-3 mb-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-600 font-medium">
                  {error}
                </div>
              )}

              {loadingPending ? (
                <p className="py-6 text-center text-sm text-slate-500">Loading GitHub profile...</p>
              ) : (
                <form className="space-y-4" onSubmit={handleCompleteGithubSignup}>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                    Connected GitHub email:{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {pendingGithub?.email}
                    </span>
                  </div>

                  <label className="block text-sm font-semibold text-slate-800">
                    Display name
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Your full name"
                      maxLength={100}
                      required
                      className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-blue-500 focus:bg-white transition"
                    />
                    <span className="mt-1 block text-[11px] font-normal text-slate-400">
                      Pre-filled from GitHub — you can change it now or later in your profile.
                    </span>
                  </label>

                  <div className="relative" ref={uniDropdownRef}>
                    <label className="block text-sm font-semibold text-slate-800">
                      University
                      <div className="relative mt-1.5">
                        <FiSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          value={university}
                          onChange={(e) => {
                            setUniversity(e.target.value);
                            setSelectedUniversity(null);
                          }}
                          placeholder="Search your university..."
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
                          <div className="px-4 py-3 text-xs text-slate-500">
                            No universities found
                          </div>
                        ) : (
                          universitiesList.map((uni) => (
                            <button
                              key={uni.id}
                              type="button"
                              onClick={() => {
                                setSelectedUniversity(uni);
                                setUniversity(uni.name);
                                setShowUniDropdown(false);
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

                  <label className="block text-sm font-semibold text-slate-800">
                    Graduation year (optional)
                    <select
                      value={gradYear}
                      onChange={(e) => setGradYear(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-blue-500 focus:bg-white transition"
                    >
                      <option value="">Select year</option>
                      {gradYears.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="submit"
                    disabled={loading}
                    className={`h-12 w-full rounded-xl text-white font-semibold transition cursor-pointer ${
                      loading
                        ? 'bg-blue-400 cursor-not-allowed'
                        : 'bg-blue-600 hover:bg-blue-700 active:scale-[0.99]'
                    }`}
                  >
                    {loading ? 'Creating account...' : 'Continue to Dashboard →'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPendingGithub(null);
                      setSearchParams({});
                    }}
                    className="w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    Cancel and return to login
                  </button>
                </form>
              )}
            </>
          ) : (
            <>
              {isGithubSetup && (pendingGithub || loadingPending) ? (
            <>
              <div className="flex items-center gap-2 text-slate-900">
                <FaGithub className="h-6 w-6" />
                <h1 className="text-2xl font-bold">Finish sign-up</h1>
              </div>
              <p className="mt-1 mb-6 text-sm text-slate-500">
                Select your university to link your GitHub account to your campus leaderboard.
              </p>

              {error && (
                <div className="p-3 mb-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-600 font-medium">
                  {error}
                </div>
              )}

              {loadingPending ? (
                <p className="py-6 text-center text-sm text-slate-500">Loading GitHub profile...</p>
              ) : (
                <form className="space-y-4" onSubmit={handleCompleteGithubSignup}>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm">
                    <p className="font-semibold text-slate-900">{pendingGithub?.name}</p>
                    <p className="text-xs text-slate-500">{pendingGithub?.email}</p>
                  </div>

                  <div className="relative" ref={uniDropdownRef}>
                    <label className="block text-sm font-semibold text-slate-800">
                      University
                      <div className="relative mt-1.5">
                        <FiSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          value={university}
                          onChange={(e) => {
                            setUniversity(e.target.value);
                            setSelectedUniversity(null);
                          }}
                          placeholder="Search your university..."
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
                          <div className="px-4 py-3 text-xs text-slate-500">
                            No universities found
                          </div>
                        ) : (
                          universitiesList.map((uni) => (
                            <button
                              key={uni.id}
                              type="button"
                              onClick={() => {
                                setSelectedUniversity(uni);
                                setUniversity(uni.name);
                                setShowUniDropdown(false);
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

                  <label className="block text-sm font-semibold text-slate-800">
                    Graduation year (optional)
                    <select
                      value={gradYear}
                      onChange={(e) => setGradYear(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-blue-500 focus:bg-white transition"
                    >
                      <option value="">Select year</option>
                      {gradYears.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="submit"
                    disabled={loading}
                    className={`h-12 w-full rounded-xl text-white font-semibold transition cursor-pointer ${
                      loading
                        ? 'bg-blue-400 cursor-not-allowed'
                        : 'bg-blue-600 hover:bg-blue-700 active:scale-[0.99]'
                    }`}
                  >
                    {loading ? 'Creating account...' : 'Continue to Dashboard →'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPendingGithub(null);
                      setSearchParams({});
                    }}
                    className="w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    Cancel and return to login
                  </button>
                </form>
              )}
            </>
          ) : (
            <>
              <h1 className="text-2xl font-bold text-slate-900">Welcome back</h1>
                  <p className="mt-1 mb-6 text-slate-500">Sign in to continue to ProjectForge.</p>

              {error && (
                <div className="p-3 mb-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-600 font-medium">
                  {error}
                </div>
              )}

              <form className="space-y-4" onSubmit={handleSignIn}>
                <label className="block text-sm font-semibold text-slate-800">
                  Email address
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-blue-500 focus:bg-white transition"
                  />
                </label>

                <label className="block text-sm font-semibold text-slate-800">
                  Password
                  <div className="relative mt-1.5">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      required
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 pr-14 text-sm outline-none focus:border-blue-500 focus:bg-white transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 cursor-pointer"
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </label>

                <div className="flex justify-end">
                  <button
                    type="button"
                    className="text-sm font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className={`h-12 w-full rounded-xl text-white font-semibold transition cursor-pointer ${
                    loading
                      ? 'bg-blue-400 cursor-not-allowed'
                      : 'bg-blue-600 hover:bg-blue-700 active:scale-[0.99]'
                  }`}
                >
                  {loading ? 'Signing in...' : 'Sign In →'}
                </button>
              </form>

              <div className="my-4 flex items-center gap-3 text-[11px] font-bold tracking-widest text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                OR CONTINUE WITH
                <span className="h-px flex-1 bg-slate-200" />
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={handleGithubLogin}
                  className="h-11 rounded-xl cursor-pointer border border-slate-200 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-slate-50 transition px-6 py-2"
                >
                  <FaGithub />
                  GitHub
                </button>
              </div>

              <p className="mt-6 text-center text-sm text-slate-500">
                Don&apos;t have an account?{' '}
                <Link
                  to="/signup"
                  className="font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  Create account
                </Link>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
};

export default Login;
