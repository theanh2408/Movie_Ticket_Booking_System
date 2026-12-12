import { useRef, useState } from 'react';
import { Calendar, CalendarClock } from 'lucide-react';
import { cn } from '../lib/cn';
import {
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  parseDDMMYYYYTimeToISO,
  parseDDMMYYYYToISO,
} from '../utils/dateFormatter';

function autoMaskDateInput(raw) {
  // Nếu người dùng gõ thuần chữ số liên tiếp (VD: 20052003), tự chèn dấu '-'
  const cleaned = raw.replace(/[^\d/-]/g, '');
  if (/^\d+$/.test(cleaned)) {
    const digits = cleaned.slice(0, 8);
    if (digits.length <= 2) return digits;
    if (digits.length <= 4) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
    return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
  }
  return cleaned.replace(/\//g, '-').slice(0, 10);
}

/**
 * Ô nhập ngày hiển thị chuẩn dd-mm-yyyy (kèm nút mở lịch hệ thống),
 * nhưng giá trị truyền ra onChange vẫn giữ chuẩn ISO yyyy-mm-dd cho state & API.
 */
export const DateInput = ({
  id,
  name,
  value = '',
  onChange,
  onBlur,
  disabled = false,
  required = false,
  min,
  max,
  placeholder = 'dd-mm-yyyy',
  className = '',
  wrapperClassName = '',
  theme = 'dark',
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
}) => {
  const isLight = theme === 'light';
  const pickerRef = useRef(null);
  const [draftText, setDraftText] = useState(null);

  const formattedValue = value ? formatDateDDMMYYYY(value, '') : '';
  const displayValue = draftText !== null ? draftText : formattedValue;

  const emitChange = (isoVal) => {
    if (onChange) {
      onChange({
        target: {
          id,
          name,
          value: isoVal,
        },
      });
    }
  };

  const handleTextFocus = () => {
    if (disabled) return;
    setDraftText(formattedValue);
  };

  const handleTextChange = (e) => {
    const prevLen = (draftText ?? formattedValue).length;
    const rawVal = e.target.value;
    const nextText =
      rawVal.length > prevLen ? autoMaskDateInput(rawVal) : rawVal.replace(/\//g, '-').slice(0, 10);

    setDraftText(nextText);

    if (nextText.trim() === '') {
      emitChange('');
      return;
    }

    // Chỉ phát sự kiện khi đủ năm 4 chữ số hợp lệ
    if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(nextText.trim())) {
      const parsed = parseDDMMYYYYToISO(nextText);
      if (parsed !== null) {
        emitChange(parsed);
      }
    }
  };

  const handleTextBlur = (e) => {
    if (draftText !== null) {
      const trimmed = draftText.trim();
      if (trimmed === '') {
        if (value !== '') emitChange('');
      } else {
        const parsed = parseDDMMYYYYToISO(trimmed);
        if (parsed !== null && parsed !== value) {
          emitChange(parsed);
        }
      }
      setDraftText(null);
    }
    if (onBlur) {
      onBlur(e);
    }
  };

  const handleOpenPicker = () => {
    if (disabled || !pickerRef.current) return;
    try {
      if (typeof pickerRef.current.showPicker === 'function') {
        pickerRef.current.showPicker();
      } else {
        pickerRef.current.focus();
        pickerRef.current.click();
      }
    } catch {
      pickerRef.current.focus();
    }
  };

  const handlePickerChange = (e) => {
    setDraftText(null);
    emitChange(e.target.value);
  };

  return (
    <div className={cn('relative w-full min-w-[142px]', wrapperClassName)}>
      <input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        disabled={disabled}
        required={required}
        value={displayValue}
        placeholder={placeholder}
        onFocus={handleTextFocus}
        onChange={handleTextChange}
        onBlur={handleTextBlur}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        className={cn(className, 'pr-9')}
      />

      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        min={min}
        max={max}
        value={/^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? value : ''}
        onChange={handlePickerChange}
        className={cn(
          'pointer-events-none absolute right-2 bottom-1 h-0 w-0 opacity-0',
          isLight ? '[color-scheme:light]' : '[color-scheme:dark]'
        )}
      />

      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        onClick={handleOpenPicker}
        title="Chọn ngày trên lịch"
        aria-label="Mở lịch chọn ngày"
        className={cn(
          'absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center rounded-md p-1 transition-colors',
          isLight ? 'text-zinc-600' : 'text-[#85858b]',
          disabled
            ? 'cursor-not-allowed opacity-50'
            : isLight
            ? 'hover:text-gray-900 cursor-pointer'
            : 'hover:text-[#ededed] cursor-pointer'
        )}
      >
        <Calendar size={16} strokeWidth={1.5} aria-hidden="true" />
      </button>
    </div>
  );
};

/**
 * Ô nhập ngày giờ hiển thị chuẩn dd-mm-yyyy HH:mm (kèm lịch hệ thống datetime-local),
 * giá trị trả ra onChange giữ chuẩn yyyy-mm-ddTHH:mm.
 */
export const DateTimeInput = ({
  id,
  name,
  value = '',
  onChange,
  onBlur,
  disabled = false,
  required = false,
  min,
  max,
  placeholder = 'dd-mm-yyyy HH:mm',
  className = '',
  wrapperClassName = '',
  theme = 'light',
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
}) => {
  const isLight = theme !== 'dark';
  const pickerRef = useRef(null);
  const [draftText, setDraftText] = useState(null);

  const formattedValue = value ? formatDateTimeDDMMYYYY(value, '') : '';
  const displayValue = draftText !== null ? draftText : formattedValue;

  const emitChange = (isoVal) => {
    if (onChange) {
      onChange({
        target: {
          id,
          name,
          value: isoVal,
        },
      });
    }
  };

  const handleTextFocus = () => {
    if (disabled) return;
    setDraftText(formattedValue);
  };

  const handleTextChange = (e) => {
    const nextText = e.target.value.replace(/\//g, '-').slice(0, 16);
    setDraftText(nextText);

    if (nextText.trim() === '') {
      emitChange('');
      return;
    }

    const parsed = parseDDMMYYYYTimeToISO(nextText);
    if (parsed !== null) {
      emitChange(parsed);
    }
  };

  const handleTextBlur = (e) => {
    if (draftText !== null) {
      const trimmed = draftText.trim();
      if (trimmed === '') {
        if (value !== '') emitChange('');
      } else {
        const parsed = parseDDMMYYYYTimeToISO(trimmed);
        if (parsed !== null && parsed !== value) {
          emitChange(parsed);
        }
      }
      setDraftText(null);
    }
    if (onBlur) {
      onBlur(e);
    }
  };

  const handleOpenPicker = () => {
    if (disabled || !pickerRef.current) return;
    try {
      if (typeof pickerRef.current.showPicker === 'function') {
        pickerRef.current.showPicker();
      } else {
        pickerRef.current.focus();
        pickerRef.current.click();
      }
    } catch {
      pickerRef.current.focus();
    }
  };

  const handlePickerChange = (e) => {
    setDraftText(null);
    emitChange(e.target.value);
  };

  return (
    <div className={cn('relative w-full min-w-[180px]', wrapperClassName)}>
      <input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        disabled={disabled}
        required={required}
        value={displayValue}
        placeholder={placeholder}
        onFocus={handleTextFocus}
        onChange={handleTextChange}
        onBlur={handleTextBlur}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        className={cn(className, 'pr-9')}
      />

      <input
        ref={pickerRef}
        type="datetime-local"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        min={min}
        max={max}
        value={/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(String(value || '')) ? String(value).slice(0, 16) : ''}
        onChange={handlePickerChange}
        className={cn(
          'pointer-events-none absolute right-2 bottom-1 h-0 w-0 opacity-0',
          isLight ? '[color-scheme:light]' : '[color-scheme:dark]'
        )}
      />

      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        onClick={handleOpenPicker}
        title="Chọn ngày giờ trên lịch"
        aria-label="Mở lịch chọn ngày giờ"
        className={cn(
          'absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center rounded-md p-1 transition-colors',
          isLight ? 'text-gray-400' : 'text-[#85858b]',
          disabled
            ? 'cursor-not-allowed opacity-50'
            : isLight
              ? 'hover:text-gray-700 cursor-pointer'
              : 'hover:text-[#ededed] cursor-pointer'
        )}
      >
        <CalendarClock size={16} strokeWidth={1.5} aria-hidden="true" />
      </button>
    </div>
  );
};

export default DateInput;
