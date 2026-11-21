import React, { useState, useEffect } from 'react';
import { Calendar as CalendarIcon, Clock, CalendarDays } from 'lucide-react';

interface DatePickerControlProps {
  value?: string;
  onChange: (val: string) => void;
  placeholder?: string;
  required?: boolean;
}

export const DatePickerControl: React.FC<DatePickerControlProps> = ({
  value = '',
  onChange,
  required
}) => {
  const [dateFormat, setDateFormat] = useState<'verbose' | 'iso'>('verbose');

  const formatDisplay = (val: string) => {
    if (!val) return '';
    try {
      const parts = val.split('-');
      if (parts.length === 3) {
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        const dateObj = new Date(year, month, day);
        if (!isNaN(dateObj.getTime())) {
          if (dateFormat === 'verbose') {
            return dateObj.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
          } else {
            return val;
          }
        }
      }
    } catch (err) {
      console.warn('Date parsing error', err);
    }
    return val;
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="relative flex-1">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-purple-600">
            <CalendarIcon className="w-4 h-4" />
          </div>
          <input
            type="date"
            value={value}
            required={required}
            onChange={(e) => onChange(e.target.value)}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker?.();
              } catch (err) {
                // Fallback for older browsers
              }
            }}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/30 cursor-pointer shadow-sm transition-all"
          />
        </div>

        {/* Format Toggle */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setDateFormat('verbose')}
            className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors ${
              dateFormat === 'verbose'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            29 July 2026
          </button>
          <button
            type="button"
            onClick={() => setDateFormat('iso')}
            className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors ${
              dateFormat === 'iso'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            2026-07-29
          </button>
        </div>
      </div>

      {/* Formatted Date Result Badge */}
      {value && (
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-purple-900 dark:text-purple-200 text-xs font-bold">
          <span>📅 Selected Date:</span>
          <span className="text-purple-700 dark:text-purple-300">{formatDisplay(value)}</span>
        </div>
      )}
    </div>
  );
};

interface TimePickerControlProps {
  value?: string;
  onChange: (val: string) => void;
  required?: boolean;
}

export const TimePickerControl: React.FC<TimePickerControlProps> = ({
  value = '',
  onChange,
  required
}) => {
  const [timeFormat, setTimeFormat] = useState<'12h' | '24h'>('12h');

  const formatDisplay = (val: string) => {
    if (!val) return '';
    try {
      const [hStr, mStr] = val.split(':');
      let hours = parseInt(hStr, 10);
      const minutes = parseInt(mStr, 10);
      if (isNaN(hours) || isNaN(minutes)) return val;

      if (timeFormat === '24h') {
        const hh = hours.toString().padStart(2, '0');
        const mm = minutes.toString().padStart(2, '0');
        return `${hh}:${mm}`;
      } else {
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12;
        hours = hours ? hours : 12; // 0 becomes 12
        const mm = minutes.toString().padStart(2, '0');
        return `${hours}:${mm} ${ampm}`;
      }
    } catch (err) {
      console.warn('Time format error', err);
    }
    return val;
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="relative flex-1">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-indigo-600">
            <Clock className="w-4 h-4" />
          </div>
          <input
            type="time"
            value={value}
            required={required}
            onChange={(e) => onChange(e.target.value)}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker?.();
              } catch (err) {}
            }}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer shadow-sm transition-all"
          />
        </div>

        {/* 12h / 24h Mode Toggle */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTimeFormat('12h')}
            className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors ${
              timeFormat === '12h'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            12-Hour (10:30 AM)
          </button>
          <button
            type="button"
            onClick={() => setTimeFormat('24h')}
            className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors ${
              timeFormat === '24h'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            24-Hour (22:30)
          </button>
        </div>
      </div>

      {/* Formatted Time Result Badge */}
      {value && (
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-900 dark:text-indigo-200 text-xs font-bold">
          <span>⏰ Selected Time:</span>
          <span className="text-indigo-700 dark:text-indigo-300">{formatDisplay(value)}</span>
        </div>
      )}
    </div>
  );
};

interface DateTimePickerControlProps {
  value?: string; // Stored as "YYYY-MM-DD THH:mm" or formatted string
  onChange: (val: string) => void;
  required?: boolean;
}

export const DateTimePickerControl: React.FC<DateTimePickerControlProps> = ({
  value = '',
  onChange,
  required
}) => {
  // Parse initial date & time values
  const [dateVal, setDateVal] = useState<string>(() => {
    if (!value) return '';
    if (value.includes('T')) return value.split('T')[0];
    if (value.includes(' ')) return value.split(' ')[0];
    return value;
  });

  const [timeVal, setTimeVal] = useState<string>(() => {
    if (!value) return '';
    if (value.includes('T')) return value.split('T')[1]?.substring(0, 5) || '';
    if (value.includes(' ')) return value.split(' ')[1] || '';
    return '';
  });

  useEffect(() => {
    if (dateVal && timeVal) {
      // Formatted value stored
      onChange(`${dateVal} T ${timeVal}`);
    } else if (dateVal) {
      onChange(dateVal);
    } else {
      onChange('');
    }
  }, [dateVal, timeVal]);

  const getCombinedDisplay = () => {
    if (!dateVal) return '';
    let dateStr = dateVal;
    try {
      const parts = dateVal.split('-');
      if (parts.length === 3) {
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        const d = new Date(year, month, day);
        if (!isNaN(d.getTime())) {
          dateStr = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
        }
      }
    } catch (e) {}

    let timeStr = timeVal;
    if (timeVal) {
      try {
        const [hStr, mStr] = timeVal.split(':');
        let hours = parseInt(hStr, 10);
        const minutes = parseInt(mStr, 10);
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12;
        hours = hours ? hours : 12;
        timeStr = `${hours}:${minutes.toString().padStart(2, '0')} ${ampm}`;
      } catch (e) {}
    }

    return `${dateStr} ${timeStr ? 'at ' + timeStr : ''}`;
  };

  return (
    <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        
        {/* Date Component */}
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
            <CalendarIcon className="w-3.5 h-3.5 text-purple-600" /> Select Date
          </label>
          <input
            type="date"
            value={dateVal}
            required={required}
            onChange={(e) => setDateVal(e.target.value)}
            onClick={(e) => {
              try { e.currentTarget.showPicker?.(); } catch (err) {}
            }}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium text-xs focus:outline-none focus:ring-2 focus:ring-purple-500/30 cursor-pointer shadow-sm"
          />
        </div>

        {/* Time Component */}
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-indigo-600" /> Select Time
          </label>
          <input
            type="time"
            value={timeVal}
            required={required}
            onChange={(e) => setTimeVal(e.target.value)}
            onClick={(e) => {
              try { e.currentTarget.showPicker?.(); } catch (err) {}
            }}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer shadow-sm"
          />
        </div>

      </div>

      {/* Combined Result Display */}
      {dateVal && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-bold shadow-sm">
          <CalendarDays className="w-4 h-4 shrink-0" />
          <span>Date &amp; Time: {getCombinedDisplay()}</span>
        </div>
      )}
    </div>
  );
};
