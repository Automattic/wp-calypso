/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { TASK_REACTIVATE_ATOMIC_TRANSFER } from 'calypso/my-sites/customer-home/cards/constants';
import { ReviveAutoRevertedAtomic } from '..';

vi.mock( 'calypso/state', () => ( { useSelector: ( selector ) => selector( {} ) } ) );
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
	it( 'links directly to Dashboard activation', () => {
		render( <ReviveAutoRevertedAtomic card={ TASK_REACTIVATE_ATOMIC_TRANSFER } /> );
		expect( screen.getByRole( 'link', { name: 'Activate Hosting Features' } ) ).toHaveAttribute(
			'href',
			'https://my.wordpress.com/sites/example.com?activate-hosting=true'
		);
	} );
} );
