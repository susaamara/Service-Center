import React, { useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { post } from '../utils/api';

// Background is a random gradient; pattern overlay is randomly enabled.
const LOGIN_GRADIENTS = [
  'linear-gradient(135deg, #667eea 0%, #764ba2 50%, #4f46e5 100%)',
  'linear-gradient(160deg, #0f172a 0%, #1e3a5f 40%, #334155 100%)',
  'linear-gradient(180deg, #1e293b 0%, #0f172a 100%)',
  'linear-gradient(135deg, #4f46e5 0%, #7c3aed 50%, #a855f7 100%)',
];

const LOGIN_PATTERN = '/wallpapers/pattern.svg';

const LoginScreen = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState('login'); // 'login' | 'forgot' | 'reset'
  const [forgotUser, setForgotUser] = useState('');
  const [forgotPhone, setForgotPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [info, setInfo] = useState('');

  const { login } = useAuth();
  const navigate = useNavigate();

  const { gradient, showPattern } = useMemo(() => {
    const i = Math.floor(Math.random() * LOGIN_GRADIENTS.length);
    return {
      gradient: LOGIN_GRADIENTS[i],
      showPattern: Math.random() < 0.5,
    };
  }, []);

  const bgStyle = { background: gradient };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);

    const result = await login(username, password);

    if (result.success) {
      // Redirect to main app after successful login
      navigate('/'); // Navigate to home route
    } else {
      setError(result.message);
    }

    setLoading(false);
  };

  const handleForgot = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await post('/users/password/forgot-otp', { usernameOrEmail: forgotUser, phone: forgotPhone });
      if (!res.success) {
        setError(res.message || 'Failed');
      } else {
        if (res.otp) {
          setInfo(`OTP (debug): ${res.otp}`);
        } else {
          setInfo(res.message || 'If the account exists, an OTP was sent.');
        }
        setMode('reset');
      }
    } catch (err) {
      setError(err.message || 'Network error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await post('/users/password/reset-otp', {
        usernameOrEmail: forgotUser,
        phone: forgotPhone,
        otp,
        newPassword
      });
      if (!res.success) {
        setError(res.message || 'Failed');
      } else {
        setInfo(res.message || 'Password reset successful.');
        setMode('login');
        setNewPassword('');
        setOtp('');
      }
    } catch (err) {
      setError(err.message || 'Network error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      minHeight: '100vh',
      padding: '20px',
      position: 'relative',
      ...bgStyle,
    }}>
      {showPattern && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `url(${LOGIN_PATTERN})`,
            backgroundRepeat: 'repeat',
            backgroundSize: '520px 520px',
            opacity: 0.35,
            mixBlendMode: 'overlay',
            pointerEvents: 'none',
          }}
        />
      )}
      <div style={{
        position: 'absolute',
        inset: 0,
        backgroundColor: 'rgba(0,0,0,0.35)',
        pointerEvents: 'none',
      }} />
      <div style={{
        position: 'relative',
        backgroundColor: 'var(--bg-card)',
        borderRadius: '12px',
        padding: '40px',
        width: '100%',
        maxWidth: '400px',
        boxShadow: 'var(--shadow-lg)',
        border: '1px solid var(--border-light)'
      }}>
        <div style={{ textAlign: 'center', marginBottom: '32px' }}>
          <div style={{
            width: '60px',
            height: '60px',
            backgroundColor: '#4f46e5',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px'
          }}>
            <svg style={{ width: '30px', height: '30px', color: 'white' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h2 style={{ margin: '0 0 8px 0', fontSize: '24px', fontWeight: '600', color: 'var(--text-main)' }}>Welcome Back</h2>
          <p style={{ margin: '0', color: 'var(--text-muted)', fontSize: '14px' }}>Sign in to your POS account</p>
        </div>

        {info && (
          <div style={{
            backgroundColor: '#dcfce7',
            color: '#166534',
            padding: '12px',
            borderRadius: '6px',
            marginBottom: '16px',
            fontSize: '14px',
            border: '1px solid #86efac'
          }}>
            {info}
          </div>
        )}
        {error && (
          <div style={{
            backgroundColor: '#fee2e2',
            color: '#dc2626',
            padding: '12px',
            borderRadius: '6px',
            marginBottom: '16px',
            fontSize: '14px'
          }}>
            {error}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '20px' }}>
            <label style={{
              display: 'block',
              marginBottom: '6px',
              fontWeight: '500',
              color: 'var(--text-main)',
              fontSize: '14px'
            }}>
              Username or Email
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              style={{
                width: '100%',
                padding: '12px',
                border: '1px solid var(--border-light)',
                backgroundColor: 'var(--bg-main)',
                color: 'var(--text-main)',
                borderRadius: '6px',
                fontSize: '14px',
                transition: 'border-color 0.2s',
                outline: 'none'
              }}
              onFocus={(e) => e.target.style.borderColor = 'var(--primary)'}
              onBlur={(e) => e.target.style.borderColor = 'var(--border-light)'}
              placeholder="Enter your username or email"
              required
            />
          </div>

          <div style={{ marginBottom: '24px' }}>
            <label style={{
              display: 'block',
              marginBottom: '6px',
              fontWeight: '500',
              color: 'var(--text-main)',
              fontSize: '14px'
            }}>
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{
                width: '100%',
                padding: '12px',
                border: '1px solid var(--border-light)',
                backgroundColor: 'var(--bg-main)',
                color: 'var(--text-main)',
                borderRadius: '6px',
                fontSize: '14px',
                transition: 'border-color 0.2s',
                outline: 'none'
              }}
              onFocus={(e) => e.target.style.borderColor = 'var(--primary)'}
              onBlur={(e) => e.target.style.borderColor = 'var(--border-light)'}
              placeholder="Enter your password"
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{
              width: '100%',
              padding: '12px',
              backgroundColor: loading ? '#93c5fd' : '#4f46e5',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              fontSize: '16px',
              fontWeight: '600',
              cursor: loading ? 'not-allowed' : 'pointer',
              transition: 'background-color 0.2s',
              marginBottom: '16px'
            }}
          >
            {loading ? 'Signing In...' : 'Sign In'}
          </button>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => { setMode('forgot'); setForgotUser(username); setForgotPhone(''); setOtp(''); }}
              style={{ border: 'none', background: 'transparent', color: '#4f46e5', fontWeight: 600, cursor: 'pointer', padding: 0 }}
            >
              Forgot password?
            </button>
          </div>
        </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgot}>
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', color: 'var(--text-main)', fontSize: '14px' }}>
                Username or Email
              </label>
              <input
                type="text"
                value={forgotUser}
                onChange={(e) => setForgotUser(e.target.value)}
                style={{ width: '100%', padding: '12px', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', borderRadius: '6px', fontSize: '14px', outline: 'none' }}
                placeholder="Enter your username or email"
                required
              />
            </div>
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', color: 'var(--text-main)', fontSize: '14px' }}>
                Mobile number
              </label>
              <input
                type="tel"
                value={forgotPhone}
                onChange={(e) => setForgotPhone(e.target.value)}
                style={{ width: '100%', padding: '12px', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', borderRadius: '6px', fontSize: '14px', outline: 'none' }}
                placeholder="Enter your registered mobile number"
                required
              />
            </div>
            <button type="submit" disabled={loading} style={{ width: '100%', padding: '12px', backgroundColor: loading ? '#93c5fd' : '#4f46e5', color: 'white', border: 'none', borderRadius: '6px', fontSize: '16px', fontWeight: '600', cursor: loading ? 'not-allowed' : 'pointer', marginBottom: 12 }}>
              {loading ? 'Sending…' : 'Send OTP'}
            </button>
            <button type="button" onClick={() => setMode('login')} style={{ width: '100%', padding: '10px', background: 'transparent', border: '1px solid var(--border-light)', borderRadius: 6, cursor: 'pointer' }}>
              Back to login
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleReset}>
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', color: 'var(--text-main)', fontSize: '14px' }}>
                OTP
              </label>
              <input
                type="text"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                style={{ width: '100%', padding: '12px', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', borderRadius: '6px', fontSize: '14px', outline: 'none' }}
                placeholder="Enter OTP"
                required
              />
            </div>
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', color: 'var(--text-main)', fontSize: '14px' }}>
                New password
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                style={{ width: '100%', padding: '12px', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', borderRadius: '6px', fontSize: '14px', outline: 'none' }}
                placeholder="Enter new password"
                required
              />
            </div>
            <button type="submit" disabled={loading} style={{ width: '100%', padding: '12px', backgroundColor: loading ? '#93c5fd' : '#4f46e5', color: 'white', border: 'none', borderRadius: '6px', fontSize: '16px', fontWeight: '600', cursor: loading ? 'not-allowed' : 'pointer', marginBottom: 12 }}>
              {loading ? 'Resetting…' : 'Reset password'}
            </button>
            <button type="button" onClick={() => setMode('login')} style={{ width: '100%', padding: '10px', background: 'transparent', border: '1px solid var(--border-light)', borderRadius: 6, cursor: 'pointer' }}>
              Back to login
            </button>
          </form>
        )}

      </div>
    </div>
  );
};

export default LoginScreen;