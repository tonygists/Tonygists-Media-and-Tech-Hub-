import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronLeft, ChevronRight, Quote, Star, Users } from 'lucide-react';
import { Testimonial } from '../types';
import { fetchTestimonials, subscribeToTestimonials } from '../lib/db';

interface TestimonialCarouselProps {
  isDarkMode: boolean;
}

export const TestimonialCarousel: React.FC<TestimonialCarouselProps> = ({ isDarkMode }) => {
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [direction, setDirection] = useState<'left' | 'right'>('right');
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeToTestimonials((list) => {
      if (list && list.length > 0) {
        setTestimonials(list);
      }
      setIsLoading(false);
    });

    // Initial fallback fetch
    fetchTestimonials().then((list) => {
      if (list && list.length > 0) {
        setTestimonials(list);
      }
      setIsLoading(false);
    }).catch((err) => {
      console.warn("Failed to fetch testimonials:", err);
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const resetTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    timerRef.current = setInterval(() => {
      handleNext();
    }, 6000);
  };

  useEffect(() => {
    if (testimonials.length > 1) {
      resetTimer();
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [testimonials, currentIndex]);

  const handlePrev = () => {
    if (testimonials.length === 0) return;
    setDirection('left');
    setCurrentIndex((prevIndex) => (prevIndex === 0 ? testimonials.length - 1 : prevIndex - 1));
  };

  const handleNext = () => {
    if (testimonials.length === 0) return;
    setDirection('right');
    setCurrentIndex((prevIndex) => (prevIndex === testimonials.length - 1 ? 0 : prevIndex + 1));
  };

  const handleDotClick = (index: number) => {
    if (index === currentIndex) return;
    setDirection(index > currentIndex ? 'right' : 'left');
    setCurrentIndex(index);
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 space-y-3">
        <div className="w-8 h-8 rounded-full border-t-2 border-r-2 border-rose-500 animate-spin"></div>
        <p className="text-xs text-slate-500 font-mono">Syncing verified client testimonials...</p>
      </div>
    );
  }

  if (testimonials.length === 0) return null;

  const active = testimonials[currentIndex];

  // Motion animation variants for sliding transition
  const variants = {
    enter: (dir: 'left' | 'right') => ({
      x: dir === 'right' ? 80 : -80,
      opacity: 0
    }),
    center: {
      x: 0,
      opacity: 1,
      transition: {
        x: { type: 'spring', stiffness: 220, damping: 25 },
        opacity: { duration: 0.25 }
      }
    },
    exit: (dir: 'left' | 'right') => ({
      x: dir === 'right' ? -80 : 80,
      opacity: 0,
      transition: {
        x: { type: 'spring', stiffness: 220, damping: 25 },
        opacity: { duration: 0.15 }
      }
    })
  };

  return (
    <section 
      id="client-testimonials-section"
      className={`relative py-12 px-6 rounded-3xl overflow-hidden border transition-all duration-300 ${
        isDarkMode 
          ? 'bg-slate-950/60 border-slate-900/60 shadow-[0_15px_40px_rgba(0,0,0,0.6)]' 
          : 'bg-white border-slate-200/90 shadow-[0_10px_30px_rgba(0,0,0,0.03)]'
      }`}
    >
      {/* Background glow lines decoration */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-rose-500/5 dark:bg-rose-500/3 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-0 left-0 w-64 h-64 bg-blue-500/5 dark:bg-blue-500/3 rounded-full blur-3xl pointer-events-none"></div>

      {/* Header Label */}
      <div className="text-center mb-8 space-y-2">
        <span className="inline-flex items-center space-x-1.5 px-3 py-1 bg-rose-500/10 text-rose-500 border border-rose-500/20 rounded-full text-[10px] uppercase font-mono font-bold tracking-wider">
          <Users className="w-3 h-3" />
          <span>Client Satisfaction</span>
        </span>
        <h3 className="font-display font-bold text-2xl text-slate-900 dark:text-white tracking-tight">
          Verified Testimonial Feed
        </h3>
        <p className="text-slate-500 text-xs max-w-xl mx-auto">
          Honest feedback from exam coordinators, project partners, and corporate directors utilizing our custom technology systems.
        </p>
      </div>

      <div className="relative max-w-4xl mx-auto flex items-center justify-between min-h-[220px]">
        {/* Navigation Arrow Left */}
        {testimonials.length > 1 && (
          <button 
            onClick={handlePrev}
            className={`absolute left-0 z-10 p-2 rounded-xl border transition-all duration-200 focus:outline-none focus:ring-1 focus:ring-rose-500/50 hover:scale-105 active:scale-95 cursor-pointer -translate-x-3 sm:-translate-x-6 ${
              isDarkMode 
                ? 'bg-slate-950/80 hover:bg-slate-900 border-slate-850 hover:border-slate-700 text-slate-400 hover:text-white' 
                : 'bg-white/90 hover:bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-600 hover:text-slate-900'
            }`}
            aria-label="Previous Testimonial"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        {/* Carousel Slide Area */}
        <div className="w-full px-8 sm:px-12 md:px-16 overflow-hidden">
          <AnimatePresence initial={false} custom={direction} mode="wait">
            <motion.div
              key={active.id}
              custom={direction}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              className="text-center space-y-6 flex flex-col items-center select-none"
            >
              {/* Quote Icon Display and Star Ratings */}
              <div className="flex flex-col items-center space-y-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-gradient-to-br from-rose-500/12 to-blue-500/12 border border-rose-500/15">
                  <Quote className="w-4 h-4 text-rose-500 rotate-180" />
                </div>
                <div className="flex items-center justify-center space-x-1">
                  {Array.from({ length: active.rating || 5 }).map((_, index) => (
                    <Star key={index} className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                  ))}
                </div>
              </div>

              {/* Quote String */}
              <blockquote className="text-sm sm:text-base md:text-lg text-slate-700 dark:text-slate-350 leading-relaxed font-sans font-medium tracking-tight italic max-w-2xl">
                "{active.quote}"
              </blockquote>

              {/* Author & Entity Details */}
              <div className="space-y-1">
                {active.avatarUrl ? (
                  <img 
                    src={active.avatarUrl} 
                    alt={active.authorName} 
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full mx-auto mb-3 object-cover border-2 border-rose-500"
                  />
                ) : null}
                <cite className="not-italic block font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                  {active.authorName}
                </cite>
                <span className="block text-[11px] sm:text-xs font-mono font-bold uppercase tracking-wider text-rose-500">
                  {active.role}, <span className="text-blue-500">{active.company}</span>
                </span>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Navigation Arrow Right */}
        {testimonials.length > 1 && (
          <button 
            onClick={handleNext}
            className={`absolute right-0 z-10 p-2 rounded-xl border transition-all duration-200 focus:outline-none focus:ring-1 focus:ring-rose-500/50 hover:scale-105 active:scale-95 cursor-pointer translate-x-3 sm:translate-x-6 ${
              isDarkMode 
                ? 'bg-slate-950/80 hover:bg-slate-900 border-slate-850 hover:border-slate-700 text-slate-400 hover:text-white' 
                : 'bg-white/90 hover:bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-600 hover:text-slate-900'
            }`}
            aria-label="Next Testimonial"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation Bullets/Dots */}
      {testimonials.length > 1 && (
        <div className="flex justify-center items-center space-x-1.5 pt-6">
          {testimonials.map((t, idx) => (
            <button
              key={t.id}
              onClick={() => handleDotClick(idx)}
              className={`h-1.5 rounded-full transition-all duration-300 focus:outline-none cursor-pointer ${
                idx === currentIndex 
                  ? 'w-6 bg-rose-500' 
                  : `w-1.5 bg-slate-250 dark:bg-slate-800 hover:bg-slate-400`
              }`}
              aria-label={`Go to slide ${idx + 1}`}
            />
          ))}
        </div>
      )}
    </section>
  );
};
