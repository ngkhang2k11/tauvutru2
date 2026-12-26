import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CalendarCheck,
  Check,
  Copy,
  Flame,
  Loader2,
  LogIn,
  RefreshCw,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  addFriendEdge,
  deriveFriendCode,
  fetchFriendsWithPresence,
  fetchLeaderboard,
  lookupFriendByCode,
  normalizeFriendCode,
  removeFriendEdge,
  syncLeaderboardIfImproved,
  type FriendPresenceItem,
  type LeaderboardEntry,
  type LeaderboardSortKey,
} from '../firebase/socialStore';
import type { PlayerIdentityDraft } from '../firebase/playerStore';
import type { CareerProfile } from '../shared/careerAndCosmetics';
import {
  getStreakRewardCoins,
  type DailyState,
} from '../shared/dailyAndBlackMarket';
import { SUIT_COLORS } from '../shared/types';

interface SocialHubModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  emailVerified: boolean;
  identity: PlayerIdentityDraft;
  careerProfile: CareerProfile;
  dailyState: DailyState;
  onClaimDailyStreak: () => void;
  onClaimDailyMission: (missionId: string) => void;
  onOpenAccount: () => void;
  onJoinFriendRoom: (roomCode: string) => void;
}

const SORT_TABS: { id: LeaderboardSortKey; label: string; unit: string }[] = [
  { id: 'rankPoints', label: 'Điểm hạng', unit: 'đ' },
  { id: 'bestWave', label: 'Thủ thành', unit: 'đợt' },
  { id: 'enemiesDefeated', label: 'Hạ địch', unit: 'hạ' },
  { id: 'matchesWon', label: 'Trận thắng', unit: 'thắng' },
];

export function SocialHubModal({
  open,
  onClose,
  user,
  emailVerified,
  identity,
  careerProfile,
  dailyState,
  onClaimDailyStreak,
  onClaimDailyMission,
  onOpenAccount,
  onJoinFriendRoom,
}: SocialHubModalProps) {
  const [tab, setTab] = useState<'daily' | 'leaderboard' | 'friends'>('daily');
  const [sortKey, setSortKey] = useState<LeaderboardSortKey>('rankPoints');
  const [leaders, setLeaders] = useState<LeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbNotice, setLbNotice] = useState<string | null>(null);

  const [friends, setFriends] = useState<FriendPresenceItem[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [friendError, setFriendError] = useState<string | null>(null);
  const [friendNotice, setFriendNotice] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const myCode = user ? deriveFriendCode(user.uid) : '';
  const canUseCloud = Boolean(user && emailVerified);

  const loadLeaders = useCallback(async (key: LeaderboardSortKey) => {
    if (!canUseCloud) return;
    setLbLoading(true);
    setLbNotice(null);
    try {
      const rows = await fetchLeaderboard(key);
      setLeaders(rows);
    } catch {
      setLbNotice('Không tải được bảng xếp hạng lúc này.');
    } finally {
      setLbLoading(false);
    }
  }, [canUseCloud]);

  const loadFriends = useCallback(async () => {
    if (!user || !canUseCloud) return;
    setFriendsLoading(true);
    setFriendError(null);
    try {
      const rows = await fetchFriendsWithPresence(user.uid);
      setFriends(rows);
    } catch {
      setFriendError('Không tải được danh sách bạn bè.');
    } finally {
      setFriendsLoading(false);
    }
  }, [user, canUseCloud]);

  useEffect(() => {
    if (!open) return;
    if (tab === 'leaderboard') void loadLeaders(sortKey);
    if (tab === 'friends') void loadFriends();
  }, [open, tab, sortKey, loadLeaders, loadFriends]);

  if (!open) return null;

  const claimableCount =
    (dailyState.streakClaimedToday ? 0 : 1) +
    dailyState.missions.filter((m) => !m.claimed && m.progress >= m.target).length;

  const handleSyncRecord = async () => {
    if (!user || !canUseCloud) return;
    setLbLoading(true);
    setLbNotice(null);
    try {
      const updated = await syncLeaderboardIfImproved(user.uid, identity, careerProfile.stats, false);
      setLbNotice(updated ? 'Đã cập nhật kỷ lục của bạn lên bảng xếp hạng!' : 'Kỷ lục chưa thay đổi (0 lượt ghi).');
      await loadLeaders(sortKey);
    } catch {
      setLbNotice('Chưa thể cập nhật kỷ lục lúc này.');
      setLbLoading(false);
    }
  };

  const handleCopyCode = async () => {
    if (!myCode) return;
    try {
      await navigator.clipboard.writeText(myCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleAddFriend = async () => {
    if (!user || !canUseCloud) return;
    const clean = normalizeFriendCode(friendCodeInput);
    setFriendError(null);
    setFriendNotice(null);
    if (clean.length !== 6) {
      setFriendError('Mã bạn bè phải gồm đúng 6 ký tự.');
      return;
    }
    if (clean === myCode) {
      setFriendError('Không thể tự thêm chính mình.');
      return;
    }
    setFriendsLoading(true);
    try {
      const card = await lookupFriendByCode(clean);
      if (!card) {
        setFriendError('Không tìm thấy phi hành gia với mã này.');
        return;
      }
      await addFriendEdge(user.uid, card);
      setFriendCodeInput('');
      setFriendNotice(`Đã thêm ${card.displayName} vào danh sách bạn bè!`);
      await loadFriends();
    } catch {
      setFriendError('Không thể thêm bạn bè lúc này.');
    } finally {
      setFriendsLoading(false);
    }
  };

  const handleRemoveFriend = async (friendUid: string) => {
    if (!user || !canUseCloud) return;
    setFriendsLoading(true);
    try {
      await removeFriendEdge(user.uid, friendUid);
      setFriends((prev) => prev.filter((f) => f.friendUid !== friendUid));
    } catch {
      setFriendError('Không thể xóa bạn bè lúc này.');
    } finally {
      setFriendsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040812]/80 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="hud-surface flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-sky-400/35 shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-700/70 px-4 py-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-base font-bold text-white sm:text-lg">
              Nhiệm vụ · Xếp hạng · Bạn bè
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex shrink-0 gap-1 border-b border-slate-800 bg-slate-900/60 px-3 py-2">
          <button
            type="button"
            onClick={() => setTab('daily')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'daily'
                ? 'border border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <CalendarCheck className="h-3.5 w-3.5" />
            <span>Hàng ngày</span>
            {claimableCount > 0 && (
              <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-bold text-slate-950">
                {claimableCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('leaderboard')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'leaderboard'
                ? 'border border-amber-400/45 bg-amber-500/20 text-amber-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Trophy className="h-3.5 w-3.5" /> Xếp hạng
          </button>
          <button
            type="button"
            onClick={() => setTab('friends')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'friends'
                ? 'border border-sky-400/45 bg-sky-500/20 text-sky-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="h-3.5 w-3.5" /> Bạn bè
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
          {tab === 'daily' && (
            <div className="space-y-3">
              {/* Login streak */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-amber-950/25 p-3">
                <div className="flex items-center gap-2.5">
                  <Flame className="h-7 w-7 shrink-0 text-amber-400" />
                  <div>
                    <div className="text-xs font-bold text-amber-100">
                      Chuỗi đăng nhập: {dailyState.streakDays} ngày liên tiếp
                    </div>
                    <div className="text-[11px] text-amber-200/80">
                      Điểm danh hôm nay nhận +{getStreakRewardCoins(dailyState.streakDays)} xu vinh danh
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={dailyState.streakClaimedToday}
                  onClick={onClaimDailyStreak}
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                    dailyState.streakClaimedToday
                      ? 'bg-slate-800 text-slate-400'
                      : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  }`}
                >
                  {dailyState.streakClaimedToday ? 'Đã nhận hôm nay' : 'Điểm danh ngay'}
                </button>
              </div>

              {/* 3 daily missions */}
              <div className="space-y-2">
                {dailyState.missions.map((m) => {
                  const done = m.progress >= m.target;
                  const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl border p-3 ${
                        m.claimed
                          ? 'border-slate-800 bg-slate-900/40 opacity-70'
                          : done
                            ? 'border-emerald-400/50 bg-emerald-950/25'
                            : 'border-slate-700/70 bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="text-xl shrink-0">{m.icon}</span>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-slate-100">{m.title}</div>
                            <div className="text-[11px] text-amber-300 font-mono">+{m.rewardCoins} xu</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={m.claimed || !done}
                          onClick={() => onClaimDailyMission(m.id)}
                          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold ${
                            m.claimed
                              ? 'bg-slate-800 text-slate-400'
                              : done
                                ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                                : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {m.claimed ? 'Đã nhận' : done ? 'Nhận xu' : `${m.progress}/${m.target}`}
                        </button>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: done ? '#34d399' : '#38bdf8',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'leaderboard' && (
            !canUseCloud ? (
              <div className="space-y-3 rounded-xl border border-slate-700/70 bg-slate-900/60 p-5 text-center">
                <p className="text-xs text-slate-300">
                  Đăng nhập (và xác minh email nếu dùng Email) để xem Bảng xếp hạng Toàn cầu và lưu kỷ lục.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAccount();
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#38bdf8] px-4 py-2 text-xs font-bold text-[#051320] hover:bg-[#7dd3fc]"
                >
                  <LogIn className="h-3.5 w-3.5" /> Mở Đăng nhập
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {SORT_TABS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSortKey(s.id)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          sortKey === s.id
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={lbLoading}
                    onClick={() => void handleSyncRecord()}
                    className="flex items-center gap-1 rounded-lg border border-cyan-400/45 bg-cyan-950/50 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-900/60 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${lbLoading ? 'animate-spin' : ''}`} />
                    Cập nhật kỷ lục
                  </button>
                </div>

                {lbNotice && (
                  <p className="rounded-lg border border-sky-500/35 bg-sky-950/40 px-3 py-1.5 text-[11px] text-sky-200">
                    {lbNotice}
                  </p>
                )}

                {lbLoading && leaders.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-300">
                    <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                    Đang tải bảng xếp hạng...
                  </div>
                ) : leaders.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-center text-xs text-slate-400">
                    Chưa có ai ghi danh. Hãy bấm <strong className="text-cyan-300">Cập nhật kỷ lục</strong> để mở màn!
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {leaders.map((row, idx) => {
                      const suit = SUIT_COLORS.find((c) => c.id === row.colorId) ?? SUIT_COLORS[0];
                      const isSelf = row.uid === user?.uid;
                      const unit = SORT_TABS.find((t) => t.id === sortKey)?.unit ?? '';
                      return (
                        <div
                          key={row.uid}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                            isSelf
                              ? 'border-cyan-400/60 bg-cyan-950/35'
                              : 'border-slate-800 bg-slate-900/60'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`w-6 text-center font-mono text-xs font-bold ${
                                idx === 0
                                  ? 'text-amber-300'
                                  : idx === 1
                                    ? 'text-slate-200'
                                    : idx === 2
                                      ? 'text-orange-300'
                                      : 'text-slate-500'
                              }`}
                            >
                              #{idx + 1}
                            </span>
                            <span
                              className="h-6 w-6 shrink-0 rounded-full border border-white/60"
                              style={{ backgroundColor: suit.primary }}
                            />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-white">
                                {row.displayName} {isSelf && <span className="text-[10px] text-cyan-300">(Bạn)</span>}
                              </div>
                              {row.shipName && (
                                <div className="truncate text-[10px] text-slate-400">🚀 {row.shipName}</div>
                              )}
                            </div>
                          </div>
                          <div className="shrink-0 font-mono text-xs font-bold text-amber-300">
                            {row[sortKey]} {unit}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )
          )}

          {tab === 'friends' && (
            !canUseCloud ? (
              <div className="space-y-3 rounded-xl border border-slate-700/70 bg-slate-900/60 p-5 text-center">
                <p className="text-xs text-slate-300">
                  Đăng nhập (và xác minh email) để lấy mã mời 6 ký tự, thêm bạn bè và vào chung phòng 1 chạm.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAccount();
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#38bdf8] px-4 py-2 text-xs font-bold text-[#051320] hover:bg-[#7dd3fc]"
                >
                  <LogIn className="h-3.5 w-3.5" /> Mở Đăng nhập
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* My invite code */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/40 bg-sky-950/25 p-3">
                  <div>
                    <div className="text-[11px] text-sky-200">Mã mời của bạn</div>
                    <div className="font-mono text-lg font-extrabold tracking-[0.22em] text-white">
                      {myCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="flex items-center gap-1.5 rounded-lg bg-sky-500/25 px-3 py-1.5 text-xs font-bold text-sky-100 hover:bg-sky-500/35"
                  >
                    {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedCode ? 'Đã sao chép' : 'Sao chép'}
                  </button>
                </div>

                {/* Add friend input */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={friendCodeInput}
                    onChange={(e) => setFriendCodeInput(normalizeFriendCode(e.target.value))}
                    placeholder="Nhập mã 6 ký tự của bạn bè"
                    className="min-h-[42px] flex-1 rounded-lg border border-slate-600/80 bg-[#0b1320] px-3 font-mono text-sm uppercase tracking-widest text-white placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={friendsLoading || friendCodeInput.length !== 6}
                    onClick={() => void handleAddFriend()}
                    className="flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#2dd4bf] px-3.5 text-xs font-bold text-[#041916] hover:bg-[#5eead4] disabled:opacity-50"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Thêm
                  </button>
                  <button
                    type="button"
                    disabled={friendsLoading}
                    onClick={() => void loadFriends()}
                    aria-label="Làm mới"
                    className="flex min-h-[42px] w-[42px] items-center justify-center rounded-lg border border-slate-600/80 bg-slate-900 text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-4 w-4 ${friendsLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                {friendError && (
                  <p className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-1.5 text-xs text-rose-200">
                    {friendError}
                  </p>
                )}
                {friendNotice && (
                  <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/45 px-3 py-1.5 text-xs text-emerald-200">
                    {friendNotice}
                  </p>
                )}

                {friends.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 text-center text-xs text-slate-400">
                    Chưa có bạn bè. Gửi mã <span className="font-mono font-bold text-white">{myCode}</span> cho bạn để kết nối!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {friends.map((f) => {
                      const suit = SUIT_COLORS.find((c) => c.id === f.colorId) ?? SUIT_COLORS[0];
                      const inRoom = Boolean(f.currentRoomCode);
                      return (
                        <div
                          key={f.friendUid}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="h-8 w-8 shrink-0 rounded-full border border-white/70"
                              style={{ backgroundColor: suit.primary }}
                            />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-white">{f.displayName}</div>
                              <div className="text-[10px] text-slate-400">
                                {inRoom ? (
                                  <span className="text-emerald-300 font-semibold">
                                    ● Đang ở phòng {f.currentRoomCode}
                                  </span>
                                ) : (
                                  '○ Đang ở ngoài sảnh'
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {inRoom && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onJoinFriendRoom(f.currentRoomCode);
                                }}
                                className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                              >
                                Vào phòng
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleRemoveFriend(f.friendUid)}
                              aria-label="Xóa bạn"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-950/50 hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
