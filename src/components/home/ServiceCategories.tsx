import React from 'react';
import { ECOSYSTEM_CATEGORIES, EcosystemCategory } from './ecosystemData';

interface ServiceCategoriesProps {
  selectedCategory: EcosystemCategory;
  onSelectCategory: (category: EcosystemCategory) => void;
}

export const ServiceCategories: React.FC<ServiceCategoriesProps> = ({
  selectedCategory,
  onSelectCategory,
}) => {
  return (
    <div
      role="tablist"
      aria-label="Filter TonyGists ecosystem services by category"
      className="flex flex-wrap items-center gap-2"
    >
      {ECOSYSTEM_CATEGORIES.map((category) => {
        const isActive = selectedCategory === category;
        return (
          <button
            key={category}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelectCategory(category)}
            className={`px-3.5 py-2 rounded-xl text-xs font-display font-bold tracking-tight transition-all duration-150 cursor-pointer border ${
              isActive
                ? 'bg-slate-950 text-white border-slate-950 dark:bg-blue-600 dark:border-blue-600 dark:text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            {category}
          </button>
        );
      })}
    </div>
  );
};
