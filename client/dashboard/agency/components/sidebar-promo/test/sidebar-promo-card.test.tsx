/**
 * @vitest-environment jsdom
 */

import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import SidebarPromoCard from '../sidebar-promo-card';

type ObserverCallback = ( entries: Partial< IntersectionObserverEntry >[] ) => void;

let callback: ObserverCallback;
const disconnect = vi.fn();

beforeEach( () => {
	vi.stubGlobal(
		'IntersectionObserver',
		class {
			constructor( cb: ObserverCallback ) {
				callback = cb;
			}
			observe() {}
			disconnect = disconnect;
		}
	);
} );

afterEach( () => {
	vi.unstubAllGlobals();
	disconnect.mockClear();
} );

test( 'records the view only once the card is on screen', () => {
	const onView = vi.fn();
	render(
		<SidebarPromoCard
			id="visibility-test"
			title="Title"
			description="Description"
			cta={ { label: 'Go', href: 'https://example.com' } }
			onView={ onView }
		/>
	);

	// A closed mobile drawer keeps the card mounted but off screen.
	expect( onView ).not.toHaveBeenCalled();

	act( () => callback( [ { isIntersecting: false } ] ) );
	expect( onView ).not.toHaveBeenCalled();

	act( () => callback( [ { isIntersecting: true } ] ) );
	expect( onView ).toHaveBeenCalledTimes( 1 );
	expect( disconnect ).toHaveBeenCalled();
} );
