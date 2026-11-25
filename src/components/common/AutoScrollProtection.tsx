import React, { useEffect } from 'react';

/** Prevent scripts/widgets from moving the page unless the scroll is user-initiated. */
export const AutoScrollProtection: React.FC = () => {
  useEffect(() => {
    const win = window as any;
    const originalScrollTo = window.scrollTo.bind(window);
    const originalScrollBy = window.scrollBy.bind(window);
    const originalElementScrollIntoView = Element.prototype.scrollIntoView;
    const originalElementScrollTo = Element.prototype.scrollTo;
    const originalElementScrollBy = Element.prototype.scrollBy;

    const userInitiated = () => Boolean(win.navigator?.userActivation?.isActive);

    window.scrollTo = ((...args: Parameters<typeof window.scrollTo>) => {
      if (userInitiated()) originalScrollTo(...args);
    }) as typeof window.scrollTo;
    window.scrollBy = ((...args: Parameters<typeof window.scrollBy>) => {
      if (userInitiated()) originalScrollBy(...args);
    }) as typeof window.scrollBy;

    Element.prototype.scrollIntoView = function (...args: Parameters<typeof originalElementScrollIntoView>) {
      if (userInitiated()) originalElementScrollIntoView.apply(this, args);
    };
    if (originalElementScrollTo) {
      Element.prototype.scrollTo = function (...args: Parameters<typeof originalElementScrollTo>) {
        if (userInitiated()) originalElementScrollTo.apply(this, args);
      };
    }
    if (originalElementScrollBy) {
      Element.prototype.scrollBy = function (...args: Parameters<typeof originalElementScrollBy>) {
        if (userInitiated()) originalElementScrollBy.apply(this, args);
      };
    }

    return () => {
      window.scrollTo = originalScrollTo;
      window.scrollBy = originalScrollBy;
      Element.prototype.scrollIntoView = originalElementScrollIntoView;
      if (originalElementScrollTo) Element.prototype.scrollTo = originalElementScrollTo;
      if (originalElementScrollBy) Element.prototype.scrollBy = originalElementScrollBy;
    };
  }, []);

  return null;
};
