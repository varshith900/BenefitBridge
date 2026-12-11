import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../i18n/translations';
import { useLanguage } from '../hooks/useLanguage';
import { cn } from '../lib/utils';

interface LanguageSelectorProps {
  placement?: 'down' | 'up';
  align?: 'left' | 'right';
  compact?: boolean;
  fullWidth?: boolean;
  className?: string;
}

export function LanguageSelector({
  placement = 'down',
  align = 'right',
  compact = false,
  fullWidth = false,
  className,
}: LanguageSelectorProps) {
  const { lang, setLang, t, languageMeta } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className={cn('relative inline-block', fullWidth && 'w-full', className)}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('common.selectLanguage')}
        title={`${t('common.selectLanguage')}: ${languageMeta.nativeName}`}
        className={cn(
          'inline-flex items-center justify-between gap-1.5 rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:border-[#0F172A]/20 dark:hover:border-white/20 transition-colors cursor-pointer select-none whitespace-nowrap',
          compact ? 'min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 sm:px-2 text-xs font-medium' : 'min-h-[44px] sm:min-h-0 sm:h-9 px-3 sm:px-2.5 text-xs font-medium',
          fullWidth && 'w-full h-auto py-2 px-2.5',
        )}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <Globe className="w-3.5 h-3.5 shrink-0 text-[#047857] dark:text-[#10B981]" />
          <span className="truncate font-medium text-[#0F172A] dark:text-[#F8FAFC] leading-normal">
            {languageMeta.nativeName}
          </span>
        </span>
        <ChevronDown
          className={cn(
            'w-3.5 h-3.5 shrink-0 transition-transform duration-150',
            open && 'rotate-180',
          )}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t('common.selectLanguage')}
          className={cn(
            'absolute z-50 w-52 max-h-72 overflow-y-auto rounded-xl border border-[#E5E7EB] dark:border-white/[0.1] bg-[#FFFFFF] dark:bg-[#111827] shadow-xl py-1',
            placement === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5',
            align === 'left' ? 'left-0' : 'right-0',
          )}
        >
          {SUPPORTED_LANGUAGES.map((item) => {
            const selected = item.code === lang;
            return (
              <button
                key={item.code}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  setLang(item.code);
                  setOpen(false);
                }}
                className={cn(
                  'w-full min-h-[44px] sm:min-h-0 px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer',
                  selected
                    ? 'bg-[#047857]/10 dark:bg-[#10B981]/15 text-[#047857] dark:text-[#10B981] font-semibold'
                    : 'text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#FAF9F6] dark:hover:bg-[#161F33]',
                )}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="truncate leading-normal">{item.nativeName}</span>
                  {item.code !== 'en' && (
                    <span className="text-[11px] text-[#475569] dark:text-[#94A3B8] font-normal truncate">
                      {item.name}
                    </span>
                  )}
                </span>
                {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
