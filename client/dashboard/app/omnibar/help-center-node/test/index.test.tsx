/**
 * @vitest-environment jsdom
 */

import { omnibarSiteIdQuery } from '@automattic/api-queries';
import { Omnibar, buildOmnibarNodesFromAdminBarNodes } from '@automattic/omnibar';
import { QueryClient } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch, select } from '@wordpress/data';
import { render } from '../../../../test-utils';
import { useHelpCenterNodeBuilder } from '../index';
import type { AdminBarNode } from '@automattic/omnibar';

const helpCenterNode = {
	id: 'help-center',
	title: '',
	parent: 'top-secondary',
	href: 'https://wordpress.com/help?help-center=home',
	group: false,
	meta: {
		menu_title: '',
		icon: 'help',
		title: 'Help Center',
	},
};

function HelpCenterNodeOmnibar( { adminBarNode }: { adminBarNode: AdminBarNode } ) {
	const { nodeBuilder } = useHelpCenterNodeBuilder( {} );
	const { userNodes } = buildOmnibarNodesFromAdminBarNodes( [ adminBarNode ], {
		'help-center': nodeBuilder,
	} );
	return <Omnibar nodes={ { userNodes } } />;
}

function renderNode( adminBarNode: AdminBarNode = helpCenterNode ) {
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	queryClient.setQueryData( omnibarSiteIdQuery().queryKey, null );

	return render( <HelpCenterNodeOmnibar adminBarNode={ adminBarNode } />, { queryClient } );
}

describe( '<Omnibar> help center node', () => {
	test( 'shows the node', async () => {
		const { recordTracksEvent } = renderNode();

		const toolbar = screen.getByRole( 'navigation', { name: 'Toolbar' } );
		const node = await within( toolbar ).findByRole( 'button', { name: 'Help Center' } );
		expect( within( node ).queryByText( 'Help Center' ) ).not.toBeInTheDocument();
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_inlinehelp_impression',
			expect.objectContaining( { location: 'help-center', entry_point: 'omnibar' } )
		);
	} );

	test( 'stays icon only when the backend sends a menu title', async () => {
		// Until Automattic/jetpack#56354 is deployed to every site, some still send the ended
		// "Get Help" label. Once it is, delete this comment but keep the test: the node must
		// still ignore any `menu_title`, which the shared builder would otherwise show.
		renderNode( { ...helpCenterNode, meta: { ...helpCenterNode.meta, menu_title: 'Get Help' } } );

		const toolbar = screen.getByRole( 'navigation', { name: 'Toolbar' } );
		const node = await within( toolbar ).findByRole( 'button', { name: 'Help Center' } );
		expect( within( node ).queryByText( 'Get Help' ) ).not.toBeInTheDocument();
	} );

	test( 'opens the Help Center when clicking the node', async () => {
		const user = userEvent.setup();

		renderNode();

		const toolbar = screen.getByRole( 'navigation', { name: 'Toolbar' } );
		await user.click( await within( toolbar ).findByRole( 'button', { name: 'Help Center' } ) );

		await waitFor( () =>
			expect(
				(
					select( 'automattic/help-center' ) as unknown as { isHelpCenterShown: () => boolean }
				 )?.isHelpCenterShown()
			).toBe( true )
		);
	} );

	test( 'shows the unread dot once the Help Center store reports unread conversations', async () => {
		renderNode();

		const toolbar = screen.getByRole( 'navigation', { name: 'Toolbar' } );
		const node = await within( toolbar ).findByRole( 'button', { name: 'Help Center' } );
		const icon = node.querySelector( '.omnibar__help-icon' );
		expect( icon ).not.toHaveClass( 'omnibar__help-icon--unread' );

		// The store registers lazily, after the node has rendered.
		if ( ! select( 'automattic/help-center' ) ) {
			( await import( '@automattic/data-stores/help-center' ) ).register();
		}
		act( () => {
			(
				dispatch( 'automattic/help-center' ) as unknown as {
					setUnreadCount: ( count: number ) => void;
				}
			 ).setUnreadCount( 1 );
		} );

		await waitFor( () => expect( icon ).toHaveClass( 'omnibar__help-icon--unread' ) );
	} );
} );
