import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  MailCheck,
  RefreshCw,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { DISPLAY_NAME_MAX, SHIP_NAME_MAX, type PlayerIdentityDraft } from '../firebase/playerStore';
import { SUIT_COLORS } from '../shared/types';
import { ACHIEVEMENT_MEDALS, type CareerProfile } from '../shared/careerAndCosmetics';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  authReady: boolean;
  user: User | null;
  emailVerified: boolean;
  needsOnboarding: boolean;
  loading: boolean;
  syncStatus: 'idle' | 'saving' | 'saved' | 'error';
  dirtySync: boolean;
  errorMessage: string | null;
  noticeMessage: string | null;
  initialName: string;
  initialShipName: string;
  initialColorId: string;
  careerProfile: CareerProfile;
  unlockedLogCount: number;
  onGoogleSignIn: () => void;
  onEmailSignIn: (email: string, password: string) => void;
  onEmailSignUp: (email: string, password: string) => void;
  onPasswordReset: (email: string) => void;
  onResendVerification: () => void;
  onRefreshVerification: () => void;
  onCompleteOnboarding: (draft: PlayerIdentityDraft) => void;
  onSaveIdentity: (draft: PlayerIdentityDraft) => void;
  onSyncNow: () => void;
  onSignOut: () => void;
  onDeleteAccountData: () => void;
}

export function AccountModal({
  open,
  onClose,
  authReady,
  user,
  emailVerified,
  needsOnboarding,
  loading,
  syncStatus,
  dirtySync,
  errorMessage,
  noticeMessage,
  initialName,
  initialShipName,
  initialColorId,
  careerProfile,
  unlockedLogCount,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onPasswordReset,
  onResendVerification,
  onRefreshVerification,
  onCompleteOnboarding,
  onSaveIdentity,
  onSyncNow,
  onSignOut,
  onDeleteAccountData,
}: AccountModalProps) {
  const [authTab, setAuthTab] = useState<'login' | 'signup' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState(initialName);
  const [shipName, setShipName] = useState(initialShipName);
  const [colorId, setColorId] = useState(initialColorId);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    const fallbackName = initialName || (user?.displayName ?? '').trim().slice(0, DISPLAY_NAME_MAX);
    setDisplayName(fallbackName);
    setShipName(initialShipName);
    setColorId(initialColorId);
    setConfirmDelete(false);
    setLocalError(null);
  }, [open, initialName, initialShipName, initialColorId, user?.displayName]);

  if (!open) return null;

  const unlockedMedalCount = ACHIEVEMENT_MEDALS.filter((m) => {
    const p = m.progress(careerProfile.stats);
    return p.value >= p.target;
  }).length;

  const identityChanged =
    displayName.trim() !== initialName.trim() ||
    shipName.trim() !== initialShipName.trim() ||
    colorId !== initialColorId;

  const handleAuthSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setLocalError('Vui lòng nhập email.');
      return;
    }
    if (authTab === 'reset') {
      onPasswordReset(cleanEmail);
      return;
    }
    if (password.length < 6) {
      setLocalError('Mật khẩu cần tối thiểu 6 ký tự.');
      return;
    }
    if (authTab === 'signup') {
      if (password !== confirmPassword) {
        setLocalError('Mật khẩu xác nhận không khớp.');
        return;
      }
      onEmailSignUp(cleanEmail, password);
      return;
    }
    onEmailSignIn(cleanEmail, password);
  };

  const handleProfileSubmit = (e: FormEvent) => {
    e.preventDefault();
    const draft: PlayerIdentityDraft = {
      displayName: displayName.trim().slice(0, DISPLAY_NAME_MAX) || 'Phi hành gia',
      shipName: shipName.trim().slice(0, SHIP_NAME_MAX),
      colorId,
    };
    if (needsOnboarding) {
      onCompleteOnboarding(draft);
    } else if (identityChanged) {
      onSaveIdentity(draft);
    }
  };

  const selectedSuit = SUIT_COLORS.find((c) => c.id === colorId) ?? SUIT_COLORS[0];
  const activeError = localError || errorMessage;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040812]/80 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div className="hud-surface flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-sky-400/30 shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-700/70 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-sky-400" />
            <h2 id="account-modal-title" className="font-display text-base font-bold text-white">
              {!user
                ? 'Tài khoản Phi hành gia'
                : !emailVerified
                  ? 'Xác minh email'
                  : needsOnboarding
                    ? 'Tạo nick mới trên tàu K-8'
                    : 'Hồ sơ đám mây'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Đóng"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-4 sm:p-5">
          {activeError && (
            <p
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200"
            >
              {activeError}
            </p>
          )}
          {noticeMessage && (
            <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-200">
              {noticeMessage}
            </p>
          )}

          {!authReady ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-300">
              <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
              <span>Đang kiểm tra trạng thái đăng nhập...</span>
            </div>
          ) : !user ? (
            /* Signed-out state: Email/Password + Google */
            <div className="space-y-3.5">
              {/* Mode tabs */}
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-700/70 bg-[#0b1320] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setLocalError(null);
                  }}
                  className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors ${
                    authTab === 'login'
                      ? 'bg-[#38bdf8] text-[#051320]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signup');
                    setLocalError(null);
                  }}
                  className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors ${
                    authTab === 'signup'
                      ? 'bg-[#2dd4bf] text-[#041916]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Tạo nick mới
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-2.5">
                <div>
                  <label htmlFor="acc-email" className="block text-xs font-medium text-slate-300">
                    Email
                  </label>
                  <input
                    id="acc-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ten@example.com"
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-600/80 bg-[#0b1320] px-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>

                {authTab !== 'reset' && (
                  <div>
                    <label htmlFor="acc-password" className="block text-xs font-medium text-slate-300">
                      Mật khẩu (tối thiểu 6 ký tự)
                    </label>
                    <input
                      id="acc-password"
                      type="password"
                      autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••"
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-600/80 bg-[#0b1320] px-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                )}

                {authTab === 'signup' && (
                  <div>
                    <label htmlFor="acc-confirm" className="block text-xs font-medium text-slate-300">
                      Xác nhận mật khẩu
                    </label>
                    <input
                      id="acc-confirm"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu"
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-600/80 bg-[#0b1320] px-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-colors disabled:opacity-60 ${
                    authTab === 'signup'
                      ? 'bg-[#2dd4bf] text-[#041916] hover:bg-[#5eead4]'
                      : 'bg-[#38bdf8] text-[#051320] hover:bg-[#7dd3fc]'
                  }`}
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : authTab === 'signup' ? (
                    <UserPlus className="h-4 w-4" />
                  ) : authTab === 'reset' ? (
                    <KeyRound className="h-4 w-4" />
                  ) : (
                    <LogIn className="h-4 w-4" />
                  )}
                  <span>
                    {authTab === 'signup'
                      ? 'Đăng ký bằng Email'
                      : authTab === 'reset'
                        ? 'Gửi email đặt lại mật khẩu'
                        : 'Đăng nhập bằng Email'}
                  </span>
                </button>

                <div className="flex justify-end">
                  {authTab === 'login' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('reset');
                        setLocalError(null);
                      }}
                      className="text-[11px] font-medium text-sky-300 hover:underline"
                    >
                      Quên mật khẩu?
                    </button>
                  ) : authTab === 'reset' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('login');
                        setLocalError(null);
                      }}
                      className="text-[11px] font-medium text-slate-300 hover:underline"
                    >
                      Quay lại đăng nhập
                    </button>
                  ) : null}
                </div>
              </form>

              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                <div className="h-px flex-1 bg-slate-700/70" />
                <span>hoặc</span>
                <div className="h-px flex-1 bg-slate-700/70" />
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={onGoogleSignIn}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-bold text-slate-900 transition-colors hover:bg-slate-200 disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                <span>Tiếp tục bằng Google</span>
              </button>

              <p className="text-center text-[11px] text-slate-400">
                Vẫn có thể đóng bảng để chơi Khách (lưu tạm trên máy). Lưu đám mây chỉ tốn lượt ghi khi mua
                đồ, hết trận hoặc rời phòng.
              </p>
            </div>
          ) : !emailVerified ? (
            /* Signed in via Email/Password, awaiting email verification */
            <div className="space-y-4">
              <div className="flex flex-col items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 text-center">
                <MailCheck className="h-8 w-8 text-amber-300" />
                <div className="text-sm font-bold text-white">Vui lòng xác minh email của bạn</div>
                <p className="text-xs leading-relaxed text-slate-200">
                  Mình đã gửi liên kết xác minh tới <span className="font-semibold text-amber-200">{user.email}</span>.
                  Hãy mở hộp thư (cả mục Thư rác/Spam) và nhấn vào liên kết để kích hoạt lưu đám mây an toàn.
                </p>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={onRefreshVerification}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#38bdf8] px-4 py-2 text-sm font-bold text-[#051320] hover:bg-[#7dd3fc] disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                <span>Tôi đã xác minh</span>
              </button>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={onResendVerification}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-600/80 px-3 py-2 text-xs font-medium text-sky-200 hover:bg-slate-800 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Gửi lại email
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={onSignOut}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-600/80 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Đăng xuất
                </button>
              </div>
            </div>
          ) : (
            /* Signed-in & verified (onboarding or profile edit) */
            <form onSubmit={handleProfileSubmit} className="space-y-4">
              {/* Account header */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-700/70 bg-[#0b1320]/80 p-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-white/80 text-sm font-bold text-slate-950"
                    style={{ backgroundColor: selectedSuit.primary }}
                  >
                    {(displayName.trim() || user.displayName || user.email || 'P').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-white">
                      {displayName.trim() || 'Phi hành gia'}
                    </div>
                    <div className="truncate text-[11px] text-slate-400">{user.email}</div>
                  </div>
                </div>

                {!needsOnboarding && (
                  <div className="flex shrink-0 items-center gap-1 text-[11px]">
                    {syncStatus === 'saving' ? (
                      <span className="flex items-center gap-1 text-sky-300">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Đang lưu
                      </span>
                    ) : syncStatus === 'error' ? (
                      <span className="flex items-center gap-1 text-rose-300">
                        <CloudOff className="h-3 w-3" />
                        Lỗi lưu
                      </span>
                    ) : dirtySync ? (
                      <span className="text-amber-300">Chưa đồng bộ</span>
                    ) : (
                      <span className="flex items-center gap-1 text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Đã đồng bộ
                      </span>
                    )}
                  </div>
                )}
              </div>

              {needsOnboarding && (
                <div className="rounded-lg border border-sky-400/35 bg-sky-500/10 px-3 py-2 text-xs text-sky-100">
                  Lần đầu đăng nhập! Chọn tên, tên tàu và màu bộ đồ để tạo nick. Toàn bộ xu, pet và huy
                  chương đang có trên máy sẽ được chuyển vào tài khoản này.
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="acc-display-name" className="block text-xs font-medium text-slate-300">
                    Tên phi hành gia
                  </label>
                  <input
                    id="acc-display-name"
                    type="text"
                    required
                    maxLength={DISPLAY_NAME_MAX}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Nhập tên hiển thị"
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-600/80 bg-[#0b1320] px-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="acc-ship-name" className="block text-xs font-medium text-slate-300">
                    Tên tàu của bạn
                  </label>
                  <input
                    id="acc-ship-name"
                    type="text"
                    maxLength={SHIP_NAME_MAX}
                    value={shipName}
                    onChange={(e) => setShipName(e.target.value)}
                    placeholder="VD: Sao Băng"
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-600/80 bg-[#0b1320] px-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-300">
                  Màu bộ đồ mặc định ({selectedSuit.name})
                </span>
                <div className="mt-1.5 grid grid-cols-8 gap-1.5">
                  {SUIT_COLORS.map((c) => {
                    const selected = c.id === colorId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        title={c.name}
                        onClick={() => setColorId(c.id)}
                        aria-label={`Chọn màu ${c.name}`}
                        aria-pressed={selected}
                        className={`h-7 w-full rounded-md border-2 transition-transform ${
                          selected ? 'scale-105 border-white shadow-md' : 'border-transparent hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.primary }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-700/50 bg-[#0b1320]/50 p-3 text-center">
                <div>
                  <div className="font-mono text-sm font-bold text-amber-300">{careerProfile.coins}</div>
                  <div className="text-[10px] text-slate-400">Xu vinh danh</div>
                </div>
                <div>
                  <div className="font-mono text-sm font-bold text-sky-300">
                    {unlockedMedalCount}/{ACHIEVEMENT_MEDALS.length}
                  </div>
                  <div className="text-[10px] text-slate-400">Huy chương</div>
                </div>
                <div>
                  <div className="font-mono text-sm font-bold text-emerald-300">{unlockedLogCount}/6</div>
                  <div className="text-[10px] text-slate-400">Nhật ký</div>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="submit"
                  disabled={loading || (!needsOnboarding && !identityChanged)}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#38bdf8] px-4 py-2 text-sm font-bold text-[#051320] hover:bg-[#7dd3fc] disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : needsOnboarding ? (
                    <UserPlus className="h-4 w-4" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  <span>
                    {needsOnboarding
                      ? 'Hoàn tất tạo nick'
                      : identityChanged
                        ? 'Lưu thông tin'
                        : 'Đã lưu thông tin'}
                  </span>
                </button>

                {!needsOnboarding && dirtySync && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={onSyncNow}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Đồng bộ ngay
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-slate-700/60 pt-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={onSignOut}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-600/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Đăng xuất
                </button>

                {!needsOnboarding &&
                  (!confirmDelete ? (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => setConfirmDelete(true)}
                      className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] text-rose-300/85 hover:bg-rose-950/40 hover:text-rose-200"
                    >
                      <Trash2 className="h-3 w-3" />
                      Xóa dữ liệu nick
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="rounded px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={onDeleteAccountData}
                        className="rounded bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-500 disabled:opacity-50"
                      >
                        Xác nhận xóa
                      </button>
                    </div>
                  ))}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
