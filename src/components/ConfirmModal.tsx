import React, { useEffect, useState } from 'react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDanger?: boolean;
  /** Optional prompt input mode (replaces native window.prompt dialogs). */
  inputLabel?: string;
  inputPlaceholder?: string;
  inputDefaultValue?: string;
  inputRequired?: boolean;
  onConfirm: (inputValue?: string) => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  isDanger = false,
  inputLabel,
  inputPlaceholder,
  inputDefaultValue = '',
  inputRequired = false,
  onConfirm,
  onCancel,
}) => {
  const [inputValue, setInputValue] = useState(inputDefaultValue);

  useEffect(() => {
    if (isOpen) {
      setInputValue(inputDefaultValue);
    }
  }, [isOpen, inputDefaultValue]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      window.document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.document.body.style.overflow = 'unset';
    };
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const isInputMode = inputLabel !== undefined;
  const confirmDisabled = isInputMode && inputRequired && !inputValue.trim();

  const handleConfirm = () => {
    if (confirmDisabled) return;
    onConfirm(isInputMode ? inputValue.trim() : undefined);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-md bg-black/60 backdrop-blur-xs animate-fade-in"
      onClick={onCancel}
    >
      <div
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-2xl max-w-md w-full p-lg flex flex-col gap-md text-light-on-surface"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-md">
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
              isDanger
                ? 'bg-light-error-container text-light-on-error-container'
                : 'bg-light-primary/10 text-light-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[24px]">
              {isDanger ? 'warning' : 'help_outline'}
            </span>
          </div>
          <div className="flex flex-col gap-xs flex-1">
            <h2 id="confirm-modal-title" className="font-title text-title-lg font-semibold m-0">
              {title}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant m-0 leading-relaxed">
              {message}
            </p>
          </div>
        </div>

        {isInputMode && (
          <label className="flex flex-col gap-xs">
            <span className="font-label text-label-sm font-semibold text-light-on-surface">
              {inputLabel}
            </span>
            <textarea
              rows={3}
              autoFocus
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={inputPlaceholder}
              className="w-full px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary resize-y"
            />
          </label>
        )}

        <div className="flex items-center justify-end gap-sm pt-sm border-t border-light-outline-variant">
          <button
            type="button"
            onClick={onCancel}
            className="px-md py-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md font-semibold cursor-pointer transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={confirmDisabled}
            onClick={handleConfirm}
            className={`px-lg py-sm rounded font-label text-label-md font-semibold cursor-pointer border-0 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
              isDanger
                ? 'bg-light-error text-white hover:bg-red-700'
                : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmModal;
