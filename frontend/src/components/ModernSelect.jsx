import { ChevronDown } from 'lucide-react';

/** Native picker with a shared PagePilot appearance and built-in keyboard support. */
export default function ModernSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Sélectionner…',
  style = {},
  width = 'auto',
  compact = false,
  ariaLabel,
}) {
  const selectedValue = value === undefined || value === null ? '' : String(value);

  return (
    <div style={{ position: 'relative', display: 'inline-block', width, boxSizing: 'border-box', ...style }}>
      <select
        className={`platform-select${compact ? ' is-compact' : ''}`}
        value={selectedValue}
        aria-label={ariaLabel || placeholder}
        onChange={event => {
          const option = options.find(item => String(item.value) === event.target.value);
          if (option) onChange(option.value);
        }}
      >
        {selectedValue === '' && <option value="" disabled>{placeholder}</option>}
        {options.map(option => (
          <option key={String(option.value)} value={String(option.value)}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="platform-select-chevron" size={15} aria-hidden="true" />
    </div>
  );
}
