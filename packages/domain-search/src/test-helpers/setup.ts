import '@testing-library/jest-dom/vitest';
import ResizeObserver from 'resize-observer-polyfill';
import { queryClient } from './renderer';

globalThis.ResizeObserver = ResizeObserver;

// React Testing Library's `waitFor` only advances fake timers when it finds a global `jest`.
( globalThis as unknown as Record< string, unknown > ).jest = {
	advanceTimersByTime: ( ms: number ) => vi.advanceTimersByTime( ms ),
};

afterEach( () => {
	queryClient.clear();
} );
