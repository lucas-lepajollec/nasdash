'use client';

import React, { useState, useRef, useEffect, useLayoutEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';

interface Option {
  value: string;
  label: React.ReactNode;
  isHeader?: boolean;
}

interface CustomSelectProps {
  value: string;
  options: Option[];
  onChange: (val: string) => void;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  id?: string;
  /** Inside a widget: only its words and a chevron, never a field; the list may be wider. */
  inline?: boolean;
}

export default function CustomSelect({ value, options, onChange, className, style, disabled, ariaLabel, ariaLabelledBy, id: controlId, inline }: CustomSelectProps) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [place, setPlace] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLDivElement | null>>([]);
  const focusFrame = useRef<number | null>(null);
  const id = useId();
  const listboxId = `custom-select-${id}`;

  useEffect(() => () => {
    if (focusFrame.current !== null) window.cancelAnimationFrame(focusFrame.current);
  }, []);

  const focusNextFrame = (target: () => HTMLElement | null | undefined) => {
    if (focusFrame.current !== null) window.cancelAnimationFrame(focusFrame.current);
    focusFrame.current = window.requestAnimationFrame(() => {
      focusFrame.current = null;
      target()?.focus();
    });
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (containerRef.current && !containerRef.current.contains(target) && !listRef.current?.contains(target)) {
        setIsOpen(false);
      }
    };
    
    const handleOtherSelectOpen = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail !== id) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
      window.addEventListener('customSelectOpen', handleOtherSelectOpen);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      window.removeEventListener('customSelectOpen', handleOtherSelectOpen);
    };
  }, [isOpen, id]);

  // The list is drawn above the page (portal, fixed position) so no dialog
  // or scroll area can clip it. It opens downward, or upward when there is
  // more room above, and never taller than the room it has.
  const measure = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const box = trigger.getBoundingClientRect();
    const margin = 8;
    const below = window.innerHeight - box.bottom - margin;
    const above = box.top - margin;
    const wanted = Math.min(280, 12 + options.length * 36);
    const up = below < wanted && above > below;
    const maxHeight = Math.max(36, Math.min(280, (up ? above : below) - 4));
    // At least as wide as its field, and as wide as its longest choice needs.
    const width = Math.min(Math.max(inline ? 200 : 120, box.width), Math.max(0, window.innerWidth - margin * 2));
    const drawn = Math.max(width, listRef.current?.offsetWidth ?? 0);
    setPlace({
      left: Math.max(margin, Math.min(box.left, window.innerWidth - drawn - margin)),
      width,
      maxHeight,
      ...(up ? { bottom: window.innerHeight - box.top + 4 } : { top: box.bottom + 4 }),
    });
  };

  // Its real width is only known once drawn: a list near the right edge moves back in.
  useLayoutEffect(() => {
    if (isOpen) measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const follow = () => measure();
    window.addEventListener('resize', follow);
    window.addEventListener('scroll', follow, true);
    return () => {
      window.removeEventListener('resize', follow);
      window.removeEventListener('scroll', follow, true);
    };
  });

  const selectedOption = options.find(o => o.value === value) || options.find(o => !o.isHeader) || options[0];
  const selectableOptions = options.filter(option => !option.isHeader);
  const selectedIndex = Math.max(0, selectableOptions.findIndex(option => option.value === selectedOption?.value));

  const closeMenu = (restoreTriggerFocus = false) => {
    if (focusFrame.current !== null) window.cancelAnimationFrame(focusFrame.current);
    focusFrame.current = null;
    setIsOpen(false);
    if (restoreTriggerFocus) {
      focusNextFrame(() => triggerRef.current);
    }
  };

  const openMenu = (focusSelectedOption = true) => {
    if (disabled || !selectableOptions.length) return;
    measure();
    setIsOpen(true);
    window.dispatchEvent(new CustomEvent('customSelectOpen', { detail: id }));
    if (focusSelectedOption) {
      focusNextFrame(() => optionRefs.current[selectedIndex]);
    }
  };

  const selectOption = (option: Option) => {
    onChange(option.value);
    closeMenu(true);
  };

  const movePastTrigger = (event: React.KeyboardEvent<HTMLElement>) => {
    event.preventDefault();
    const trigger = triggerRef.current;
    const dialog = trigger?.closest('[role="dialog"]');
    const scope = dialog ?? document;
    const focusable = Array.from(scope.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'))
      .filter(element => !listRef.current?.contains(element) && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden');
    const triggerIndex = trigger ? focusable.indexOf(trigger) : -1;
    const nextIndex = triggerIndex + (event.shiftKey ? -1 : 1);
    const next = focusable[nextIndex] ?? (dialog ? focusable[event.shiftKey ? focusable.length - 1 : 0] : trigger);
    closeMenu();
    focusNextFrame(() => next);
  };

  const handleOptionKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, option: Option, index: number) => {
    if (event.key === 'Tab') {
      movePastTrigger(event);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectOption(option);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      let nextIndex = index;
      if (event.key === 'ArrowDown') nextIndex = (index + 1) % selectableOptions.length;
      if (event.key === 'ArrowUp') nextIndex = (index - 1 + selectableOptions.length) % selectableOptions.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = selectableOptions.length - 1;
      optionRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', width: inline ? undefined : '100%', opacity: disabled ? 0.6 : 1, ...style }} className={`nd-custom-select ${inline ? 'is-inline' : ''} ${className ?? ''}`}>
      <button
        id={controlId}
        ref={triggerRef}
        type="button"
        className={inline ? 'nd-select-inline' : 'nd-input'}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        data-dialog-escape-boundary={isOpen ? 'true' : undefined}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        disabled={disabled}
        onClick={() => {
          if (isOpen) {
            closeMenu();
          } else {
            openMenu();
          }
        }}
        onKeyDown={(event) => {
          // Tab can arrive before the opening frame has focused the portalled option.
          if (event.key === 'Tab' && isOpen) {
            movePastTrigger(event);
            return;
          }
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (isOpen) {
              optionRefs.current[selectedIndex]?.focus();
            } else {
              openMenu(true);
            }
          }
          if (event.key === 'Escape' && isOpen) {
            event.preventDefault();
            event.stopPropagation();
            closeMenu();
          }
        }}
        style={inline ? undefined : { 
          width: '100%',
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between', 
          cursor: disabled ? 'not-allowed' : 'pointer',
          appearance: 'none',
          textAlign: 'left'
        }}
      >
        <span className="nd-custom-select-value">{selectedOption?.label}</span>
        {!disabled && <ChevronDown size={14} style={{ flexShrink: 0, opacity: 0.5, transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />}
      </button>

      {isOpen && !disabled && place && typeof document !== 'undefined' && createPortal(
        <div
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel || t("Options")}
          aria-labelledby={ariaLabelledBy}
          className="nd-custom-select-menu"
          data-dialog-escape-boundary="true"
          style={{
          position: 'fixed',
          ...(place.top !== undefined ? { top: place.top } : { bottom: place.bottom }),
          left: place.left,
          width: 'max-content',
          minWidth: place.width,
          maxWidth: `min(${Math.max(360, place.width)}px, calc(100vw - 16px))`,
          boxSizing: 'border-box',
          // Opaque, whatever the card opacity chosen in Appearance.
          background: 'var(--nd-bg-surface, var(--nd-bg))',
          border: '1px solid var(--nd-card-border)',
          borderRadius: 'var(--nd-ui-radius)',
          boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
          // Above the dialogs' overlay (z-index 99999).
          zIndex: 100001,
          overflowY: 'auto',
          maxHeight: place.maxHeight,
          padding: '6px',
          display: 'flex',
          flexDirection: 'column',
          gap: 2
          }}
        >
          {options.map((opt) => {
            if (opt.isHeader) {
              return (
                <div
                  key={opt.value}
                  role="presentation"
                  className="nd-type-label"
                  style={{
                    padding: '8px 10px 4px 10px',
                    userSelect: 'none',
                    pointerEvents: 'none'
                  }}
                >
                  {opt.label}
                </div>
              );
            }

            const isSelected = value === opt.value;
            const optionIndex = selectableOptions.indexOf(opt);

            return (
              <div
                key={opt.value}
                ref={(element) => { optionRefs.current[optionIndex] = element; }}
                role="option"
                className={`nd-custom-select-option${isSelected ? ' is-selected' : ''}`}
                aria-selected={isSelected}
                tabIndex={optionIndex === selectedIndex ? 0 : -1}
                onClick={() => selectOption(opt)}
                onKeyDown={(event) => handleOptionKeyDown(event, opt, optionIndex)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  font: isSelected ? 'var(--nd-type-note-strong)' : 'var(--nd-type-note)',
                  color: isSelected ? 'var(--nd-accent)' : 'var(--nd-text)',
                  transition: 'background 0.15s ease'
                }}
              >
                <span>{opt.label}</span>
                {isSelected && <Check size={14} color="var(--nd-accent)" style={{ flexShrink: 0 }} />}
              </div>
            );
          })}
        </div>,
        document.body,
      )}
    </div>
  );
}
