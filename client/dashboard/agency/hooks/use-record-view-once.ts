import { useEffect } from 'react';
import type { RefObject } from 'react';

const recordedViews = new Set< string >();

/**
 * Calls `record` the first time a component with this `key` mounts in the page
 * load. a8c-for-agencies remounts its sidebar between sections while the
 * dashboard keeps it, so counting per page load keeps view counts comparable.
 */
export function useRecordViewOnce( key: string, record: () => void ) {
	useEffect( () => {
		if ( recordedViews.has( key ) ) {
			return;
		}
		recordedViews.add( key );
		record();
	}, [ key, record ] );
}

/**
 * Like `useRecordViewOnce`, but waits until the element is on screen. A mobile
 * drawer stays mounted while closed, so mounting alone doesn't mean anyone saw
 * it. Without `IntersectionObserver`, it records on mount.
 */
export function useRecordViewWhenVisible(
	key: string,
	ref: RefObject< Element | null >,
	record: () => void
) {
	useEffect( () => {
		if ( recordedViews.has( key ) ) {
			return;
		}
		const element = ref.current;
		const markViewed = () => {
			if ( recordedViews.has( key ) ) {
				return;
			}
			recordedViews.add( key );
			record();
		};
		if ( ! element || typeof IntersectionObserver === 'undefined' ) {
			markViewed();
			return;
		}
		const observer = new IntersectionObserver( ( entries ) => {
			if ( entries.some( ( entry ) => entry.isIntersecting ) ) {
				markViewed();
				observer.disconnect();
			}
		} );
		observer.observe( element );
		return () => observer.disconnect();
	}, [ key, ref, record ] );
}
