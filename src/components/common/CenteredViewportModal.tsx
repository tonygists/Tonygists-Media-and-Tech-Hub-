import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

export interface CenteredViewportModalProps {
  isOpen: boolean;
  onClose?: () => void;
  ariaLabelledBy?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
  zIndexClass?: string;
  closeOnBackdropClick?: boolean;
}

export const CenteredViewportModal: React.FC<CenteredViewportModalProps> = ({
  isOpen,
  onClose,
  ariaLabelledBy,
  children,
  maxWidthClass = 'max-w-lg',
  zIndexClass = 'z-[9999]',
  closeOnBackdropClick = true,
}) => {
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
      className={`fixed inset-0 ${zIndexClass} bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto`}
      onClick={() => {
        if (closeOnBackdropClick && onClose) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[92vh] my-auto flex flex-col`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalNode, document.body);
  }
  return modalNode;
};
