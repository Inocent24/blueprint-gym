import { ReactNode } from 'react';

// One icon family: 24px grid, 2px round strokes, currentColor. Colour comes from the parent (theme.css).
const Svg = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{children}</svg>
);

export const IconHome = () => <Svg><path d="M3.5 11 12 4l8.5 7" /><path d="M5.5 9.5V20h13V9.5" /><path d="M10 20v-5.5h4V20" /></Svg>;
export const IconCheck = () => <Svg><circle cx="12" cy="12" r="9" /><path d="m7.8 12.4 3 3 5.4-6.2" /></Svg>;
export const IconMembers = () => <Svg><circle cx="9" cy="8" r="3.4" /><path d="M2.8 20c.4-3.6 3-5.6 6.2-5.6s5.8 2 6.2 5.6" /><path d="M15.6 4.9a3.2 3.2 0 0 1 0 6.2" /><path d="M18 14.7c1.8.7 3 2.4 3.2 5.3" /></Svg>;
export const IconPayments = () => <Svg><rect x="3" y="6" width="18" height="12" rx="2.5" /><circle cx="12" cy="12" r="2.6" /><path d="M6.5 9.5v.01M17.5 14.5v.01" /></Svg>;
export const IconMore = () => <Svg><path d="M4 7h16M4 12h16M4 17h16" /></Svg>;
export const IconOut = () => <Svg><path d="M10 4.5H5.5v15H10" /><path d="M9.5 12h10" /><path d="m16 8.5 3.5 3.5-3.5 3.5" /></Svg>;
export const IconBack = () => <Svg><path d="m14.5 5.5-6.5 6.5 6.5 6.5" /></Svg>;
