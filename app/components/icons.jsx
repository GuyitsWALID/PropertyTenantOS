'use client';

const svgProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: '1.8',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
};

export function NavIcon({ name }) {
  switch (name) {
    case 'overview':
      return (
        <svg {...svgProps} className="svg-icon">
          <rect x="3" y="3" width="7.5" height="7.5" rx="1.5" />
          <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" />
          <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" />
          <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" />
        </svg>
      );
    case 'properties':
      return (
        <svg {...svgProps} className="svg-icon">
          <path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />
          <path d="M16 11h3a1 1 0 0 1 1 1v9" />
          <path d="M2 21h20" />
          <path d="M8 7h1M12 7h1M8 11h1M12 11h1M8 15h1M12 15h1" />
        </svg>
      );
    case 'tenants':
      return (
        <svg {...svgProps} className="svg-icon">
          <circle cx="9.5" cy="7.5" r="3.5" />
          <path d="M3 20c0-3.2 2.9-5.5 6.5-5.5S16 16.8 16 20" />
          <path d="M16.5 6.5a2.8 2.8 0 0 1 0 5.4" />
          <path d="M18.5 15c1.8.6 3 2.1 3 4.5" />
        </svg>
      );
    case 'leases':
      return (
        <svg {...svgProps} className="svg-icon">
          <path d="M6 3h9l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" />
          <path d="M14 3v5h5" />
          <path d="M9 12h6M9 16h6" />
        </svg>
      );
    case 'rent':
      return (
        <svg {...svgProps} className="svg-icon">
          <path d="M12 2v20" />
          <path d="M17 6.5c0-1.9-2.2-3.5-5-3.5S7 4.6 7 6.5 9.2 10 12 10s5 1.6 5 3.5-2.2 3.5-5 3.5-5-1.6-5-3.5" />
        </svg>
      );
    case 'maintenance':
      return (
        <svg {...svgProps} className="svg-icon">
          <path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9L4 17a2 2 0 1 0 2.8 2.8l4.8-4.8a4.5 4.5 0 0 0 5.9-5.9l-2.6 2.6-2.8-2.8 2.6-2.6Z" />
        </svg>
      );
    default:
      return null;
  }
}

export function ChevronIcon({ direction = 'left' }) {
  return (
    <svg {...svgProps} className="svg-icon-sm">
      {direction === 'left' ? <path d="m15 18-6-6 6-6" /> : <path d="m9 18 6-6-6-6" />}
    </svg>
  );
}

export function DownloadIcon() {
  return (
    <svg {...svgProps} className="svg-icon-sm">
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M4 20h16" />
    </svg>
  );
}

export function PrinterIcon() {
  return (
    <svg {...svgProps} className="svg-icon-sm">
      <path d="M6 9V4h12v5" />
      <rect x="4" y="9" width="16" height="8" rx="2" />
      <path d="M6 14h12v6H6z" />
    </svg>
  );
}

export function LedgerIcon() {
  return (
    <svg {...svgProps} className="svg-icon-sm">
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg {...svgProps} className="svg-icon-sm">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg {...svgProps} className="svg-icon-sm">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

export function AlertIcon() {
  return (
    <svg {...svgProps} className="svg-icon-sm">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5" />
      <path d="M12 16.5h.01" />
    </svg>
  );
}

export function CheckCircleIcon() {
  return (
    <svg {...svgProps} className="svg-icon">
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.5 2.5 2.5 4.5-5" />
    </svg>
  );
}
