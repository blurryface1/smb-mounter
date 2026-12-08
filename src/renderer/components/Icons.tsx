interface IconProps {
  size?: number
  className?: string
}

const baseProps = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className,
  'aria-hidden': true as const
})

export function DriveIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="3.5" y="4.5" width="17" height="7" rx="2.5" />
      <rect x="3.5" y="13.5" width="17" height="6" rx="2.2" />
      <circle cx="7.5" cy="8" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="7.5" cy="16.5" r="0.9" fill="currentColor" stroke="none" />
      <path d="M12.5 8h4M12.5 16.5h4" />
    </svg>
  )
}

export function ServerIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="4" y="4" width="16" height="6.5" rx="2" />
      <rect x="4" y="13.5" width="16" height="6.5" rx="2" />
      <path d="M8 7.25h.01M8 16.75h.01" strokeWidth={2.4} />
    </svg>
  )
}

export function FolderIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M3.5 7.5A2 2 0 015.5 5.5h4l2 2h7a2 2 0 012 2v7.5a2 2 0 01-2 2h-13a2 2 0 01-2-2V7.5z" />
    </svg>
  )
}

export function GlobeIcon({ size = 14, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.8 12h16.4M12 3.5c2.6 2.3 3.9 5.2 3.9 8.5s-1.3 6.2-3.9 8.5c-2.6-2.3-3.9-5.2-3.9-8.5S9.4 5.8 12 3.5z" />
    </svg>
  )
}

export function BoltIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M13 3L4.5 13.5h6.5L10.5 21l9-10.5h-6.5L13 3z" />
    </svg>
  )
}

export function EjectIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M5.5 17.5h13M12 6.5l-6 7h12l-6-7z" />
    </svg>
  )
}

export function RefreshIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4.5 4.5v4.5H9M19.5 19.5V15H15" />
      <path d="M6.2 9a7 7 0 0112.1-1.9M17.8 15a7 7 0 01-12.1 1.9" />
    </svg>
  )
}

export function ImportIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4.5 15.5v1.5a2.5 2.5 0 002.5 2.5h10a2.5 2.5 0 002.5-2.5v-1.5" />
      <path d="M12 4.5v10m0 0l-3.8-3.8M12 14.5l3.8-3.8" />
    </svg>
  )
}

export function PlusIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M12 5v14M5 12h14" strokeWidth={2.2} />
    </svg>
  )
}

export function SettingsIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33h.01a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51h.01a1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v.01a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" />
    </svg>
  )
}

export function MoreIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <circle cx="6" cy="12" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="18" cy="12" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function CopyIcon({ size = 14, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="9" y="9" width="10.5" height="10.5" rx="2" />
      <path d="M5.5 15H5a1.5 1.5 0 01-1.5-1.5V5A1.5 1.5 0 015 3.5h8.5A1.5 1.5 0 0115 5v.5" />
    </svg>
  )
}

export function CheckIcon({ size = 14, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M5 12.5l4.5 4.5L19 7.5" strokeWidth={2.4} />
    </svg>
  )
}

export function CloseIcon({ size = 14, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" strokeWidth={2.1} />
    </svg>
  )
}

export function EditIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M12 20h7.5M16.5 3.8a2.1 2.1 0 013 3L8.5 17.8l-4 1 1-4L16.5 3.8z" />
    </svg>
  )
}

export function TrashIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4.5 7h15M9.5 7V5a1.5 1.5 0 011.5-1.5h2A1.5 1.5 0 0114.5 5v2M6.5 7l.8 11.5A2 2 0 009.3 20.5h5.4a2 2 0 002-2L17.5 7" />
    </svg>
  )
}

export function EyeIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.75" />
    </svg>
  )
}

export function EyeOffIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M3 3l18 18M10.6 10.6a2.75 2.75 0 003.8 3.8" />
      <path d="M9.5 5.8A9.8 9.8 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a16.8 16.8 0 01-3.1 3.9M6.2 7.6A17.2 17.2 0 002.5 12s3.5 6.5 9.5 6.5c1.5 0 2.9-.3 4.1-.9" />
    </svg>
  )
}

export function AlertIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 8.2v4.3M12 15.8h.01" strokeWidth={2.2} />
    </svg>
  )
}

export function LayersIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M12 3.5L3.5 8l8.5 4.5L20.5 8 12 3.5z" />
      <path d="M3.5 12.2L12 16.7l8.5-4.5M3.5 16.2L12 20.7l8.5-4.5" />
    </svg>
  )
}

export function CheckCircleIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 12.2l2.3 2.3 4.7-4.8" />
    </svg>
  )
}

export function DocumentIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M7 3.5h7l4.5 4.5v11a1.5 1.5 0 01-1.5 1.5H7A1.5 1.5 0 015.5 19V5A1.5 1.5 0 017 3.5z" />
      <path d="M14 3.5V8h4.5M9 12.5h6M9 16h4" />
    </svg>
  )
}
