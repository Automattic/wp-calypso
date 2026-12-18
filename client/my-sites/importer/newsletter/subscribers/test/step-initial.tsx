/**
 * @vitest-environment jsdom
 */

import { Subscriber } from '@automattic/data-stores';
import { act, cleanup, render, screen } from '@testing-library/react';
import { dispatch } from '@wordpress/data';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StepInitial from '../step-initial';
import type { SiteDetails } from '@automattic/data-stores';
import type { SubscribersStepContent } from 'calypso/data/paid-newsletter/use-paid-newsletter-query';

const SITE_ID = 1;
const SITE_SLUG = 'example.wordpress.com';

function renderStepInitial( setAutoFetchData = vi.fn() ) {
	const store = configureStore()( {
		ui: { selectedSiteId: SITE_ID },
		sites: {
			items: {
				[ SITE_ID ]: {
					ID: SITE_ID,
					slug: SITE_SLUG,
					URL: `https://${ SITE_SLUG }`,
					jetpack: false,
				},
			},
		},
	} );

	const utils = render(
		<Provider store={ store }>
			<StepInitial
				selectedSite={ { ID: SITE_ID, slug: SITE_SLUG } as SiteDetails }
				fromSite="https://example.substack.com"
				siteSlug={ SITE_SLUG }
				skipNextStep={ vi.fn() }
				cardData={ { is_connected_stripe: false } as SubscribersStepContent }
				engine="substack"
				status="initial"
				setAutoFetchData={ setAutoFetchData }
			/>
		</Provider>
	);

	return { ...utils, setAutoFetchData };
}

describe( '<StepInitial> autoFetchData lifecycle', () => {
	beforeEach( () => {
		dispatch( Subscriber.store ).importCsvSubscribersUpdate( undefined );
	} );

	afterEach( () => {
		cleanup();
		dispatch( Subscriber.store ).importCsvSubscribersUpdate( undefined );
	} );

	it( 'syncs autoFetchData with subscriber CSV upload state and disables it on failure', () => {
		const { setAutoFetchData } = renderStepInitial();

		expect( setAutoFetchData ).toHaveBeenLastCalledWith( false );
		setAutoFetchData.mockClear();

		act( () => {
			const file = new File( [ 'email\na@example.com' ], 'subscribers.csv', { type: 'text/csv' } );
			dispatch( Subscriber.store ).importCsvSubscribersStart( SITE_ID, file, [], [] );
		} );

		expect( screen.getByText( 'Uploading…' ) ).toBeVisible();
		expect( setAutoFetchData ).toHaveBeenLastCalledWith( true );
		setAutoFetchData.mockClear();

		act( () => {
			dispatch( Subscriber.store ).importCsvSubscribersStartSuccess( SITE_ID, 123 );
		} );

		expect( setAutoFetchData ).not.toHaveBeenCalledWith( false );

		act( () => {
			dispatch( Subscriber.store ).importCsvSubscribersStartFailed( SITE_ID, {
				error: 'upload_failed',
				message: 'Upload failed',
			} );
		} );

		expect( setAutoFetchData ).toHaveBeenLastCalledWith( false );
	} );

	it( 'disables autoFetchData on unmount while an upload is in progress', () => {
		const { setAutoFetchData, unmount } = renderStepInitial();

		act( () => {
			const file = new File( [ 'email\na@example.com' ], 'subscribers.csv', { type: 'text/csv' } );
			dispatch( Subscriber.store ).importCsvSubscribersStart( SITE_ID, file, [], [] );
		} );

		expect( setAutoFetchData ).toHaveBeenLastCalledWith( true );
		setAutoFetchData.mockClear();

		unmount();

		expect( setAutoFetchData ).toHaveBeenCalledWith( false );
	} );
} );
