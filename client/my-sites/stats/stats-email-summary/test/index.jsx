/**
 * @vitest-environment jsdom
 */
import { render, screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import { normalizers } from 'calypso/state/stats/lists/utils';
import StatsEmailSummary, { modifyEmailSummaryCsvRow } from '..';

let mockItems = [];

vi.mock( 'calypso/my-sites/stats/components/stats-main', () => ( {
	default: ( { children } ) => <div>{ children }</div>,
} ) );
vi.mock( 'calypso/my-sites/stats/hooks/use-should-gate-stats', () => ( {
	useShouldGateStats: () => false,
} ) );
vi.mock( 'calypso/my-sites/stats/hooks/use-stats-navigation-history', () => ( {
	useStatsBreadcrumbTrail: () => [],
	recordCurrentScreen: () => {},
} ) );
vi.mock( 'calypso/my-sites/stats/stats-download-csv', () => ( { default: () => null } ) );
vi.mock( 'calypso/my-sites/stats/stats-download-csv-upsell', () => ( { default: () => null } ) );
vi.mock( '../../stats-page-view-tracker', () => ( { default: () => null } ) );
vi.mock( 'calypso/state', () => ( {
	useSelector: ( selector ) => selector( {} ),
} ) );
vi.mock( 'calypso/state/ui/selectors', () => ( {
	getSelectedSiteId: () => 123,
	getSelectedSiteSlug: () => 'example.wordpress.com',
} ) );
vi.mock( '../../stats-module', () => ( {
	default: ( { additionalColumns, formatValue } ) => (
		<div>
			{ mockItems.map( ( item ) => (
				<div key={ item.id } data-testid={ `summary-row-${ item.id }` }>
					<span>{ item.label }</span>
					<div>{ additionalColumns.body( item ) }</div>
					<div>{ formatValue( item.clicks_rate, item ) }</div>
				</div>
			) ) }
		</div>
	),
} ) );

describe( 'modifyEmailSummaryCsvRow', () => {
	it( 'blanks rate columns instead of exporting zeros when tracking is disabled', () => {
		expect(
			modifyEmailSummaryCsvRow( [ '"Untracked"', '0', 'https://example.com/untracked' ], {
				opens_rate: '0',
				tracking_disabled: true,
			} )
		).toEqual( [ '"Untracked"', '', '', 'https://example.com/untracked' ] );
	} );

	it( 'inserts opens_rate and preserves click value when tracking is enabled', () => {
		expect(
			modifyEmailSummaryCsvRow( [ '"Tracked"', 4, 'https://example.com/tracked' ], {
				opens_rate: 30,
				tracking_disabled: false,
			} )
		).toEqual( [ '"Tracked"', 30, 4, 'https://example.com/tracked' ] );
	} );
} );

describe( 'StatsEmailSummary', () => {
	it( 'shows Tracking off and dashes when tracking_disabled is true, and numbers when false', () => {
		mockItems = normalizers.statsEmailsSummary(
			{
				posts: [
					{
						id: 10,
						title: 'Untracked email',
						date: '2026-01-01 00:00:00',
						total_sends: 80,
						opens: 0,
						clicks: 0,
						opens_rate: null,
						clicks_rate: null,
						unique_opens: 0,
						unique_clicks: 0,
						tracking_disabled: true,
					},
					{
						id: 11,
						title: 'Tracked email',
						date: '2026-01-02 00:00:00',
						total_sends: 80,
						opens: 20,
						clicks: 8,
						opens_rate: 25,
						clicks_rate: 10,
						unique_opens: 20,
						unique_clicks: 8,
						tracking_disabled: false,
					},
				],
			},
			{},
			123,
			{ slug: 'example.wordpress.com' }
		);

		render(
			<StatsEmailSummary period={ { period: 'day' } } query={ {} } context={ { query: {} } } />
		);

		const untrackedRow = within( screen.getByTestId( 'summary-row-10' ) );
		expect( untrackedRow.getAllByText( 'Tracking off' ) ).toHaveLength( 2 );
		expect( untrackedRow.getAllByText( '—' ) ).toHaveLength( 2 );
		expect( untrackedRow.queryByText( '0%' ) ).not.toBeInTheDocument();

		const trackedRow = within( screen.getByTestId( 'summary-row-11' ) );
		expect( trackedRow.getByText( '20' ) ).toBeInTheDocument();
		expect( trackedRow.getByText( '25%' ) ).toBeInTheDocument();
		expect( trackedRow.getByText( '8' ) ).toBeInTheDocument();
		expect( trackedRow.getByText( '10%' ) ).toBeInTheDocument();
		expect( trackedRow.queryByText( 'Tracking off' ) ).not.toBeInTheDocument();
	} );
} );
