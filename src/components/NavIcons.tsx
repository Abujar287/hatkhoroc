import React from 'react';

/**
 * 3x5 Grid Dots + Pill Dashes Menu Icon matching user reference
 */
export const MenuGridDotsIcon: React.FC<{ className?: string }> = React.memo(({ className = 'w-6 h-5' }) => (
  <svg viewBox="0 0 28 20" fill="none" className={className} aria-hidden="true">
    {[3.2, 10, 16.8].map((y, rowIdx) => (
      <g key={rowIdx} fill="currentColor">
        <circle cx="2.2" cy={y} r="1.75" />
        <rect x="6" y={y - 1.35} width="4.1" height="2.7" rx="1.35" />
        <rect x="11.95" y={y - 1.35} width="4.1" height="2.7" rx="1.35" />
        <rect x="17.9" y={y - 1.35} width="4.1" height="2.7" rx="1.35" />
        <circle cx="25.8" cy={y} r="1.75" />
      </g>
    ))}
  </svg>
));

export const SummaryNavIcon: React.FC<{ active?: boolean; className?: string }> = React.memo(({
  active = false,
  className = 'w-[22px] h-[22px]'
}) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="hkHomeWall" x1="8" y1="13" x2="24" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor={active ? '#E2E8F0' : '#CBD5E1'} />
      </linearGradient>
      <linearGradient id="hkHomeDoor" x1="16" y1="18" x2="16" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FDE047" />
        <stop offset="55%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#D97706" />
      </linearGradient>
    </defs>
    {/* Chimney */}
    <rect x="20.8" y="6.8" width="3.2" height="5.8" rx="0.9" fill="#94A3B8" />
    {/* House walls */}
    <path
      d="M7 14.5L16 7.5L25 14.5V26.5C25 27.6 24.1 28.5 23 28.5H9C7.9 28.5 7 27.6 7 26.5V14.5Z"
      fill="url(#hkHomeWall)"
    />
    {/* Crisp Door */}
    <path
      d="M13 21C13 19.34 14.34 18 16 18C17.66 18 19 19.34 19 21V28.5H13V21Z"
      fill="url(#hkHomeDoor)"
    />
    {/* Sharp High-Contrast Roof */}
    <path
      d="M4.2 14.9L15.1 6.1C15.63 5.67 16.37 5.67 16.9 6.1L27.8 14.9C28.35 15.35 28.43 16.15 27.98 16.7C27.53 17.25 26.73 17.33 26.18 16.88L16 8.65L5.82 16.88C5.27 17.33 4.47 17.25 4.02 16.7C3.57 16.15 3.65 15.35 4.2 14.9Z"
      fill={active ? '#7DD3FC' : '#94A3B8'}
      stroke="#E2E8F0"
      strokeOpacity={active ? '0.9' : '0.45'}
      strokeWidth="0.7"
    />
  </svg>
));

export const EntryDetailsNavIcon: React.FC<{ active?: boolean; className?: string }> = React.memo(({
  active = false,
  className = 'w-[22px] h-[22px]'
}) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="hkCaseBody" x1="5" y1="10" x2="27" y2="27" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={active ? '#64748B' : '#475569'} />
        <stop offset="100%" stopColor="#263348" />
      </linearGradient>
      <linearGradient id="hkCaseFlap" x1="16" y1="10" x2="16" y2="19.5" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={active ? '#93C5FD' : '#7C93B8'} />
        <stop offset="100%" stopColor="#3B4D68" />
      </linearGradient>
    </defs>
    {/* Handle */}
    <path
      d="M12.2 10.2V7.8C12.2 6.8 13 6 14 6H18C19 6 19.8 6.8 19.8 7.8V10.2"
      stroke={active ? '#CBD5E1' : '#94A3B8'}
      strokeWidth="2.3"
      strokeLinecap="round"
    />
    {/* Case body with crisp visible border */}
    <rect
      x="5"
      y="10.2"
      width="22"
      height="16.8"
      rx="3.6"
      fill="url(#hkCaseBody)"
      stroke={active ? '#93C5FD' : '#94A3B8'}
      strokeOpacity={active ? '0.85' : '0.55'}
      strokeWidth="1.2"
    />
    {/* Flap */}
    <path
      d="M5 13.8C5 11.8 6.6 10.2 8.6 10.2H23.4C25.4 10.2 27 11.8 27 13.8V15.5C27 17.5 25.4 19.1 23.4 19.1H8.6C6.6 19.1 5 17.5 5 15.5V13.8Z"
      fill="url(#hkCaseFlap)"
    />
    {/* Straps & Bright Buckles */}
    <rect x="8.8" y="13" width="2.3" height="12.2" rx="1" fill="#1E293B" />
    <rect x="20.9" y="13" width="2.3" height="12.2" rx="1" fill="#1E293B" />
    <rect x="8.2" y="17.6" width="3.5" height="2.6" rx="0.8" fill="#F1F5F9" />
    <rect x="20.3" y="17.6" width="3.5" height="2.6" rx="0.8" fill="#F1F5F9" />
    {/* Crisp Bright Gold $ */}
    <text
      x="16"
      y="17.2"
      textAnchor="middle"
      fill="#FDE047"
      fontSize="8.5"
      fontWeight="800"
      fontFamily="sans-serif"
    >
      $
    </text>
  </svg>
));

export const UpcomingCostNavIcon: React.FC<{ active?: boolean; className?: string }> = React.memo(({
  active = false,
  className = 'w-[22px] h-[22px]'
}) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="hkUpBar1" x1="8" y1="17" x2="8" y2="25" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#93C5FD" />
        <stop offset="100%" stopColor="#3B82F6" />
      </linearGradient>
      <linearGradient id="hkUpBar2" x1="16" y1="12" x2="16" y2="25" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#7DD3FC" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
      <linearGradient id="hkUpBar3" x1="24" y1="6" x2="24" y2="25" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#A5F3FC" />
        <stop offset="100%" stopColor="#0891B2" />
      </linearGradient>
    </defs>
    {/* Crisp Base Shelf */}
    <rect x="4" y="24.8" width="24" height="3" rx="1.5" fill={active ? '#E2E8F0' : '#94A3B8'} />
    {/* 3 High-Contrast Rising Bars */}
    <rect x="5.8" y="17.5" width="5.2" height="7.4" rx="1.3" fill="url(#hkUpBar1)" stroke="#DBEAFE" strokeOpacity="0.65" strokeWidth="0.8" />
    <rect x="13.4" y="12.2" width="5.2" height="12.7" rx="1.3" fill="url(#hkUpBar2)" stroke="#E0F2FE" strokeOpacity="0.75" strokeWidth="0.8" />
    <rect x="21" y="6.2" width="5.2" height="18.7" rx="1.3" fill="url(#hkUpBar3)" stroke="#ECFEFF" strokeOpacity="0.9" strokeWidth="0.9" />
  </svg>
));

export const PocketAuditNavIcon: React.FC<{ active?: boolean; className?: string }> = React.memo(({
  active = false,
  className = 'w-[22px] h-[22px]'
}) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    {/* Board Backing */}
    <rect
      x="6.5"
      y="6.2"
      width="19"
      height="22"
      rx="3.2"
      fill={active ? '#64748B' : '#475569'}
      stroke={active ? '#CBD5E1' : '#94A3B8'}
      strokeOpacity="0.7"
      strokeWidth="1"
    />
    {/* Crisp Bright Paper */}
    <path d="M9 9.2H23V23.2L19.8 26.4H9V9.2Z" fill="#F8FAFC" />
    <path d="M19.8 23.2H23L19.8 26.4V23.2Z" fill="#94A3B8" />
    {/* Silver Clip */}
    <rect x="12" y="4.5" width="8" height="3.8" rx="1.4" fill="#E2E8F0" />
    <circle cx="16" cy="4.9" r="1.3" fill="#FFFFFF" />
    {/* High-Contrast Bold Check & Lines */}
    <path d="M11.2 13.5L12.6 14.9L15 12.2" stroke="#059669" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="16.4" y="12.7" width="4.8" height="1.9" rx="0.95" fill="#334155" />
    <rect x="11.3" y="17.2" width="2.5" height="2.5" rx="0.7" stroke="#475569" strokeWidth="1.4" />
    <rect x="15.8" y="17.5" width="5.4" height="1.9" rx="0.95" fill="#475569" />
    <rect x="11.3" y="21.7" width="2.5" height="2.5" rx="0.7" stroke="#475569" strokeWidth="1.4" />
    <rect x="15.8" y="22" width="4.4" height="1.9" rx="0.95" fill="#475569" />
  </svg>
));
