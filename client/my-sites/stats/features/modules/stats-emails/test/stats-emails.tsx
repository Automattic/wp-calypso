/**
 * @vitest-environment jsdom
 */
import { render, screen, within } from '@testing-library/react';
import moment from 'moment';
import { vi } from 'vitest';
import { normalizers } from 'calypso/state/stats/lists/utils';
import StatsEmails from '../stats-emails';
import type { EmailStatsItem } from '../tooltips';
import type { ReactNode } from 'react';

interface MockStatsModuleProps {
	additionalColumns: {
		header: ReactNode;
		body: ( item: EmailStatsItem ) => ReactNode;
	};
	formatValue: ( value: number, item: EmailStatsItem ) => ReactNode;
}

let mockItems: ( EmailStatsItem & { id: number; label: string } )[] = [];

vi.mock( 'calypso/components/data/query-site-stats', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/inline-support-link', () => ( {
	default: ( { children }: { children: ReactNode } ) => <span>{ children }</span>,
} ) );
vi.mock( '../../../../hooks/use-should-gate-stats', () => ( {
	useShouldGateStats: () => false,
} ) );
vi.mock( 'calypso/state', () => ( {
	useSelector: ( selector: ( state: unknown ) => unknown ) => selector( {} ),
} ) );
vi.mock( 'calypso/state/ui/selectors', () => ( {
	getSelectedSiteId: () => 123,
} ) );
vi.mock( 'calypso/state/sites/selectors', () => ( {
	isJetpackSite: () => false,
} ) );
vi.mock( 'calypso/state/stats/lists/selectors', () => ( {
	isRequestingSiteStatsForQuery: () => false,
	getSiteStatsNormalizedData: () => mockItems,
} ) );
vi.mock( '../../../../stats-module', () => ( {
	default: ( { additionalColumns, formatValue }: MockStatsModuleProps ) => (
		<div>
			{ mockItems.map( ( item ) => (
				<div key={ item.id } data-testid={ `email-row-${ item.id }` }>
					<span>{ item.label }</span>
					<div data-testid="additional">{ additionalColumns.body( item ) }</div>
					<div data-testid="click-rate">{ formatValue( item.clicks_rate, item ) }</div>
				</div>
			) ) }
		</div>
	),
} ) );

describe( 'StatsEmails', () => {
	it( 'shows Tracking off and dashes when tracking_disabled is true, and numbers when false', () => {
		mockItems = normalizers.statsEmailsSummary(
			{
				posts: [
					{
						id: 1,
						title: 'Untracked newsletter',
						date: '2026-01-01 00:00:00',
						total_sends: 100,
						opens: 0,
						clicks: 0,
						opens_rate: null,
						clicks_rate: null,
						unique_opens: 0,
						unique_clicks: 0,
						tracking_disabled: true,
					},
					{
						id: 2,
						title: 'Tracked newsletter',
						date: '2026-01-02 00:00:00',
						total_sends: 100,
						opens: 40,
						clicks: 5,
						opens_rate: 30,
						clicks_rate: 4,
						unique_opens: 30,
						unique_clicks: 4,
						tracking_disabled: false,
					},
				],
			},
			{},
			123,
			{ slug: 'example.wordpress.com' }
		);

		render(
			<StatsEmails
				period={ {
					period: 'day',
					key: 'day:2026-01-01',
					startOf: moment( '2026-01-01' ),
					endOf: moment( '2026-01-01' ),
				} }
				query={ { date: '2026-01-01', period: 'day' } }
				moduleStrings={ { title: 'Emails', item: 'Email', value: 'Click rate', empty: '' } }
			/>
		);

		const untrackedRow = within( screen.getByTestId( 'email-row-1' ) );
		expect( untrackedRow.getAllByText( 'Tracking off' ) ).toHaveLength( 2 );
		expect( untrackedRow.getAllByText( '—' ) ).toHaveLength( 2 );
		expect( untrackedRow.queryByText( '0%' ) ).not.toBeInTheDocument();

		const trackedRow = within( screen.getByTestId( 'email-row-2' ) );
		expect( trackedRow.getByText( '40' ) ).toBeInTheDocument();
		expect( trackedRow.getByText( '30%' ) ).toBeInTheDocument();
		expect( trackedRow.getByText( '5' ) ).toBeInTheDocument();
		expect( trackedRow.getByText( '4%' ) ).toBeInTheDocument();
		expect( trackedRow.queryByText( 'Tracking off' ) ).not.toBeInTheDocument();
	} );
} );
