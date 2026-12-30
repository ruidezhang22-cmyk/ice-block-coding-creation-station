const icons = {
  gallery: <><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="2" /><path d="m4 18 5-5 3 3 4-5 5 6" /></>,
  device: <><rect x="5" y="5" width="14" height="14" rx="3" /><rect x="9" y="9" width="6" height="6" rx="1" /><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3" /></>,
  growth: <path d="M3 3v18h18M6 15l5-5 3 3 7-8m-6 0h6v6" />,
  camp: <path d="m3 21 9-16 9 16H3Zm5 0 4-7 4 7M10 2l2 3 2-3" />,
  map: <path d="m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3Zm7-3v17m6-14v17" />,
  create: <path d="M12 4v16M4 12h16" strokeWidth="3.5" />,
  backpack: <><path d="M9 5V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1M4 12a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3Z" /><rect x="7.5" y="13" width="9" height="6" rx="1.5" /><path d="M11 9h2" /></>,
  compass: <><circle cx="12" cy="12" r="10" /><path d="m17 7-3 7-7 3 3-7Z" fill="currentColor" /></>,
  settings: <><path d="m10 2-.6 2.3-2 .9L5 4l-2 3.5 1.8 1.7v5.6L3 16.5 5 20l2.4-1.2 2 .9L10 22h4l.6-2.3 2-.9L19 20l2-3.5-1.8-1.7V9.2L21 7.5 19 4l-2.4 1.2-2-.9L14 2Z" /><circle cx="12" cy="12" r="3.5" /></>,
  locate: <><circle cx="12" cy="12" r="7.5" /><circle cx="12" cy="12" r="2.5" fill="currentColor" /><path d="M12 1v4m0 14v4M1 12h4m14 0h4" /></>,
  minus: <path d="M4 12h16" />,
  arrow: <path d="M4 12h16m-7-7 7 7-7 7" />,
  heart: <path d="M12 21S2 15 2 8.5A5.5 5.5 0 0 1 12 5a5.5 5.5 0 0 1 10 3.5C22 15 12 21 12 21Z" />,
  lock: <><rect x="4.5" y="10" width="15" height="11" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" /></>,
  night: <><path d="M20.8 14.1A9.2 9.2 0 0 1 9.9 3.2a9.1 9.1 0 1 0 10.9 10.9Z" fill="currentColor" /><path d="m17 2 1.4 3.6L22 7l-3.6 1.4L17 12l-1.4-3.6L12 7l3.6-1.4Z" fill="currentColor" stroke="none" /></>,
  alarm: <><circle cx="12" cy="13" r="8" /><path d="m3 6 4-4m10 0 4 4M7 20l-2 2m12-2 2 2M12 9v4l3 2" /></>,
  fan: <>{[0, 90, 180, 270].map(angle => <path key={angle} transform={`rotate(${angle} 12 12)`} d="M12 11C8 8 7 2 12 2c4 0 5 4 1 9Z" fill="currentColor" strokeWidth="1" />)}<circle cx="12" cy="12" r="2.4" fill="white" /></>,
};

export default function MapIcon({ name }: { name: keyof typeof icons }) {
  return (
    <svg aria-hidden="true" width="1em" height="1em" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {icons[name]}
    </svg>
  );
}
