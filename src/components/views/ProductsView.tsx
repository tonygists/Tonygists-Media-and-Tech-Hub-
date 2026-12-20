import React, { useState, useEffect } from 'react';
import { 
  Monitor, School, Activity, FileCheck, Compass, Wifi, 
  HelpCircle, CheckCircle2, ChevronRight, Play, ShoppingBag, 
  Sparkles, ExternalLink, CreditCard, ShieldCheck, Download, LogIn,
  Search, Filter, RotateCcw, SlidersHorizontal, Tag
} from 'lucide-react';
import { TechProduct, SiteSettings } from '../../types';
import { fetchProducts, createClientOrder, subscribeToProducts } from '../../lib/db';
import { User as FirebaseUser } from 'firebase/auth';
import { FALLBACK_PRODUCTS } from '../../data/mockData';
import { COMPANY_PROFILE } from '../../data/companyProfile';

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  MonitorCheck: Monitor,
  School,
  Activity,
  FileCheck,
  Compass,
  Wifi
};

interface ProductsViewProps {
  user: FirebaseUser | null;
  onLogin: () => void;
  setTab: (tab: string, itemId?: string) => void;
  isDarkMode: boolean;
  selectedProductId?: string | null;
  setSelectedProductId?: (id: string | null) => void;
  siteSettings?: SiteSettings | null;
}

export const ProductsView: React.FC<ProductsViewProps> = ({
  user,
  onLogin,
  setTab,
  isDarkMode,
  selectedProductId,
  setSelectedProductId,
  siteSettings
}) => {
  const [products, setProducts] = useState<TechProduct[]>([]);

  // Search and Advanced Filtering states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [minPrice, setMinPrice] = useState<number>(0);
  const [maxPrice, setMaxPrice] = useState<number>(150000);
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([]);

  // Helpers to safely process types
  const getProductCategory = (product: TechProduct): string => {
    const title = product.title.toLowerCase();
    const desc = product.description.toLowerCase();
    
    if (title.includes('cbt') || title.includes('exam') || desc.includes('cbt') || desc.includes('exam')) {
      return 'CBT Software';
    }
    if (title.includes('school') || title.includes('learning') || title.includes('lms') || title.includes('classhub') || desc.includes('school') || desc.includes('lms')) {
      return 'School Management System';
    }
    if (title.includes('scratch') || title.includes('result') || desc.includes('scratch') || desc.includes('result')) {
      return 'Result Checkers';
    }
    if (title.includes('vtu') || title.includes('telecom') || title.includes('airtime') || desc.includes('vtu') || title.includes('nairapay')) {
      return 'Telecom VTU Scripts';
    }
    return 'Utility Software';
  };

  const getNumericPrice = (product: TechProduct): number => {
    if (product.numericPrice) return product.numericPrice;
    const cleaned = product.price.replace(/[^0-9]/g, '');
    const parsed = parseInt(cleaned, 10);
    return isNaN(parsed) ? 0 : parsed;
  };

  // Deep-linked product selection
  useEffect(() => {
    if (selectedProductId && products.length > 0) {
      // Stationary selection without automatic page movement
    }
  }, [selectedProductId, products]);
  const [selectedProduct, setSelectedProduct] = useState<TechProduct | null>(null);
  
  // Checkout & Demo states
  const [checkoutProduct, setCheckoutProduct] = useState<TechProduct | null>(null);
  const [isDemoOpen, setIsDemoOpen] = useState(false);
  const [demoScreenshotIndex, setDemoScreenshotIndex] = useState(0);

  // Simulated Payment States
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'bank'>('card');
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [placedOrderId, setPlacedOrderId] = useState('');

  useEffect(() => {
    const unsubscribe = subscribeToProducts((data) => {
      setProducts(data);
      if (data.length > 0) {
        const prices = data.map(p => {
          if (p.numericPrice) return p.numericPrice;
          const cleaned = p.price.replace(/[^0-9]/g, '');
          const parsed = parseInt(cleaned, 10);
          return isNaN(parsed) ? 150000 : parsed;
        });
        const highestPrice = Math.max(...prices, 150000);
        const lowestPrice = Math.min(...prices, 0);
        setMaxPrice(highestPrice);
        setMinPrice(lowestPrice);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('All');
    setSelectedFeatures([]);
    if (products.length > 0) {
      const prices = products.map(p => getNumericPrice(p));
      setMaxPrice(Math.max(...prices, 150000));
      setMinPrice(Math.min(...prices, 0));
    }
  };

  // Compile categories & features dynamically
  const categoriesList = ['All', ...Array.from(new Set(products.map(p => getProductCategory(p))))];
  const allAvailableFeatures = Array.from(new Set(products.flatMap(p => p.features || []))).sort();

  // Filter application pipeline
  const filteredProducts = products.filter((product) => {
    // 1. Keyword search
    const query = searchQuery.trim().toLowerCase();
    if (query) {
      const inTitle = product.title.toLowerCase().includes(query);
      const inDesc = product.description.toLowerCase().includes(query);
      if (!inTitle && !inDesc) return false;
    }

    // 2. Category matching
    const catOfProduct = getProductCategory(product);
    if (selectedCategory !== 'All' && catOfProduct !== selectedCategory) {
      return false;
    }

    // 3. Price range matching
    const numPrice = getNumericPrice(product);
    if (numPrice < minPrice || numPrice > maxPrice) {
      return false;
    }

    // 4. Feature matching
    if (selectedFeatures.length > 0) {
      const hasAll = selectedFeatures.every(f => product.features?.includes(f));
      if (!hasAll) return false;
    }

    return true;
  });

  const handleOpenCheckout = (product: TechProduct) => {
    if (!user) {
      onLogin();
      return;
    }
    setCheckoutProduct(product);
    setPaymentSuccess(false);
    setPlacedOrderId('');
  };

  const handleSimulatePayment = async () => {
    if (!user || !checkoutProduct) return;
    
    setIsProcessingPayment(true);
    try {
      // Simulate transaction speed latency
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Save order in db under active userId
      const orderId = await createClientOrder(
        user.uid,
        user.email || '',
        checkoutProduct.id,
        checkoutProduct.title,
        checkoutProduct.price,
        checkoutProduct.downloadUrl
      );

      setPlacedOrderId(orderId);
      setPaymentSuccess(true);
    } catch (err) {
      alert("Billing connection error. Direct database write blocked. Ensure configurations.");
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const handleOpenDemo = (product: TechProduct) => {
    setSelectedProduct(product);
    setDemoScreenshotIndex(0);
    setIsDemoOpen(true);
  };

  return (
    <div className={`py-8 space-y-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-left ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>
      
      {/* Tab Header */}
      <div className="text-center max-w-3xl mx-auto space-y-4">
        <span className="text-rose-500 font-mono text-xs uppercase tracking-widest font-bold">Digital Products &amp; Platforms</span>
        <h1 className="text-3xl md:text-5xl font-display font-bold text-slate-900 dark:text-white tracking-tight">
          {siteSettings?.applicationsDirectoryTitle || "Tonygists Digital Products & Applications"}
        </h1>
        <p className="text-slate-600 dark:text-slate-400 text-sm md:text-base leading-relaxed">
          {siteSettings?.applicationsDirectorySubtitle || COMPANY_PROFILE.positioning}
        </p>
      </div>

      {/* Categorized Official Digital Ecosystem Directory */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
        <div className="space-y-1">
          <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#315BFF] dark:text-[#7FA0FF] font-semibold">
            {COMPANY_PROFILE.name}
          </p>
          <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
            Product &amp; Platform Ecosystem
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {COMPANY_PROFILE.productEcosystem.map((group) => (
            <div
              key={group.category}
              className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
            >
              <div>
                <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                  {group.category}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{group.subtitle}</p>
              </div>
              <ul className="space-y-2">
                {group.items.map((item) => (
                  <li key={item.name} className="text-xs flex items-start justify-between gap-2">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {item.name}
                    </span>
                    {item.url ? (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#315BFF] dark:text-[#7FA0FF] hover:underline font-semibold shrink-0"
                      >
                        Open
                      </a>
                    ) : item.internalPath && item.internalTab ? (
                      <a
                        href={item.internalPath}
                        onClick={(e) => {
                          if (e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
                            e.preventDefault();
                            setTab(item.internalTab!);
                          }
                        }}
                        className="text-[#315BFF] dark:text-[#7FA0FF] hover:underline font-semibold shrink-0"
                      >
                        View
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Bento Grid Store Layout with Sidebar Filters */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        
        {/* Left Column: Advanced Search & Filtering Sidebar controls */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-6">
            
            {/* Header with quick reset */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <SlidersHorizontal className="w-4 h-4 text-rose-500" />
                <h2 className="font-display font-bold text-xs uppercase tracking-wider text-slate-900 dark:text-slate-100">Filters</h2>
              </div>
              <button
                onClick={handleResetFilters}
                className="text-[10px] uppercase font-mono text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition flex items-center space-x-1 cursor-pointer bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 p-1.5 px-2.5 rounded-lg font-bold"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            {/* Keyword Search */}
            <div className="space-y-2">
              <label className="text-[10px] uppercase font-mono text-slate-500 dark:text-slate-400 font-bold block">Keywords search</label>
              <div className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="CBT software, Result..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 pl-9 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:border-rose-500 font-normal shadow-inner"
                />
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-950 dark:hover:text-white text-xs font-bold"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            {/* Category Filter */}
            <div className="space-y-2">
              <label className="text-[10px] uppercase font-mono text-slate-500 dark:text-slate-400 font-bold block">Software categories</label>
              <div className="flex flex-col space-y-1">
                {categoriesList.map((category) => {
                  const count = products.filter(p => category === 'All' || getProductCategory(p) === category).length;
                  const isActive = selectedCategory === category;
                  return (
                    <button
                      key={category}
                      onClick={() => setSelectedCategory(category)}
                      className={`w-full flex items-center justify-between text-left text-xs p-2.5 px-3 rounded-xl transition-all cursor-pointer font-medium ${
                        isActive 
                          ? 'bg-[#315BFF] text-white font-bold shadow-md' 
                          : 'bg-slate-50 dark:bg-slate-950/25 hover:bg-slate-100 dark:hover:bg-slate-950/50 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-100 dark:border-transparent'
                      }`}
                    >
                      <div className="flex items-center space-x-2 truncate">
                        <Tag className="w-3.5 h-3.5 opacity-70" />
                        <span className="truncate">{category}</span>
                      </div>
                      <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full ${isActive ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Price Range Filter */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-[10px] uppercase font-mono text-slate-500 dark:text-slate-400 font-bold block">Price range (₦)</label>
                <span className="text-[10px] text-[#315BFF] dark:text-blue-400 font-bold font-mono">
                  ₦{minPrice.toLocaleString()} - ₦{maxPrice.toLocaleString()}
                </span>
              </div>
              
              {/* Max Price Slider */}
              <div className="space-y-1">
                <input
                  type="range"
                  min="0"
                  max="150000"
                  step="5000"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(parseInt(e.target.value))}
                  className="w-full accent-[#315BFF] bg-slate-200 dark:bg-slate-900 cursor-pointer h-1 rounded-lg"
                />
                <div className="flex justify-between text-[8px] font-mono text-slate-500">
                  <span>₦0</span>
                  <span>₦150k+</span>
                </div>
              </div>

              {/* Precise Min/Max inputs */}
              <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[10px]">
                <div className="space-y-1">
                  <span className="text-[9px] text-slate-500 font-sans">Min Price ₦</span>
                  <input
                    type="number"
                    value={minPrice}
                    onChange={(e) => setMinPrice(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2 text-center text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[9px] text-slate-500 font-sans">Max Price ₦</span>
                  <input
                    type="number"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2 text-center text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              {/* Quick Pricing Options */}
              <div className="grid grid-cols-2 gap-1.5 pt-2">
                {[
                  { label: 'All prices', min: 0, max: 150000 },
                  { label: 'Under ₦50k', min: 0, max: 50000 },
                  { label: '₦50k - ₦100k', min: 50000, max: 100000 },
                  { label: 'Above ₦100k', min: 100000, max: 150000 },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    onClick={() => {
                      setMinPrice(opt.min);
                      setMaxPrice(opt.max);
                    }}
                    className="text-[9px] font-bold p-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white text-center truncate cursor-pointer active:scale-95 transition-all"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Specific Features Filter */}
            {allAvailableFeatures.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] uppercase font-mono text-slate-500 dark:text-slate-400 font-bold block">Filter by features</label>
                  {selectedFeatures.length > 0 && (
                    <button
                      onClick={() => setSelectedFeatures([])}
                      className="text-[9px] text-rose-500 hover:underline font-bold"
                    >
                      Clear ({selectedFeatures.length})
                    </button>
                  )}
                </div>
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950/50 p-2.5 h-44 overflow-y-auto space-y-2 text-left">
                  {allAvailableFeatures.map((feat) => {
                    const isChecked = selectedFeatures.includes(feat);
                    const matchingCount = products.filter(p => p.features?.includes(feat)).length;
                    
                    return (
                      <label
                                    className="flex items-start space-x-2 text-[10px] text-slate-705 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer select-none font-medium leading-relaxed"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedFeatures([...selectedFeatures, feat]);
                            } else {
                              setSelectedFeatures(selectedFeatures.filter(f => f !== feat));
                            }
                          }}
                          className="mt-0.5 rounded text-[#315BFF] bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-800 focus:ring-[#315BFF] w-3 h-3 cursor-pointer"
                        />
                        <span className="flex-1 truncate" title={feat}>{feat}</span>
                        <span className="font-mono text-[8px] text-slate-500 font-bold">({matchingCount})</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

          </div>
        </div>

        {/* Right Column: Products List Grid matching advanced parameters */}
        <div className="lg:col-span-3 space-y-6">
          
          {/* Active Filter Indicators / Quick Result Counters */}
          <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 px-6 text-xs text-slate-600 dark:text-slate-400">
            <div>
              Showing <span className="text-[#315BFF] dark:text-blue-400 font-bold font-mono text-sm">{filteredProducts.length}</span> of <span className="font-mono font-bold">{products.length}</span> premium applications
            </div>
            
            {(searchQuery || selectedCategory !== 'All' || selectedFeatures.length > 0 || minPrice > 0 || maxPrice < 150000) && (
              <div className="flex items-center space-x-2">
                <span className="text-[10px] text-slate-500 uppercase font-mono">Filters active:</span>
                <button
                  onClick={handleResetFilters}
                  className="bg-[#315BFF]/10 border border-[#315BFF]/20 text-[#315BFF] dark:text-blue-400 hover:bg-[#315BFF] hover:text-white text-[10px] font-bold p-1 px-2.5 rounded-lg transition-all cursor-pointer"
                >
                  Clear Active Filters
                </button>
              </div>
            )}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="py-20 text-center rounded-3xl bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="w-16 h-16 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-full flex items-center justify-center mx-auto text-slate-500">
                <Filter className="w-8 h-8 text-[#315BFF]/70" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">No Products Found</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                  We couldn't find any premium applications matching your keyword search, category bounds, price values, or specific features checklists.
                </p>
              </div>
              <button
                onClick={handleResetFilters}
                className="bg-[#315BFF] hover:bg-[#254EDB] text-white font-bold p-2.5 px-6 rounded-xl transition cursor-pointer text-xs uppercase hover:scale-102"
              >
                Reset Search Parameters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {filteredProducts.map((product) => {
                const IconComp = iconMap[product.imageKey] || Monitor;
                return (
                  <div 
                    id={`product-card-${product.id}`}
                    key={product.id} 
                    className={`bg-white dark:bg-slate-900/60 border rounded-3xl p-6 md:p-8 flex flex-col justify-between hover:border-blue-500/30 hover:shadow-xl transition-all duration-300 ${
                      product.id === selectedProductId 
                        ? 'border-blue-500 ring-4 ring-blue-500/20 shadow-[0_0_25px_rgba(59,130,246,0.15)] scale-[1.01]' 
                        : 'border-slate-200 dark:border-white/10'
                    }`}
                  >
                    <div className="space-y-6 text-left">
                      
                      {/* Visual Header */}
                      <div className="flex items-start justify-between">
                        <div className="flex items-center space-x-4 max-w-[85%]">
                          <div className="w-13 h-13 bg-blue-600/10 border border-blue-500/25 rounded-2xl flex items-center justify-center text-blue-500 flex-shrink-0">
                            <IconComp className="w-6 h-6" />
                          </div>
                          <div className="truncate">
                            <h3 className="font-display font-medium text-lg text-slate-900 dark:text-white leading-snug truncate" title={product.title}>
                              {product.title}
                            </h3>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <span className="text-rose-500 font-mono text-xs font-bold">{product.price}</span>
                              <span className="text-slate-600 text-[10px] hidden sm:inline">&bull;</span>
                              <div className="flex items-center space-x-1 text-[9px] uppercase tracking-wider text-cyan-400 font-mono font-bold bg-cyan-500/5 px-2 py-0.5 rounded border border-cyan-500/20">
                                <Tag className="w-2.5 h-2.5" />
                                <span>{getProductCategory(product)}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                        <span className="text-[9px] uppercase font-mono tracking-widest text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 rounded-full leading-3 h-5 flex-shrink-0">
                          Ready
                        </span>
                      </div>

                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed min-h-[4rem]">
                        {product.description}
                      </p>

                      {/* Checklist panel */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-4 border-t border-slate-100 dark:border-white/5">
                        {product.features?.map(feat => (
                          <div key={feat} className="flex items-start space-x-2 text-xs text-slate-700 dark:text-slate-300">
                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-500 mt-0.5 flex-shrink-0" />
                            <span className="leading-tight">{feat}</span>
                          </div>
                        ))}
                      </div>

                    </div>

                    {/* Action Buttons */}
                    <div className="grid grid-cols-2 gap-4 mt-8 pt-6 border-t border-slate-100 dark:border-white/5 select-none text-xs">
                      <button
                        onClick={() => handleOpenDemo(product)}
                        className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold py-3 rounded-xl transition-all border border-slate-200 dark:border-slate-800 flex items-center justify-center space-x-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 text-blue-500" />
                        <span>Preview Demo</span>
                      </button>
                      <button
                        onClick={() => handleOpenCheckout(product)}
                        className="bg-[#315BFF] hover:bg-[#254EDB] text-white font-bold py-3 rounded-xl transition-all flex items-center justify-center space-x-1.5 cursor-pointer shadow shadow-blue-900/20 active:scale-95"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>Buy Now</span>
                      </button>
                    </div>

                  </div>
                );
              })}
            </div>
          )}

        </div>

      </div>

      {/* 2. DEMO LIGHTBOX POPUP */}
      {isDemoOpen && selectedProduct && (() => {
        const mediaItems: { type: 'image' | 'video'; url: string }[] = [];
        if (selectedProduct.screenshots) {
          selectedProduct.screenshots.forEach(url => {
            mediaItems.push({ type: 'image', url });
          });
        }
        if (selectedProduct.videoUrls) {
          selectedProduct.videoUrls.forEach(url => {
            mediaItems.push({ type: 'video', url });
          });
        }
        if (mediaItems.length === 0) {
          mediaItems.push({ type: 'image', url: '/images/editorial/mobile-dev.jpg' });
        }

        const getYouTubeId = (url: string) => {
          const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
          const match = url.match(regExp);
          return (match && match[2].length === 11) ? match[2] : null;
        };

        const activeMedia = mediaItems[demoScreenshotIndex] || mediaItems[0];
        const youtubeId = activeMedia.type === 'video' ? getYouTubeId(activeMedia.url) : null;

        return (
          <div className="fixed inset-0 bg-black/90 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="relative bg-slate-950 border border-slate-800 rounded-3xl p-6 md:p-8 max-w-2xl w-full text-left shadow-2xl animate-scaleUp">
              
              <button 
                onClick={() => setIsDemoOpen(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
              >
                <XIcon className="w-5 h-5" />
              </button>

              <div className="space-y-4 text-xs font-semibold mb-6">
                <span className="text-blue-500 font-mono tracking-widest text-[9px] uppercase border border-blue-500/20 bg-blue-500/10 px-2 py-0.5 rounded-full">Interactive Demo</span>
                <h3 className="font-display font-bold text-xl text-white leading-tight">
                  {selectedProduct.title} &mdash; Preview Gallery
                </h3>
                <p className="text-slate-400 font-normal leading-relaxed text-xs">
                  Review screenshots, mockups and interactive demonstration playbacks for this digital pack.
                </p>
              </div>

              {/* Screens slider */}
              <div className="space-y-4">
                <div className="relative rounded-2xl overflow-hidden h-60 sm:h-80 bg-slate-900 border border-slate-800 flex items-center justify-center">
                  {activeMedia.type === 'video' ? (
                    youtubeId ? (
                      <iframe
                        src={`https://www.youtube.com/embed/${youtubeId}?autoplay=0`}
                        title="YouTube video player"
                        className="w-full h-full rounded-2xl"
                        frameBorder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      ></iframe>
                    ) : (
                      <video 
                        controls 
                        playsInline 
                        src={activeMedia.url || undefined} 
                        className="w-full h-full object-cover rounded-2xl z-10" 
                      />
                    )
                  ) : (
                    <img 
                      referrerPolicy="no-referrer"
                      src={activeMedia.url || undefined} 
                      alt="screenshot" 
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute top-3 right-3 text-[10px] font-mono bg-black/80 text-white px-2.5 py-1 rounded-full z-20">
                    {activeMedia.type === 'video' ? 'Video' : 'Screen'} {demoScreenshotIndex + 1} of {mediaItems.length}
                  </div>
                </div>

                {/* Small icons slider control */}
                <div className="flex items-center space-x-2 overflow-x-auto py-1 max-w-full">
                  {mediaItems.map((item, idx) => (
                    <button
                      key={`${idx}-${item.url}`}
                      onClick={() => {
                        setDemoScreenshotIndex(idx);
                      }}
                      className={`w-16 h-12 rounded-lg overflow-hidden border transition-all flex-shrink-0 relative ${
                        demoScreenshotIndex === idx ? 'border-rose-500 scale-95' : 'border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {item.type === 'video' ? (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900 text-slate-300">
                          <Play className="w-4 h-4 text-rose-500" />
                          <span className="text-[7px] font-mono mt-0.5 uppercase tracking-widest text-slate-400">VID</span>
                        </div>
                      ) : (
                        <img referrerPolicy="no-referrer" src={item.url || undefined} className="w-full h-full object-cover" alt="thumbnail" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

            </div>
          </div>
        );
      })()}

      {/* 3. SIMULATED BILLING MODAL CHECKOUT */}
      {checkoutProduct && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="relative bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 max-w-md w-full text-left shadow-2xl animate-scaleUp">
            
            <button 
              onClick={() => setCheckoutProduct(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <XIcon className="w-5 h-5" />
            </button>

            <div className="space-y-1.5 text-xs mb-6 select-none border-b border-slate-800/60 pb-4">
              <div className="flex items-center space-x-1 font-mono text-xs font-bold text-rose-500 mb-1">
                <CreditCard className="w-3.5 h-3.5" />
                <span>NIGERIAN BILLING PORTAL (SIMULATOR)</span>
              </div>
              <h3 className="font-display font-bold text-lg text-white">
                TonyGists Media Checkout
              </h3>
              <p className="text-slate-400 font-normal leading-relaxed text-[11px]">
                Product license allocation logs securely with Google identity credentials.
              </p>
            </div>

            {paymentSuccess ? (
              <div className="space-y-6 py-6 text-center text-xs">
                <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto animate-bounce" />
                <div className="space-y-2">
                  <h4 className="font-display font-bold text-lg text-white">₦ Purchase Completed successfully!</h4>
                  <p className="text-slate-400 font-normal leading-relaxed">
                    License registered under Invoice ID: <span className="font-mono text-rose-500 font-bold">{placedOrderId}</span>
                  </p>
                  <p className="text-slate-400 text-[11px] font-normal leading-relaxed">
                    You can instantly download, track, and review this product code inside your private dashboard panel.
                  </p>
                </div>
                <div className="flex items-center space-x-2 pt-2">
                  <button
                    onClick={() => { setCheckoutProduct(null); setTab('dashboard'); }}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-lg text-center"
                  >
                    Go To Client Dashboard
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6 text-xs">
                
                {/* Product summary card */}
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] text-slate-400 font-mono leading-none">ORDER ITEM</p>
                    <h4 className="font-display font-semibold text-white text-xs mt-1.5 truncate max-w-[200px]">{checkoutProduct.title}</h4>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-slate-400 font-mono leading-none">COST (Naira)</p>
                    <p className="text-xs font-bold text-rose-500 mt-1.5">{checkoutProduct.price}</p>
                  </div>
                </div>

                {/* User email validator details */}
                <div className="space-y-1 bg-slate-950/40 p-3 rounded-lg">
                  <p className="text-[10px] text-slate-400">REGISTERED CLIENT LICENSE HOLDER</p>
                  <div className="flex items-center space-x-2 mt-1">
                    {user?.photoURL && <img referrerPolicy="no-referrer" className="w-5 h-5 rounded-full" src={user.photoURL || undefined} alt="photo" />}
                    <span className="font-bold text-slate-200">{user?.displayName}</span>
                    <span className="font-mono text-slate-500">({user?.email})</span>
                  </div>
                </div>

                {/* Choose payout gateway */}
                <div className="space-y-2">
                  <p className="text-[10px] text-slate-400 font-mono">CHOOSE SIMULATION METHOD</p>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={() => setPaymentMethod('card')}
                      className={`p-3 rounded-xl border flex items-center space-x-2 justify-center font-bold ${
                        paymentMethod === 'card' ? 'border-rose-500 bg-rose-500/10 text-white' : 'border-slate-800 text-slate-400'
                      }`}
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>Card Processor</span>
                    </button>
                    <button
                      onClick={() => setPaymentMethod('bank')}
                      className={`p-3 rounded-xl border flex items-center space-x-2 justify-center font-bold relative ${
                        paymentMethod === 'bank' ? 'border-rose-500 bg-rose-500/10 text-white' : 'border-slate-800 text-slate-400'
                      }`}
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Wema ProBank</span>
                    </button>
                  </div>
                </div>

                {/* Card input placeholder representation */}
                {paymentMethod === 'card' ? (
                  <div className="space-y-3 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
                    <div className="space-y-1 text-[11px] font-semibold">
                      <label className="text-slate-500 block">CARD NUMBER (Simulation)</label>
                      <input 
                        type="text" 
                        disabled
                        value="5061 0041 **** **** (Verve Card)" 
                        className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-xs text-slate-400"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1 text-[11px] font-semibold">
                        <label className="text-slate-500 block">CARD EXPIRY</label>
                        <input 
                          type="text" 
                          disabled
                          value="11 / 2029" 
                          className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-xs text-slate-400"
                        />
                      </div>
                      <div className="space-y-1 text-[11px] font-semibold">
                        <label className="text-slate-500 block">CVC CODE</label>
                        <input 
                          type="password" 
                          disabled
                          value="***" 
                          className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-xs text-slate-400"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 text-left space-y-1">
                    <p className="text-[10px] text-slate-500">SIMULATE DIRECT PROV BANK WIRE</p>
                    <p className="text-slate-200">Wema Bank PLC</p>
                    <p className="font-mono text-sm font-bold text-rose-500">7192801201</p>
                    <p className="text-[9px] text-slate-500 leading-snug">Auto-activates instantly once payment is logged.</p>
                  </div>
                )}

                {/* Complete buy button with spinner */}
                <button
                  type="button"
                  onClick={handleSimulatePayment}
                  disabled={isProcessingPayment}
                  className="w-full bg-gradient-to-r from-[#315BFF] to-[#6C35D9] hover:from-[#254EDB] hover:to-[#5B28C4] disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl flex items-center justify-center space-x-2 cursor-pointer shadow-md"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>{isProcessingPayment ? 'Connecting Paystack checkout...' : `Complete simulated purchase of ${checkoutProduct.price}`}</span>
                </button>

              </div>
            )}

          </div>
        </div>
      )}

    </div>
  );
};

// Local X icon helper
const XIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    viewBox="0 0 24 24" 
    fill="none" 
    stroke="currentColor" 
    strokeWidth="2.5" 
    strokeLinecap="round" 
    strokeLinejoin="round" 
    className={className}
  >
    <line x1="18" y1="6" x2="6" y2="18"></line>
    <line x1="6" y1="6" x2="18" y2="18"></line>
  </svg>
);
