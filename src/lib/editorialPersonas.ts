/**
 * Fictional Community Discussion Personas & Distinct Vector Avatars
 *
 * Strictly clearly-identified fictional discussion personas used ONLY for
 * editorial discussion starters. Zero real-person photographs, zero fake email
 * addresses, and zero fabricated verified user badges.
 */

import type { AvatarDesignVariant, Comment, EditorialPersona } from '../types';

export const AVATAR_DESIGN_VARIANTS: Array<{
  id: AvatarDesignVariant;
  label: string;
}> = [
  { id: 'monogram-prism', label: 'Prism Facet' },
  { id: 'geometric-rings', label: 'Geometric Rings' },
  { id: 'duo-split', label: 'Diagonal Split' },
  { id: 'orbital-grid', label: 'Orbital Grid' },
  { id: 'horizon-wave', label: 'Horizon Wave' },
  { id: 'layered-hex', label: 'Hexagon Crest' },
];

export const AVATAR_COLOR_PALETTES: Array<{
  id: string;
  label: string;
  primaryColor: string;
  secondaryColor: string;
}> = [
  { id: 'royal-indigo', label: 'Royal Indigo', primaryColor: '#4338CA', secondaryColor: '#7C3AED' },
  { id: 'emerald-pine', label: 'Emerald Pine', primaryColor: '#047857', secondaryColor: '#10B981' },
  { id: 'crimson-coral', label: 'Crimson Coral', primaryColor: '#BE123C', secondaryColor: '#FB7185' },
  { id: 'slate-cobalt', label: 'Slate Cobalt', primaryColor: '#1E293B', secondaryColor: '#2563EB' },
  { id: 'amber-ochre', label: 'Amber Gold', primaryColor: '#B45309', secondaryColor: '#F59E0B' },
  { id: 'teal-cyan', label: 'Deep Teal', primaryColor: '#0F766E', secondaryColor: '#06B6D4' },
  { id: 'plum-berry', label: 'Plum Berry', primaryColor: '#6B21A8', secondaryColor: '#DB2777' },
  { id: 'bronze-rust', label: 'Copper Bronze', primaryColor: '#9A3412', secondaryColor: '#EA580C' },
  { id: 'ocean-sky', label: 'Ocean Cobalt', primaryColor: '#1D4ED8', secondaryColor: '#0EA5E9' },
  { id: 'olive-moss', label: 'Forest Olive', primaryColor: '#3F6212', secondaryColor: '#84CC16' },
  { id: 'orchid-violet', label: 'Orchid Violet', primaryColor: '#86198F', secondaryColor: '#C026D3' },
  { id: 'ruby-garnet', label: 'Ruby Garnet', primaryColor: '#881337', secondaryColor: '#E11D48' },
  { id: 'imperial-purple', label: 'Tonygists Purple & Gold', primaryColor: '#4C1D95', secondaryColor: '#D97706' },
  { id: 'steel-azure', label: 'Steel Azure', primaryColor: '#0369A1', secondaryColor: '#38BDF8' },
  { id: 'mahogany-rose', label: 'Burgundy Rose', primaryColor: '#701A75', secondaryColor: '#F43F5E' },
];

export const DEFAULT_EDITORIAL_PERSONAS: EditorialPersona[] = [
  {
    id: 'persona_alex_morgan',
    displayName: 'Alex Morgan',
    avatarId: 'avatar_alex_morgan',
    avatarDesign: 'monogram-prism',
    primaryColor: '#4338CA',
    secondaryColor: '#7C3AED',
    textColor: '#FFFFFF',
    toneStyle: 'analytical',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'persona_daniel_williams',
    displayName: 'Daniel Williams',
    avatarId: 'avatar_daniel_williams',
    avatarDesign: 'geometric-rings',
    primaryColor: '#047857',
    secondaryColor: '#10B981',
    textColor: '#FFFFFF',
    toneStyle: 'practical',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'persona_sarah_johnson',
    displayName: 'Sarah Johnson',
    avatarId: 'avatar_sarah_johnson',
    avatarDesign: 'horizon-wave',
    primaryColor: '#BE123C',
    secondaryColor: '#FB7185',
    textColor: '#FFFFFF',
    toneStyle: 'community',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'persona_michael_anderson',
    displayName: 'Michael Anderson',
    avatarId: 'avatar_michael_anderson',
    avatarDesign: 'duo-split',
    primaryColor: '#1E293B',
    secondaryColor: '#2563EB',
    textColor: '#FFFFFF',
    toneStyle: 'founder',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'persona_grace_thompson',
    displayName: 'Grace Thompson',
    avatarId: 'avatar_grace_thompson',
    avatarDesign: 'layered-hex',
    primaryColor: '#B45309',
    secondaryColor: '#F59E0B',
    textColor: '#FFFFFF',
    toneStyle: 'curious',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'persona_david_wilson',
    displayName: 'David Wilson',
    avatarId: 'avatar_david_wilson',
    avatarDesign: 'orbital-grid',
    primaryColor: '#0F766E',
    secondaryColor: '#06B6D4',
    textColor: '#FFFFFF',
    toneStyle: 'analytical',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'persona_emily_carter',
    displayName: 'Emily Carter',
    avatarId: 'avatar_emily_carter',
    avatarDesign: 'monogram-prism',
    primaryColor: '#6B21A8',
    secondaryColor: '#DB2777',
    textColor: '#FFFFFF',
    toneStyle: 'community',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'persona_james_robinson',
    displayName: 'James Robinson',
    avatarId: 'avatar_james_robinson',
    avatarDesign: 'duo-split',
    primaryColor: '#9A3412',
    secondaryColor: '#EA580C',
    textColor: '#FFFFFF',
    toneStyle: 'practical',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'persona_sophia_bennett',
    displayName: 'Sophia Bennett',
    avatarId: 'avatar_sophia_bennett',
    avatarDesign: 'geometric-rings',
    primaryColor: '#1D4ED8',
    secondaryColor: '#0EA5E9',
    textColor: '#FFFFFF',
    toneStyle: 'curious',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'persona_samuel_adams',
    displayName: 'Samuel Adams',
    avatarId: 'avatar_samuel_adams',
    avatarDesign: 'layered-hex',
    primaryColor: '#3F6212',
    secondaryColor: '#65A30D',
    textColor: '#FFFFFF',
    toneStyle: 'founder',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'persona_olivia_martin',
    displayName: 'Olivia Martin',
    avatarId: 'avatar_olivia_martin',
    avatarDesign: 'horizon-wave',
    primaryColor: '#86198F',
    secondaryColor: '#C026D3',
    textColor: '#FFFFFF',
    toneStyle: 'community',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'persona_christopher_lee',
    displayName: 'Christopher Lee',
    avatarId: 'avatar_christopher_lee',
    avatarDesign: 'orbital-grid',
    primaryColor: '#881337',
    secondaryColor: '#E11D48',
    textColor: '#FFFFFF',
    toneStyle: 'analytical',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'persona_esther_williams',
    displayName: 'Esther Williams',
    avatarId: 'avatar_esther_williams',
    avatarDesign: 'monogram-prism',
    primaryColor: '#4C1D95',
    secondaryColor: '#D97706',
    textColor: '#FFFFFF',
    toneStyle: 'founder',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'persona_benjamin_clark',
    displayName: 'Benjamin Clark',
    avatarId: 'avatar_benjamin_clark',
    avatarDesign: 'geometric-rings',
    primaryColor: '#0369A1',
    secondaryColor: '#38BDF8',
    textColor: '#FFFFFF',
    toneStyle: 'practical',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'persona_victoria_brown',
    displayName: 'Victoria Brown',
    avatarId: 'avatar_victoria_brown',
    avatarDesign: 'duo-split',
    primaryColor: '#701A75',
    secondaryColor: '#F43F5E',
    textColor: '#FFFFFF',
    toneStyle: 'curious',
    enabled: true,
    isCustom: false,
  },
];

export function getDisplayInitials(name: string): string {
  const parts = String(name || 'CD')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'CD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function normalizePersonaRecord(
  input: Partial<EditorialPersona>,
  fallbackIndex = 0
): EditorialPersona {
  const fallbackPalette = AVATAR_COLOR_PALETTES[fallbackIndex % AVATAR_COLOR_PALETTES.length];
  const fallbackDesign = AVATAR_DESIGN_VARIANTS[fallbackIndex % AVATAR_DESIGN_VARIANTS.length].id;
  const displayName = String(input.displayName || 'Community Reader').trim().slice(0, 80) || 'Community Reader';
  const slugPart = displayName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || `persona_${fallbackIndex + 1}`;
  const id = String(input.id || `persona_${slugPart}`).trim();
  const avatarId = String(input.avatarId || `avatar_${id.replace(/^persona_/, '')}`).trim();

  return {
    id,
    displayName,
    avatarId,
    avatarDesign: (AVATAR_DESIGN_VARIANTS.some(v => v.id === input.avatarDesign)
      ? input.avatarDesign
      : fallbackDesign) as AvatarDesignVariant,
    primaryColor: /^#[0-9a-f]{6}$/i.test(String(input.primaryColor || ''))
      ? String(input.primaryColor)
      : fallbackPalette.primaryColor,
    secondaryColor: /^#[0-9a-f]{6}$/i.test(String(input.secondaryColor || ''))
      ? String(input.secondaryColor)
      : fallbackPalette.secondaryColor,
    textColor: '#FFFFFF',
    toneStyle: input.toneStyle || 'community',
    enabled: input.enabled !== false,
    isCustom: Boolean(input.isCustom),
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
  };
}

export function sanitizePersonaPool(personas?: EditorialPersona[] | null): EditorialPersona[] {
  if (!Array.isArray(personas) || personas.length === 0) {
    return DEFAULT_EDITORIAL_PERSONAS.map(p => ({ ...p }));
  }
  const seenIds = new Set<string>();
  const normalized: EditorialPersona[] = [];
  personas.forEach((raw, idx) => {
    if (!raw || !raw.displayName) return;
    const p = normalizePersonaRecord(raw, idx);
    if (!seenIds.has(p.id)) {
      seenIds.add(p.id);
      normalized.push(p);
    }
  });
  return normalized.length > 0 ? normalized : DEFAULT_EDITORIAL_PERSONAS.map(p => ({ ...p }));
}

export function buildPersonaAvatarRef(persona: Pick<EditorialPersona, 'id' | 'avatarId' | 'avatarDesign' | 'primaryColor' | 'secondaryColor' | 'displayName'>): string {
  const c1 = (persona.primaryColor || '#4338CA').replace('#', '');
  const c2 = (persona.secondaryColor || '#7C3AED').replace('#', '');
  const initials = getDisplayInitials(persona.displayName);
  return `editorial-avatar://${encodeURIComponent(persona.avatarId || persona.id)}?variant=${encodeURIComponent(persona.avatarDesign)}&c1=${c1}&c2=${c2}&initials=${encodeURIComponent(initials)}`;
}

export function parsePersonaAvatarRef(avatarRef?: string): {
  avatarId?: string;
  avatarDesign?: AvatarDesignVariant;
  primaryColor?: string;
  secondaryColor?: string;
  initials?: string;
} | null {
  if (!avatarRef || !avatarRef.startsWith('editorial-avatar://')) return null;
  try {
    const withoutScheme = avatarRef.slice('editorial-avatar://'.length);
    const [rawId, queryStr = ''] = withoutScheme.split('?');
    const params = new URLSearchParams(queryStr);
    const variant = params.get('variant') as AvatarDesignVariant | null;
    const c1 = params.get('c1');
    const c2 = params.get('c2');
    const initials = params.get('initials') || undefined;
    return {
      avatarId: decodeURIComponent(rawId || ''),
      avatarDesign: AVATAR_DESIGN_VARIANTS.some(v => v.id === variant) ? (variant as AvatarDesignVariant) : undefined,
      primaryColor: c1 && /^[0-9a-f]{6}$/i.test(c1) ? `#${c1}` : undefined,
      secondaryColor: c2 && /^[0-9a-f]{6}$/i.test(c2) ? `#${c2}` : undefined,
      initials,
    };
  } catch {
    return null;
  }
}

export function resolvePersonaForComment(
  comment: Partial<Comment>,
  pool: EditorialPersona[] = DEFAULT_EDITORIAL_PERSONAS
): EditorialPersona {
  const safePool = sanitizePersonaPool(pool);
  if (comment.personaId) {
    const byId = safePool.find(p => p.id === comment.personaId);
    if (byId) {
      return {
        ...byId,
        avatarDesign: comment.avatarDesign || byId.avatarDesign,
        primaryColor: comment.avatarColors?.[0] || byId.primaryColor,
        secondaryColor: comment.avatarColors?.[1] || byId.secondaryColor,
      };
    }
  }

  const parsedRef = parsePersonaAvatarRef(comment.avatarRef);
  if (comment.authorName && comment.authorName !== 'Tonygists Editorial Team') {
    const byName = safePool.find(p => p.displayName.toLowerCase() === String(comment.authorName).toLowerCase());
    if (byName) return byName;

    return normalizePersonaRecord({
      id: comment.personaId || `persona_${String(comment.authorName).toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      displayName: comment.authorName,
      avatarId: parsedRef?.avatarId,
      avatarDesign: comment.avatarDesign || parsedRef?.avatarDesign,
      primaryColor: comment.avatarColors?.[0] || parsedRef?.primaryColor,
      secondaryColor: comment.avatarColors?.[1] || parsedRef?.secondaryColor,
      enabled: true,
    });
  }

  // Deterministic fallback for any legacy entry without personaId
  const seedInput = String(comment.id || comment.postId || 'default');
  let h = 2166136261;
  for (let i = 0; i < seedInput.length; i++) {
    h ^= seedInput.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const idx = Math.abs(h >>> 0) % safePool.length;
  return safePool[idx];
}
