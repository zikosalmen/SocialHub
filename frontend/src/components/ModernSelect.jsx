import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';

/**
 * Composant de sélection moderne (Modern Dropdown Select).
 * Remplace les éléments <select> natifs du navigateur par un menu sombre,
 * élégant, responsive et parfaitement lisible sur tous les systèmes d'exploitation.
 */
export default function ModernSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Sélectionner...',
  style = {},
  width = 'auto',
  compact = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  // Fermer la liste au clic extérieur
  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fermer au clavier (Escape)
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen]);

  const selectedOption = options.find((opt) => opt.value === value);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        display: 'inline-block',
        width: width,
        boxSizing: 'border-box',
        ...style,
      }}
    >
      {/* Bouton de déclenchement (Trigger button) */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: compact ? '6px' : '10px',
          padding: compact ? '8px 12px' : '11px 14px',
          background: isOpen ? '#152040' : '#0f1a2e',
          backgroundColor: isOpen ? '#152040' : '#0f1a2e',
          border: isOpen ? '1px solid #38bdf8' : '1px solid rgba(56, 189, 248, 0.2)',
          borderRadius: '10px',
          color: '#f8fafc',
          fontSize: compact ? '12px' : '13px',
          fontWeight: 600,
          cursor: 'pointer',
          outline: 'none',
          boxShadow: isOpen
            ? '0 0 0 3px rgba(56, 189, 248, 0.15), 0 4px 16px rgba(0,0,0,0.5)'
            : '0 2px 8px rgba(0,0,0,0.4)',
          transition: 'all 0.18s ease',
          boxSizing: 'border-box',
          whiteSpace: 'nowrap',
          colorScheme: 'dark',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
          {selectedOption ? (
            <span style={{ textOverflow: 'ellipsis', overflow: 'hidden' }}>
              {selectedOption.label}
            </span>
          ) : (
            <span style={{ color: '#64748b' }}>{placeholder}</span>
          )}
        </div>

        <ChevronDown
          size={14}
          color={isOpen ? '#38bdf8' : '#94a3b8'}
          style={{
            transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s ease',
            flexShrink: 0,
          }}
        />
      </button>

      {/* Menu déroulant flottant (Dropdown list) */}
      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            width: width === 'auto' ? 'max-content' : '100%',
            minWidth: '100%',
            maxWidth: '380px',
            background: '#0d1526',
            backgroundColor: '#0d1526',
            border: '1px solid rgba(56, 189, 248, 0.3)',
            borderRadius: '12px',
            padding: '6px',
            boxShadow: '0 16px 48px rgba(0, 0, 0, 0.9), 0 0 24px rgba(56, 189, 248, 0.12), inset 0 1px 0 rgba(255,255,255,0.05)',
            zIndex: 9999,
            boxSizing: 'border-box',
            animation: 'stepFadeIn 0.18s ease-out',
            maxHeight: '260px',
            overflowY: 'auto',
            colorScheme: 'dark',
            isolation: 'isolate',
          }}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <div
                key={opt.value}
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: compact ? '8px 10px' : '9px 12px',
                  borderRadius: '8px',
                  background: isSelected ? 'rgba(56, 189, 248, 0.15)' : 'transparent',
                  color: isSelected ? '#38bdf8' : '#f8fafc',
                  fontSize: compact ? '12px' : '13px',
                  fontWeight: isSelected ? 700 : 500,
                  cursor: 'pointer',
                  transition: 'all 0.12s ease',
                  marginBottom: '2px',
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.background = 'rgba(255, 255, 255, 0.06)';
                    e.currentTarget.style.color = '#38bdf8';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.color = '#f8fafc';
                  }
                }}
              >
                <span>{opt.label}</span>
                {isSelected && <Check size={14} color="#38bdf8" strokeWidth={2.5} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

