import React, { useState, useMemo } from 'react';
import { 
  Users, 
  Plus, 
  Edit3, 
  Trash2, 
  Eye, 
  EyeOff, 
  Search, 
  Shield, 
  Layers,
  FileText,
  TrendingUp
} from 'lucide-react';
import { AppUser } from '../types';
import { getDefaultTabsForRole } from '../constants/tabs';
import { getAppTheme } from '../constants/themes';

interface UsersTabProps {
  currentUser: AppUser | null;
  users: AppUser[];
  onOpenCreateUserModal: () => void;
  onOpenEditUserModal: (user: AppUser) => void;
  onRequestDeleteUser: (user: AppUser) => void;
  onToggleActiveUser: (user: AppUser) => void;
  syncStatus?: { loading: boolean; error: string | null; lastSuccess: string | null };
  onManualSync?: () => void;
  pendingSheetDeletesCount?: number;
  onRetrySheetDeletes?: () => void;
  onOpenSettings?: () => void;
  onPreviewNonAdminForecast?: () => void;
  t: (en: string, bn: string) => string;
}

export const UsersTab: React.FC<UsersTabProps> = React.memo(({
  currentUser,
  users,
  onOpenCreateUserModal,
  onOpenEditUserModal,
  onRequestDeleteUser,
  onToggleActiveUser,
  syncStatus,
  pendingSheetDeletesCount = 0,
  onRetrySheetDeletes,
  onOpenSettings,
  onPreviewNonAdminForecast,
  t
}) => {
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [searchTerm, setSearchTerm] = useState('');

  const togglePasswordVisibility = (username: string) => {
    setVisiblePasswords(prev => ({
      ...prev,
      [username]: !prev[username]
    }));
  };

  const getRoleBadge = (role?: string) => {
    switch (role) {
      case 'super_admin':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-500/25 text-purple-300 text-[9px] font-black uppercase tracking-wider whitespace-nowrap">
            <Shield className="w-2.5 h-2.5 text-purple-400" />
            Super Admin
          </span>
        );
      case 'super_admin_2':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-500/15 border border-blue-500/25 text-blue-300 text-[9px] font-black uppercase tracking-wider whitespace-nowrap">
            Viewer
          </span>
        );
      case 'admin':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/25 text-amber-300 text-[9px] font-black uppercase tracking-wider whitespace-nowrap">
            Admin
          </span>
        );
      case 'senior_member':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/25 text-cyan-300 text-[9px] font-black uppercase tracking-wider whitespace-nowrap">
            Sr Member
          </span>
        );
      case 'member':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-zinc-300 text-[9px] font-black uppercase tracking-wider whitespace-nowrap">
            Member
          </span>
        );
    }
  };

  const filteredUsers = useMemo(() => {
    if (!searchTerm.trim()) return users;
    const q = searchTerm.toLowerCase().trim();
    return users.filter(u => 
      (u.displayName && u.displayName.toLowerCase().includes(q)) ||
      (u.username && u.username.toLowerCase().includes(q)) ||
      (u.sheetTab && u.sheetTab.toLowerCase().includes(q)) ||
      (u.role && u.role.toLowerCase().includes(q))
    );
  }, [users, searchTerm]);

  const totalRecords = useMemo(() => {
    return filteredUsers.reduce((sum, u) => sum + (u.recordCount || 0), 0);
  }, [filteredUsers]);

  return (
    <div className="w-full max-w-7xl mx-auto space-y-3 pb-16 animate-fadeIn px-1 sm:px-2">
      {/* Top Card Container */}
      <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl border border-white/[0.09] shadow-lg shadow-black/25 overflow-hidden">
        
        {/* Header Bar */}
        <div className="p-3 sm:p-4 border-b border-white/[0.08] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center border border-white/20 shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-black text-zinc-100 tracking-tight">
                    {t('Users Management', 'ইউজার তালিকা')}
                  </h2>
                  <span className="text-[11px] font-bold text-zinc-400 tabular-nums">
                    · {users.length} {t('Users', 'জন')} · {totalRecords} {t('records', 'রেকর্ড')}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Search bar on left, 3 Month Forecast preview + Add User button on right in the same row */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder={t('Search by name, username, or sheet tab...', 'নাম, ইউজারনেম বা শিট ট্যাব দিয়ে খুঁজুন...')}
                className="w-full min-h-[38px] pl-9 pr-12 py-1.5 bg-black/30 border border-white/10 rounded-xl text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:bg-black/45 focus:border-white/40 font-medium"
              />
              {searchTerm && (
                <button 
                  type="button" 
                  onClick={() => setSearchTerm('')} 
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 text-[11px] font-semibold cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {onPreviewNonAdminForecast && (
              <button
                type="button"
                onClick={onPreviewNonAdminForecast}
                title={t('Preview Non-Super-Admin 3 Month Forecast', 'নন-সুপার-অ্যাডমিন ৩ মাসের পূর্বাভাস প্রিভিউ')}
                className="px-2.5 py-1.5 bg-white/[0.08] hover:bg-white/[0.15] text-zinc-100 border border-white/15 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer active:scale-95 transition-all shrink-0 whitespace-nowrap"
              >
                <TrendingUp className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="text-[10.5px] sm:text-[11px]">{t('3 Month Forecast', '৩ মাসের পূর্বাভাস')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenCreateUserModal}
              className="px-3 py-1.5 bg-white hover:bg-zinc-200 text-zinc-950 rounded-lg text-xs font-bold shadow-sm flex items-center gap-1 cursor-pointer active:scale-95 transition-all shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="text-[11px] hidden sm:inline">{t('Add User', 'নতুন ইউজার')}</span>
            </button>
          </div>
        </div>

        {pendingSheetDeletesCount > 0 && (
          <div className="px-3 sm:px-4 py-2 bg-amber-500/10 border-b border-amber-500/25 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-200">
            <span>
              {t(
                `${pendingSheetDeletesCount} deleted user(s) pending removal from Sheet AL:AQ. Deploy updated Apps Script (New Version) in Settings, then tap Retry.`,
                `${pendingSheetDeletesCount}টি ইউজার অ্যাপ থেকে ডিলিট হয়েছে। গুগল শিট AL:AQ থেকে মুছতে Settings থেকে Apps Script (New Version) Deploy করে Retry চাপুন।`
              )}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 font-bold cursor-pointer active:scale-95"
                >
                  {t('Settings', 'সেটিংস')}
                </button>
              )}
              {onRetrySheetDeletes && (
                <button
                  type="button"
                  onClick={onRetrySheetDeletes}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer active:scale-95"
                >
                  {t('Retry Sheet Delete', 'আবার চেষ্টা করুন')}
                </button>
              )}
            </div>
          </div>
        )}

        {/* DATA TABLE (Compact: Full Name | username | records | password | sheet tab name | role | access tab | edit | remove) */}
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px] select-text">
            <thead>
              <tr className="bg-white/[0.04] text-zinc-400 border-b border-white/[0.08]">
                <th scope="col" className="py-2.5 px-3 text-[10px] font-black uppercase tracking-wider">
                  Full Name
                </th>
                <th scope="col" className="py-2.5 px-2.5 text-[10px] font-black uppercase tracking-wider">
                  username
                </th>
                <th scope="col" className="py-2.5 px-2.5 text-[10px] font-black uppercase tracking-wider">
                  records
                </th>
                <th scope="col" className="py-2.5 px-2.5 text-[10px] font-black uppercase tracking-wider">
                  password
                </th>
                <th scope="col" className="py-2.5 px-2.5 text-[10px] font-black uppercase tracking-wider">
                  sheet tab name
                </th>
                <th scope="col" className="py-2.5 px-2.5 text-[10px] font-black uppercase tracking-wider">
                  role
                </th>
                <th scope="col" className="py-2.5 px-2.5 text-[10px] font-black uppercase tracking-wider">
                  access tab
                </th>
                <th scope="col" className="py-2.5 px-1.5 text-[10px] font-black uppercase tracking-wider text-center w-10">
                  edit
                </th>
                <th scope="col" className="py-2.5 px-1.5 text-[10px] font-black uppercase tracking-wider text-center w-10">
                  remove
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07] text-xs text-zinc-100">
              {filteredUsers.map(u => {
                const isCurrent = currentUser?.username === u.username;
                const isMainAdmin = u.username === 'abujar287';
                const isPassVisible = visiblePasswords[u.username] ?? false;
                const displayPass = String(u.password ?? '');

                // Format access tabs as a clean comma-separated string
                const accessTabString = (u.allowedTabs && u.allowedTabs.length > 0)
                  ? u.allowedTabs.join(', ')
                  : getDefaultTabsForRole(u.role, u.username).join(', ');
                const assignedThemeInfo = u.assignedTheme ? getAppTheme(u.assignedTheme) : null;

                const recordVal = u.recordCount ?? 0;

                return (
                  <tr 
                    key={u.username}
                    className={`transition-colors hover:bg-white/[0.04] ${
                      isCurrent ? 'bg-white/[0.06]' : ''
                    }`}
                  >
                    {/* 1. Full Name (Compact Font & Spacing) */}
                    <td className="py-1.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center font-bold text-xs text-white shrink-0">
                          {u.displayName ? u.displayName.charAt(0).toUpperCase() : u.username.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 flex-wrap">
                            <span className="font-bold text-zinc-100 text-xs tracking-tight truncate">
                              {u.displayName || u.username}
                            </span>
                            {isCurrent && (
                              <span className="px-1 py-0.2 rounded text-[8px] font-black uppercase bg-white/15 text-white border border-white/25">
                                {t('YOU', 'আপনি')}
                              </span>
                            )}
                          </div>
                          
                          {/* Active Status Indicator */}
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onToggleActiveUser(u)}
                              disabled={isMainAdmin}
                              className={`inline-flex items-center gap-1 text-[9px] font-semibold ${
                                u.isActive !== false 
                                  ? 'text-white hover:text-zinc-200' 
                                  : 'text-rose-400 hover:text-rose-300'
                              } ${isMainAdmin ? 'cursor-default' : 'cursor-pointer hover:underline'}`}
                              title={isMainAdmin ? 'Super Admin cannot be deactivated' : 'Click to toggle Active / Inactive'}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${u.isActive !== false ? 'bg-white' : 'bg-rose-400'}`} />
                              <span>{u.isActive !== false ? t('Active', 'সক্রিয়') : t('Inactive', 'নিষ্ক্রিয়')}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* 2. username */}
                    <td className="py-1.5 px-2.5 font-mono font-bold text-[11px] sm:text-xs text-zinc-200 whitespace-nowrap">
                      <span>@{u.username}</span>
                    </td>

                    {/* 3. records count column */}
                    <td className="py-1.5 px-2.5 whitespace-nowrap">
                      <span className="text-white font-mono text-[11px] font-bold tabular-nums">
                        {recordVal}
                      </span>
                    </td>

                    {/* 4. password (Compact Box with Eye Toggle) */}
                    <td className="py-1.5 px-2.5 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 bg-white/[0.06] border border-white/10 px-2 py-0.5 rounded-lg font-mono text-[11px]">
                        <span className={`tracking-wider ${isPassVisible ? 'text-zinc-100 font-bold select-all' : 'text-zinc-400 font-extrabold select-none'}`}>
                          {isPassVisible ? displayPass : '••••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() => togglePasswordVisibility(u.username)}
                          className="text-zinc-400 hover:text-zinc-100 p-0.5 cursor-pointer transition-colors"
                          title={isPassVisible ? 'Hide password' : 'Show password'}
                        >
                          {isPassVisible ? <EyeOff className="w-3 h-3 text-zinc-300" /> : <Eye className="w-3 h-3 text-zinc-400" />}
                        </button>
                      </div>
                    </td>

                    {/* 5. sheet tab name */}
                    <td className="py-1.5 px-2.5 whitespace-nowrap">
                      <span className="text-amber-300 font-mono text-[11px] font-semibold truncate max-w-[110px] inline-block align-middle">
                        {u.sheetTab || u.username}
                      </span>
                    </td>

                    {/* 6. role (Compact Badge) */}
                    <td className="py-1.5 px-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {getRoleBadge(u.role)}
                        {assignedThemeInfo && (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/10 text-[9px] font-semibold text-zinc-300"
                            title={t(`Assigned Theme: ${assignedThemeInfo.name}`, `নির্ধারিত থিম: ${assignedThemeInfo.name}`)}
                          >
                            <span
                              className="w-2 h-2 rounded-full border border-white/30"
                              style={{ backgroundColor: assignedThemeInfo.swatches[1] }}
                            />
                            {assignedThemeInfo.name}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* 7. access tab (Comma-separated text on single line without breaks) */}
                    <td className="py-1.5 px-2.5 whitespace-nowrap">
                      <span className="text-[10px] sm:text-[11px] font-mono text-zinc-400 whitespace-nowrap">
                        {accessTabString}
                      </span>
                    </td>

                    {/* 8. edit (Icon Button Only - No text label) */}
                    <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenEditUserModal(u)}
                        className="w-7 h-7 mx-auto rounded-lg bg-white/10 hover:bg-white text-zinc-200 hover:text-zinc-950 border border-white/20 flex items-center justify-center transition-all active:scale-95 cursor-pointer group"
                        title={t('Edit user details', 'ইউজার তথ্য এডিট')}
                        aria-label="Edit"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </td>

                    {/* 9. remove (Icon Button Only - No text label) */}
                    <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
                      {isMainAdmin ? (
                        <span className="inline-block text-[8px] font-bold text-zinc-400 bg-white/[0.06] px-1 py-0.5 rounded border border-white/10 select-none">
                          Main
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onRequestDeleteUser(u)}
                          className="w-7 h-7 mx-auto rounded-lg bg-rose-500/15 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-500/25 flex items-center justify-center transition-all active:scale-95 cursor-pointer"
                          title={t('Remove user', 'ইউজার মুছুন')}
                          aria-label="Remove"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Empty State */}
        {filteredUsers.length === 0 && (
          <div className="py-12 text-center space-y-2">
            <Users className="w-10 h-10 text-zinc-600 mx-auto" />
            <p className="text-zinc-400 text-xs font-semibold">
              {searchTerm 
                ? t('No users match your search query.', 'এই নামে কোনো ইউজার পাওয়া যায়নি।') 
                : t('No registered users found.', 'কোনো রেজিস্টার্ড ইউজার পাওয়া যায়নি।')}
            </p>
          </div>
        )}

        {/* Table Footer Summary */}
        <div className="p-2.5 sm:p-3 bg-white/[0.04] border-t border-white/[0.08] flex items-center justify-between flex-wrap gap-2 text-[10px] text-zinc-400">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <Layers className="w-3 h-3 text-white" />
              <span>
                {t('Total Accounts:', 'মোট অ্যাকাউন্ট:')} <strong className="text-zinc-100">{filteredUsers.length}</strong>
              </span>
            </div>
            <span>•</span>
            <div className="flex items-center gap-1">
              <FileText className="w-3 h-3 text-white" />
              <span>
                {t('Total Refreshed Records:', 'মোট রিফ্রেশ হওয়া এন্ট্রি রেকর্ড:')} <strong className="text-white font-mono font-bold">{totalRecords}</strong>
              </span>
            </div>
          </div>
          <div className="font-mono text-zinc-500">
            Sheet Range: abujar287!AL:AQ
          </div>
        </div>

      </div>
    </div>
  );
});
