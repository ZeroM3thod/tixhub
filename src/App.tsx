import React, { useState, useEffect, useRef } from 'react';
import {
  Home, Ticket, Sparkles, Users, Wallet, ShieldCheck, ArrowUpRight, ArrowDownLeft,
  Copy, Check, RotateCw, Gift, Award, Flame, Clock, Lock, KeyRound, CreditCard,
  Headphones, LogOut, ChevronLeft, ChevronRight, Plus, Trash2, Edit3, Sliders,
  CheckCircle2, XCircle, Eye, Search, UserCheck, Settings, Bell, BarChart3,
  Calendar, AlertCircle, Zap, Crown, RefreshCw, Shield, EyeOff, Layers
} from 'lucide-react';

const pagePaths = { hub: '/', tickets: '/tickets', scratch: '/scratch', refer: '/refer', fund: '/fund' };
// pay_deposit = new gateway deposit page at /deposit (same flow as deposit.tixhub.win).
// The old manual fund deposit form keeps its own page at /fund-deposit —
// every existing deposit button still opens it (profile page stays untouched).
const subPagePaths = { spin: '/spin', pay_deposit: '/deposit', deposit: '/fund-deposit', withdraw: '/withdraw', history: '/history', info: '/profile', wallet_bind: '/wallet', withdraw_pin: '/withdraw-pin', reset_pass: '/reset-password', refer_bonus: '/refer/bonus', daily_target: '/daily-target', support: '/support' };
const authRequest = async (path: string, body?: unknown) => {
  const response = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const text = await response.text();
  let data: { error?: string; user?: Record<string, unknown> };
  try { data = JSON.parse(text); } catch { throw new Error(`সার্ভার সঠিক উত্তর দেয়নি (HTTP ${response.status})`); }
  if (!response.ok) throw new Error(data.error || `অনুরোধ ব্যর্থ (HTTP ${response.status})`);
  return data;
};
// Same safe parsing for the gateway endpoints: a non-JSON server reply (proxy
// error, plain-text 500) must become a readable error, not a JSON.parse crash.
const safeJson = async (res: Response) => {
  try { return await res.json(); } catch { throw new Error(`সার্ভার সঠিক উত্তর দেয়নি (HTTP ${res.status})`); }
};
const sessionExpired = (res: Response, data: { error?: string }) =>
  res.status === 401 ? 'সেশন শেষ হয়ে গেছে, আবার লগইন করুন' : (data.error || 'অনুরোধ ব্যর্থ');
const routeState = (path: string) => ({
  activeTab: Object.keys(pagePaths).find((key) => pagePaths[key] === path) || Object.keys(subPagePaths).map((key) => [key, subPagePaths[key]]).find(([, url]) => url === path)?.[0] && 'hub' || 'hub',
  subPage: Object.keys(subPagePaths).find((key) => subPagePaths[key] === path) || null
});

// Custom Luxury TixHub Brand Emblem Logo
const TixHubLogo = ({ size = 'md' }) => {
  const dims = size === 'lg' ? 'w-12 h-12' : size === 'sm' ? 'w-8 h-8' : 'w-10 h-10';
  const textDims = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-[17px]' : 'text-xl';
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className={`${dims} rounded-2xl bg-gradient-to-br from-amber-300 via-yellow-500 to-amber-700 p-[1.5px] shadow-[0_6px_18px_rgba(245,158,11,0.35)] shrink-0`}>
        <div className="w-full h-full rounded-[14px] bg-gradient-to-br from-[#131E38] via-[#0B1120] to-[#080D1A] flex items-center justify-center relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(251,191,36,0.32),transparent_68%)]" />
          <svg viewBox="0 0 40 40" className="w-6 h-6 relative z-10">
            <defs>
              <linearGradient id="tixHubGoldLogo" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="50%" stopColor="#FBBF24" />
                <stop offset="100%" stopColor="#D97706" />
              </linearGradient>
            </defs>
            {/* Outer Shield Frame */}
            <path d="M20 3 L34 9 V20 C34 28.5 27.8 34.5 20 37 C12.2 34.5 6 28.5 6 20 V9 Z" fill="none" stroke="url(#tixHubGoldLogo)" strokeWidth="2.2" />
            {/* Inner Ticket Stub */}
            <path d="M11 16.5 A2 2 0 0 1 11 21.5 V24 H29 V21.5 A2 2 0 0 1 29 16.5 V14 H11 Z" fill="url(#tixHubGoldLogo)" />
            {/* Monogram T */}
            <path d="M16.5 17 H23.5 V18.7 H20.9 V22.5 H19.1 V18.7 H16.5 Z" fill="#0B1120" />
            {/* Top Crown Accent */}
            <path d="M15.5 11.5 L17.5 9.2 L20 11 L22.5 9.2 L24.5 11.5 Z" fill="#FDE047" />
          </svg>
        </div>
      </div>
      <div className="flex flex-col leading-none">
        <span className={`${textDims} font-black tracking-tight bg-gradient-to-r from-white via-amber-100 to-amber-400 bg-clip-text text-transparent`}>
          Tix<span className="text-amber-400">Hub</span>
        </span>
      </div>
    </div>
  );
};

// Reusable Ticket-Notched Premium Button Component
const TicketButton = ({ children, onClick, variant = 'gold', className = '', disabled = false, type = 'button', align = 'center' }) => {
  const styles = {
    gold: 'bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 text-slate-950 font-black shadow-[0_6px_20px_rgba(245,158,11,0.32)] hover:brightness-105 border border-amber-200/80',
    emerald: 'bg-gradient-to-r from-emerald-300 via-emerald-400 to-teal-500 text-slate-950 font-black shadow-[0_6px_20px_rgba(16,185,129,0.3)] hover:brightness-105 border border-emerald-200/80',
    dark: 'bg-gradient-to-b from-[#1A2744] to-[#10182B] text-slate-100 font-bold border border-amber-500/35 shadow-[0_6px_16px_rgba(2,6,23,0.55)] hover:border-amber-400/75',
    danger: 'bg-gradient-to-r from-rose-500 via-red-500 to-rose-600 text-white font-black shadow-[0_6px_20px_rgba(244,63,94,0.32)] border border-rose-300/50',
    outline: 'bg-gradient-to-b from-[#141F38] to-[#0E1628] text-amber-300 font-bold border border-amber-400/50 hover:border-amber-300 shadow-md'
  };

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`group relative overflow-hidden rounded-2xl p-[3px] transition-all duration-200 active:scale-[0.95] disabled:opacity-45 disabled:pointer-events-none ${styles[variant]} ${className}`}
    >
      <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0B1120] border border-current/25 z-10" />
      <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0B1120] border border-current/25 z-10" />
      <div className={`border border-dashed border-current/30 rounded-[13px] px-3.5 py-2 flex items-center ${align === 'between' ? 'justify-between' : 'justify-center'} gap-2 relative z-10`}>
        {children}
      </div>
    </button>
  );
};

// Realistic Metallic Foil Scratch Card Component
const ScratchCardCanvas = ({ card, onComplete, now }) => {
  const canvasRef = useRef(null);
  const [isScratching, setIsScratching] = useState(false);
  const [scratchedPercent, setScratchedPercent] = useState(0);
  const [justWon, setJustWon] = useState(false);
  const [particles, setParticles] = useState([]);
  const completedRef = useRef(false);

  const isLocked = card.nextAvailableAt && now < card.nextAvailableAt;
  const remainingSec = isLocked ? Math.max(0, Math.ceil((card.nextAvailableAt - now) / 1000)) : 0;

  const formatTimer = (sec) => {
    const h = String(Math.floor(sec / 3600)).padStart(2, '0');
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  useEffect(() => {
    if (isLocked) {
      completedRef.current = false;
      setScratchedPercent(0);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#CBD5E1');
    grad.addColorStop(0.25, '#FDE68A');
    grad.addColorStop(0.5, '#94A3B8');
    grad.addColorStop(0.75, '#FCD34D');
    grad.addColorStop(1, '#CBD5E1');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    for (let i = -h; i < w; i += 14) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
    }

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('এখানে ঘষুন', w / 2, h / 2);
  }, [isLocked, card.id]);

  const scratchAt = (clientX, clientY) => {
    if (isLocked || completedRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;

    const ctx = canvas.getContext('2d');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();

    if (Math.random() > 0.35) {
      const id = Math.random();
      setParticles((prev) => [
        ...prev.slice(-14),
        { id, x: clientX - rect.left, y: clientY - rect.top }
      ]);
    }

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let cleared = 0;
    const totalPixels = imgData.length / 4;
    for (let i = 3; i < imgData.length; i += 32) {
      if (imgData[i] === 0) cleared++;
    }
    const pct = Math.min(100, Math.round((cleared / (totalPixels / 8)) * 100));
    setScratchedPercent(pct);

    if (pct >= 42 && !completedRef.current) {
      completedRef.current = true;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      setJustWon(true);
      setTimeout(() => setJustWon(false), 1800);
      onComplete(card);
    }
  };

  return (
    <div className="relative h-28 rounded-xl overflow-hidden border border-slate-700/70 bg-gradient-to-br from-[#0F172A] via-[#17233E] to-[#0F172A] flex items-center justify-center select-none">
      {isLocked ? (
        <div className="flex flex-col items-center gap-1.5 text-center">
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-slate-900/90 border border-amber-500/30 text-amber-400 font-mono text-sm font-bold">
            <Clock className="w-4 h-4 text-amber-400 animate-pulse" />
            <span>{formatTimer(remainingSec)}</span>
          </div>
          <span className="text-[11px] text-slate-400">পরবর্তী স্ক্র্যাচের জন্য অপেক্ষা করুন</span>
        </div>
      ) : (
        <div className={`flex flex-col items-center justify-center transition-transform duration-500 ${justWon ? 'scale-125' : 'scale-100'}`}>
          <span className="text-2xl font-black text-emerald-400 drop-shadow-[0_0_12px_rgba(16,185,129,0.5)]">
            +৳{card.dailyReward}
          </span>
          <span className="text-[11px] font-semibold text-amber-300 mt-0.5">ক্যাশ রিওয়ার্ড</span>
        </div>
      )}

      {justWon && (
        <div className="absolute inset-0 pointer-events-none bg-gradient-to-r from-transparent via-amber-400/25 to-transparent animate-pulse" />
      )}

      {!isLocked && (
        <canvas
          ref={canvasRef}
          width={320}
          height={112}
          onMouseDown={(e) => { setIsScratching(true); scratchAt(e.clientX, e.clientY); }}
          onMouseMove={(e) => { if (isScratching) scratchAt(e.clientX, e.clientY); }}
          onMouseUp={() => setIsScratching(false)}
          onMouseLeave={() => setIsScratching(false)}
          onTouchStart={(e) => { setIsScratching(true); const t = e.touches[0]; scratchAt(t.clientX, t.clientY); }}
          onTouchMove={(e) => { const t = e.touches[0]; scratchAt(t.clientX, t.clientY); }}
          onTouchEnd={() => setIsScratching(false)}
          className="absolute inset-0 w-full h-full cursor-pointer touch-none"
        />
      )}

      {particles.map((p) => (
        <span
          key={p.id}
          style={{ left: p.x, top: p.y }}
          className="pointer-events-none absolute w-1.5 h-1.5 rounded-full bg-amber-300 opacity-80 animate-ping"
        />
      ))}
    </div>
  );
};

export default function App() {
  // Authentication State
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [authMode, setAuthMode] = useState(() => window.location.pathname === '/signup' ? 'register' : 'login');
  const [showPass, setShowPass] = useState(false);
  const [issuedTicketToken, setIssuedTicketToken] = useState(null);

  // Login / Register Inputs
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPass, setRegPass] = useState('');
  const [regConfirmPass, setRegConfirmPass] = useState('');
  const [regReferCode, setRegReferCode] = useState('');
  const [captchaCode, setCaptchaCode] = useState('');
  const [captchaInput, setCaptchaInput] = useState('');

  // Navigation State
  const [activeTab, setActiveTab] = useState(() => routeState(window.location.pathname).activeTab);
  const [subPage, setSubPage] = useState(() => routeState(window.location.pathname).subPage);
  const [historyFilter, setHistoryFilter] = useState('all');

  // Toast Notifications
  const [toasts, setToasts] = useState([]);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  useEffect(() => {
    localStorage.setItem('tixhub_active_tab', activeTab);
    if (subPage) localStorage.setItem('tixhub_sub_page', subPage);
    else localStorage.removeItem('tixhub_sub_page');
  }, [isLoggedIn, activeTab, subPage]);

  useEffect(() => {
    authRequest('/api/auth/me').then((data) => {
      if (data?.user) {
        setUserProfile((prev) => ({ ...prev, ...data.user })); setIsLoggedIn(true);
        authRequest('/api/auth/wallets').then((walletData) => { setBoundWallets(walletData.wallets); setBoundWallet(walletData.wallets[0] || null); }).catch(() => {});
      }
      else if (!['/signin', '/signup'].includes(window.location.pathname)) { setAuthMode('login'); window.history.replaceState({}, '', '/signin'); }
    }).catch(() => { setAuthMode('login'); });
  }, []);

  useEffect(() => {
    const path = !isLoggedIn ? (authMode === 'register' ? '/signup' : '/signin') : subPage ? subPagePaths[subPage] : pagePaths[activeTab];
    if (path && window.location.pathname !== path) window.history.pushState({}, '', path);
  }, [isLoggedIn, authMode, activeTab, subPage]);

  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      if (path === '/signin' || path === '/signup') {
        if (path !== '/signin' && path !== '/signup') setIsLoggedIn(false);
        setAuthMode(path === '/signup' ? 'register' : 'login');
      } else {
        const route = routeState(path);
        setIsLoggedIn(true);
        setActiveTab(route.activeTab);
        setSubPage(route.subPage);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const notify = (msg, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, msg, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  };

  // Flying Ticket & Claim Celebration Animation States
  const [flyingTicket, setFlyingTicket] = useState(null);
  const [claimBurst, setClaimBurst] = useState(null);
  const [scratchPopUpTicket, setScratchPopUpTicket] = useState(null);
  const [salaryPopUp, setSalaryPopUp] = useState(null);
  const [dailyTargetPopUp, setDailyTargetPopUp] = useState(null);

  const triggerClaimCelebration = (title, rewardText) => {
    setClaimBurst({ id: Date.now(), title, rewardText });
    setTimeout(() => setClaimBurst(null), 1500);
  };

  const TICKET_PASS_THEMES = {
    'pkg-1': {
      badge: 'METRO COMMUTER PASS',
      stubLabel: 'METRO',
      outerBorder: 'from-sky-300 via-cyan-400 to-blue-700',
      surface: 'from-[#0E2238] via-[#101A30] to-[#090F1E]',
      accentText: 'text-sky-300',
      pillBg: 'bg-sky-400 text-slate-950',
      stubGrad: 'from-sky-300 via-cyan-400 to-sky-500',
      dashColor: 'border-sky-400/50',
      watermark: 'METRO TIX'
    },
    'pkg-2': {
      badge: 'EXPRESS FAST-TRACK PASS',
      stubLabel: 'EXPRESS',
      outerBorder: 'from-amber-200 via-orange-400 to-amber-700',
      surface: 'from-[#2A190A] via-[#181B30] to-[#0A0F1D]',
      accentText: 'text-amber-300',
      pillBg: 'bg-amber-400 text-slate-950',
      stubGrad: 'from-amber-300 via-orange-400 to-amber-500',
      dashColor: 'border-amber-400/50',
      watermark: 'EXPRESS'
    },
    'pkg-3': {
      badge: 'BUSINESS LOUNGE PASS',
      stubLabel: 'BUSINESS',
      outerBorder: 'from-emerald-200 via-teal-400 to-emerald-700',
      surface: 'from-[#092722] via-[#101D32] to-[#090F1D]',
      accentText: 'text-emerald-300',
      pillBg: 'bg-emerald-400 text-slate-950',
      stubGrad: 'from-emerald-300 via-teal-400 to-emerald-500',
      dashColor: 'border-emerald-400/50',
      watermark: 'BUSINESS'
    },
    'pkg-4': {
      badge: 'EXECUTIVE PRIORITY PASS',
      stubLabel: 'EXEC VIP',
      outerBorder: 'from-indigo-200 via-blue-400 to-indigo-700',
      surface: 'from-[#111C3D] via-[#131B33] to-[#090E1C]',
      accentText: 'text-indigo-300',
      pillBg: 'bg-indigo-400 text-slate-950',
      stubGrad: 'from-indigo-300 via-blue-400 to-indigo-500',
      dashColor: 'border-indigo-400/50',
      watermark: 'EXECUTIVE'
    },
    'pkg-5': {
      badge: 'FIRST CLASS ROYAL PASS',
      stubLabel: '1ST CLASS',
      outerBorder: 'from-rose-200 via-pink-400 to-rose-700',
      surface: 'from-[#2D0D1B] via-[#19152D] to-[#0A0D1A]',
      accentText: 'text-rose-300',
      pillBg: 'bg-rose-400 text-slate-950',
      stubGrad: 'from-rose-300 via-pink-400 to-rose-500',
      dashColor: 'border-rose-400/50',
      watermark: 'FIRST CLASS'
    },
    'pkg-6': {
      badge: 'ROYAL CHARTER SUITE',
      stubLabel: 'CHARTER',
      outerBorder: 'from-cyan-200 via-sky-400 to-blue-700',
      surface: 'from-[#0B2239] via-[#111D35] to-[#090E1C]',
      accentText: 'text-cyan-300',
      pillBg: 'bg-cyan-400 text-slate-950',
      stubGrad: 'from-cyan-300 via-sky-400 to-cyan-500',
      dashColor: 'border-cyan-400/50',
      watermark: 'ROYAL CHARTER'
    },
    'pkg-7': {
      badge: 'IMPERIAL JET ELITE PASS',
      stubLabel: 'IMPERIAL',
      outerBorder: 'from-fuchsia-200 via-purple-400 to-purple-800',
      surface: 'from-[#24103B] via-[#151631] to-[#090D1B]',
      accentText: 'text-fuchsia-300',
      pillBg: 'bg-fuchsia-400 text-slate-950',
      stubGrad: 'from-fuchsia-300 via-purple-400 to-fuchsia-500',
      dashColor: 'border-fuchsia-400/50',
      watermark: 'IMPERIAL JET'
    },
    'pkg-8': {
      badge: 'PRESTIGE GOLDEN CROWN',
      stubLabel: 'PRESTIGE',
      outerBorder: 'from-yellow-100 via-amber-400 to-yellow-600',
      surface: 'from-[#332207] via-[#1B1E32] to-[#0A0E1B]',
      accentText: 'text-yellow-300',
      pillBg: 'bg-yellow-400 text-slate-950',
      stubGrad: 'from-yellow-200 via-amber-400 to-yellow-500',
      dashColor: 'border-yellow-400/60',
      watermark: 'PRESTIGE'
    }
  };

  // Live Clock
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const generateCaptcha = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let res = '';
    for (let i = 0; i < 5; i++) res += chars[Math.floor(Math.random() * chars.length)];
    setCaptchaCode(res);
    setCaptchaInput('');
  };

  useEffect(() => {
    generateCaptcha();
  }, []);

  // ==================== SYSTEM SETTINGS ====================
  const [ticketPackages] = useState([
    { id: 'pkg-1', name: 'Metro Tix', price: 500, dailyReward: 25, rateText: '৫% প্রফিট', color: 'from-slate-600 to-slate-800' },
    { id: 'pkg-2', name: 'Express Tix', price: 1000, dailyReward: 50, rateText: '৫% প্রফিট', color: 'from-amber-700 to-amber-900' },
    { id: 'pkg-3', name: 'Business Tix', price: 1500, dailyReward: 90, rateText: '৬% প্রফিট', color: 'from-emerald-600 to-teal-900' },
    { id: 'pkg-4', name: 'Executive Tix', price: 2000, dailyReward: 120, rateText: '৬% প্রফিট', color: 'from-blue-600 to-indigo-900' },
    { id: 'pkg-5', name: 'First Class Tix', price: 5000, dailyReward: 350, rateText: '৭% প্রফিট', color: 'from-rose-600 to-red-950' },
    { id: 'pkg-6', name: 'Royal Charter', price: 10000, dailyReward: 700, rateText: '৭% প্রফিট', color: 'from-cyan-600 to-blue-950' },
    { id: 'pkg-7', name: 'Imperial Jet', price: 25000, dailyReward: 2000, rateText: '৮% প্রফিট', color: 'from-purple-600 to-indigo-950' },
    { id: 'pkg-8', name: 'Prestige Golden', price: 100000, dailyReward: 8000, rateText: '৮% প্রফিট', color: 'from-amber-500 to-yellow-900' }
  ]);

  const [withdrawConfig] = useState({
    isEnabled: true,
    startTime: '11:00',
    endTime: '19:00',
    minAmount: 200,
    maxAmount: 50000
  });

  const [spinSegments] = useState([
    { id: 'sp-1', amount: 5, weight: 35, color: '#1E293B', textColor: '#F8FAFC' },
    { id: 'sp-2', amount: 10, weight: 28, color: '#0F766E', textColor: '#FFFFFF' },
    { id: 'sp-3', amount: 15, weight: 18, color: '#B45309', textColor: '#FEF3C7' },
    { id: 'sp-4', amount: 25, weight: 10, color: '#1D4ED8', textColor: '#FFFFFF' },
    { id: 'sp-5', amount: 50, weight: 5, color: '#7E22CE', textColor: '#FFFFFF' },
    { id: 'sp-6', amount: 75, weight: 3, color: '#BE123C', textColor: '#FFFFFF' },
    { id: 'sp-7', amount: 100, weight: 1, color: '#D97706', textColor: '#0F172A' }
  ]);

  const [referMilestones] = useState([
    { id: 'rm-1', title: 'স্টার্টার টিম বোনাস', reqLvl1: 2, reqLvl2: 0, reqLvl3: 0, reward: 300 },
    { id: 'rm-2', title: 'ব্রোঞ্জ লিডার বোনাস', reqLvl1: 5, reqLvl2: 0, reqLvl3: 0, reward: 1000 },
    { id: 'rm-3', title: 'সিলভার টিম স্যালারি', reqLvl1: 10, reqLvl2: 0, reqLvl3: 0, reward: 2300 },
    { id: 'rm-4', title: 'গোল্ড টিম স্যালারি', reqLvl1: 12, reqLvl2: 3, reqLvl3: 0, reward: 3000 },
    { id: 'rm-5', title: 'প্লাটিনাম লিডার স্যালারি', reqLvl1: 15, reqLvl2: 5, reqLvl3: 0, reward: 3500 },
    { id: 'rm-6', title: 'ডায়মন্ড ডিরেক্টর স্যালারি', reqLvl1: 25, reqLvl2: 10, reqLvl3: 5, reward: 6500 },
    { id: 'rm-7', title: 'ক্রাউন অ্যাম্বাসেডর স্যালারি', reqLvl1: 40, reqLvl2: 20, reqLvl3: 10, reward: 10000 }
  ]);

  const [dailyTargets] = useState([
    { id: 'dt-1', reqActiveLvl1: 2, spins: 1, cash: 80 },
    { id: 'dt-2', reqActiveLvl1: 5, spins: 2, cash: 200 },
    { id: 'dt-3', reqActiveLvl1: 10, spins: 5, cash: 400 },
    { id: 'dt-4', reqActiveLvl1: 15, spins: 8, cash: 600 },
    { id: 'dt-5', reqActiveLvl1: 20, spins: 10, cash: 1000 },
    { id: 'dt-6', reqActiveLvl1: 30, spins: 15, cash: 1600 },
    { id: 'dt-7', reqActiveLvl1: 40, spins: 20, cash: 2500 }
  ]);

  // ==================== USER ACCOUNT & PORTFOLIO DATA ====================
  const [userProfile, setUserProfile] = useState({ id: '', name: '', phone: '', email: '', password: '', withdrawPin: '', hasWithdrawPin: false, referCode: '', role: 'user', status: 'Active' });

  const [balance, setBalance] = useState(0);
  const [totalDeposit, setTotalDeposit] = useState(0);
  const [totalWithdraw, setTotalWithdraw] = useState(0);
  const [totalScratchEarned, setTotalScratchEarned] = useState(0);
  const [totalSpinEarned, setTotalSpinEarned] = useState(0);
  const [spinsAvailable, setSpinsAvailable] = useState(0);

  const [boundWallet, setBoundWallet] = useState(null);
  const [boundWallets, setBoundWallets] = useState([]);

  const [ownedCards, setOwnedCards] = useState([]);

  const [selectedReferLevel, setSelectedReferLevel] = useState(1);
  const [referralLevelsData] = useState({
    1: { rate: '5%', total: 0, active: 0, commission: 0, members: [] },
    2: { rate: '3%', total: 0, active: 0, commission: 0, members: [] },
    3: { rate: '1%', total: 0, active: 0, commission: 0, members: [] }
  });

  const [dailyActiveLvl1Count] = useState(0);
  const [claimedReferMilestones, setClaimedReferMilestones] = useState([]);
  const [claimedDailyTargets, setClaimedDailyTargets] = useState([]);

  const [spinHistory, setSpinHistory] = useState([]);

  const [historyList, setHistoryList] = useState([]);

  // ==================== HUB SLIDING BANNERS ====================
  const [bannerIndex, setBannerIndex] = useState(0);
  const hubBanners = [
    {
      tag: 'TIXHUB PASS SHOP',
      title: 'প্রিমিয়াম টিকিট কিনুন, প্রতিদিন ৫%-৮% আয়!',
      sub: 'Metro Tix থেকে Prestige Golden পর্যন্ত ৫%, ৬%, ৭% ও ৮% প্রফিট',
      cta: 'টিকিট দেখুন',
      grad: 'from-[#2A1D08] via-[#1B223C] to-[#0E1629]',
      border: 'border-amber-400/50',
      badgeBg: 'bg-amber-400 text-slate-950',
      iconBg: 'from-amber-400 to-yellow-600 text-slate-950',
      IconComp: Ticket,
      action: () => { setSubPage(null); setActiveTab('tickets'); }
    },
    {
      tag: '24H SCRATCH REWARD',
      title: 'প্রতি ২৪ ঘণ্টায় কার্ড ঘষে ইনস্ট্যান্ট ক্যাশ!',
      sub: 'কেনা প্রতিটি কার্ড স্ক্র্যাচ করে সাথে সাথে ব্যালেন্সে টাকা নিন',
      cta: 'স্ক্র্যাচ করুন',
      grad: 'from-[#072923] via-[#14253D] to-[#0E1629]',
      border: 'border-emerald-400/50',
      badgeBg: 'bg-emerald-400 text-slate-950',
      iconBg: 'from-emerald-400 to-teal-600 text-slate-950',
      IconComp: Sparkles,
      action: () => { setSubPage(null); setActiveTab('scratch'); }
    },
    {
      tag: 'LUCKY SPIN WHEEL',
      title: 'স্পিন ঘুরিয়ে জিতুন ৳৫ থেকে ৳১০০ ক্যাশ!',
      sub: 'লেভেল ১, ২, ৩ মেম্বার টিকিট কিনলেই পাবেন ফ্রি স্পিন',
      cta: 'এখনই স্পিন',
      grad: 'from-[#251142] via-[#1A1F3D] to-[#0E1629]',
      border: 'border-purple-400/50',
      badgeBg: 'bg-purple-400 text-slate-950',
      iconBg: 'from-purple-400 to-indigo-600 text-white',
      IconComp: Zap,
      action: () => setSubPage('spin')
    },
    {
      tag: '3-LEVEL TICKET & SPIN BONUS',
      title: 'Lvl 1-2-3 টিকিট ক্রয়ে ৫%-৩%-১% + স্পিন!',
      sub: 'যেকোনো লেভেলের মেম্বার টিকিট কিনলেই কমিশন ও স্পিন পাবেন',
      cta: 'রেফার লিংক',
      grad: 'from-[#0B2344] via-[#16223E] to-[#0E1629]',
      border: 'border-sky-400/50',
      badgeBg: 'bg-sky-400 text-slate-950',
      iconBg: 'from-sky-400 to-blue-600 text-white',
      IconComp: Users,
      action: () => { setSubPage(null); setActiveTab('refer'); }
    },
    {
      tag: 'TEAM SALARY BONUS',
      title: 'টিম লিডার স্যালারি বোনাস ৳১০,০০০ পর্যন্ত!',
      sub: 'অ্যাক্টিভ টিম মাইলস্টোন পূরণ করলেই সরাসরি ফিক্সড রিওয়ার্ড',
      cta: 'বোনাস দেখুন',
      grad: 'from-[#361124] via-[#1C1E3B] to-[#0E1629]',
      border: 'border-rose-400/50',
      badgeBg: 'bg-rose-400 text-slate-950',
      iconBg: 'from-rose-400 to-pink-600 text-white',
      IconComp: Award,
      action: () => setSubPage('refer_bonus')
    },
    {
      tag: 'DAILY TARGET REWARD',
      title: 'প্রতিদিনের টার্গেট পূরণে ফ্রি স্পিন + ৳২,৫০০!',
      sub: 'প্রতি ২৪ ঘণ্টায় নতুন টার্গেট রিসেট—আজই ক্লেইম করুন',
      cta: 'টার্গেট দেখুন',
      grad: 'from-[#331B0A] via-[#1B223C] to-[#0E1629]',
      border: 'border-orange-400/50',
      badgeBg: 'bg-orange-400 text-slate-950',
      iconBg: 'from-orange-400 to-amber-600 text-slate-950',
      IconComp: Flame,
      action: () => setSubPage('daily_target')
    }
  ];

  useEffect(() => {
    const slideTimer = setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % hubBanners.length);
    }, 3800);
    return () => clearInterval(slideTimer);
  }, [hubBanners.length]);

  // ==================== USER ACTIONS ====================
  const completeAuthTransition = (tokenPayload, welcomeMsg) => {
    setIssuedTicketToken(tokenPayload);
    setTimeout(() => {
      setIsLoggedIn(true);
      setIssuedTicketToken(null);
      setActiveTab('hub');
      setSubPage(null);
      notify(welcomeMsg);
    }, 1550);
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (issuedTicketToken) return;
    try {
      const data = await authRequest('/api/auth/signin', { email: loginEmail.trim(), password: loginPass });
      setUserProfile((prev) => ({ ...prev, ...data.user }));
      completeAuthTransition(
        {
          type: 'LOGIN PASS',
          tokenNo: 'TIX-' + Math.floor(100000 + Math.random() * 900000),
          name: data.user.name,
          email: data.user.email,
          phone: data.user.phone || ''
        },
        'টিকিট ভেরিফাই হয়ে লগইন সম্পন্ন হয়েছে!'
      );
    } catch (error) { notify((error as Error).message || 'সার্ভারে সংযোগ করা যায়নি', 'error'); }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (issuedTicketToken) return;
    if (!regName.trim() || !regEmail.trim() || !regPass) {
      notify('সবগুলো প্রয়োজনীয় ঘর পূরণ করুন', 'error');
      return;
    }
    if (regPass !== regConfirmPass) {
      notify('পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মেলেনি', 'error');
      return;
    }
    if (captchaInput.trim().toUpperCase() !== captchaCode) {
      notify('টিকিট ক্যাপচা কোডটি সঠিক নয়', 'error');
      generateCaptcha();
      return;
    }

    try {
      const data = await authRequest('/api/auth/signup', { name: regName.trim(), email: regEmail.trim(), password: regPass, referCode: regReferCode.trim() || null });
      setUserProfile((prev) => ({ ...prev, ...data.user }));
      completeAuthTransition({ type: 'NEW MEMBER TOKEN', tokenNo: 'TIX-' + Math.floor(100000 + Math.random() * 900000), name: data.user.name, email: data.user.email, phone: '' }, `অ্যাকাউন্ট তৈরি হয়েছে! রেফার কোড: ${data.user.referCode}`);
    } catch (error) { notify((error as Error).message || 'সার্ভারে সংযোগ করা যায়নি', 'error'); }
  };

  const handleBuyTicket = (pkg) => {
    if (balance < pkg.price) {
      notify('পর্যাপ্ত ব্যালেন্স নেই! অনুগ্রহ করে টপ-আপ করুন', 'error');
      return;
    }
    setBalance((b) => b - pkg.price);
    const newCard = {
      id: 'card-' + Date.now(),
      pkgId: pkg.id,
      name: pkg.name,
      price: pkg.price,
      dailyReward: pkg.dailyReward,
      totalEarned: 0,
      scratchCount: 0,
      nextAvailableAt: null
    };
    setOwnedCards((prev) => [newCard, ...prev]);
    setHistoryList((prev) => [
      { id: 'h-' + Date.now(), type: 'ticket', title: `${pkg.name} টিকিট ক্রয়`, amount: pkg.price, isPlus: false, time: 'এইমাত্র' },
      ...prev
    ]);

    setFlyingTicket({ id: Date.now(), name: pkg.name, price: pkg.price, dailyReward: pkg.dailyReward });
    setTimeout(() => setFlyingTicket(null), 1250);
    notify(`${pkg.name} স্ক্র্যাচ পেজে যুক্ত হয়েছে!`);
  };

  const handleScratchComplete = (card) => {
    const ticketSerial = `TIX-${String(Math.floor(100000 + Math.random() * 900000))}`;
    setBalance((b) => b + card.dailyReward);
    setTotalScratchEarned((t) => t + card.dailyReward);
    setOwnedCards((prev) =>
      prev.map((c) =>
        c.id === card.id
          ? {
              ...c,
              totalEarned: c.totalEarned + card.dailyReward,
              scratchCount: c.scratchCount + 1,
              nextAvailableAt: Date.now() + 24 * 3600 * 1000
            }
          : c
      )
    );
    setHistoryList((prev) => [
      {
        id: 'h-' + Date.now(),
        type: 'scratch',
        title: `${card.name} স্ক্র্যাচ আয়`,
        amount: card.dailyReward,
        isPlus: true,
        time: 'এইমাত্র'
      },
      ...prev
    ]);
    setScratchPopUpTicket({
      id: Date.now(),
      pkgId: card.pkgId,
      ticketName: card.name,
      ticketPrice: card.price,
      accountName: userProfile.name,
      ticketNumber: ticketSerial,
      wonAmount: card.dailyReward
    });
    notify(`+৳${card.dailyReward} ব্যালেন্সে যোগ হয়েছে!`);
  };

  const [wheelRotation, setWheelRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);

  const handleSpinWheel = () => {
    if (isSpinning) return;
    if (spinsAvailable <= 0) {
      notify('আপনার কোনো স্পিন অবশিষ্ট নেই!', 'error');
      return;
    }

    const totalWeight = spinSegments.reduce((acc, seg) => acc + Number(seg.weight || 1), 0);
    let rand = Math.random() * totalWeight;
    let chosenIdx = 0;
    for (let i = 0; i < spinSegments.length; i++) {
      rand -= Number(spinSegments[i].weight || 1);
      if (rand <= 0) {
        chosenIdx = i;
        break;
      }
    }

    const sliceAngle = 360 / spinSegments.length;
    const targetSliceCenter = chosenIdx * sliceAngle + sliceAngle / 2;
    const extraSpins = 6 * 360;
    const nextRot = wheelRotation + extraSpins + (360 - ((wheelRotation % 360) + targetSliceCenter) % 360);

    setIsSpinning(true);
    setSpinsAvailable((s) => s - 1);
    setWheelRotation(nextRot);

    setTimeout(() => {
      const wonAmount = spinSegments[chosenIdx].amount;
      setIsSpinning(false);
      setBalance((b) => b + wonAmount);
      setTotalSpinEarned((t) => t + wonAmount);
      setSpinHistory((prev) => [
        { id: 'sh-' + Date.now(), label: 'Lucky Wheel Win', amount: wonAmount, time: 'এইমাত্র' },
        ...prev
      ]);
      setHistoryList((prev) => [
        { id: 'h-' + Date.now(), type: 'bonus', title: 'স্পিন হুইল রিওয়ার্ড', amount: wonAmount, isPlus: true, time: 'এইমাত্র' },
        ...prev
      ]);
      notify(`অভিনন্দন! স্পিনে ৳${wonAmount} জিতেছেন!`);
    }, 4100);
  };

  const [depAmount, setDepAmount] = useState('1000');
  const [depMethod, setDepMethod] = useState('bKash');
  const [depTrxId, setDepTrxId] = useState('');
  const [depSender, setDepSender] = useState('');

  // ==================== GATEWAY DEPOSIT (/deposit) & BRIDGE STATE ====================
  // Same flow as the cPanel deposit server (deposit.tixhub.win): bKash/Nagad -> amount -> payment.
  const [payMethod, setPayMethod] = useState('bKash');
  const [payAmount, setPayAmount] = useState('1000');
  const [payOrder, setPayOrder] = useState(null);
  const [payPhase, setPayPhase] = useState('form'); // form | pending | success | failed
  const [payError, setPayError] = useState('');
  const [payBusy, setPayBusy] = useState(false);
  const [payHistory, setPayHistory] = useState([]);
  const [serverBalance, setServerBalance] = useState(null);
  const [bridgeLoading, setBridgeLoading] = useState(false);
  const payPollRef = useRef(null);

  // 15-minute time limit: a pending deposit request auto-cancels after 15 minutes.
  const PAY_TIMEOUT_MS = 15 * 60 * 1000;
  const PAY_TIMEOUT_MSG = 'সময় শেষ (১৫ মিনিট) — পেমেন্ট নিশ্চিত হয়নি, ডিপোজিট রিকুয়েস্ট অটো বাতিল হয়েছে। টাকা কাটা হয়ে থাকলে সাপোর্টে জানাবেন।';
  // Old saved orders have no expiresAt — recover the start time from the
  // morderno (format: DEP + 13-digit epoch + random hex).
  const payOrderDeadline = (order) => {
    if (order && typeof order.expiresAt === 'number') return order.expiresAt;
    const ts = Number(String(order?.morderno || '').replace(/^DEP/, '').slice(0, 13));
    return Number.isFinite(ts) && ts > 0 ? ts + PAY_TIMEOUT_MS : Date.now() + PAY_TIMEOUT_MS;
  };
  const [payCountdown, setPayCountdown] = useState(null);

  const handleUserDepositSubmit = (e) => {
    e.preventDefault();
    const amt = Number(depAmount);
    if (!amt || amt < 100 || !depTrxId.trim()) {
      notify('সঠিক পরিমাণ ও ট্রানজেকশন আইডি দিন', 'error');
      return;
    }
    setBalance((b) => b + amt);
    setTotalDeposit((td) => td + amt);
    setHistoryList((prev) => [
      { id: 'h-' + Date.now(), type: 'deposit', title: `${depMethod} ডিপোজিট সফল (${depTrxId.trim().toUpperCase()})`, amount: amt, isPlus: true, time: 'এইমাত্র' },
      ...prev
    ]);
    setDepTrxId('');
    notify(`+৳${amt} ডিপোজিট সফল হয়েছে!`);
    setSubPage(null);
  };

  // ==================== GATEWAY DEPOSIT HANDLERS ====================
  // Sync the real (server/D1) balance + recent gateway deposits.
  const syncServerBalance = async () => {
    try {
      const res = await fetch('/api/pay/me');
      if (!res.ok) return;
      const data = await safeJson(res);
      if (typeof data.balance === 'number') { setServerBalance(data.balance); setBalance(Number(data.balance) || 0); }
      setPayHistory(Array.isArray(data.deposits) ? data.deposits : []);
    } catch { /* offline — keep local state */ }
  };

  // On login: pull the real balance from the server so gateway deposits show everywhere.
  useEffect(() => {
    if (!isLoggedIn) return;
    syncServerBalance();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn]);

  const stopPayPolling = () => {
    if (payPollRef.current) { clearInterval(payPollRef.current); payPollRef.current = null; }
  };

  const pollPayStatus = (morderno) => {
    stopPayPolling();
    payPollRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/pay/transactions/${morderno}/refresh`, { method: 'POST', headers: { 'X-Requested-With': 'XMLHttpRequest' } });
        const data = await safeJson(res);
        if (data.ok && Number(data.status) === 1) {
          stopPayPolling();
          localStorage.removeItem('tixhub_pay_order');
          setPayPhase('success');
          if (typeof data.balance === 'number') { setServerBalance(data.balance); setBalance(Number(data.balance) || 0); }
          syncServerBalance();
          notify('ডিপোজিট সফল! ব্যালেন্স যোগ হয়েছে।');
        } else if (data.ok && Number(data.status) === 2) {
          stopPayPolling();
          localStorage.removeItem('tixhub_pay_order');
          setPayPhase('failed');
          setPayError(data.error || 'পেমেন্ট ব্যর্থ হয়েছে');
        }
      } catch { /* keep polling */ }
    }, 4000);
  };

  // Entering /deposit: refresh balance, and resume a pending payment started
  // before the gateway redirect (also covers returning from deposit.tixhub.win).
  // A saved order older than 15 minutes is auto-cancelled immediately.
  useEffect(() => {
    if (subPage !== 'pay_deposit' || !isLoggedIn) return;
    syncServerBalance();
    try {
      const saved = JSON.parse(localStorage.getItem('tixhub_pay_order') || 'null');
      if (saved?.morderno) {
        if (payOrderDeadline(saved) <= Date.now()) {
          localStorage.removeItem('tixhub_pay_order');
          setPayPhase('failed');
          setPayError(PAY_TIMEOUT_MSG);
        } else {
          setPayOrder(saved);
          setPayPhase('pending');
          pollPayStatus(saved.morderno);
        }
      }
    } catch { /* ignore */ }
    return stopPayPolling;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subPage, isLoggedIn]);

  // Pending payment countdown — after 15 minutes the request auto-cancels.
  useEffect(() => {
    if (payPhase !== 'pending' || !payOrder) { setPayCountdown(null); return; }
    const deadline = payOrderDeadline(payOrder);
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setPayCountdown(left);
      if (left <= 0) {
        stopPayPolling();
        localStorage.removeItem('tixhub_pay_order');
        setPayOrder(null);
        setPayPhase('failed');
        setPayError(PAY_TIMEOUT_MSG);
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payPhase, payOrder]);

  // Bridge: send the user to deposit.tixhub.win logged in with the same account.
  const handleDepositBridge = async () => {
    if (bridgeLoading) return;
    setBridgeLoading(true);
    try {
      const res = await fetch('/api/bridge/deposit-url', { method: 'POST', headers: { 'X-Requested-With': 'XMLHttpRequest' } });
      const data = await safeJson(res);
      if (!res.ok || !data.url) throw new Error(sessionExpired(res, data) || 'bridge failed');
      window.location.href = data.url;
    } catch (err) {
      setBridgeLoading(false);
      notify(err instanceof Error && err.message ? err.message : 'ডিপোজিট পেজ খুলতে সমস্যা হয়েছে, আবার চেষ্টা করুন', 'error');
    }
  };

  const startGatewayDeposit = async () => {
    if (payBusy) return;
    const amt = Number(payAmount);
    if (!amt || !Number.isInteger(amt) || amt < 100 || amt > 50000) {
      notify('সর্বনিম্ন ৳১০০ থেকে সর্বোচ্চ ৳৫০,০০০ পূর্ণ সংখ্যায় দিন', 'error');
      return;
    }
    setPayBusy(true); setPayError('');
    try {
      const res = await fetch('/api/pay/deposit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ method: payMethod, amount: String(amt) })
      });
      const data = await safeJson(res);
      if (!res.ok || !data.ok) throw new Error(sessionExpired(res, data) || 'ডিপোজিট শুরু করা যায়নি');
      const order = { morderno: data.morderno, payurl: data.payurl, amount: amt, method: payMethod, expiresAt: Date.now() + PAY_TIMEOUT_MS };
      localStorage.setItem('tixhub_pay_order', JSON.stringify(order));
      setPayOrder(order);
      setPayPhase('pending');
      if (data.payurl) window.open(data.payurl, '_blank');
      pollPayStatus(data.morderno);
    } catch (err) {
      setPayError(err?.message || 'ডিপোজিট শুরু করা যায়নি');
    } finally {
      setPayBusy(false);
    }
  };

  const cancelGatewayDeposit = () => {
    stopPayPolling();
    localStorage.removeItem('tixhub_pay_order');
    setPayOrder(null);
    setPayPhase('form');
    setPayError('');
  };


  const isWithdrawOpenNow = () => {
    if (!withdrawConfig.isEnabled) return false;
    const d = new Date(now);
    const curMins = d.getHours() * 60 + d.getMinutes();
    const [sh, sm] = withdrawConfig.startTime.split(':').map(Number);
    const [eh, em] = withdrawConfig.endTime.split(':').map(Number);
    const startMins = sh * 60 + sm;
    const endMins = eh * 60 + em;
    return curMins >= startMins && curMins <= endMins;
  };

  const [wdAmount, setWdAmount] = useState('500');
  const [wdPinInput, setWdPinInput] = useState('');

  const wdNumericAmount = Number(wdAmount) || 0;
  const wdFeePercent = 8;
  const wdFeeAmount = Math.round((wdNumericAmount * wdFeePercent) / 100);
  const wdNetReceivable = Math.max(0, wdNumericAmount - wdFeeAmount);

  const handleUserWithdrawSubmit = (e) => {
    e.preventDefault();
    if (!isWithdrawOpenNow()) {
      notify('উইথড্র এখন বন্ধ আছে! সময়: সকাল ১১:০০ টা - সন্ধ্যা ৭:০০ টা', 'error');
      return;
    }
    if (!boundWallet) {
      notify('প্রথমে ওয়ালেট বাইন্ড করুন', 'error');
      return;
    }
    const amt = Number(wdAmount);
    if (!Number.isInteger(amt) || amt < withdrawConfig.minAmount || amt > withdrawConfig.maxAmount) {
      notify(`সর্বনিম্ন ৳${withdrawConfig.minAmount} থেকে সর্বোচ্চ ৳${withdrawConfig.maxAmount.toLocaleString()} পর্যন্ত উইথড্র করা যাবে`, 'error');
      return;
    }
    if (amt % 100 !== 0) {
      notify('উইথড্র অ্যামাউন্ট অবশ্যই ১০০ এর গুণিতক হতে হবে (যেমন: ৳২০০, ৳৩০০, ৳১,২০০, ৳২,০০০)', 'error');
      return;
    }
    if (amt > balance) {
      notify('পর্যাপ্ত ব্যালেন্স নেই', 'error');
      return;
    }
    if (wdPinInput !== userProfile.withdrawPin) {
      notify('উইথড্র পিন সঠিক নয়', 'error');
      return;
    }

    const fee = Math.round((amt * wdFeePercent) / 100);
    setBalance((b) => b - amt);
    setTotalWithdraw((tw) => tw + amt);
    setHistoryList((prev) => [
      { id: 'h-' + Date.now(), type: 'withdraw', title: `${boundWallet.method} উইথড্র (৮% ফি ৳${fee})`, amount: amt, isPlus: false, time: 'এইমাত্র' },
      ...prev
    ]);
    setWdPinInput('');
    notify(`উইথড্র রিকোয়েস্ট পাঠানো হয়েছে! ৮% ফি ৳${fee}, পাবেন ৳${amt - fee}`);
    setSubPage(null);
  };

  const [bindMethod, setBindMethod] = useState('bKash');
  const [bindNumber, setBindNumber] = useState('');
  const [bindPinCheck, setBindPinCheck] = useState('');

  const [oldPinVal, setOldPinVal] = useState('');
  const [newPinVal, setNewPinVal] = useState('');
  const [confirmPinVal, setConfirmPinVal] = useState('');

  const [oldPassVal, setOldPassVal] = useState('');
  const [newPassVal, setNewPassVal] = useState('');
  const [confirmNewPassVal, setConfirmNewPassVal] = useState('');

  const readyScratchCount = ownedCards.filter((c) => !c.nextAvailableAt || now >= c.nextAvailableAt).length;

  const renderToasts = () => (
    <div className="fixed top-16 right-3 z-50 flex flex-col gap-2 max-w-[270px] pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`px-3.5 py-2.5 rounded-xl border shadow-2xl backdrop-blur-md text-xs font-semibold flex items-center gap-2 animate-[slideInRight_0.25s_ease-out] ${
            t.type === 'error'
              ? 'bg-rose-950/95 border-rose-500/50 text-rose-200'
              : 'bg-[#101B33]/95 border-amber-500/50 text-amber-100'
          }`}
        >
          {t.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{t.msg}</span>
        </div>
      ))}
    </div>
  );

  // ==================== RENDER: TICKET BOARDING PASS AUTHENTICATION ====================
  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-[#0B1120] text-slate-100 flex flex-col items-center justify-center px-4 py-6 relative overflow-hidden">
        <style>{`
          @keyframes tokenStampDrop {
            0% {
              opacity: 0;
              transform: translateY(36px) scale(0.92);
            }
            25% {
              opacity: 1;
              transform: translateY(0) scale(1.02);
            }
            82% {
              opacity: 1;
              transform: translateY(0) scale(1);
            }
            100% {
              opacity: 0;
              transform: translateY(-24px) scale(0.96);
            }
          }
        `}</style>

        {renderToasts()}

        {/* Issued Token Card Animation after Login / Register */}
        {issuedTicketToken && (
          <div
            style={{ animation: 'tokenStampDrop 1.55s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
            className="w-full max-w-[380px] relative z-30"
          >
            <div className="rounded-2xl bg-[#11192D] border border-amber-400/70 shadow-[0_20px_50px_rgba(245,158,11,0.25)] overflow-hidden">
              <div className="px-4 py-3 bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Ticket className="w-4 h-4" />
                  <span className="text-xs font-black tracking-wider">{issuedTicketToken.type}</span>
                </div>
                <span className="font-mono text-xs font-black">#{issuedTicketToken.tokenNo}</span>
              </div>

              <div className="relative flex items-center bg-[#11192D]">
                <span className="w-4 h-4 -ml-2 rounded-full bg-[#0B1120] border-r border-amber-400/50" />
                <div className="flex-1 border-t border-dashed border-amber-400/40" />
                <span className="w-4 h-4 -mr-2 rounded-full bg-[#0B1120] border-l border-amber-400/50" />
              </div>

              <div className="p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between py-1 border-b border-slate-800/80">
                  <span className="text-slate-400">নাম:</span>
                  <span className="font-bold text-white">{issuedTicketToken.name}</span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-slate-800/80">
                  <span className="text-slate-400">জিমেইল:</span>
                  <span className="font-mono font-semibold text-amber-300">{issuedTicketToken.email}</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-400">ফোন নম্বর:</span>
                  <span className="font-mono font-bold text-emerald-400">{issuedTicketToken.phone}</span>
                </div>

                <div className="pt-2 flex items-center justify-center gap-1.5 text-[11px] font-bold text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>টোকেন ইস্যু সম্পন্ন • লগইন হচ্ছে...</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Centered TixHub Auth Card Matching Video Reference */}
        {!issuedTicketToken && (
          <div className="w-full max-w-[385px] relative z-10 space-y-4">
            {/* Centered Brand Logo & Subtitle */}
            <div className="flex flex-col items-center text-center pt-1">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-300 via-yellow-500 to-amber-700 p-[1.5px] shadow-[0_8px_24px_rgba(245,158,11,0.35)]">
                <div className="w-full h-full rounded-[14px] bg-gradient-to-br from-[#16223E] via-[#0D1426] to-[#080D1A] flex items-center justify-center relative overflow-hidden">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(251,191,36,0.35),transparent_70%)]" />
                  <svg viewBox="0 0 40 40" className="w-7 h-7 relative z-10">
                    <defs>
                      <linearGradient id="tixHubAuthGold" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#FEF08A" />
                        <stop offset="50%" stopColor="#FBBF24" />
                        <stop offset="100%" stopColor="#D97706" />
                      </linearGradient>
                    </defs>
                    <path d="M20 3 L34 9 V20 C34 28.5 27.8 34.5 20 37 C12.2 34.5 6 28.5 6 20 V9 Z" fill="none" stroke="url(#tixHubAuthGold)" strokeWidth="2.2" />
                    <path d="M11 16.5 A2 2 0 0 1 11 21.5 V24 H29 V21.5 A2 2 0 0 1 29 16.5 V14 H11 Z" fill="url(#tixHubAuthGold)" />
                    <path d="M16.5 17 H23.5 V18.7 H20.9 V22.5 H19.1 V18.7 H16.5 Z" fill="#0B1120" />
                    <path d="M15.5 11.5 L17.5 9.2 L20 11 L22.5 9.2 L24.5 11.5 Z" fill="#FDE047" />
                  </svg>
                </div>
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white mt-2.5">
                Tix<span className="text-amber-400">Hub</span>
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">আপনার অ্যাকাউন্টে প্রবেশ করুন</p>
            </div>

            {/* 2-Column Ticket-Notched Mode Switcher */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className={`relative overflow-hidden rounded-2xl p-[2.5px] text-xs font-extrabold transition-all active:scale-95 ${
                  authMode === 'login'
                    ? 'bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 text-slate-950 shadow-[0_6px_20px_rgba(245,158,11,0.3)]'
                    : 'bg-gradient-to-b from-[#17233E] to-[#10182B] text-slate-300 border border-slate-800 hover:border-amber-500/40'
                }`}
              >
                <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0B1120] z-10" />
                <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0B1120] z-10" />
                <div className="border border-dashed border-current/25 rounded-[13px] py-2.5">
                  লগইন
                </div>
              </button>

              <button
                type="button"
                onClick={() => { setAuthMode('register'); generateCaptcha(); }}
                className={`relative overflow-hidden rounded-2xl p-[2.5px] text-xs font-extrabold transition-all active:scale-95 ${
                  authMode === 'register'
                    ? 'bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 text-slate-950 shadow-[0_6px_20px_rgba(245,158,11,0.3)]'
                    : 'bg-gradient-to-b from-[#17233E] to-[#10182B] text-slate-300 border border-slate-800 hover:border-amber-500/40'
                }`}
              >
                <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0B1120] z-10" />
                <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0B1120] z-10" />
                <div className="border border-dashed border-current/25 rounded-[13px] py-2.5">
                  রেজিস্ট্রেশন
                </div>
              </button>
            </div>

            {/* Ticket-Notched Form Container */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-[#131E36] to-[#0E1628] border border-amber-500/25 p-4 shadow-2xl">
              <span className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120] border border-amber-500/25 z-10" />
              <span className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120] border border-amber-500/25 z-10" />

              {authMode === 'login' ? (
                <form onSubmit={handleLoginSubmit} className="space-y-3 relative z-10">
                  {/* Ticket Stub Field: Email */}
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#17233E] via-[#131C31] to-[#17233E] border border-amber-500/30 p-3 shadow-md">
                    <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-500/30 z-10" />
                    <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-500/30 z-10" />
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                        <Ticket className="w-3.5 h-3.5 text-amber-400" />
                        <span>ইমেইল অ্যাড্রেস</span>
                      </label>
                      <span className="text-[9px] font-mono font-bold text-amber-400/70 tracking-wider">NO. 01</span>
                    </div>
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="example@gmail.com"
                      className="w-full bg-[#090F1D] border border-dashed border-amber-500/25 focus:border-amber-400 rounded-xl px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none"
                    />
                  </div>

                  {/* Ticket Stub Field: Password */}
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#17233E] via-[#131C31] to-[#17233E] border border-amber-500/30 p-3 shadow-md">
                    <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-500/30 z-10" />
                    <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-500/30 z-10" />
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                        <Ticket className="w-3.5 h-3.5 text-amber-400" />
                        <span>পাসওয়ার্ড</span>
                      </label>
                      <span className="text-[9px] font-mono font-bold text-amber-400/70 tracking-wider">NO. 02</span>
                    </div>
                    <div className="relative">
                      <input
                        type={showPass ? 'text' : 'password'}
                        required
                        value={loginPass}
                        onChange={(e) => setLoginPass(e.target.value)}
                        placeholder="••••••••"
                        className="w-full bg-[#090F1D] border border-dashed border-amber-500/25 focus:border-amber-400 rounded-xl px-3.5 py-2 pr-10 text-sm text-white placeholder:text-slate-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass(!showPass)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-400"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <TicketButton type="submit" variant="gold" className="w-full text-sm mt-1">
                    <span>লগইন করুন</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </TicketButton>
                </form>
              ) : (
                <form onSubmit={handleRegisterSubmit} className="space-y-2.5 relative z-10">
                  {/* Ticket Field 01: Full Name */}
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#17233E] via-[#131C31] to-[#17233E] border border-amber-500/30 p-2.5 shadow-md">
                    <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-500/30 z-10" />
                    <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-500/30 z-10" />
                    <div className="flex items-center justify-between mb-1">
                      <label className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                        <Ticket className="w-3.5 h-3.5 text-amber-400" />
                        <span>পূর্ণ নাম</span>
                      </label>
                      <span className="text-[9px] font-mono font-bold text-amber-400/70">PASS #01</span>
                    </div>
                    <input
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="আপনার নাম লিখুন"
                      className="w-full bg-[#090F1D] border border-dashed border-amber-500/25 focus:border-amber-400 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none"
                    />
                  </div>

                  {/* Ticket Field 02: Email */}
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#17233E] via-[#131C31] to-[#17233E] border border-amber-500/30 p-2.5 shadow-md">
                    <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-500/30 z-10" />
                    <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-500/30 z-10" />
                    <div className="flex items-center justify-between mb-1">
                      <label className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                        <Ticket className="w-3.5 h-3.5 text-amber-400" />
                        <span>ইমেইল</span>
                      </label>
                      <span className="text-[9px] font-mono font-bold text-amber-400/70">PASS #02</span>
                    </div>
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="example@gmail.com"
                      className="w-full bg-[#090F1D] border border-dashed border-amber-500/25 focus:border-amber-400 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none"
                    />
                  </div>

                  {/* Ticket Field 03: Password */}
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#17233E] via-[#131C31] to-[#17233E] border border-amber-500/30 p-2.5 shadow-md">
                    <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-500/30 z-10" />
                    <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-500/30 z-10" />
                    <div className="flex items-center justify-between mb-1">
                      <label className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                        <Ticket className="w-3.5 h-3.5 text-amber-400" />
                        <span>পাসওয়ার্ড</span>
                      </label>
                      <span className="text-[9px] font-mono font-bold text-amber-400/70">PASS #03</span>
                    </div>
                    <input
                      type="password"
                      required
                      value={regPass}
                      onChange={(e) => setRegPass(e.target.value)}
                      placeholder="নতুন পাসওয়ার্ড দিন"
                      className="w-full bg-[#090F1D] border border-dashed border-amber-500/25 focus:border-amber-400 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none"
                    />
                  </div>

                  {/* Ticket Field 04: Confirm Password */}
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#17233E] via-[#131C31] to-[#17233E] border border-amber-500/30 p-2.5 shadow-md">
                    <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-500/30 z-10" />
                    <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-500/30 z-10" />
                    <div className="flex items-center justify-between mb-1">
                      <label className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                        <Ticket className="w-3.5 h-3.5 text-amber-400" />
                        <span>কনফার্ম পাসওয়ার্ড</span>
                      </label>
                      <span className="text-[9px] font-mono font-bold text-amber-400/70">PASS #04</span>
                    </div>
                    <input
                      type="password"
                      required
                      value={regConfirmPass}
                      onChange={(e) => setRegConfirmPass(e.target.value)}
                      placeholder="পাসওয়ার্ডটি পুনরায় দিন"
                      className="w-full bg-[#090F1D] border border-dashed border-amber-500/25 focus:border-amber-400 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none"
                    />
                  </div>

                  {/* Ticket Field 05: Refer Code */}
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#17233E] via-[#131C31] to-[#17233E] border border-amber-500/30 p-2.5 shadow-md">
                    <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-500/30 z-10" />
                    <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-500/30 z-10" />
                    <div className="flex items-center justify-between mb-1">
                      <label className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                        <Ticket className="w-3.5 h-3.5 text-amber-400" />
                        <span>রেফার কোড (ঐচ্ছিক)</span>
                      </label>
                      <span className="text-[9px] font-mono font-bold text-amber-400/70">PASS #05</span>
                    </div>
                    <input
                      type="text"
                      value={regReferCode}
                      onChange={(e) => setRegReferCode(e.target.value.toUpperCase())}
                      placeholder="থাকলে কোড লিখুন"
                      className="w-full bg-[#090F1D] border border-dashed border-amber-500/25 focus:border-amber-400 rounded-xl px-3 py-1.5 text-xs text-white uppercase font-mono placeholder:font-sans placeholder:text-slate-500 focus:outline-none"
                    />
                  </div>

                  {/* Ticket Field 08: Authentic Perforated Security Ticket Captcha */}
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#1C2744] via-[#131C31] to-[#1C2744] border border-amber-400/45 p-2.5 shadow-lg">
                    <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-400/45 z-10" />
                    <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1628] border border-amber-400/45 z-10" />
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                        <Ticket className="w-3.5 h-3.5 text-amber-400" />
                        <span>টিকিট সিকিউরিটি ক্যাপচা</span>
                      </label>
                      <button
                        type="button"
                        onClick={generateCaptcha}
                        className="inline-flex items-center gap-1 text-[10px] font-extrabold text-amber-400 hover:text-amber-300 bg-amber-400/10 px-2 py-0.5 rounded-md border border-amber-400/25"
                      >
                        <RefreshCw className="w-2.5 h-2.5" />
                        <span>নতুন কোড</span>
                      </button>
                    </div>

                    {/* Real Ticket Stub Stamp + Tear Line + Input */}
                    <div className="flex items-stretch rounded-xl overflow-hidden border border-dashed border-amber-400/50 bg-[#090F1D]">
                      <div className="relative bg-gradient-to-br from-amber-300 via-amber-400 to-yellow-500 text-slate-950 px-3 py-2 flex flex-col items-center justify-center shrink-0 border-r-2 border-dashed border-slate-950/60 select-none">
                        <span className="text-[8px] font-black uppercase tracking-widest leading-none opacity-80">TIX STAMP</span>
                        <span className="font-mono text-xs font-black tracking-[0.2em] mt-0.5">{captchaCode}</span>
                      </div>
                      <input
                        type="text"
                        required
                        maxLength={5}
                        value={captchaInput}
                        onChange={(e) => setCaptchaInput(e.target.value.toUpperCase())}
                        placeholder="স্ট্যাম্প কোড লিখুন"
                        className="flex-1 min-w-0 bg-transparent px-3 py-2 text-xs text-white uppercase font-mono placeholder:font-sans placeholder:text-slate-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <TicketButton type="submit" variant="gold" className="w-full text-sm mt-1">
                    <span>অ্যাকাউন্ট তৈরি করুন</span>
                    <CheckCircle2 className="w-4 h-4" />
                  </TicketButton>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== RENDER: MAIN USER APPLICATION ====================
  const activeBanner = hubBanners[bannerIndex];
  const BannerIcon = activeBanner.IconComp;
  const currentLvlData = referralLevelsData[selectedReferLevel];

  const endOfDay = new Date(now);
  endOfDay.setHours(23, 59, 59, 999);
  const dailyResetSec = Math.max(0, Math.floor((endOfDay.getTime() - now) / 1000));
  const resetHrs = String(Math.floor(dailyResetSec / 3600)).padStart(2, '0');
  const resetMins = String(Math.floor((dailyResetSec % 3600) / 60)).padStart(2, '0');
  const resetSecs = String(dailyResetSec % 60).padStart(2, '0');
  const dailyResetFormatted = `${resetHrs}:${resetMins}:${resetSecs}`;

  const historyMeta = {
    deposit: {
      label: 'ডিপোজিট',
      icon: ArrowDownLeft,
      iconBg: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30',
      badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
    },
    withdraw: {
      label: 'উইথড্র',
      icon: ArrowUpRight,
      iconBg: 'bg-rose-500/20 text-rose-400 border border-rose-500/30',
      badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30'
    },
    ticket: {
      label: 'টিকিট',
      icon: Ticket,
      iconBg: 'bg-amber-500/20 text-amber-400 border border-amber-500/30',
      badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30'
    },
    scratch: {
      label: 'স্ক্র্যাচ',
      icon: Sparkles,
      iconBg: 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30',
      badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
    },
    bonus: {
      label: 'বোনাস/স্পিন',
      icon: Gift,
      iconBg: 'bg-purple-500/20 text-purple-400 border border-purple-500/30',
      badge: 'bg-purple-500/15 text-purple-300 border-purple-500/30'
    }
  };

  const filteredHistory =
    historyFilter === 'all'
      ? historyList
      : historyList.filter((item) => item.type === historyFilter);

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100 pb-24 relative overflow-x-hidden">
      <style>{`
        @keyframes realTicketReveal {
          0% {
            opacity: 0;
            transform: scale(0.82) translateY(24px);
          }
          65% {
            opacity: 1;
            transform: scale(1.03) translateY(-4px);
          }
          100% {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
        }
        @keyframes sparkleTwinkle {
          0%, 100% {
            opacity: 0.35;
            transform: scale(0.85) rotate(0deg);
          }
          50% {
            opacity: 1;
            transform: scale(1.2) rotate(15deg);
          }
        }
        @keyframes claimPopCelebrate {
          0% {
            opacity: 0;
            transform: translate(-50%, -35%) scale(0.65);
          }
          25% {
            opacity: 1;
            transform: translate(-50%, -55%) scale(1.08);
          }
          75% {
            opacity: 1;
            transform: translate(-50%, -62%) scale(1);
          }
          100% {
            opacity: 0;
            transform: translate(-50%, -82%) scale(0.92);
          }
        }
        @keyframes ticketFlyToScratch {
          0% {
            opacity: 0;
            transform: translate(-50%, 0) scale(0.75) rotate(-6deg);
          }
          22% {
            opacity: 1;
            transform: translate(-50%, 10px) scale(1.06) rotate(3deg);
          }
          75% {
            opacity: 1;
            transform: translate(-25%, 180px) scale(0.88) rotate(-4deg);
          }
          100% {
            opacity: 0;
            transform: translate(10%, 340px) scale(0.45) rotate(8deg);
          }
        }
        @keyframes dockPulseGlow {
          0%, 100% {
            transform: scale(1);
            box-shadow: 0 0 0 rgba(16, 185, 129, 0);
          }
          50% {
            transform: scale(1.1);
            box-shadow: 0 0 18px rgba(16, 185, 129, 0.75);
          }
        }
      `}</style>
      {renderToasts()}

      {/* AUTHENTIC PER-TICKET REAL TICKET SCRATCH REWARD POP-UP */}
      {scratchPopUpTicket && (() => {
        const theme = TICKET_PASS_THEMES[scratchPopUpTicket.pkgId] || TICKET_PASS_THEMES['pkg-1'];
        return (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center px-4">
            <div
              style={{ animation: 'realTicketReveal 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
              className="w-full max-w-[385px] relative"
            >
              <Sparkles
                style={{ animation: 'sparkleTwinkle 1.6s infinite' }}
                className={`w-6 h-6 ${theme.accentText} absolute -top-4 -left-2 z-20 pointer-events-none`}
              />
              <Sparkles
                style={{ animation: 'sparkleTwinkle 1.9s infinite 0.3s' }}
                className="w-7 h-7 text-amber-200 absolute -top-5 right-4 z-20 pointer-events-none"
              />
              <Sparkles
                style={{ animation: 'sparkleTwinkle 1.5s infinite 0.6s' }}
                className="w-5 h-5 text-emerald-300 absolute -bottom-3 left-8 z-20 pointer-events-none"
              />

              <div className={`rounded-3xl p-[2px] bg-gradient-to-r ${theme.outerBorder} shadow-[0_22px_60px_rgba(0,0,0,0.65)] overflow-hidden`}>
                <div className={`rounded-[22px] bg-gradient-to-br ${theme.surface} overflow-hidden relative`}>
                  <div className="pointer-events-none absolute inset-0 opacity-[0.05] flex items-center justify-center select-none">
                    <span className={`text-4xl font-black tracking-[0.25em] -rotate-12 ${theme.accentText}`}>
                      {theme.watermark}
                    </span>
                  </div>

                  <div className="flex items-stretch relative z-10">
                    <div className="flex-1 min-w-0 p-4 space-y-3">
                      <div className={`flex items-start justify-between gap-2 pb-2.5 border-b border-dashed ${theme.dashColor}`}>
                        <div className="min-w-0">
                          <div className={`inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-widest ${theme.accentText}`}>
                            <Ticket className="w-3 h-3" />
                            <span>{theme.badge}</span>
                          </div>
                          <h3 className="text-base font-black text-white truncate mt-0.5">
                            {scratchPopUpTicket.ticketName}
                          </h3>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-[9px] font-bold text-slate-400 block">টিকিট মূল্য</span>
                          <span className={`text-xs font-black px-2 py-0.5 rounded-md bg-white/10 border ${theme.dashColor} ${theme.accentText} inline-block mt-0.5`}>
                            ৳{scratchPopUpTicket.ticketPrice.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-black/35 border border-white/15 px-3.5 py-2.5 text-center">
                        <div className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full ${theme.pillBg} text-[10px] font-black uppercase tracking-wider`}>
                          <Award className="w-3 h-3" />
                          <span>CONGRATULATIONS</span>
                        </div>
                        <div className="text-2xl font-black text-emerald-400 mt-1 tracking-tight drop-shadow-[0_0_12px_rgba(16,185,129,0.4)]">
                          +৳{scratchPopUpTicket.wonAmount.toLocaleString()}
                        </div>
                        <span className="text-[10px] text-slate-200 font-semibold block">
                          স্ক্র্যাচ পুরস্কার ব্যালেন্সে যুক্ত হয়েছে
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div className="min-w-0">
                          <span className="text-[9px] uppercase tracking-wider text-slate-400 block">
                            PASS HOLDER
                          </span>
                          <span className="text-xs font-extrabold text-white truncate block">
                            {scratchPopUpTicket.accountName}
                          </span>
                        </div>
                        <TicketButton
                          variant="gold"
                          onClick={() => setScratchPopUpTicket(null)}
                          className="text-xs shrink-0"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>গ্রহণ করুন</span>
                        </TicketButton>
                      </div>
                    </div>

                    <div className={`relative w-0 border-r-2 border-dashed ${theme.dashColor} flex flex-col justify-between items-center`}>
                      <span className="w-4 h-4 -mt-2 rounded-full bg-[#0B1120] border border-white/20 shrink-0" />
                      <span className="w-4 h-4 -mb-2 rounded-full bg-[#0B1120] border border-white/20 shrink-0" />
                    </div>

                    <div className={`w-24 bg-gradient-to-b ${theme.stubGrad} text-slate-950 px-2.5 py-3.5 flex flex-col items-center justify-between text-center shrink-0`}>
                      <div>
                        <span className="text-[8px] font-black uppercase tracking-widest block opacity-75">
                          OFFICIAL PASS
                        </span>
                        <span className="text-[10px] font-black tracking-tight block mt-0.5">
                          {theme.stubLabel}
                        </span>
                      </div>

                      <div className="w-full py-2 flex flex-col items-center justify-center gap-[2.5px] my-1">
                        <div className="w-14 h-[2px] bg-slate-950" />
                        <div className="w-11 h-[3px] bg-slate-950" />
                        <div className="w-14 h-[1.5px] bg-slate-950" />
                        <div className="w-12 h-[3.5px] bg-slate-950" />
                        <div className="w-14 h-[2px] bg-slate-950" />
                        <div className="w-10 h-[2.5px] bg-slate-950" />
                        <div className="w-14 h-[3px] bg-slate-950" />
                        <div className="w-12 h-[1.5px] bg-slate-950" />
                      </div>

                      <div>
                        <span className="text-[8px] font-extrabold uppercase block opacity-75">
                          TICKET NO
                        </span>
                        <span className="font-mono text-[10px] font-black tracking-tight block mt-0.5 break-all">
                          #{scratchPopUpTicket.ticketNumber}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* DEDICATED POP-UP 1: REFER BONUS & TEAM SALARY CLAIM POP-UP */}
      {salaryPopUp && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center px-4">
          <div
            style={{ animation: 'realTicketReveal 0.42s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
            className="w-full max-w-[365px] rounded-3xl p-[2px] bg-gradient-to-br from-amber-300 via-yellow-400 to-orange-600 shadow-[0_22px_55px_rgba(245,158,11,0.45)] overflow-hidden"
          >
            <div className="rounded-[22px] bg-gradient-to-b from-[#261A08] via-[#151B2E] to-[#0B101E] p-5 text-center space-y-3.5 relative">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 text-[10px] font-black uppercase tracking-wider">
                <Crown className="w-3.5 h-3.5 text-amber-400" />
                <span>TEAM SALARY MILESTONE</span>
              </div>

              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-300 to-yellow-500 text-slate-950 flex items-center justify-center mx-auto shadow-lg shadow-amber-500/30">
                <Award className="w-8 h-8" />
              </div>

              <div>
                <h3 className="text-base font-black text-white">{salaryPopUp.title}</h3>
                <p className="text-[11px] text-slate-300 mt-0.5">{salaryPopUp.requirement}</p>
              </div>

              <div className="rounded-2xl bg-[#0B1120] border border-amber-400/35 py-3 px-4">
                <span className="text-[10px] text-amber-300/80 font-bold block">স্যালারি বোনাস যুক্ত হয়েছে</span>
                <span className="text-2xl font-black text-emerald-400 mt-0.5 block">
                  +৳{salaryPopUp.reward.toLocaleString()}
                </span>
              </div>

              <TicketButton
                variant="gold"
                onClick={() => setSalaryPopUp(null)}
                className="w-full text-xs"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>স্যালারি বোনাস গ্রহণ করুন</span>
              </TicketButton>
            </div>
          </div>
        </div>
      )}

      {/* DEDICATED POP-UP 2: DAILY TARGET REWARD CLAIM POP-UP */}
      {dailyTargetPopUp && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center px-4">
          <div
            style={{ animation: 'realTicketReveal 0.42s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
            className="w-full max-w-[365px] rounded-3xl p-[2px] bg-gradient-to-br from-emerald-300 via-teal-400 to-cyan-600 shadow-[0_22px_55px_rgba(16,185,129,0.4)] overflow-hidden"
          >
            <div className="rounded-[22px] bg-gradient-to-b from-[#082822] via-[#121D32] to-[#0A0F1D] p-5 text-center space-y-3.5 relative">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-400/20 border border-emerald-400/50 text-emerald-300 text-[10px] font-black uppercase tracking-wider">
                <Flame className="w-3.5 h-3.5 text-emerald-400" />
                <span>DAILY MISSION COMPLETED</span>
              </div>

              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-300 to-teal-500 text-slate-950 flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/30">
                <Gift className="w-8 h-8" />
              </div>

              <div>
                <h3 className="text-base font-black text-white">{dailyTargetPopUp.title}</h3>
                <p className="text-[11px] text-slate-300 mt-0.5">আজকের ডেইলি টার্গেট সফলভাবে সম্পন্ন হয়েছে!</p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-[#0B1120] border border-emerald-400/35 p-3">
                  <span className="text-[10px] text-slate-400 block">ফ্রি লাকি স্পিন</span>
                  <span className="text-lg font-black text-amber-300 mt-0.5 block">+{dailyTargetPopUp.spins} স্পিন</span>
                </div>
                <div className="rounded-2xl bg-[#0B1120] border border-emerald-400/35 p-3">
                  <span className="text-[10px] text-slate-400 block">ইনস্ট্যান্ট ক্যাশ</span>
                  <span className="text-lg font-black text-emerald-400 mt-0.5 block">+৳{dailyTargetPopUp.cash}</span>
                </div>
              </div>

              <TicketButton
                variant="emerald"
                onClick={() => setDailyTargetPopUp(null)}
                className="w-full text-xs"
              >
                <Sparkles className="w-4 h-4" />
                <span>টার্গেট রিওয়ার্ড গ্রহণ করুন</span>
              </TicketButton>
            </div>
          </div>
        </div>
      )}

      {/* Claim Celebration Animation Overlay */}
      {claimBurst && (
        <div
          key={claimBurst.id}
          style={{ animation: 'claimPopCelebrate 1.45s cubic-bezier(0.18, 0.89, 0.32, 1.28) forwards' }}
          className="fixed left-1/2 top-1/2 z-50 pointer-events-none"
        >
          <div className="relative px-6 py-4 rounded-3xl bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-500 text-slate-950 shadow-[0_16px_45px_rgba(245,158,11,0.65)] border-2 border-white text-center min-w-[230px]">
            <span className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#0B1120]" />
            <span className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#0B1120]" />
            <div className="w-11 h-11 rounded-2xl bg-slate-950 text-amber-400 flex items-center justify-center mx-auto mb-1.5 shadow-lg">
              <Award className="w-6 h-6" />
            </div>
            <div className="text-[10px] font-black uppercase tracking-widest text-slate-900">REWARD CLAIMED!</div>
            <div className="text-lg font-black text-slate-950 mt-0.5">{claimBurst.rewardText}</div>
            <div className="text-[11px] font-bold text-emerald-950 mt-0.5">{claimBurst.title}</div>
          </div>
        </div>
      )}

      {/* Flying Ticket Animation Overlay */}
      {flyingTicket && (
        <div
          key={flyingTicket.id}
          style={{ animation: 'ticketFlyToScratch 1.2s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
          className="fixed left-1/2 top-28 z-50 pointer-events-none"
        >
          <div className="relative px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 shadow-[0_12px_35px_rgba(245,158,11,0.65)] border-2 border-white flex items-center gap-3">
            <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0B1120]" />
            <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0B1120]" />
            <div className="w-9 h-9 rounded-xl bg-slate-950 text-amber-400 flex items-center justify-center">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-800">TICKET UNLOCKED!</div>
              <div className="text-xs font-black">{flyingTicket.name} (৳{flyingTicket.price})</div>
              <div className="text-[10px] font-bold text-emerald-950">স্ক্র্যাচ পেজে যোগ হচ্ছে ↓</div>
            </div>
          </div>
        </div>
      )}

      {/* TOP BAR */}
      <header className="sticky top-0 z-30 bg-[#0B1120]/95 backdrop-blur-md border-b border-slate-800/80 px-4 py-3">
        <div className="max-w-md mx-auto">
          {subPage ? (
            <div className="flex items-center justify-between">
              <TicketButton variant="dark" onClick={() => setSubPage(null)} className="text-xs">
                <ChevronLeft className="w-4 h-4 text-amber-400" />
                <span>ফিরে যান</span>
              </TicketButton>
              <span className="text-sm font-extrabold text-amber-400">
                {subPage === 'spin' && 'স্পিন টু উইন'}
                {subPage === 'pay_deposit' && 'অটো ডিপোজিট'}
                {subPage === 'deposit' && 'ফান্ড ডিপোজিট'}
                {subPage === 'withdraw' && 'ফান্ড উইথড্র'}
                {subPage === 'history' && 'লেনদেন হিস্ট্রি'}
                {subPage === 'info' && 'প্রোফাইল ইনফো'}
                {subPage === 'wallet_bind' && 'ওয়ালেট বাইন্ড'}
                {subPage === 'withdraw_pin' && 'উইথড্র পিন পরিবর্তন'}
                {subPage === 'reset_pass' && 'পাসওয়ার্ড রিসেট'}
                {subPage === 'refer_bonus' && 'রেফার বোনাস রিওয়ার্ড'}
                {subPage === 'daily_target' && 'ডেইলি টার্গেট'}
                {subPage === 'support' && 'সাপোর্ট সেন্টার'}
              </span>
              <div className="w-16" />
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <TixHubLogo size="sm" />
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {userProfile.status}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-lg font-black tracking-tight text-white">৳{balance.toLocaleString()}</span>
                  <button
                    onClick={handleDepositBridge}
                    disabled={bridgeLoading}
                    className="px-2.5 py-0.5 rounded-lg bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 text-[10px] font-black shadow transition active:scale-95"
                  >
                    {bridgeLoading ? '...' : '+ Add'}
                  </button>
                </div>
              </div>

              <div
                onClick={() => setActiveTab('scratch')}
                className="cursor-pointer bg-gradient-to-b from-[#17233E] to-[#10182B] border border-amber-500/45 rounded-2xl px-3 py-1.5 flex items-center gap-2.5 shadow-lg active:scale-95 transition"
              >
                <div className="text-right leading-tight">
                  <span className="text-[9px] font-black tracking-wider text-amber-400 block">TICKETS</span>
                  <span className="text-[10px] text-slate-300">মোট কার্ড</span>
                </div>
                <div className="bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 font-black text-xs px-2.5 py-1 rounded-xl flex items-center gap-1 shadow">
                  <Ticket className="w-3.5 h-3.5" />
                  <span>{ownedCards.length}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* MAIN CONTENT BODY */}
      <main className="max-w-md mx-auto px-4 pt-3.5 space-y-4">
        {/* ==================== SUB-PAGES ==================== */}
        {subPage === 'spin' && (
          <div className="space-y-4">
            <div className="bg-[#131C31] border border-amber-500/30 rounded-2xl p-4 flex flex-col items-center relative overflow-hidden">
              <div className="w-full flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                  <Zap className="w-4 h-4" /> লাকি হুইল (৳৫ - ৳১০০)
                </span>
                <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold">
                  স্পিন: {spinsAvailable}
                </span>
              </div>

              <div className="relative w-64 h-64 my-2 flex items-center justify-center">
                <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[10px] border-l-transparent border-r-[10px] border-r-transparent border-t-[16px] border-t-rose-500 drop-shadow-lg" />

                <div
                  style={{
                    transform: `rotate(${wheelRotation}deg)`,
                    transition: isSpinning ? 'transform 4s cubic-bezier(0.15, 0.85, 0.15, 1)' : 'none'
                  }}
                  className="w-full h-full rounded-full border-4 border-amber-400 shadow-[0_0_25px_rgba(245,158,11,0.3)] relative overflow-hidden"
                >
                  <svg viewBox="0 0 200 200" className="w-full h-full">
                    {spinSegments.map((seg, idx) => {
                      const sliceDeg = 360 / spinSegments.length;
                      const startAngle = idx * sliceDeg - 90;
                      const endAngle = startAngle + sliceDeg;
                      const rad1 = (startAngle * Math.PI) / 180;
                      const rad2 = (endAngle * Math.PI) / 180;
                      const x1 = 100 + 100 * Math.cos(rad1);
                      const y1 = 100 + 100 * Math.sin(rad1);
                      const x2 = 100 + 100 * Math.cos(rad2);
                      const y2 = 100 + 100 * Math.sin(rad2);
                      return (
                        <path
                          key={seg.id}
                          d={`M100,100 L${x1},${y1} A100,100 0 0,1 ${x2},${y2} Z`}
                          fill={seg.color}
                          stroke="#FBBF24"
                          strokeWidth="1"
                        />
                      );
                    })}
                  </svg>

                  {spinSegments.map((seg, idx) => {
                    const sliceDeg = 360 / spinSegments.length;
                    const midDeg = idx * sliceDeg + sliceDeg / 2;
                    return (
                      <div
                        key={seg.id + '-label'}
                        style={{
                          transform: `rotate(${midDeg}deg)`,
                          transformOrigin: '50% 50%'
                        }}
                        className="absolute inset-0 flex justify-center pt-4 pointer-events-none"
                      >
                        <span
                          style={{ color: seg.textColor }}
                          className="text-xs font-black tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
                        >
                          ৳{seg.amount}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleSpinWheel}
                  disabled={isSpinning || spinsAvailable <= 0}
                  className="absolute w-14 h-14 rounded-full bg-[#0B1120] border-2 border-amber-400 text-amber-400 font-black text-xs shadow-xl z-10 flex items-center justify-center active:scale-90 transition"
                >
                  SPIN
                </button>
              </div>

              <TicketButton
                variant="gold"
                onClick={handleSpinWheel}
                disabled={isSpinning || spinsAvailable <= 0}
                className="w-full mt-3 text-xs"
              >
                <Zap className="w-4 h-4" />
                <span>{isSpinning ? 'হুইল ঘুরছে...' : `স্পিন করুন (${spinsAvailable})`}</span>
              </TicketButton>
            </div>

            <div className="bg-[#131C31] border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                  <Award className="w-4 h-4" /> স্পিন হিস্ট্রি
                </span>
                <span className="text-xs font-bold text-emerald-400">৳{totalSpinEarned}</span>
              </div>
              {spinHistory.map((item) => (
                <div key={item.id} className="bg-[#0B1120] rounded-xl px-3 py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-white">{item.label}</p>
                    <span className="text-[10px] text-slate-400">{item.time}</span>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 font-bold">
                    +৳{item.amount}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {subPage === 'deposit' && (
          <form onSubmit={handleUserDepositSubmit} className="bg-[#131C31] border border-slate-800 rounded-2xl p-4 space-y-3.5">
            <div className="bg-[#0B1120] border border-amber-500/30 rounded-xl p-3 text-xs space-y-1">
              <p className="font-bold text-amber-400">পেমেন্ট গেটওয়ে নম্বর (Send Money / Cash Out)</p>
              <p className="text-slate-300">bKash / Nagad Personal: <strong className="text-white font-mono">01700-112233</strong></p>
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1.5">পেমেন্ট মাধ্যম নির্বাচন করুন</label>
              <div className="grid grid-cols-2 gap-2.5">
                {['bKash', 'Nagad'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDepMethod(m)}
                    className={`relative overflow-hidden rounded-2xl p-1 text-xs font-extrabold border transition-all active:scale-95 ${
                      depMethod === m
                        ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-200 shadow-md shadow-amber-500/25'
                        : 'bg-gradient-to-b from-[#16213A] to-[#11192C] text-slate-300 border-slate-800'
                    }`}
                  >
                    <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#0B1120] z-10" />
                    <span className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#0B1120] z-10" />
                    <div className="border border-dashed border-current/25 rounded-[12px] py-2">{m}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1">পরিমাণ (৳)</label>
              <div className="grid grid-cols-4 gap-1.5 mb-2">
                {['500', '1000', '2000', '5000'].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setDepAmount(amt)}
                    className={`relative overflow-hidden rounded-xl p-0.5 text-xs font-extrabold border transition-all active:scale-95 ${
                      depAmount === amt
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300 shadow'
                        : 'bg-[#0B1120] border-slate-800 text-slate-400'
                    }`}
                  >
                    <div className="border border-dashed border-current/20 rounded-[10px] py-1.5">৳{amt}</div>
                  </button>
                ))}
              </div>
              <input
                type="number"
                required
                min="100"
                value={depAmount}
                onChange={(e) => setDepAmount(e.target.value)}
                className="w-full bg-[#0B1120] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1">সেন্ডার মোবাইল নম্বর</label>
              <input
                type="tel"
                value={depSender}
                onChange={(e) => setDepSender(e.target.value)}
                placeholder={userProfile.phone}
                className="w-full bg-[#0B1120] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1">Transaction ID (TrxID)</label>
              <input
                type="text"
                required
                value={depTrxId}
                onChange={(e) => setDepTrxId(e.target.value)}
                placeholder="যেমন: BKH89X21PL"
                className="w-full bg-[#0B1120] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white uppercase font-mono"
              />
            </div>

            <TicketButton type="submit" variant="emerald" className="w-full text-sm">
              <CheckCircle2 className="w-4 h-4" />
              <span>ডিপোজিট সাবমিট করুন</span>
            </TicketButton>
          </form>
        )}

        {/* ==================== GATEWAY DEPOSIT (/deposit) — same flow as deposit.tixhub.win ==================== */}
        {subPage === 'pay_deposit' && (
          <div className="space-y-3.5">
            {/* Live server balance card */}
            <div className="relative overflow-hidden rounded-3xl p-[1.5px] bg-gradient-to-r from-amber-400/70 via-slate-600/40 to-emerald-400/60 shadow-[0_14px_34px_rgba(2,6,23,0.75)]">
              <div className="relative rounded-[22px] bg-gradient-to-br from-[#192646] via-[#121B33] to-[#0B1222] p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-[10px] font-bold text-amber-300/90 uppercase tracking-wider mb-1">
                      <Wallet className="w-3.5 h-3.5 text-amber-400" />
                      <span>TixHub Digital Wallet</span>
                    </div>
                    <div className="text-2xl font-black text-white tracking-tight">৳{balance.toLocaleString()}</div>
                  </div>
                  <button
                    type="button"
                    onClick={syncServerBalance}
                    className="p-2 rounded-xl bg-[#0B1120] border border-slate-700 text-slate-300 active:scale-95 transition"
                    title="ব্যালেন্স রিফ্রেশ"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {payPhase === 'form' && (
              <form
                onSubmit={(e) => { e.preventDefault(); startGatewayDeposit(); }}
                className="bg-[#131C31] border border-slate-800 rounded-2xl p-4 space-y-3.5"
              >
                <div className="bg-[#0B1120] border border-emerald-500/35 rounded-xl p-3 text-[11px] text-slate-300 space-y-1">
                  <p className="font-bold text-emerald-400 text-xs flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5" /> অটো ডিপোজিট (পেমেন্ট গেটওয়ে)
                  </p>
                  <p>bKash / Nagad সিলেক্ট করে পরিমাণ দিন → পেমেন্ট চাপলে গেটওয়ে পেজ খুলবে। পেমেন্ট শেষ হলে ব্যালেন্স <strong className="text-white">অটোমেটিক যোগ</strong> হয়ে যাবে।</p>
                </div>

                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">পেমেন্ট মাধ্যম নির্বাচন করুন</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {['bKash', 'Nagad'].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPayMethod(m)}
                        className={`relative overflow-hidden rounded-2xl p-1 text-xs font-extrabold border transition-all active:scale-95 ${
                          payMethod === m
                            ? (m === 'bKash'
                              ? 'bg-gradient-to-r from-[#E2136E] to-[#ff4f9a] text-white border-pink-200/60 shadow-md shadow-pink-500/30'
                              : 'bg-gradient-to-r from-[#F6921E] to-[#ffb45c] text-slate-950 border-orange-200/60 shadow-md shadow-orange-500/30')
                            : 'bg-gradient-to-b from-[#16213A] to-[#11192C] text-slate-300 border-slate-800'
                        }`}
                      >
                        <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#0B1120] z-10" />
                        <span className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#0B1120] z-10" />
                        <div className="border border-dashed border-current/25 rounded-[12px] py-2">{m}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-300 block mb-1">ডিপোজিট পরিমাণ (৳)</label>
                  <div className="grid grid-cols-4 gap-1.5 mb-2">
                    {['500', '1000', '2000', '5000'].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setPayAmount(amt)}
                        className={`relative overflow-hidden rounded-xl p-0.5 text-xs font-extrabold border transition-all active:scale-95 ${
                          payAmount === amt
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300 shadow'
                            : 'bg-[#0B1120] border-slate-800 text-slate-400'
                        }`}
                      >
                        <div className="border border-dashed border-current/20 rounded-[10px] py-1.5">৳{amt}</div>
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    required
                    min="100"
                    max="50000"
                    step="1"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="সর্বনিম্ন ৳১০০"
                    className="w-full bg-[#0B1120] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
                  />
                </div>

                {payError && (
                  <div className="bg-rose-500/10 border border-rose-500/40 rounded-xl p-2.5 text-[11px] text-rose-300 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {payError}
                  </div>
                )}

                <TicketButton type="submit" variant="gold" className="w-full text-sm" disabled={payBusy}>
                  <CreditCard className="w-4 h-4" />
                  <span>{payBusy ? 'অপেক্ষা করুন...' : 'পেমেন্ট করুন'}</span>
                </TicketButton>
              </form>
            )}

            {payPhase === 'pending' && payOrder && (
              <div className="bg-[#131C31] border border-amber-500/40 rounded-2xl p-5 text-center space-y-3">
                <RefreshCw className="w-9 h-9 text-amber-400 mx-auto animate-spin" />
                <h3 className="text-sm font-bold text-white">পেমেন্টের অপেক্ষায়...</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {payOrder.method} • ৳{Number(payOrder.amount).toLocaleString()}<br />
                  পেমেন্ট শেষ হলে ব্যালেন্স অটোমেটিক যোগ হবে। এই পেজ বন্ধ করবেন না।
                </p>
                {/* 15-minute time limit — the request auto-cancels when it hits 00:00 */}
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-black">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    সময় বাকি: {payCountdown === null ? '15:00' : `${String(Math.floor(payCountdown / 60)).padStart(2, '0')}:${String(payCountdown % 60).padStart(2, '0')}`}
                  </span>
                </div>
                {payOrder.payurl && (
                  <a href={payOrder.payurl} target="_blank" rel="noreferrer" className="block">
                    <TicketButton variant="gold" className="w-full text-xs">
                      <CreditCard className="w-4 h-4" />
                      <span>পেমেন্ট পেজ আবার খুলুন</span>
                    </TicketButton>
                  </a>
                )}
                <button
                  type="button"
                  onClick={cancelGatewayDeposit}
                  className="text-[11px] font-bold text-slate-400 hover:text-rose-300 underline underline-offset-2"
                >
                  বাতিল করুন
                </button>
              </div>
            )}

            {payPhase === 'success' && payOrder && (
              <div className="bg-[#131C31] border border-emerald-500/50 rounded-2xl p-5 text-center space-y-2.5">
                <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                <h3 className="text-sm font-bold text-white">ডিপোজিট সফল হয়েছে!</h3>
                <p className="text-2xl font-black text-emerald-400">+৳{Number(payOrder.amount).toLocaleString()}</p>
                <p className="text-xs text-slate-400">
                  নতুন ব্যালেন্স: <strong className="text-white">৳{balance.toLocaleString()}</strong>
                </p>
                <TicketButton variant="dark" onClick={cancelGatewayDeposit} className="w-full text-xs">
                  <Plus className="w-4 h-4" />
                  <span>নতুন ডিপোজিট করুন</span>
                </TicketButton>
              </div>
            )}

            {payPhase === 'failed' && (
              <div className="bg-[#131C31] border border-rose-500/50 rounded-2xl p-5 text-center space-y-2.5">
                <XCircle className="w-10 h-10 text-rose-400 mx-auto" />
                <h3 className="text-sm font-bold text-white">ডিপোজিট ব্যর্থ হয়েছে</h3>
                <p className="text-xs text-rose-300">{payError || 'পেমেন্ট সম্পন্ন হয়নি।'}</p>
                <TicketButton variant="outline" onClick={cancelGatewayDeposit} className="w-full text-xs">
                  <RefreshCw className="w-4 h-4" />
                  <span>আবার চেষ্টা করুন</span>
                </TicketButton>
              </div>
            )}

            {/* Recent gateway deposits */}
            {payHistory.length > 0 && (
              <div className="bg-[#131C31] border border-slate-800 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400">
                  <Clock className="w-3.5 h-3.5" /> সাম্প্রতিক ডিপোজিট
                </div>
                {payHistory.slice(0, 5).map((d) => (
                  <div key={d.morderno} className="flex items-center justify-between bg-[#0B1120] rounded-xl px-3 py-2">
                    <div>
                      <span className="text-[11px] font-bold text-white">{d.method} • ৳{Number(d.amount).toLocaleString()}</span>
                      <span className="text-[9px] text-slate-500 block font-mono">{d.morderno}</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-lg text-[9px] font-black ${
                      d.status === 'success' ? 'bg-emerald-500/15 text-emerald-400'
                        : d.status === 'failed' ? 'bg-rose-500/15 text-rose-400'
                        : 'bg-amber-500/15 text-amber-400'
                    }`}>
                      {d.status === 'success' ? 'সফল' : d.status === 'failed' ? 'ব্যর্থ' : 'অপেক্ষমাণ'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {subPage === 'withdraw' && (
          <div className="space-y-3.5">
            <div className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between ${
              isWithdrawOpenNow()
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
            }`}>
              <div>
                <span className="text-[10px] text-slate-400 block">দৈনিক উইথড্র সময়সূচি</span>
                <span className="font-extrabold text-sm">সকাল ১১:০০ টা - সন্ধ্যা ৭:০০ টা</span>
              </div>
              <span className={`px-2.5 py-1 rounded-lg font-extrabold ${
                isWithdrawOpenNow() ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
              }`}>
                {isWithdrawOpenNow() ? '● এখন চালু' : '● এখন বন্ধ'}
              </span>
            </div>

            <div className="bg-[#131C31] border border-amber-500/35 rounded-2xl p-3.5 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 text-amber-400 font-extrabold">
                <AlertCircle className="w-4 h-4" />
                <span>উইথড্র নিয়মাবলি ও শর্তসমূহ:</span>
              </div>
              <ul className="space-y-1.5 text-slate-300 text-[11px] pl-1">
                <li>• প্রতিদিন <strong className="text-white">সকাল ১১:০০ টা থেকে সন্ধ্যা ৭:০০ টা</strong> পর্যন্ত উইথড্র রিকোয়েস্ট দেওয়া যাবে।</li>
                <li>• সর্বনিম্ন উইথড্র <strong className="text-emerald-400">৳২০০</strong> এবং সর্বোচ্চ <strong className="text-emerald-400">৳৫০,০০০</strong>।</li>
                <li>• অ্যামাউন্ট অবশ্যই <strong className="text-amber-300">১০০ এর পূর্ণ গুণিতক</strong> হতে হবে (যেমন: ৳২০০, ৳৩০০, ৳৪০০, ৳১,২০০, ৳২,০০০)। খুচরা সংখ্যা গ্রহণযোগ্য নয়।</li>
                <li>• প্রতিটি উইথড্রে <strong className="text-rose-300">৮% উইথড্র ফি</strong> প্রযোজ্য হবে।</li>
                <li>• রিকোয়েস্ট পাঠানোর ৩০ মিনিট থেকে ২ ঘণ্টার মধ্যে পেমেন্ট সম্পন্ন হবে।</li>
              </ul>
            </div>

            {!boundWallet ? (
              <div className="bg-[#131C31] border border-amber-500/40 rounded-2xl p-5 text-center space-y-3">
                <CreditCard className="w-10 h-10 text-amber-400 mx-auto" />
                <h3 className="text-sm font-bold text-white">কোনো ওয়ালেট বাইন্ড করা নেই!</h3>
                <p className="text-xs text-slate-400">উইথড্র করার আগে আপনার bKash অথবা Nagad নম্বর বাইন্ড করুন।</p>
                <TicketButton variant="gold" onClick={() => setSubPage('wallet_bind')} className="w-full text-xs">
                  <CreditCard className="w-4 h-4" />
                  <span>এখনই ওয়ালেট বাইন্ড করুন</span>
                </TicketButton>
              </div>
            ) : (
              <form onSubmit={handleUserWithdrawSubmit} className="bg-[#131C31] border border-slate-800 rounded-2xl p-4 space-y-3.5">
                <div className="bg-[#0B1120] border border-emerald-500/40 rounded-xl p-3 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-emerald-400 font-bold">সিলেক্টেড বাইন্ড ওয়ালেট</span>
                    <p className="text-sm font-bold text-white">{boundWallet.method} • {boundWallet.number}</p>
                  </div>
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs text-slate-300">উইথড্র পরিমাণ লিখুন (৳)</label>
                    <span className="text-[10px] text-amber-400 font-semibold">ব্যালেন্স: ৳{balance.toLocaleString()}</span>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 mb-2">
                    {['200', '300', '500', '1000'].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setWdAmount(amt)}
                        className={`relative overflow-hidden rounded-xl p-0.5 text-xs font-extrabold border transition-all active:scale-95 ${
                          wdAmount === amt
                            ? 'bg-amber-500/25 border-amber-400 text-amber-300 shadow'
                            : 'bg-[#0B1120] border-slate-800 text-slate-400'
                        }`}
                      >
                        <div className="border border-dashed border-current/20 rounded-[10px] py-1.5">৳{amt}</div>
                      </button>
                    ))}
                  </div>

                  <input
                    type="number"
                    required
                    min={withdrawConfig.minAmount}
                    max={withdrawConfig.maxAmount}
                    step="100"
                    value={wdAmount}
                    onChange={(e) => setWdAmount(e.target.value)}
                    placeholder="যেমন: 200, 300, 1200, 2000"
                    className="w-full bg-[#0B1120] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white font-bold focus:outline-none focus:border-amber-500"
                  />

                  {/* 8% Withdrawal Fee Breakdown Box */}
                  <div className="mt-2.5 bg-[#0B1120] border border-slate-800 rounded-xl p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-slate-400">
                      <span>উইথড্র অ্যামাউন্ট:</span>
                      <span className="font-bold text-white">৳{wdNumericAmount.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center justify-between text-rose-300">
                      <span>উইথড্র ফি (৮%):</span>
                      <span className="font-bold">-৳{wdFeeAmount.toLocaleString()}</span>
                    </div>
                    <div className="border-t border-dashed border-slate-800 pt-1.5 flex items-center justify-between text-emerald-400 font-extrabold">
                      <span>আপনি হাতে পাবেন (Net):</span>
                      <span className="text-sm">৳{wdNetReceivable.toLocaleString()}</span>
                    </div>
                  </div>

                  {wdAmount && (Number(wdAmount) < 200 || Number(wdAmount) % 100 !== 0) && (
                    <p className="text-[11px] text-rose-400 mt-1.5 font-semibold">
                      * সর্বনিম্ন ৳২০০ এবং ১০০ এর গুণিতক হতে হবে (যেমন: ২০০, ৩০০, ৪০০, ১২০০, ২০০০)
                    </p>
                  )}
                </div>

                <div>
                  <label className="text-xs text-slate-300 block mb-1">উইথড্র পিন (Withdraw PIN)</label>
                  <input
                    type="password"
                    required
                    maxLength={6}
                    value={wdPinInput}
                    onChange={(e) => setWdPinInput(e.target.value)}
                    placeholder="আপনার পিন দিন"
                    className="w-full bg-[#0B1120] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
                  />
                </div>

                <TicketButton
                  type="submit"
                  variant="gold"
                  disabled={!isWithdrawOpenNow() || Number(wdAmount) < 200 || Number(wdAmount) % 100 !== 0}
                  className="w-full text-sm"
                >
                  <ArrowUpRight className="w-4 h-4" />
                  <span>উইথড্র কনফার্ম করুন</span>
                </TicketButton>
              </form>
            )}
          </div>
        )}

        {/* CATEGORIZED HISTORY PAGE */}
        {subPage === 'history' && (
          <div className="space-y-3">
            {/* Category Filter Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {[
                { id: 'all', label: 'সব হিসাব', count: historyList.length },
                { id: 'deposit', label: 'ডিপোজিট', count: historyList.filter((i) => i.type === 'deposit').length },
                { id: 'withdraw', label: 'উইথড্র', count: historyList.filter((i) => i.type === 'withdraw').length },
                { id: 'ticket', label: 'টিকিট', count: historyList.filter((i) => i.type === 'ticket').length },
                { id: 'scratch', label: 'স্ক্র্যাচ', count: historyList.filter((i) => i.type === 'scratch').length },
                { id: 'bonus', label: 'বোনাস/স্পিন', count: historyList.filter((i) => i.type === 'bonus').length }
              ].map((cat) => {
                const active = historyFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setHistoryFilter(cat.id)}
                    className={`shrink-0 px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition-all active:scale-95 flex items-center gap-1.5 ${
                      active
                        ? 'bg-gradient-to-r from-amber-300 to-amber-500 text-slate-950 border-amber-200 shadow-md shadow-amber-500/20'
                        : 'bg-[#131C31] text-slate-300 border-slate-800 hover:border-amber-500/40'
                    }`}
                  >
                    <span>{cat.label}</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black ${
                      active ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}>
                      {cat.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {filteredHistory.length === 0 ? (
              <div className="bg-[#131C31] border border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-400">
                এই ক্যাটাগরিতে কোনো লেনদেন পাওয়া যায়নি।
              </div>
            ) : (
              filteredHistory.map((h) => {
                const meta = historyMeta[h.type] || historyMeta.bonus;
                const CatIcon = meta.icon;
                return (
                  <div key={h.id} className="bg-[#131C31] border border-slate-800 rounded-2xl p-3 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-xl ${meta.iconBg} flex items-center justify-center shrink-0`}>
                        <CatIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className={`text-[9px] px-2 py-0.5 rounded-md border font-extrabold ${meta.badge}`}>
                            {meta.label}
                          </span>
                          <span className="text-[10px] text-slate-400">{h.time}</span>
                        </div>
                        <p className="text-xs font-bold text-white truncate">{h.title}</p>
                      </div>
                    </div>
                    <span className={`text-xs font-black px-2.5 py-1 rounded-xl shrink-0 ${
                      h.isPlus ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' : 'bg-rose-500/15 text-rose-400 border border-rose-500/25'
                    }`}>
                      {h.isPlus ? '+' : '-'}৳{h.amount}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        )}

        {subPage === 'info' && (
          <div className="bg-[#131C31] border border-slate-800 rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-bold text-amber-400">রেজিস্ট্রেশন অ্যাকাউন্ট তথ্য</h3>
            <div className="bg-[#0B1120] rounded-xl p-3 space-y-2.5 text-xs">
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-400">পূর্ণ নাম:</span>
                <span className="font-bold text-white">{userProfile.name}</span>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-400">রেফার কোড:</span>
                <span className="font-mono font-bold tracking-widest text-white">{userProfile.referCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">জিমেইল:</span>
                <span className="font-bold text-amber-300">{userProfile.email}</span>
              </div>
            </div>
          </div>
        )}

        {subPage === 'wallet_bind' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (bindNumber.length < 11) {
                notify('সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন', 'error');
                return;
              }
              try {
                const data = await authRequest('/api/auth/wallets', { method: bindMethod, number: bindNumber, pin: bindPinCheck });
                setBoundWallets(data.wallets); setBoundWallet(data.wallets[0] || null);
                setBindNumber(''); setBindPinCheck('');
                notify(`${bindMethod} ওয়ালেট সফলভাবে বাইন্ড হয়েছে!`);
                setSubPage(null);
              } catch (error) { notify((error as Error).message, 'error'); }
            }}
            className="bg-[#131C31] border border-slate-800 rounded-2xl p-4 space-y-3.5"
          >
            <div>
              <label className="text-xs text-slate-300 block mb-1.5">ওয়ালেট নির্বাচন করুন</label>
              <div className="grid grid-cols-2 gap-2.5">
                {['bKash', 'Nagad'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setBindMethod(m)}
                    className={`relative overflow-hidden rounded-2xl p-1 text-xs font-extrabold border transition-all active:scale-95 ${
                      bindMethod === m
                        ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-200 shadow-md shadow-amber-500/25'
                        : 'bg-gradient-to-b from-[#16213A] to-[#11192C] text-slate-300 border-slate-800'
                    }`}
                  >
                    <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#0B1120] z-10" />
                    <span className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#0B1120] z-10" />
                    <div className="border border-dashed border-current/25 rounded-[12px] py-2">{m}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1">ওয়ালেট মোবাইল নম্বর</label>
              <input
                type="tel"
                required
                maxLength={11}
                value={bindNumber}
                onChange={(e) => setBindNumber(e.target.value.replace(/\D/g, ''))}
                placeholder="01XXXXXXXXX"
                className="w-full bg-[#0B1120] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1">উইথড্র পিন দিন</label>
              <input
                type="password"
                required
                maxLength={6}
                value={bindPinCheck}
                onChange={(e) => setBindPinCheck(e.target.value)}
                placeholder="আপনার বর্তমান উইথড্র পিন"
                className="w-full bg-[#0B1120] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <TicketButton type="submit" variant="gold" className="w-full text-sm">
              <CheckCircle2 className="w-4 h-4" />
              <span>ওয়ালেট কনফার্ম করুন</span>
            </TicketButton>
          </form>
        )}

        {subPage === 'withdraw_pin' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (newPinVal.length < 4 || newPinVal.length > 6 || newPinVal !== confirmPinVal) {
                notify('নতুন পিন কমপক্ষে ৪ সংখ্যার দিন এবং দুটি ঘর মেলান', 'error');
                return;
              }
              try {
                await authRequest('/api/auth/withdraw-pin', { currentPin: oldPinVal, newPin: newPinVal, confirmPin: confirmPinVal });
                setUserProfile((p) => ({ ...p, hasWithdrawPin: true }));
                setOldPinVal(''); setNewPinVal(''); setConfirmPinVal('');
                notify('উইথড্র পিন সফলভাবে সংরক্ষণ হয়েছে!');
                setSubPage(null);
              } catch (error) { notify((error as Error).message, 'error'); }
            }}
            className="bg-[#131C31] border border-slate-800 rounded-2xl p-4 space-y-3.5"
          >
            {userProfile.hasWithdrawPin && <div>
                <label className="text-xs text-slate-300 block mb-1">বর্তমান উইথড্র পিন</label>
                <input type="password" required maxLength={6} value={oldPinVal} onChange={(e) => setOldPinVal(e.target.value.replace(/\D/g, ''))} placeholder="বর্তমান পিন দিন" className="w-full bg-[#0B1120] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white" />
              </div>}
            <div>
              <label className="text-xs text-slate-300 block mb-1">নতুন উইথড্র পিন (৪-৬ সংখ্যা)</label>
              <input
                type="password"
                required
                maxLength={6}
                value={newPinVal}
                onChange={(e) => setNewPinVal(e.target.value.replace(/\D/g, ''))}
                placeholder="নতুন পিন দিন"
                className="w-full bg-[#0B1120] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-300 block mb-1">পুনরায় নতুন পিন দিন</label>
              <input
                type="password"
                required
                maxLength={6}
                value={confirmPinVal}
                onChange={(e) => setConfirmPinVal(e.target.value.replace(/\D/g, ''))}
                placeholder="পুনরায় নতুন পিন দিন"
                className="w-full bg-[#0B1120] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <TicketButton type="submit" variant="emerald" className="w-full text-sm">
              <KeyRound className="w-4 h-4" />
              <span>{userProfile.hasWithdrawPin ? 'উইথড্র পিন পরিবর্তন করুন' : 'উইথড্র পিন সেট করুন'}</span>
            </TicketButton>
          </form>
        )}

        {subPage === 'reset_pass' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (oldPassVal !== userProfile.password) {
                notify('আগের পাসওয়ার্ড সঠিক নয়', 'error');
                return;
              }
              if (!newPassVal || newPassVal !== confirmNewPassVal) {
                notify('নতুন পাসওয়ার্ড দুটি মেলেনি', 'error');
                return;
              }
              setUserProfile((p) => ({ ...p, password: newPassVal }));
              setOldPassVal('');
              setNewPassVal('');
              setConfirmNewPassVal('');
              notify('লগইন পাসওয়ার্ড পরিবর্তন হয়েছে!');
              setSubPage(null);
            }}
            className="bg-[#131C31] border border-slate-800 rounded-2xl p-4 space-y-3.5"
          >
            <div>
              <label className="text-xs text-slate-300 block mb-1">আগের পাসওয়ার্ড</label>
              <input
                type="password"
                required
                value={oldPassVal}
                onChange={(e) => setOldPassVal(e.target.value)}
                className="w-full bg-[#0B1120] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-300 block mb-1">নতুন পাসওয়ার্ড</label>
              <input
                type="password"
                required
                value={newPassVal}
                onChange={(e) => setNewPassVal(e.target.value)}
                className="w-full bg-[#0B1120] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-300 block mb-1">পুনরায় নতুন পাসওয়ার্ড</label>
              <input
                type="password"
                required
                value={confirmNewPassVal}
                onChange={(e) => setConfirmNewPassVal(e.target.value)}
                className="w-full bg-[#0B1120] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <TicketButton type="submit" variant="gold" className="w-full text-sm">
              <Lock className="w-4 h-4" />
              <span>পাসওয়ার্ড আপডেট করুন</span>
            </TicketButton>
          </form>
        )}

        {subPage === 'refer_bonus' && (
          <div className="space-y-3">
            <div className="bg-gradient-to-r from-amber-500/20 to-yellow-600/10 border border-amber-500/40 rounded-2xl p-3.5 text-xs">
              <p className="font-bold text-amber-300">শর্তাবলি: শুধুমাত্র টিকিট ক্রয়কারী অ্যাক্টিভ রেফার মেম্বাররাই গণনা হবে।</p>
              <p className="text-slate-300 mt-1">
                আপনার বর্তমান অ্যাক্টিভ: <strong>Lvl-1 ({referralLevelsData[1].active})</strong> • <strong>Lvl-2 ({referralLevelsData[2].active})</strong> • <strong>Lvl-3 ({referralLevelsData[3].active})</strong>
              </p>
            </div>

            {referMilestones.map((m) => {
              const isClaimed = claimedReferMilestones.includes(m.id);
              const isEligible =
                referralLevelsData[1].active >= m.reqLvl1 &&
                referralLevelsData[2].active >= m.reqLvl2 &&
                referralLevelsData[3].active >= m.reqLvl3;

              return (
                <div key={m.id} className="bg-[#131C31] border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-white">{m.title}</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {m.reqLvl1}টি Lvl-1 {m.reqLvl2 > 0 ? `+ ${m.reqLvl2}টি Lvl-2` : ''} {m.reqLvl3 > 0 ? `+ ${m.reqLvl3}টি Lvl-3` : ''} অ্যাক্টিভ
                    </p>
                    <span className="text-sm font-black text-amber-400 mt-1 block">বোনাস: ৳{m.reward.toLocaleString()}</span>
                  </div>

                  {isClaimed ? (
                    <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-extrabold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> ক্লেইমড
                    </span>
                  ) : (
                    <TicketButton
                      variant={isEligible ? 'emerald' : 'dark'}
                      disabled={!isEligible}
                      onClick={() => {
                        const reqSummary = `${m.reqLvl1}টি Lvl-1 ${m.reqLvl2 > 0 ? `+ ${m.reqLvl2}টি Lvl-2` : ''} ${m.reqLvl3 > 0 ? `+ ${m.reqLvl3}টি Lvl-3` : ''} অ্যাক্টিভ`;
                        setClaimedReferMilestones((prev) => [...prev, m.id]);
                        setBalance((b) => b + m.reward);
                        setHistoryList((prev) => [
                          { id: 'h-' + Date.now(), type: 'bonus', title: m.title, amount: m.reward, isPlus: true, time: 'এইমাত্র' },
                          ...prev
                        ]);
                        setSalaryPopUp({
                          id: Date.now(),
                          title: m.title,
                          requirement: reqSummary,
                          reward: m.reward
                        });
                        notify(`+৳${m.reward} রেফার বোনাস ক্লেইম হয়েছে!`);
                      }}
                      className="text-xs shrink-0"
                    >
                      {isEligible && <Sparkles className="w-3.5 h-3.5" />}
                      <span>{isEligible ? 'ক্লেইম' : 'অসম্পূর্ণ'}</span>
                    </TicketButton>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {subPage === 'daily_target' && (
          <div className="space-y-3">
            <div className="bg-[#131C31] border border-amber-500/40 rounded-2xl p-3.5 flex items-center justify-between">
              <div>
                <span className="text-[11px] text-slate-400">আজকের অ্যাক্টিভ Lvl-1 রেফার</span>
                <p className="text-lg font-black text-emerald-400">{dailyActiveLvl1Count} জন</p>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-amber-400 block">রিসেট কাউন্টডাউন</span>
                <span className="font-mono text-sm font-bold text-white">{dailyResetFormatted}</span>
              </div>
            </div>

            {dailyTargets.map((dt) => {
              const isClaimed = claimedDailyTargets.includes(dt.id);
              const isEligible = dailyActiveLvl1Count >= dt.reqActiveLvl1;

              return (
                <div key={dt.id} className="bg-[#131C31] border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-white">Lvl-1 এ {dt.reqActiveLvl1}টি অ্যাক্টিভ রেফার</h4>
                    <p className="text-xs font-extrabold text-amber-400 mt-1">
                      🎁 {dt.spins}টি স্পিন + ৳{dt.cash} ক্যাশ
                    </p>
                  </div>

                  {isClaimed ? (
                    <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-extrabold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> সম্পন্ন
                    </span>
                  ) : (
                    <TicketButton
                      variant={isEligible ? 'gold' : 'dark'}
                      disabled={!isEligible}
                      onClick={() => {
                        setClaimedDailyTargets((prev) => [...prev, dt.id]);
                        setSpinsAvailable((s) => s + dt.spins);
                        setBalance((b) => b + dt.cash);
                        setHistoryList((prev) => [
                          { id: 'h-' + Date.now(), type: 'bonus', title: `ডেইলি টার্গেট (${dt.reqActiveLvl1} রেফার)`, amount: dt.cash, isPlus: true, time: 'এইমাত্র' },
                          ...prev
                        ]);
                        setDailyTargetPopUp({
                          id: Date.now(),
                          title: `ডেইলি টার্গেট (${dt.reqActiveLvl1}টি অ্যাক্টিভ রেফার)`,
                          spins: dt.spins,
                          cash: dt.cash
                        });
                        notify(`${dt.spins}টি স্পিন ও +৳${dt.cash} যোগ হয়েছে!`);
                      }}
                      className="text-xs shrink-0"
                    >
                      {isEligible && <Sparkles className="w-3.5 h-3.5" />}
                      <span>{isEligible ? 'ক্লেইম' : 'বাকি আছে'}</span>
                    </TicketButton>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {subPage === 'support' && (
          <div className="bg-[#131C31] border border-slate-800 rounded-2xl p-5 text-center space-y-3">
            <Headphones className="w-10 h-10 text-amber-400 mx-auto" />
            <h3 className="text-sm font-bold text-white">২৪/৭ লাইভ হেল্প ডেস্ক</h3>
            <p className="text-xs text-slate-400">ডিপোজিট, উইথড্র বা যেকোনো সহায়তার জন্য সরাসরি টেলিগ্রামে যোগাযোগ করুন।</p>
            <TicketButton variant="gold" onClick={() => notify('সাপোর্ট চ্যানেল কানেক্ট হচ্ছে...')} className="w-full text-xs">
              <Headphones className="w-4 h-4" />
              <span>টেলিগ্রাম সাপোর্ট (@TixHubSupport)</span>
            </TicketButton>
          </div>
        )}

        {/* ==================== 5 MAIN DOCK TABS ==================== */}
        {!subPage && activeTab === 'hub' && (
          <div className="space-y-4">
            {/* 6-Slide Auto-Rotating Promotional Hero Banner */}
            <div
              onClick={activeBanner.action}
              className={`relative rounded-2xl border ${activeBanner.border} bg-gradient-to-br ${activeBanner.grad} p-4 cursor-pointer overflow-hidden transition-all duration-500 shadow-xl`}
            >
              <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120]" />
              <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120]" />

              <div className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className={`text-[10px] font-black tracking-wider px-2.5 py-0.5 rounded-full ${activeBanner.badgeBg}`}>
                      {activeBanner.tag}
                    </span>
                    <span className="text-[10px] text-slate-300 font-mono">
                      {bannerIndex + 1}/{hubBanners.length}
                    </span>
                  </div>
                  <h2 className="text-base font-black text-white leading-snug">{activeBanner.title}</h2>
                  <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">{activeBanner.sub}</p>
                  <div className="mt-3 flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-3 py-1 rounded-xl ${activeBanner.badgeBg} shadow`}>
                      {activeBanner.cta} <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>

                <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${activeBanner.iconBg} flex items-center justify-center shrink-0 shadow-lg border border-white/20`}>
                  <BannerIcon className="w-8 h-8" />
                </div>
              </div>

              <div className="flex items-center gap-1.5 mt-3">
                {hubBanners.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setBannerIndex(i); }}
                    className={`h-1.5 rounded-full transition-all ${
                      i === bannerIndex ? 'w-6 bg-amber-400' : 'w-1.5 bg-slate-600'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Quick Action Menu */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-amber-400">কুইক অ্যাকশন মেনু</span>
                <span className="text-[10px] text-slate-400">ওয়ান-ট্যাপ সার্ভিস</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  {
                    title: 'TOP-UP',
                    sub: 'টাকা যোগ',
                    icon: Wallet,
                    iconBox: 'bg-gradient-to-br from-emerald-300 to-teal-500 text-slate-950 shadow-emerald-500/25',
                    cardBg: 'from-emerald-500/15 via-[#16213A] to-[#11192C] border-emerald-500/35 hover:border-emerald-400',
                    subColor: 'text-emerald-400',
                    // Same as the profile/fund page deposit button: open the
                    // cPanel deposit site logged in as this user (bridge login).
                    onClick: handleDepositBridge
                  },
                  {
                    title: 'WITHDRAW',
                    sub: 'উত্তোলন',
                    icon: ArrowUpRight,
                    iconBox: 'bg-gradient-to-br from-rose-400 to-red-500 text-white shadow-rose-500/25',
                    cardBg: 'from-rose-500/15 via-[#16213A] to-[#11192C] border-rose-500/35 hover:border-rose-400',
                    subColor: 'text-rose-400',
                    onClick: () => setSubPage('withdraw')
                  },
                  {
                    title: 'REFER 2 EARN',
                    sub: '৫%-৩%-১%',
                    icon: Users,
                    iconBox: 'bg-gradient-to-br from-sky-300 to-blue-500 text-slate-950 shadow-sky-500/25',
                    cardBg: 'from-sky-500/15 via-[#16213A] to-[#11192C] border-sky-500/35 hover:border-sky-400',
                    subColor: 'text-sky-400',
                    onClick: () => setActiveTab('refer')
                  }
                ].map((act) => {
                  const IconComp = act.icon;
                  return (
                    <button
                      key={act.title}
                      type="button"
                      onClick={act.onClick}
                      className={`relative overflow-hidden bg-gradient-to-b ${act.cardBg} border rounded-2xl p-1 transition-all active:scale-95`}
                    >
                      <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#0B1120] border border-slate-800 z-10" />
                      <span className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#0B1120] border border-slate-800 z-10" />
                      <div className="border border-dashed border-white/15 rounded-[13px] py-2.5 px-2 flex flex-col items-center gap-1 relative z-10">
                        <div className={`w-9 h-9 rounded-xl ${act.iconBox} flex items-center justify-center shadow-md`}>
                          <IconComp className="w-4 h-4" />
                        </div>
                        <span className="text-[11px] font-black text-white tracking-tight">{act.title}</span>
                        <span className={`text-[10px] font-bold ${act.subColor}`}>{act.sub}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Single Center Spin to Win Jackpot Ticket Card */}
            <div
              onClick={() => setSubPage('spin')}
              className="relative overflow-hidden bg-gradient-to-r from-amber-500/20 via-[#18233E] to-[#131C31] border border-amber-400/50 hover:border-amber-300 rounded-2xl p-1 cursor-pointer transition-all active:scale-[0.98]"
            >
              <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120] border border-amber-400/50 z-10" />
              <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120] border border-amber-400/50 z-10" />
              <div className="border border-dashed border-amber-300/25 rounded-[13px] p-3 flex items-center justify-between relative z-10">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-300 to-yellow-600 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/25">
                    <Zap className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-amber-300">SPIN TO WIN JACKPOT</span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                        {spinsAvailable} স্পিন বাকি
                      </span>
                    </div>
                    <p className="text-xs text-white font-semibold mt-0.5">প্রতি স্পিনে জিতুন ৳৫ থেকে ৳১০০ ক্যাশ!</p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-amber-300" />
              </div>
            </div>

            {/* 2x2 Account & Earnings Summary */}
            <div>
              <h3 className="text-xs font-bold text-amber-400 mb-2">আপনার অ্যাকাউন্ট ও আয়ের হিসাব</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-[#131C31] border border-slate-800 rounded-2xl p-3.5">
                  <div className="flex items-center justify-between text-slate-400 text-[11px]">
                    <span>মোট কেনা কার্ড</span>
                    <Ticket className="w-4 h-4 text-amber-400" />
                  </div>
                  <p className="text-lg font-black text-white mt-1">{ownedCards.length} টি</p>
                  <span className="text-[10px] text-emerald-400">
                    দৈনিক স্ক্র্যাচ আয়: ৳{ownedCards.reduce((s, c) => s + c.dailyReward, 0)}
                  </span>
                </div>

                <div className="bg-[#131C31] border border-slate-800 rounded-2xl p-3.5">
                  <div className="flex items-center justify-between text-slate-400 text-[11px]">
                    <span>মোট স্ক্র্যাচ আয়</span>
                    <Sparkles className="w-4 h-4 text-amber-400" />
                  </div>
                  <p className="text-lg font-black text-amber-400 mt-1">৳{totalScratchEarned}</p>
                  <span className="text-[10px] text-slate-400">প্রতি ২৪ ঘণ্টায় ১ বার</span>
                </div>

                <div className="bg-[#131C31] border border-slate-800 rounded-2xl p-3.5">
                  <div className="flex items-center justify-between text-slate-400 text-[11px]">
                    <span>স্পিন থেকে আয়</span>
                    <Zap className="w-4 h-4 text-purple-400" />
                  </div>
                  <p className="text-lg font-black text-emerald-400 mt-1">৳{totalSpinEarned}</p>
                  <span className="text-[10px] text-slate-400">মোট স্পিন: {spinHistory.length} বার</span>
                </div>

                <div className="bg-[#131C31] border border-slate-800 rounded-2xl p-3.5">
                  <div className="flex items-center justify-between text-slate-400 text-[11px]">
                    <span>অ্যাক্টিভ রেফারেল</span>
                    <Users className="w-4 h-4 text-sky-400" />
                  </div>
                  <p className="text-lg font-black text-sky-400 mt-1">
                    {referralLevelsData[1].active + referralLevelsData[2].active + referralLevelsData[3].active} জন
                  </p>
                  <span className="text-[10px] text-amber-400">Lvl 1-2-3 কমিশন + স্পিন</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {!subPage && activeTab === 'tickets' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                <Ticket className="w-5 h-5 text-amber-400" /> প্রিমিয়াম টিকিট শপ
              </h2>
              <TicketButton variant="emerald" onClick={() => setSubPage('deposit')} className="text-xs">
                <Plus className="w-3.5 h-3.5" />
                <span>টপ-আপ</span>
              </TicketButton>
            </div>

            {ticketPackages.map((pkg) => {
              return (
                <div
                  key={pkg.id}
                  className="bg-[#131C31] border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-12 h-14 rounded-xl bg-gradient-to-br ${pkg.color} border border-white/15 flex flex-col items-center justify-center shrink-0 shadow-md`}>
                      <Ticket className="w-4 h-4 text-amber-300" />
                      <span className="text-[9px] font-black text-white mt-0.5">PASS</span>
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-bold text-white">{pkg.name}</h3>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 font-bold">
                          {pkg.rateText}
                        </span>
                      </div>
                      <p className="text-base font-black text-amber-400 mt-0.5">৳{pkg.price.toLocaleString()}</p>
                      <p className="text-[11px] text-slate-400">
                        প্রতি ২৪ ঘণ্টায় স্ক্র্যাচ রিওয়ার্ড: <strong className="text-emerald-400">৳{pkg.dailyReward}</strong>
                      </p>
                    </div>
                  </div>

                  <TicketButton variant="gold" onClick={() => handleBuyTicket(pkg)} className="text-xs shrink-0">
                    <Ticket className="w-3.5 h-3.5" />
                    <span>কিনুন</span>
                  </TicketButton>
                </div>
              );
            })}
          </div>
        )}

        {!subPage && activeTab === 'scratch' && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-[#131C31] border border-slate-800 rounded-xl p-2.5 text-center">
                <span className="text-[10px] text-slate-400 block">মোট কার্ড</span>
                <strong className="text-sm font-black text-white">{ownedCards.length} টি</strong>
              </div>
              <div className="bg-[#131C31] border border-slate-800 rounded-xl p-2.5 text-center">
                <span className="text-[10px] text-slate-400 block">স্ক্র্যাচ রেডি</span>
                <strong className="text-sm font-black text-emerald-400">{readyScratchCount} টি</strong>
              </div>
              <div className="bg-[#131C31] border border-slate-800 rounded-xl p-2.5 text-center">
                <span className="text-[10px] text-slate-400 block">মোট আয়</span>
                <strong className="text-sm font-black text-amber-400">৳{totalScratchEarned}</strong>
              </div>
            </div>

            {ownedCards.map((card) => (
              <div key={card.id} className="bg-[#131C31] border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
                      <Ticket className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-xs font-bold text-white">{card.name}</h4>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                          ৳{card.price.toLocaleString()}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        মোট আয়: <strong className="text-emerald-400">৳{card.totalEarned}</strong> ({card.scratchCount} বার)
                      </p>
                    </div>
                  </div>
                </div>

                <ScratchCardCanvas card={card} onComplete={handleScratchComplete} now={now} />
              </div>
            ))}
          </div>
        )}

        {!subPage && activeTab === 'refer' && (
          <div className="space-y-3.5">
            {/* TOP BANNER 1: Ultra-Premium Luxury Refer & Earn Royal Ticket Card */}
            <div className="relative overflow-hidden rounded-3xl p-[1.5px] bg-gradient-to-r from-amber-400/70 via-indigo-400/40 to-amber-500/70 shadow-[0_14px_34px_rgba(30,27,75,0.65)]">
              <div className="relative rounded-[22px] bg-gradient-to-br from-[#1B2252] via-[#262B6E] to-[#111638] p-4 overflow-hidden">
                <div className="pointer-events-none absolute -top-12 -right-10 w-36 h-36 rounded-full bg-amber-400/20 blur-2xl" />
                <div className="pointer-events-none absolute -bottom-12 -left-10 w-32 h-32 rounded-full bg-sky-400/15 blur-2xl" />

                <span className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#0B1120] border border-amber-400/50 z-10" />
                <span className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#0B1120] border border-amber-400/50 z-10" />

                <div className="flex items-center justify-between gap-3 relative z-10">
                  <div className="flex-1">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400/25 to-yellow-500/10 border border-amber-400/45 text-[10px] font-black tracking-wider text-amber-300">
                      <Crown className="w-3 h-3 text-amber-400" />
                      <span>TIXHUB ROYAL PARTNER</span>
                    </div>
                    <h2 className="text-[17px] font-black text-white mt-2 leading-snug tracking-tight">
                      Lvl 1-2-3 টিকিট ক্রয়ে <span className="text-amber-300">৫%-৩%-১%</span> + স্পিন!
                    </h2>
                    <p className="text-[11px] text-indigo-100/85 mt-1 leading-relaxed">
                      লেভেল ১, ২ অথবা ৩ এর যেকোনো মেম্বার টিকিট কিনলেই পাবেন কমিশন + ফ্রি স্পিন!
                    </p>
                  </div>

                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-b from-amber-300/20 to-amber-600/10 border border-amber-400/45 p-1.5 flex items-center justify-center shrink-0 shadow-inner">
                    <svg viewBox="0 0 88 88" className="w-full h-full drop-shadow-[0_6px_12px_rgba(245,158,11,0.4)]">
                      <defs>
                        <linearGradient id="goldCoin3d" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#FEF08A" />
                          <stop offset="45%" stopColor="#F59E0B" />
                          <stop offset="100%" stopColor="#B45309" />
                        </linearGradient>
                        <linearGradient id="ringGlow" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#FDE68A" />
                          <stop offset="100%" stopColor="#D97706" />
                        </linearGradient>
                      </defs>
                      <circle cx="44" cy="44" r="36" fill="none" stroke="url(#ringGlow)" strokeWidth="1.5" strokeDasharray="4 3" opacity="0.7" />
                      <circle cx="44" cy="44" r="24" fill="url(#goldCoin3d)" />
                      <circle cx="44" cy="44" r="19" fill="none" stroke="#78350F" strokeWidth="1.5" opacity="0.55" />
                      <path d="M33 49 L35 38 L41 43 L44 36 L47 43 L53 38 L55 49 Z" fill="#0F172A" />
                      <rect x="33" y="51" width="22" height="3" rx="1.5" fill="#0F172A" />
                      <circle cx="17" cy="24" r="6" fill="url(#goldCoin3d)" />
                      <text x="17" y="26.5" fontSize="7" fontWeight="900" fill="#0F172A" textAnchor="middle">৳</text>
                      <circle cx="71" cy="63" r="6.5" fill="url(#goldCoin3d)" />
                      <text x="71" y="65.5" fontSize="7.5" fontWeight="900" fill="#0F172A" textAnchor="middle">%</text>
                    </svg>
                  </div>
                </div>
              </div>
            </div>

            {/* TOP BANNER 2: Inspirational Referral Network & Growth Banner */}
            <div className="relative overflow-hidden rounded-3xl p-[1.5px] bg-gradient-to-r from-sky-400/65 via-indigo-400/50 to-purple-500/65 shadow-[0_12px_28px_rgba(2,6,23,0.65)]">
              <div className="relative rounded-[22px] bg-gradient-to-br from-[#0F1B33] via-[#192347] to-[#131733] p-4 flex items-center justify-between gap-3 overflow-hidden">
                <div className="pointer-events-none absolute -right-6 -bottom-6 w-36 h-36 bg-sky-400/15 rounded-full blur-2xl" />
                <div className="pointer-events-none absolute -left-6 -top-6 w-28 h-28 bg-purple-400/15 rounded-full blur-2xl" />

                <div className="flex-1 relative z-10">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/40 text-[10px] font-extrabold text-sky-300">
                    <Users className="w-3 h-3 text-sky-400" />
                    <span>BUILD YOUR TEAM • GROW TOGETHER</span>
                  </div>
                  <h3 className="text-[15px] font-black text-white mt-1.5 leading-snug">
                    সফলতা একার নয়, টিম নিয়েই এগিয়ে চলুন!
                  </h3>
                  <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                    আপনার প্রতিটি শেয়ার নতুন একজনের আয়ের পথ খুলে দেয়—শক্তিশালী নেটওয়ার্ক গড়ুন, প্রতিদিন প্যাসিভ ইনকাম উপভোগ করুন।
                  </p>
                </div>

                <div className="w-24 h-24 rounded-2xl bg-gradient-to-b from-[#1A294B] to-[#0B1120] border border-sky-400/35 flex items-center justify-center shrink-0 relative overflow-hidden shadow-lg">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(56,189,248,0.28),transparent_70%)]" />
                  <svg viewBox="0 0 96 96" className="w-22 h-22 relative z-10">
                    <defs>
                      <linearGradient id="leaderPeakGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#38BDF8" />
                        <stop offset="50%" stopColor="#6366F1" />
                        <stop offset="100%" stopColor="#A855F7" />
                      </linearGradient>
                      <linearGradient id="starBeaconGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#FEF08A" />
                        <stop offset="100%" stopColor="#F59E0B" />
                      </linearGradient>
                    </defs>

                    <rect x="14" y="62" width="18" height="20" rx="4" fill="#1E3A8A" stroke="#38BDF8" strokeWidth="1" />
                    <rect x="39" y="50" width="18" height="32" rx="4" fill="#312E81" stroke="#818CF8" strokeWidth="1" />
                    <rect x="64" y="38" width="18" height="44" rx="4" fill="url(#leaderPeakGrad)" stroke="#E0E7FF" strokeWidth="1.2" />

                    <circle cx="23" cy="52" r="5.5" fill="#7DD3FC" />
                    <circle cx="48" cy="40" r="6" fill="#A5B4FC" />
                    <circle cx="73" cy="27" r="7" fill="url(#starBeaconGrad)" stroke="#FFFBEB" strokeWidth="1.2" />

                    <path d="M23 43 Q46 28 65 23" fill="none" stroke="#FDE047" strokeWidth="2" strokeDasharray="3 2" strokeLinecap="round" />
                    <polygon points="68,22 61,20 63,26" fill="#FDE047" />

                    <path d="M73 10 L74.5 14 L78.5 15.5 L74.5 17 L73 21 L71.5 17 L67.5 15.5 L71.5 14 Z" fill="#FDE047" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Refer Code Ticket Box */}
            <div className="bg-[#131C31] border border-slate-800 rounded-2xl p-3.5">
              <span className="text-[11px] text-slate-400 block mb-1.5">আপনার রেফার কোড</span>
              <div className="bg-[#0B1120] border border-slate-800 rounded-xl px-3.5 py-2 flex items-center justify-between">
                <span className="font-mono text-sm font-black tracking-widest text-amber-300">{userProfile.referCode}</span>
                <TicketButton
                  variant="dark"
                  onClick={() => { navigator.clipboard?.writeText(userProfile.referCode); notify('রেফার কোড কপি হয়েছে!'); }}
                  className="text-xs"
                >
                  <Copy className="w-3.5 h-3.5 text-amber-400" /> কোড কপি
                </TicketButton>
              </div>
            </div>

            {/* Refer Link Ticket Box */}
            <div className="bg-[#131C31] border border-slate-800 rounded-2xl p-3.5">
              <span className="text-[11px] text-slate-400 block mb-1.5">আপনার রেফার লিংক</span>
              <div className="bg-[#0B1120] border border-slate-800 rounded-xl px-3.5 py-2 flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-slate-300 truncate">
                  https://tixhub.win/ref/{userProfile.referCode}
                </span>
                <TicketButton
                  variant="gold"
                  onClick={() => { navigator.clipboard?.writeText(`https://tixhub.win/ref/${userProfile.referCode}`); notify('রেফার লিংক কপি হয়েছে!'); }}
                  className="text-xs shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" /> লিংক কপি
                </TicketButton>
              </div>
            </div>

            {/* Single-Level Selector Tabs */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { lvl: 1, rate: '5% + Spin' },
                { lvl: 2, rate: '3% + Spin' },
                { lvl: 3, rate: '1% + Spin' }
              ].map((item) => {
                const active = selectedReferLevel === item.lvl;
                return (
                  <button
                    key={item.lvl}
                    onClick={() => setSelectedReferLevel(item.lvl)}
                    className={`relative overflow-hidden rounded-2xl p-1 border text-center transition-all active:scale-95 ${
                      active
                        ? 'bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-slate-950 border-amber-200 font-black shadow-lg shadow-amber-500/25'
                        : 'bg-gradient-to-b from-[#16213A] to-[#11192C] text-slate-300 border-slate-800 font-bold hover:border-amber-500/40'
                    }`}
                  >
                    <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#0B1120] z-10" />
                    <span className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#0B1120] z-10" />
                    <div className="border border-dashed border-current/25 rounded-[12px] py-2 relative z-10">
                      <span className="text-[11px] block">Level {item.lvl}</span>
                      <span className="text-xs">{item.rate}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Level Stats */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-[#131C31] border border-slate-800 rounded-xl p-2.5 text-center">
                <span className="text-[10px] text-slate-400 block">মোট রেফার</span>
                <strong className="text-sm font-black text-white">{currentLvlData.total} জন</strong>
              </div>
              <div className="bg-[#131C31] border border-slate-800 rounded-xl p-2.5 text-center">
                <span className="text-[10px] text-slate-400 block">টিকিট অ্যাক্টিভ</span>
                <strong className="text-sm font-black text-emerald-400">{currentLvlData.active} জন</strong>
              </div>
              <div className="bg-[#131C31] border border-slate-800 rounded-xl p-2.5 text-center">
                <span className="text-[10px] text-slate-400 block">কমিশন আয়</span>
                <strong className="text-sm font-black text-amber-400">৳{currentLvlData.commission}</strong>
              </div>
            </div>

            {/* Selected Level Member List */}
            <div className="bg-[#131C31] border border-slate-800 rounded-2xl p-3.5 space-y-2">
              <h4 className="text-xs font-bold text-slate-300">
                Level {selectedReferLevel} মেম্বার ({currentLvlData.members.length})
              </h4>
              {currentLvlData.members.map((m, idx) => (
                <div key={idx} className="bg-[#0B1120] rounded-xl px-3 py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-white">{m.name}</p>
                    <span className="text-[10px] text-slate-400">{m.phone} • {m.time}</span>
                  </div>
                  <div className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-bold">
                        {m.status}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 text-[10px] font-bold">
                        +{m.spinsEarned || 1} স্পিন
                      </span>
                    </div>
                    <span className="text-xs font-black text-amber-400 mt-0.5 block">+৳{m.earned}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {!subPage && activeTab === 'fund' && (
          <div className="space-y-3.5">
            {/* Premium Luxury Wallet Balance Card */}
            <div className="relative overflow-hidden rounded-3xl p-[1.5px] bg-gradient-to-r from-amber-400/70 via-slate-600/40 to-emerald-400/60 shadow-[0_14px_34px_rgba(2,6,23,0.75)]">
              <div className="relative rounded-[22px] bg-gradient-to-br from-[#192646] via-[#121B33] to-[#0B1222] p-4 overflow-hidden">
                <div className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full bg-amber-400/15 blur-2xl" />
                <div className="pointer-events-none absolute -bottom-12 -left-12 w-36 h-36 rounded-full bg-emerald-400/15 blur-2xl" />

                <span className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#0B1120] border border-amber-400/40 z-10" />
                <span className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#0B1120] border border-amber-400/40 z-10" />

                <div className="flex items-center justify-between border-b border-dashed border-slate-700/90 pb-3.5 relative z-10">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-[10px] font-bold text-amber-300/90 uppercase tracking-wider mb-1">
                      <Wallet className="w-3.5 h-3.5 text-amber-400" />
                      <span>TixHub Digital Wallet</span>
                    </div>
                    <div className="text-2xl font-black text-white tracking-tight">৳{balance.toLocaleString()}</div>
                  </div>
                  <div className="flex gap-2">
                    <TicketButton variant="emerald" onClick={handleDepositBridge} className="text-xs">
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                      <span>{bridgeLoading ? '...' : 'ডিপোজিট'}</span>
                    </TicketButton>
                    <TicketButton variant="gold" onClick={() => setSubPage('withdraw')} className="text-xs">
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>উইথড্র</span>
                    </TicketButton>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-3 text-center relative z-10">
                  <div>
                    <span className="text-[10px] text-slate-400 block">মোট ডিপোজিট</span>
                    <strong className="text-xs font-extrabold text-emerald-400">৳{totalDeposit.toLocaleString()}</strong>
                  </div>
                  <div className="border-x border-slate-800">
                    <span className="text-[10px] text-slate-400 block">মোট উইথড্র</span>
                    <strong className="text-xs font-extrabold text-rose-400">৳{totalWithdraw.toLocaleString()}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">মোট রিওয়ার্ড আয়</span>
                    <strong className="text-xs font-extrabold text-amber-400">
                      ৳{(totalScratchEarned + totalSpinEarned).toLocaleString()}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Row 1 (Above Refer Bonus): History, Refer, Info — Ticket-Notched Cards */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'হিস্ট্রি', sub: 'সকল হিসাব', icon: Clock, iconBg: 'from-amber-300 to-amber-500 text-slate-950', border: 'border-slate-800 hover:border-amber-500/45', onClick: () => { setHistoryFilter('all'); setSubPage('history'); } },
                { label: 'রেফার', sub: 'টিম ও লিংক', icon: Users, iconBg: 'from-sky-300 to-blue-500 text-slate-950', border: 'border-slate-800 hover:border-sky-500/45', onClick: () => setActiveTab('refer') },
                { label: 'ইনফো', sub: 'প্রোফাইল', icon: UserCheck, iconBg: 'from-emerald-300 to-teal-500 text-slate-950', border: 'border-slate-800 hover:border-emerald-500/45', onClick: () => setSubPage('info') }
              ].map((item) => {
                const IconComp = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className={`relative overflow-hidden bg-gradient-to-b from-[#17233E] to-[#10182B] border ${item.border} rounded-2xl p-1 transition-all active:scale-95 shadow-md`}
                  >
                    <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#0B1120] border border-slate-800 z-10" />
                    <span className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#0B1120] border border-slate-800 z-10" />
                    <div className="border border-dashed border-white/10 rounded-[13px] py-2.5 px-2 flex flex-col items-center justify-center gap-1">
                      <div className={`w-8 h-8 rounded-xl bg-gradient-to-br ${item.iconBg} flex items-center justify-center shadow`}>
                        <IconComp className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-extrabold text-white">{item.label}</span>
                      <span className="text-[10px] text-slate-400">{item.sub}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Premium Illustrated Banner 1: Refer Bonus & Salary Reward */}
            <div
              onClick={() => setSubPage('refer_bonus')}
              className="relative overflow-hidden rounded-3xl p-[1.5px] bg-gradient-to-r from-amber-400/75 via-yellow-500/45 to-amber-600/65 cursor-pointer active:scale-[0.98] transition-transform shadow-[0_10px_28px_rgba(245,158,11,0.18)]"
            >
              <div className="relative rounded-[22px] bg-gradient-to-r from-[#2B1F09] via-[#1B223C] to-[#11192E] p-3.5 flex items-center justify-between gap-3 overflow-hidden">
                <div className="pointer-events-none absolute -right-6 -top-6 w-28 h-28 rounded-full bg-amber-400/20 blur-xl" />
                <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120] border border-amber-400/55 z-10" />
                <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120] border border-amber-400/55 z-10" />

                <div className="flex items-center gap-3 relative z-10">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-600 p-1.5 flex items-center justify-center shrink-0 shadow-lg shadow-amber-500/30">
                    <svg viewBox="0 0 48 48" className="w-full h-full">
                      <path d="M14 10 H34 V20 C34 26 29 30 24 30 C19 30 14 26 14 20 Z" fill="#0F172A" />
                      <path d="M14 13 H10 C8 13 8 20 14 21" fill="none" stroke="#0F172A" strokeWidth="2.5" />
                      <path d="M34 13 H38 C40 13 40 20 34 21" fill="none" stroke="#0F172A" strokeWidth="2.5" />
                      <rect x="21" y="30" width="6" height="6" fill="#0F172A" />
                      <rect x="16" y="36" width="16" height="4" rx="2" fill="#0F172A" />
                      <circle cx="24" cy="19" r="3.5" fill="#FBBF24" />
                    </svg>
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-xs font-black text-amber-300">রেফার বোনাস ও স্যালারি রিওয়ার্ড</h4>
                      <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black">SALARY</span>
                    </div>
                    <p className="text-[11px] text-slate-200 mt-0.5 leading-snug">
                      অ্যাক্টিভ টিম মাইলস্টোনে <strong className="text-amber-300">৳১০,০০০</strong> পর্যন্ত ফিক্সড বোনাস!
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-amber-300 shrink-0 relative z-10" />
              </div>
            </div>

            {/* Premium Illustrated Banner 2: Daily Target Challenge */}
            <div
              onClick={() => setSubPage('daily_target')}
              className="relative overflow-hidden rounded-3xl p-[1.5px] bg-gradient-to-r from-emerald-400/75 via-teal-500/45 to-cyan-500/65 cursor-pointer active:scale-[0.98] transition-transform shadow-[0_10px_28px_rgba(16,185,129,0.18)]"
            >
              <div className="relative rounded-[22px] bg-gradient-to-r from-[#072B24] via-[#13253D] to-[#11192E] p-3.5 flex items-center justify-between gap-3 overflow-hidden">
                <div className="pointer-events-none absolute -right-6 -top-6 w-28 h-28 rounded-full bg-emerald-400/20 blur-xl" />
                <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120] border border-emerald-400/55 z-10" />
                <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120] border border-emerald-400/55 z-10" />

                <div className="flex items-center gap-3 relative z-10">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-300 via-teal-400 to-emerald-600 p-1.5 flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/30">
                    <svg viewBox="0 0 48 48" className="w-full h-full">
                      <circle cx="24" cy="24" r="15" fill="#0F172A" />
                      <circle cx="24" cy="24" r="10" fill="#34D399" />
                      <circle cx="24" cy="24" r="5" fill="#0F172A" />
                      <path d="M35 13 L25 23" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" />
                      <polygon points="35,9 39,13 34,14" fill="#FBBF24" />
                    </svg>
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-xs font-black text-emerald-300">ডেইলি টার্গেট চ্যালেঞ্জ</h4>
                      <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 font-black">24H</span>
                    </div>
                    <p className="text-[11px] text-slate-200 mt-0.5 leading-snug">
                      প্রতিদিন ফ্রি স্পিন + <strong className="text-emerald-300">৳২,৫০০</strong> পর্যন্ত ইনস্ট্যান্ট ক্যাশ!
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-emerald-300 shrink-0 relative z-10" />
              </div>
            </div>

            {/* Security, Support & Logout Banners */}
            <div className="space-y-2.5">
              {[
                {
                  title: `ওয়ালেট বাইন্ড (${boundWallet ? boundWallet.method : 'সেট নেই'})`,
                  sub: boundWallet ? `সংযুক্ত নম্বর: ${boundWallet.number}` : 'bKash বা Nagad নম্বর যুক্ত করুন',
                  tag: boundWallet ? 'VERIFIED' : 'SETUP',
                  tagBg: boundWallet ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300',
                  icon: CreditCard,
                  iconBox: 'from-amber-300 to-amber-500 text-slate-950',
                  cardBg: 'from-[#221E16] via-[#152038] to-[#10182B] border-amber-500/35 hover:border-amber-400',
                  chevron: 'text-amber-400',
                  onClick: () => setSubPage('wallet_bind')
                },
                {
                  title: 'উইথড্র পিন পরিবর্তন',
                  sub: 'রেজিস্ট্রেশনের পিন যাচাই করে নতুন পিন দিন',
                  tag: 'SECURITY',
                  tagBg: 'bg-emerald-500/20 text-emerald-300',
                  icon: KeyRound,
                  iconBox: 'from-emerald-300 to-teal-500 text-slate-950',
                  cardBg: 'from-[#112424] via-[#152038] to-[#10182B] border-emerald-500/35 hover:border-emerald-400',
                  chevron: 'text-emerald-400',
                  onClick: () => setSubPage('withdraw_pin')
                },
                {
                  title: 'লগইন পাসওয়ার্ড রিসেট',
                  sub: 'আপনার অ্যাকাউন্টের পাসওয়ার্ড আপডেট করুন',
                  tag: 'ACCOUNT',
                  tagBg: 'bg-sky-500/20 text-sky-300',
                  icon: Lock,
                  iconBox: 'from-sky-300 to-blue-500 text-slate-950',
                  cardBg: 'from-[#111E33] via-[#152038] to-[#10182B] border-sky-500/35 hover:border-sky-400',
                  chevron: 'text-sky-400',
                  onClick: () => setSubPage('reset_pass')
                },
                {
                  title: 'কাস্টমার সাপোর্ট',
                  sub: '২৪/৭ লাইভ হেল্প ডেস্ক ও টেলিগ্রাম সহায়তা',
                  tag: '24/7 LIVE',
                  tagBg: 'bg-purple-500/20 text-purple-300',
                  icon: Headphones,
                  iconBox: 'from-purple-300 to-indigo-500 text-slate-950',
                  cardBg: 'from-[#1E1533] via-[#152038] to-[#10182B] border-purple-500/35 hover:border-purple-400',
                  chevron: 'text-purple-400',
                  onClick: () => setSubPage('support')
                }
              ].map((item) => {
                const IconComp = item.icon;
                return (
                  <div
                    key={item.title}
                    onClick={item.onClick}
                    className={`relative overflow-hidden bg-gradient-to-r ${item.cardBg} border rounded-2xl p-1 cursor-pointer active:scale-[0.98] transition-all shadow-md`}
                  >
                    <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120] border border-slate-800 z-10" />
                    <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120] border border-slate-800 z-10" />
                    <div className="border border-dashed border-white/10 rounded-[13px] p-3 flex items-center justify-between relative z-10">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${item.iconBox} flex items-center justify-center shrink-0 shadow`}>
                          <IconComp className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <h4 className="text-xs font-extrabold text-white">{item.title}</h4>
                            <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${item.tagBg}`}>{item.tag}</span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">{item.sub}</p>
                        </div>
                      </div>
                      <ChevronRight className={`w-5 h-5 ${item.chevron}`} />
                    </div>
                  </div>
                );
              })}

              {/* Logout Banner */}
              <div
                onClick={() => setShowLogoutModal(true)}
                className="relative overflow-hidden bg-gradient-to-r from-[#2E131D] via-[#1C182E] to-[#111829] border border-rose-500/45 hover:border-rose-400 rounded-2xl p-1 cursor-pointer active:scale-[0.98] transition-all shadow-md"
              >
                <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120] border border-rose-500/45 z-10" />
                <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120] border border-rose-500/45 z-10" />
                <div className="border border-dashed border-rose-400/25 rounded-[13px] p-3 flex items-center justify-between relative z-10">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-400 to-red-600 text-white flex items-center justify-center shrink-0 shadow">
                      <LogOut className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-extrabold text-rose-300">লগ আউট করুন</h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">বর্তমান অ্যাকাউন্ট থেকে নিরাপদে বের হন</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-rose-400" />
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* LOGOUT CONFIRMATION MODAL */}
      {showLogoutModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center px-4">
          <div className="w-full max-w-xs bg-gradient-to-b from-[#17233E] to-[#0E1628] border border-rose-500/45 rounded-3xl p-5 shadow-2xl space-y-4 text-center relative overflow-hidden">
            <span className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120] border border-rose-500/40" />
            <span className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0B1120] border border-rose-500/40" />

            <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-400/40 text-rose-400 flex items-center justify-center mx-auto">
              <LogOut className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-black text-white">লগ আউট করতে চান?</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                আপনি কি নিশ্চিত যে আপনার <strong className="text-amber-300">{userProfile.name}</strong> অ্যাকাউন্ট থেকে লগ আউট করবেন?
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <TicketButton
                variant="dark"
                onClick={() => setShowLogoutModal(false)}
                className="w-full text-xs"
              >
                <span>বাতিল / ফিরে যান</span>
              </TicketButton>

              <TicketButton
                variant="danger"
                onClick={() => {
                  setShowLogoutModal(false);
                  setIsLoggedIn(false);
                  fetch('/api/auth/signout', { method: 'POST' });
                  localStorage.removeItem('tixhub_active_tab');
                  localStorage.removeItem('tixhub_sub_page');
                  notify('সফলভাবে লগ আউট হয়েছে');
                }}
                className="w-full text-xs"
              >
                <span>কনফার্ম</span>
              </TicketButton>
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM 5-TAB NAVIGATION DOCK */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-[#0D1526]/95 backdrop-blur-md border-t border-slate-800/90 px-2 py-2">
        <div className="max-w-md mx-auto grid grid-cols-5 gap-1">
          {[
            { id: 'hub', label: 'হাব', icon: Home },
            { id: 'tickets', label: 'টিকিট', icon: Ticket },
            { id: 'scratch', label: 'স্ক্র্যাচ', icon: Sparkles, badge: readyScratchCount },
            { id: 'refer', label: 'রেফার২আর্ন', icon: Users },
            { id: 'fund', label: 'ফান্ড', icon: Wallet }
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = !subPage && activeTab === tab.id;
            const isScratchReceiving = tab.id === 'scratch' && flyingTicket;
            return (
              <button
                key={tab.id}
                onClick={() => { setSubPage(null); setActiveTab(tab.id); }}
                style={isScratchReceiving ? { animation: 'dockPulseGlow 0.9s ease-in-out' } : undefined}
                className={`relative flex flex-col items-center justify-center py-1.5 rounded-2xl transition-all ${
                  isActive
                    ? 'bg-gradient-to-b from-amber-500/25 to-amber-500/5 text-amber-400 border border-amber-500/40'
                    : isScratchReceiving
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.badge > 0 && (
                  <span className="absolute -top-1 right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black flex items-center justify-center shadow">
                    {tab.badge}
                  </span>
                )}
                <Icon className="w-4 h-4 mb-0.5" />
                <span className="text-[10px] font-bold">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
