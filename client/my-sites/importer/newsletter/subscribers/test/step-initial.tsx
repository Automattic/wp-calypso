/**
 * @vitest-environment jsdom
 */

import { Subscriber } from '@automattic/data-stores';
import { act, render } from '@testing-library/react';
import { dispatch } from '@wordpress/data';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StepInitial from '../step-initial';
import type { SiteDetails } from '@automattic/data-stores';
import type { SubscribersStepContent } from 'calypso/data/paid-newsletter/use-paid-newsletter-query';

const SITE_ID = 1;
const SITE_SLUG = 'example.wordpress.com';

describe( '<StepInitial> autoFetchData lifecycle', () => {
	beforeEach( () => {
		dispatch( Subscriber.store ).importCsvSubscribersUpdate( undefined );
	} );

	it( 'disables autoFetchData when a subscriber CSV upload fails', () => {
		const setAutoFetchData = vi.fn();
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

		render(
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

		act( () => {
			const file = new File( [ 'email\na@example.com' ], 'subscribers.csv', { type: 'text/csv' } );
			dispatch( Subscriber.store ).importCsvSubscribersStart( SITE_ID, file, [], [] );
		} );

		expect( setAutoFetchData ).toHaveBeenLastCalledWith( true );

		act( () => {
			dispatch( Subscriber.store ).importCsvSubscribersStartFailed( SITE_ID, {
				error: 'upload_failed',
				message: 'Upload failed',
			} );
		} );

		expect( setAutoFetchData ).toHaveBeenLastCalledWith( false );
	} );
} );
