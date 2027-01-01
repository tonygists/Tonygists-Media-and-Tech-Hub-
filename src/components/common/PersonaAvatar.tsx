import React, { useId } from 'react';
import { AvatarDesignVariant } from '../../types';
import { getDisplayInitials } from '../../lib/editorialPersonas';

interface PersonaAvatarProps {
  displayName: string;
  personaId?: string;
  avatarDesign?: AvatarDesignVariant;
  primaryColor?: string;
  secondaryColor?: string;
  size?: 'sm' | 'md' | 'lg';
  sizeClassName?: string;
  className?: string;
}

const SIZE_CLASS_MAP: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-12 h-12',
};

/**
 * Distinct non-photographic SVG avatar component for fictional community
 * discussion personas. Each persona maintains consistent colors, pattern
 * geometry, and monogram across every article.
 */
export const PersonaAvatar: React.FC<PersonaAvatarProps> = ({
  displayName,
  personaId = 'persona',
  avatarDesign = 'monogram-prism',
  primaryColor = '#4338CA',
  secondaryColor = '#7C3AED',
  size,
  sizeClassName,
  className = '',
}) => {
  const reactUid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const resolvedSizeClass = sizeClassName || (size ? SIZE_CLASS_MAP[size] : 'w-10 h-10');
  const initials = getDisplayInitials(displayName);
  const gradId = `pgrad_${personaId.replace(/[^a-zA-Z0-9_-]/g, '')}_${avatarDesign}_${reactUid}`;

  return (
    <div
      className={`${resolvedSizeClass} rounded-xl overflow-hidden shrink-0 border border-white/25 dark:border-amber-400/30 shadow-sm relative select-none ${className}`}
      aria-label={`${displayName} discussion persona avatar`}
      title={`${displayName} · Community Discussion Persona`}
    >
      <svg
        viewBox="0 0 64 64"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full block"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={primaryColor} />
            <stop offset="100%" stopColor={secondaryColor} />
          </linearGradient>
        </defs>

        <rect width="64" height="64" fill={`url(#${gradId})`} />

        {avatarDesign === 'monogram-prism' && (
          <>
            <polygon points="0,0 64,0 32,34" fill="#FFFFFF" fillOpacity="0.12" />
            <polygon points="64,64 18,64 64,22" fill="#000000" fillOpacity="0.16" />
          </>
        )}

        {avatarDesign === 'geometric-rings' && (
          <>
            <circle cx="52" cy="14" r="22" fill="none" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="3" />
            <circle cx="12" cy="52" r="18" fill="none" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="3" />
          </>
        )}

        {avatarDesign === 'duo-split' && (
          <>
            <polygon points="0,64 64,0 64,64" fill="#000000" fillOpacity="0.18" />
            <line x1="0" y1="64" x2="64" y2="0" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.5" />
          </>
        )}

        {avatarDesign === 'orbital-grid' && (
          <>
            <path
              d="M0 16H64 M0 32H64 M0 48H64 M16 0V64 M32 0V64 M48 0V64"
              stroke="#FFFFFF"
              strokeOpacity="0.12"
              strokeWidth="1"
            />
            <circle cx="50" cy="50" r="9" fill="#FFFFFF" fillOpacity="0.16" />
          </>
        )}

        {avatarDesign === 'horizon-wave' && (
          <>
            <path
              d="M0,42 C18,32 42,52 64,38 L64,64 L0,64 Z"
              fill="#FFFFFF"
              fillOpacity="0.16"
            />
            <path
              d="M0,52 C22,42 40,58 64,46 L64,64 L0,64 Z"
              fill="#000000"
              fillOpacity="0.14"
            />
          </>
        )}

        {avatarDesign === 'layered-hex' && (
          <>
            <polygon
              points="32,6 54,19 54,45 32,58 10,45 10,19"
              fill="#FFFFFF"
              fillOpacity="0.11"
              stroke="#FFFFFF"
              strokeOpacity="0.26"
              strokeWidth="1.5"
            />
          </>
        )}

        <text
          x="32"
          y="33"
          textAnchor="middle"
          dominantBaseline="central"
          fill="#FFFFFF"
          fontSize="22"
          fontWeight="700"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
          letterSpacing="0.04em"
        >
          {initials}
        </text>
      </svg>
    </div>
  );
};
