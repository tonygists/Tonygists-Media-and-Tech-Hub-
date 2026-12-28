import React from 'react';
import {
  Video,
  Users,
  StickyNote,
  Smartphone,
  Mail,
  GraduationCap,
  ShieldCheck,
  BookOpen,
  Briefcase,
  PhoneCall,
  ClipboardList,
  Heart,
} from 'lucide-react';
import { ACCENT_TOKENS, EcosystemAccent } from './ecosystemData';

interface ServiceIconBadgeProps {
  serviceId: string;
  accent: EcosystemAccent;
  size?: 'sm' | 'md' | 'lg';
}

export const ServiceIconBadge: React.FC<ServiceIconBadgeProps> = ({
  serviceId,
  accent,
  size = 'md',
}) => {
  const token = ACCENT_TOKENS[accent];

  const sizeClasses =
    size === 'sm'
      ? 'w-9 h-9 rounded-xl'
      : size === 'lg'
        ? 'w-12 h-12 rounded-2xl'
        : 'w-11 h-11 rounded-xl';

  const iconClasses =
    size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';

  const renderIcon = () => {
    switch (serviceId) {
      case 'talkio':
        return <Video className={iconClasses} />;
      case 'admin-portal':
        return <Users className={iconClasses} />;
      case 'keep':
        return <StickyNote className={iconClasses} />;
      case 'appstore':
        return <Smartphone className={iconClasses} />;
      case 'mail':
        return <Mail className={iconClasses} />;
      case 'smart-test-hub':
        return <GraduationCap className={iconClasses} />;
      case 'copyright':
        return <ShieldCheck className={iconClasses} />;
      case 'research':
        return <BookOpen className={iconClasses} />;
      case 'portfolio':
        return <Briefcase className={iconClasses} />;
      case 'video-call':
        return <PhoneCall className={iconClasses} />;
      case 'forms':
        return <ClipboardList className={iconClasses} />;
      case 'weddings':
        return <Heart className={iconClasses} />;
      default:
        return <Smartphone className={iconClasses} />;
    }
  };

  return (
    <div
      className={`${sizeClasses} ${token.iconBg} ${token.iconText} flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105`}
      aria-hidden="true"
    >
      {renderIcon()}
    </div>
  );
};
