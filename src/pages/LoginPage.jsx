import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { checkSetupStatus } from '../api/auth.js';
import { db } from '../db/database.js';
import { Eye, EyeOff, Pill, Shield, Store, UserPlus, Zap } from 'lucide-react';

const initialLogin = { username: '', password: '' };
const initialSetup = {
  chemistName: '',
  name: '',
  username: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
};

export default function LoginPage() {
  const { login, createOwnerAccount } = useAuth();
  const { notify } = useApp();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState(initialLogin);
  const [setupForm, setSetupForm] = useState(initialSetup);
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingSetup, setCheckingSetup] = useState(true);
  const [error, setError] = useState('');

  const backgroundDots = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        id: i,
        left: `${(i * 29) % 100}%`,
        top: `${(i * 47) % 100}%`,
        duration: `${2 + (i % 4) * 0.6}s`,
        delay: `${(i % 5) * 0.3}s`,
      })),
    []
  );

  useEffect(() => {
    const checkSetup = async () => {
      try {
        const status = await checkSetupStatus();
        setMode(status.setupComplete ? 'login' : 'setup');
      } catch {
        const localUsers = await db.users.count();
        setMode(localUsers > 0 ? 'login' : 'setup');
      } finally {
        setCheckingSetup(false);
      }
    };
    checkSetup();
  }, []);

  const handleLogin = async (event) => {
    event.preventDefault();
    setError('');
    if (!form.username || !form.password) {
      setError('Enter username and password');
      return;
    }
    setLoading(true);
    try {
      await login(form.username, form.password);
      notify('Welcome back.', 'success');
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSetup = async (event) => {
    event.preventDefault();
    setError('');
    if (!setupForm.chemistName || !setupForm.name || !setupForm.username || !setupForm.password) {
      setError('Business name, owner name, username, and password are required');
      return;
    }
    if (setupForm.password !== setupForm.confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      await createOwnerAccount(setupForm);
      notify('Owner account created. PharmaNexus is ready.', 'success');
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (checkingSetup) {
    return (
      <div className="auth-screen">
        <div className="brand-mark">
          <Pill size={30} color="#001411" />
        </div>
        <div className="loading-spinner" />
      </div>
    );
  }

  const isSetup = mode === 'setup';

  return (
    <div className="auth-screen">
      <div className="auth-dots" aria-hidden="true">
        {backgroundDots.map((dot) => (
          <span
            key={dot.id}
            style={{
              left: dot.left,
              top: dot.top,
              animationDuration: dot.duration,
              animationDelay: dot.delay,
            }}
          />
        ))}
      </div>

      <section className="auth-panel">
        <div className="auth-brand">
          <div className="brand-mark">
            <Pill size={32} color="#001411" />
          </div>
          <h1>PharmaNexus</h1>
          <p>Pharmacy and chemist management for Kenya</p>
        </div>

        <div className="auth-card">
          <div className="auth-heading">
            {isSetup ? <Store size={22} color="var(--accent-green)" /> : <Shield size={22} color="var(--accent-green)" />}
            <div>
              <h2>{isSetup ? 'Create Owner Account' : 'Sign In'}</h2>
              <p>
                {isSetup
                  ? 'Set up the first admin account for this chemist.'
                  : 'Enter your assigned staff credentials.'}
              </p>
            </div>
          </div>

          {error && (
            <div className="form-alert">
              <Shield size={15} /> {error}
            </div>
          )}

          {isSetup ? (
            <form onSubmit={handleSetup} className="auth-form">
              <div className="two-column-fields">
                <label>
                  <span>Business Name</span>
                  <input
                    className="input-field"
                    placeholder="e.g. Central Care Chemist"
                    value={setupForm.chemistName}
                    onChange={(e) => setSetupForm((prev) => ({ ...prev, chemistName: e.target.value }))}
                    autoComplete="organization"
                  />
                </label>
                <label>
                  <span>Owner Full Name</span>
                  <input
                    className="input-field"
                    placeholder="Owner name"
                    value={setupForm.name}
                    onChange={(e) => setSetupForm((prev) => ({ ...prev, name: e.target.value }))}
                    autoComplete="name"
                  />
                </label>
              </div>
              <div className="two-column-fields">
                <label>
                  <span>Username</span>
                  <input
                    className="input-field"
                    placeholder="owner"
                    value={setupForm.username}
                    onChange={(e) => setSetupForm((prev) => ({ ...prev, username: e.target.value }))}
                    autoComplete="username"
                  />
                </label>
                <label>
                  <span>Phone</span>
                  <input
                    className="input-field"
                    placeholder="+254 7XX XXX XXX"
                    value={setupForm.phone}
                    onChange={(e) => setSetupForm((prev) => ({ ...prev, phone: e.target.value }))}
                    autoComplete="tel"
                  />
                </label>
              </div>
              <label>
                <span>Email</span>
                <input
                  className="input-field"
                  type="email"
                  placeholder="owner@chemist.co.ke"
                  value={setupForm.email}
                  onChange={(e) => setSetupForm((prev) => ({ ...prev, email: e.target.value }))}
                  autoComplete="email"
                />
              </label>
              <div className="two-column-fields">
                <label>
                  <span>Password</span>
                  <input
                    className="input-field"
                    type={showPass ? 'text' : 'password'}
                    placeholder="At least 8 characters"
                    value={setupForm.password}
                    onChange={(e) => setSetupForm((prev) => ({ ...prev, password: e.target.value }))}
                    autoComplete="new-password"
                  />
                </label>
                <label>
                  <span>Confirm</span>
                  <input
                    className="input-field"
                    type={showPass ? 'text' : 'password'}
                    placeholder="Repeat password"
                    value={setupForm.confirmPassword}
                    onChange={(e) => setSetupForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                    autoComplete="new-password"
                  />
                </label>
              </div>
              <button type="button" className="link-button" onClick={() => setShowPass((prev) => !prev)}>
                {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                {showPass ? 'Hide passwords' : 'Show passwords'}
              </button>
              <button type="submit" className="btn-primary auth-submit" disabled={loading}>
                {loading ? <span className="mini-spinner" /> : <UserPlus size={17} />}
                {loading ? 'Creating account...' : 'Create Owner Account'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="auth-form">
              <label>
                <span>Username</span>
                <input
                  className="input-field"
                  type="text"
                  placeholder="Enter username"
                  value={form.username}
                  onChange={(e) => setForm((prev) => ({ ...prev, username: e.target.value }))}
                  autoComplete="username"
                />
              </label>

              <label>
                <span>Password</span>
                <div className="password-field">
                  <input
                    className="input-field"
                    type={showPass ? 'text' : 'password'}
                    placeholder="Enter password"
                    value={form.password}
                    onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                    autoComplete="current-password"
                  />
                  <button type="button" onClick={() => setShowPass((prev) => !prev)} aria-label="Toggle password visibility">
                    {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </label>

              <button type="submit" className="btn-primary auth-submit" disabled={loading}>
                {loading ? <span className="mini-spinner" /> : <Zap size={17} />}
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}
        </div>

        <div className="auth-meta">
          <span>Secure local session</span>
          <span>Offline ready</span>
          <span>KSh reports</span>
        </div>
      </section>
    </div>
  );
}
