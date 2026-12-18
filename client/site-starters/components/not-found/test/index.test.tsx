/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { SiteStartersContext } from 'calypso/site-starters/context';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { SiteStartersNotFound } from '../index';

vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );

describe( 'SiteStartersNotFound', () => {
	beforeEach( () => {
		vi.mocked( recordTracksEvent ).mockClear();
	} );

	it( 'records a page view with the requested starter', () => {
		renderWithProvider(
			<SiteStartersContext.Provider value={ { locale: 'es', slug: 'missing-starter' } }>
				<SiteStartersNotFound recordPageView />
			</SiteStartersContext.Provider>
		);

		expect( screen.getByRole( 'heading', { name: 'Starter not found' } ) ).toBeVisible();
		expect( recordTracksEvent ).toHaveBeenCalledExactlyOnceWith(
			'calypso_site_starters_page_view',
			{ slug: 'missing-starter', category: undefined, locale: 'es', not_found: true }
		);
	} );

	it( 'records a page view with the requested category', () => {
		renderWithProvider(
			<SiteStartersContext.Provider value={ { locale: 'en', category: 'missing-category' } }>
				<SiteStartersNotFound recordPageView />
			</SiteStartersContext.Provider>
		);

		expect( recordTracksEvent ).toHaveBeenCalledExactlyOnceWith(
			'calypso_site_starters_page_view',
			{ slug: undefined, category: 'missing-category', locale: 'en', not_found: true }
		);
	} );

	it( 'records nothing when shown for a page the visitor can’t open', () => {
		renderWithProvider(
			<SiteStartersContext.Provider value={ { locale: 'en' } }>
				<SiteStartersNotFound />
			</SiteStartersContext.Provider>
		);

		expect( screen.getByRole( 'heading', { name: 'Starter not found' } ) ).toBeVisible();
		expect( recordTracksEvent ).not.toHaveBeenCalled();
	} );
} );
