import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Mail, Smartphone } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useLanguage } from '../../hooks/useLanguage';

export type AuthMode = 'phone-pin' | 'email';

interface AuthModeTabsProps {
  mode: AuthMode;
  onChange: (mode: AuthMode) => void;
  disabled?: boolean;
}

export function AuthModeTabs({ mode, onChange, disabled }: AuthModeTabsProps) {
  const { t } = useLanguage();

  return (
    <div className="mb-5">
      <div
        role="tablist"
        aria-label={t('auth.modeTabsAria')}
        className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F1F5F9] dark:bg-white/[0.06] border border-[#E2E8F0] dark:border-white/[0.08]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'phone-pin'}
          disabled={disabled}
          onClick={() => onChange('phone-pin')}
          className={cn(
            'min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-[13px] font-semibold transition-all cursor-pointer disabled:opacity-60',
            mode === 'phone-pin'
              ? 'bg-[#FFFFFF] dark:bg-[#0F172A] text-[#047857] dark:text-[#10B981] shadow-sm border border-[#E2E8F0]/80 dark:border-white/[0.12]'
              : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
          )}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span className="truncate">{t('auth.tab.mobilePin')}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === 'email'}
          disabled={disabled}
          onClick={() => onChange('email')}
          className={cn(
            'min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-[13px] font-semibold transition-all cursor-pointer disabled:opacity-60',
            mode === 'email'
              ? 'bg-[#FFFFFF] dark:bg-[#0F172A] text-[#047857] dark:text-[#10B981] shadow-sm border border-[#E2E8F0]/80 dark:border-white/[0.12]'
              : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
          )}
        >
          <Mail className="w-4 h-4 shrink-0" />
          <span className="truncate">{t('auth.tab.emailPassword')}</span>
        </button>
      </div>

      {mode === 'phone-pin' && (
        <p className="mt-2.5 text-[12px] leading-snug text-[#047857] dark:text-[#34D399] bg-[#ECFDF5] dark:bg-[#064E3B]/30 border border-[#A7F3D0]/60 dark:border-[#10B981]/20 rounded-lg px-3 py-2 font-medium">
          {t('auth.mobilePinHelper')}
        </p>
      )}
    </div>
  );
}

interface AuthPhoneFieldProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function AuthPhoneField({
  id = 'mobile-number',
  value,
  onChange,
  disabled,
}: AuthPhoneFieldProps) {
  const { t } = useLanguage();

  return (
    <div>
      <label
        htmlFor={id}
        className="block text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] mb-1.5"
      >
        {t('auth.mobileLabel')}
      </label>
      <div className="flex items-stretch">
        <span
          aria-hidden="true"
          className="inline-flex items-center px-3.5 rounded-l-lg border border-r-0 border-[#E5E7EB] dark:border-white/[0.12] bg-[#F8FAFC] dark:bg-white/[0.04] text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] select-none"
        >
          +91
        </span>
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={10}
          required
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 10))}
          placeholder={t('auth.mobilePlaceholder')}
          className={cn(
            'block w-full h-12 px-3.5 rounded-r-lg text-base tracking-wider font-medium',
            'border border-[#E5E7EB] dark:border-white/[0.12]',
            'bg-[#FFFFFF] dark:bg-[#090D16] text-[#0F172A] dark:text-[#F8FAFC]',
            'placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] placeholder:tracking-normal placeholder:font-normal placeholder:text-sm',
            'focus:outline-none focus:ring-2 focus:ring-[#047857]/20 dark:focus:ring-[#10B981]/25',
            'focus:border-[#047857] dark:focus:border-[#10B981]',
            'disabled:opacity-60 disabled:cursor-not-allowed transition-colors'
          )}
        />
      </div>
    </div>
  );
}

interface AuthPinFieldProps {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  hint?: string;
}

export function AuthPinField({
  id = 'secret-pin',
  label,
  value,
  onChange,
  disabled,
  hint,
}: AuthPinFieldProps) {
  const [showPin, setShowPin] = useState(false);
  const { t } = useLanguage();

  return (
    <div>
      <label
        htmlFor={id}
        className="block text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] mb-1.5"
      >
        {label}
      </label>
      <div className="relative">
        <div className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center">
          <KeyRound className="w-4 h-4 text-[#475569] dark:text-[#94A3B8]" />
        </div>
        <input
          id={id}
          type={showPin ? 'text' : 'password'}
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          required
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
          placeholder="••••"
          className={cn(
            'block w-full h-12 pl-10 pr-11 rounded-lg text-base tracking-[0.35em] font-semibold',
            'border border-[#E5E7EB] dark:border-white/[0.12]',
            'bg-[#FFFFFF] dark:bg-[#090D16] text-[#0F172A] dark:text-[#F8FAFC]',
            'placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]',
            'focus:outline-none focus:ring-2 focus:ring-[#047857]/20 dark:focus:ring-[#10B981]/25',
            'focus:border-[#047857] dark:focus:border-[#10B981]',
            'disabled:opacity-60 disabled:cursor-not-allowed transition-colors'
          )}
        />
        <button
          type="button"
          onClick={() => setShowPin((prev) => !prev)}
          aria-label={showPin ? t('auth.hidePin') : t('auth.showPin')}
          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] cursor-pointer"
        >
          {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {hint && (
        <p className="mt-1.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
          {hint}
        </p>
      )}
    </div>
  );
}
