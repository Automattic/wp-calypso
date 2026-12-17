import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { HelpCenterRequiredContextProvider } from '../../contexts/HelpCenterContext';
import { BlockedZendeskNotice } from '../notices';

vi.mock( '@automattic/zendesk-client', () => ( {
	// Like the real hook, the check doesn't run without a signed-in user, so it has no answer.
	useCanConnectToZendeskMessaging: ( enabled: boolean ) => ( {
		data: enabled ? false : undefined,
	} ),
} ) );

vi.mock( '../../hooks/use-chat-status', () => ( {
	default: () => ( { isEligibleForChat: false } ),
} ) );

vi.mock( '../../hooks/use-help-center-tracks-event', () => ( {
	useHelpCenterTracksEvent: () => vi.fn(),
} ) );

vi.mock( '../../stores', () => ( {
	HELP_CENTER_STORE: 'help-center',
} ) );

vi.mock( '@wordpress/data', () => ( {
	useDispatch: () => ( { setShowSupportDoc: vi.fn() } ),
} ) );

describe( 'BlockedZendeskNotice', () => {
	/** WooCommerce.com counts everyone as eligible, so signed-out visitors were told their browser blocks chat. */
	it.each( [
		{ visitor: 'a signed-out visitor', currentUser: undefined, isShown: false },
		{
			visitor: 'a signed-in merchant whose browser blocks chat',
			currentUser: { ID: 1 },
			isShown: true,
		},
	] )( 'shows the notice to $visitor: $isShown', ( { currentUser, isShown } ) => {
		render(
			<HelpCenterRequiredContextProvider
				value={ { currentUser: currentUser as never, product: 'woo', sectionName: 'help-center' } }
			>
				<BlockedZendeskNotice />
			</HelpCenterRequiredContextProvider>
		);

		expect( Boolean( screen.queryByText( 'Live support is unavailable.' ) ) ).toBe( isShown );
	} );
} );
