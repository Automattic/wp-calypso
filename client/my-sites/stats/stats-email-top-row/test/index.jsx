/**
 * @vitest-environment jsdom
 */
import { render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { PERIOD_ALL_TIME } from 'calypso/state/stats/emails/constants';
import StatsEmailTopRow from '..';

function renderTopRow( { statType = 'opens', rateData, post = { date: '2024-01-01T00:00:00Z' } } ) {
	const siteId = 123;
	const postId = 456;
	const state = {
		stats: {
			emails: {
				items: {
					[ siteId ]: {
						[ postId ]: {
							[ PERIOD_ALL_TIME ]: {
								[ statType ]: {
									rate: rateData,
								},
							},
						},
					},
				},
				requests: {
					[ siteId ]: {
						[ postId ]: {
							[ PERIOD_ALL_TIME ]: {
								[ statType ]: { requesting: false, status: 'success' },
							},
						},
					},
				},
			},
		},
	};
	const store = {
		getState: () => state,
		subscribe: () => () => {},
		dispatch: () => {},
	};

	return render(
		<Provider store={ store }>
			<StatsEmailTopRow siteId={ siteId } postId={ postId } statType={ statType } post={ post } />
		</Provider>
	);
}

function getCardValue( heading ) {
	const headingEl = screen.getByText( heading );
	const card = headingEl.closest( '.highlight-card' );
	return within( card ).getByText( /.+/, { selector: '.highlight-card-count-value' } );
}

describe( 'StatsEmailTopRow', () => {
	it( 'shows Tracking off on Open rate, dashes for open counts, and keeps Total emails sent when tracking is disabled', () => {
		renderTopRow( {
			statType: 'opens',
			rateData: {
				total_sends: 120,
				total_opens: 0,
				unique_opens: 0,
				opens_rate: null,
				tracking_disabled: true,
			},
		} );

		expect( getCardValue( 'Total emails sent' ) ).toHaveTextContent( '120' );
		expect( getCardValue( 'Total opens' ) ).toHaveTextContent( '-' );
		expect( getCardValue( 'Unique opens' ) ).toHaveTextContent( '-' );
		expect( getCardValue( 'Open rate' ) ).toHaveTextContent( 'Tracking off' );
		expect( getCardValue( 'Open rate' ).closest( '.highlight-card-count' ) ).toHaveClass(
			'is-tracking-disabled'
		);
	} );

	it( 'shows Tracking off on Click rate, dashes for click counts, and keeps Total emails sent when tracking is disabled', () => {
		renderTopRow( {
			statType: 'clicks',
			rateData: {
				total_sends: 120,
				total_clicks: 0,
				unique_clicks: 0,
				clicks_rate: null,
				tracking_disabled: true,
			},
		} );

		expect( getCardValue( 'Total emails sent' ) ).toHaveTextContent( '120' );
		expect( getCardValue( 'Total clicks' ) ).toHaveTextContent( '-' );
		expect( getCardValue( 'Unique clicks' ) ).toHaveTextContent( '-' );
		expect( getCardValue( 'Click rate' ) ).toHaveTextContent( 'Tracking off' );
		expect( getCardValue( 'Click rate' ).closest( '.highlight-card-count' ) ).toHaveClass(
			'is-tracking-disabled'
		);
	} );

	it.each( [
		{
			statType: 'opens',
			rateData: { total_opens: 45, unique_opens: 30, opens_rate: 0.25 },
			headings: [ 'Total opens', 'Unique opens', 'Open rate' ],
		},
		{
			statType: 'clicks',
			rateData: { total_clicks: 45, unique_clicks: 30, clicks_rate: 0.25 },
			headings: [ 'Total clicks', 'Unique clicks', 'Click rate' ],
		},
	] )(
		'renders numeric $statType counts and formatted rate when tracking is enabled',
		( { statType, rateData, headings: [ total, unique, rate ] } ) => {
			renderTopRow( {
				statType,
				rateData: { total_sends: 120, tracking_disabled: false, ...rateData },
			} );

			expect( getCardValue( 'Total emails sent' ) ).toHaveTextContent( '120' );
			expect( getCardValue( total ) ).toHaveTextContent( '45' );
			expect( getCardValue( unique ) ).toHaveTextContent( '30' );
			expect( getCardValue( rate ) ).toHaveTextContent( '25%' );
			expect( getCardValue( rate ).closest( '.highlight-card-count' ) ).not.toHaveClass(
				'is-tracking-disabled'
			);
		}
	);

	it( 'preserves true zero open counts and 0% rate when tracking is enabled', () => {
		renderTopRow( {
			statType: 'opens',
			rateData: {
				total_sends: 120,
				total_opens: 0,
				unique_opens: 0,
				opens_rate: 0,
				tracking_disabled: false,
			},
		} );

		expect( getCardValue( 'Total emails sent' ) ).toHaveTextContent( '120' );
		expect( getCardValue( 'Total opens' ) ).toHaveTextContent( '0' );
		expect( getCardValue( 'Unique opens' ) ).toHaveTextContent( '0' );
		expect( getCardValue( 'Open rate' ) ).toHaveTextContent( '0%' );
	} );

	it( 'shows Tracking off instead of the sending notice when an untracked email was just published', () => {
		renderTopRow( {
			statType: 'opens',
			rateData: {
				total_sends: 120,
				total_opens: 0,
				unique_opens: 0,
				opens_rate: null,
				tracking_disabled: true,
			},
			post: { date: new Date().toISOString() },
		} );

		expect( getCardValue( 'Open rate' ) ).toHaveTextContent( 'Tracking off' );
	} );
} );
