import { register } from '@automattic/data-stores/help-center';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import { ClosedConversationFooter } from '..';
import type { CheckoutSupportVariation, HelpCenterDispatch } from '@automattic/data-stores';

// The chat context loads the Zendesk messaging SDK, which needs a real browser. The footer never uses it.
vi.mock( 'smooch', () => ( { default: {} } ) );

const STORE_KEY = register();

const CurrentRoute = () => {
	const { pathname, search } = useLocation();
	return <output>{ pathname + search }</output>;
};

describe( 'ClosedConversationFooter', () => {
	// The human-only group's new chat after one ended went to the AI, which turns free users away.
	it.each( [
		[
			'human_only',
			'/odie?provider=zendesk&siteUrl=example.wordpress.com&siteId=123&start-on-message=1',
		],
		[ 'hybrid', '/odie' ],
	] as [ CheckoutSupportVariation, string ][] )(
		'with the %s group, starts the new chat at %s',
		async ( variation, expected ) => {
			( dispatch( STORE_KEY ) as HelpCenterDispatch[ 'dispatch' ] ).setCheckoutSupportVariation(
				variation
			);
			render(
				<MemoryRouter
					initialEntries={ [
						'/odie?direct-zd-chat=1&siteUrl=example.wordpress.com&siteId=123&start-on-message=1&id=closed-1',
					] }
				>
					<ClosedConversationFooter currentInteractionId="closed-1" />
					<CurrentRoute />
				</MemoryRouter>
			);

			await userEvent.click(
				screen.getByRole( 'button', { name: 'Still need help? Start a new chat' } )
			);

			expect( screen.getByRole( 'status' ).textContent ).toBe( expected );
		}
	);
} );
