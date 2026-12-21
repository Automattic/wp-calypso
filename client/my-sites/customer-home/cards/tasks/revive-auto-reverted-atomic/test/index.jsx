/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { TASK_REACTIVATE_ATOMIC_TRANSFER } from 'calypso/my-sites/customer-home/cards/constants';
import { ReviveAutoRevertedAtomic } from '..';

const { state } = vi.hoisted( () => ( {
	state: { currentUser: { id: 99 }, preferences: { remoteValues: {} } },
} ) );
vi.mock( 'calypso/state', () => ( { useSelector: ( selector ) => selector( state ) } ) );
vi.mock( 'calypso/state/ui/selectors/index', () => ( {
	getSelectedSiteSlug: () => 'example.com',
} ) );
vi.mock( 'calypso/dashboard/utils/link', () => ( {
	dashboardLink: ( path ) => `https://my.wordpress.com${ path }`,
} ) );
vi.mock( 'calypso/my-sites/customer-home/cards/tasks/task', () => ( {
	default: ( { actionUrl, actionText } ) => <a href={ actionUrl }>{ actionText }</a>,
} ) );

describe( 'hosting reactivation links', () => {
	it.each( [
		[ 'forced-opt-out', 'https://my.wordpress.com/sites/example.com?activate-hosting=true' ],
		[ 'forced-opt-in', 'https://my.wordpress.com/sites/example.com?activate-hosting=true' ],
	] )( 'links directly to Dashboard activation for %s', ( preference, expected ) => {
		state.preferences.remoteValues = { 'hosting-dashboard-opt-in': { value: preference } };
		render( <ReviveAutoRevertedAtomic card={ TASK_REACTIVATE_ATOMIC_TRANSFER } /> );
		expect( screen.getByRole( 'link', { name: 'Activate Hosting Features' } ) ).toHaveAttribute(
			'href',
			expected
		);
	} );
} );
