import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Mock, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { useOdieAssistantContext } from '../../../context';
import { GetSupport } from '../get-support';

const mockCreateZendeskConversation = vi.fn();
// Without a routing step, asking for a human starts the chat.
const mockRequestHumanSupport = vi.fn(
	( { flags, ...request }: { flags: unknown; createdFrom: string } ) =>
		mockCreateZendeskConversation( request )
);
const mockNavigate = vi.fn();

let mockHasReachedLimit = false;
let mockSupportInteraction: { uuid: string } | null = { uuid: 'int-1' };
let mockIsLoadingSupportInteraction = false;

vi.mock( '@automattic/i18n-utils', () => ( {
	localizeUrl: ( url: string ) => url,
	translationExists: () => true,
} ) );

vi.mock( '@wordpress/components', () => ( {
	Icon: () => null,
} ) );

vi.mock( '@wordpress/icons', () => ( {
	Icon: () => null,
	chevronRight: 'chevron-right',
} ) );

vi.mock( 'react-router-dom', () => ( {
	useLocation: () => ( { search: '', pathname: '/' } ),
	useNavigate: () => mockNavigate,
} ) );

vi.mock( '../../../context', () => ( {
	useOdieAssistantContext: vi.fn(),
} ) );

vi.mock( '../../../data', () => ( {
	useGetSupportInteractionById: () => ( {
		data: mockIsLoadingSupportInteraction ? undefined : mockSupportInteraction,
		isLoading: mockIsLoadingSupportInteraction,
	} ),
} ) );

vi.mock( '../../../hooks', () => ( {
	useCreateZendeskConversation: () => mockCreateZendeskConversation,
	useRequestHumanSupport: () => mockRequestHumanSupport,
} ) );

vi.mock( '../../../hooks/use-open-interaction-status-map', () => ( {
	useOpenLiveInteractions: () => ( {
		mostRecentSupportInteractionId: mockSupportInteraction?.uuid ?? null,
		hasReachedLimit: mockHasReachedLimit,
	} ),
} ) );

const setContext = ( {
	isChatLoaded,
	forceEmailSupport = false,
	canConnectToZendesk = true,
	provider = 'odie',
	pendingHumanSupportRequest = null,
	humanSupportRouting = null,
}: {
	isChatLoaded: boolean;
	forceEmailSupport?: boolean;
	canConnectToZendesk?: boolean;
	provider?: string;
	pendingHumanSupportRequest?: { createdFrom: string } | null;
	humanSupportRouting?: { Step: () => null } | null;
} ) => {
	( useOdieAssistantContext as Mock ).mockReturnValue( {
		chat: { provider, status: 'loaded' },
		isUserEligibleForPaidSupport: true,
		canConnectToZendesk,
		trackEvent: vi.fn(),
		isChatLoaded,
		forceEmailSupport,
		pendingHumanSupportRequest,
		humanSupportRouting,
	} );
};

describe( 'GetSupport', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockHasReachedLimit = false;
		mockSupportInteraction = { uuid: 'int-1' };
		mockIsLoadingSupportInteraction = false;
	} );

	it( 'reports the options it shows once, with where each one leads', () => {
		setContext( { isChatLoaded: true } );
		const onShow = vi.fn();

		const { rerender } = render( <GetSupport onShow={ onShow } /> );
		rerender( <GetSupport onShow={ onShow } /> );

		expect( onShow ).toHaveBeenCalledTimes( 1 );
		expect( onShow ).toHaveBeenCalledWith( [ 'previous-conversation', 'chat' ] );
	} );

	it( 'waits for the open conversation before reporting the options, since it adds one', () => {
		mockIsLoadingSupportInteraction = true;
		setContext( { isChatLoaded: true } );
		const onShow = vi.fn();

		const { rerender } = render( <GetSupport onShow={ onShow } /> );
		expect( onShow ).not.toHaveBeenCalled();

		mockIsLoadingSupportInteraction = false;
		rerender( <GetSupport onShow={ onShow } /> );

		expect( onShow ).toHaveBeenCalledWith( [ 'previous-conversation', 'chat' ] );
	} );

	it( "doesn't report options once the user is talking to a human", () => {
		setContext( { isChatLoaded: true, provider: 'zendesk' } );
		const onShow = vi.fn();

		render( <GetSupport onShow={ onShow } /> );

		expect( onShow ).not.toHaveBeenCalled();
	} );

	it( 'escalates when the user asks to be connected with someone new', async () => {
		setContext( { isChatLoaded: true } );

		render( <GetSupport /> );
		await userEvent.click( screen.getByText( 'No, connect me with someone new' ) );

		expect( mockCreateZendeskConversation ).toHaveBeenCalledWith( {
			createdFrom: 'chat_support_button',
		} );
	} );

	it( 'offers nothing while a routing step has the request', () => {
		setContext( {
			isChatLoaded: true,
			pendingHumanSupportRequest: { createdFrom: 'chat_support_button' },
		} );
		const onShow = vi.fn();

		render( <GetSupport onShow={ onShow } /> );

		expect( screen.queryByRole( 'button' ) ).not.toBeInTheDocument();
		expect( onShow ).not.toHaveBeenCalled();
	} );

	// The escalation button is only offered once the Smooch SDK has loaded: until then the
	// user is routed to email instead.
	it( 'offers email instead of chat while the chat SDK has not loaded', () => {
		setContext( { isChatLoaded: false } );

		render( <GetSupport /> );

		expect( screen.getByText( 'Send an email' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'No, connect me with someone new' ) ).not.toBeInTheDocument();
	} );

	/** The email form would skip the routing step, which can send the request to a ticket. */
	it.each( [
		{ reason: "the chat can't load", isChatLoaded: false, forceEmailSupport: false },
		{ reason: 'chat is email-only', isChatLoaded: true, forceEmailSupport: true },
	] )(
		'gives the request to the routing step when $reason',
		async ( { isChatLoaded, forceEmailSupport } ) => {
			mockSupportInteraction = null;
			setContext( {
				isChatLoaded,
				forceEmailSupport,
				canConnectToZendesk: isChatLoaded,
				humanSupportRouting: { Step: () => null },
			} );

			render( <GetSupport /> );
			await userEvent.click( screen.getByRole( 'button', { name: 'Get support' } ) );

			expect( screen.queryByText( 'Send an email' ) ).not.toBeInTheDocument();
			expect( mockRequestHumanSupport ).toHaveBeenCalledWith(
				expect.objectContaining( { createdFrom: 'chat_support_button' } )
			);
		}
	);

	// Every combination of the inputs that decide which buttons render, pinning the invariant
	// the escalation path relies on: the Zendesk button is never offered before the Smooch SDK
	// has loaded, so its handler can assume a loaded SDK.
	const booleans = [ true, false ];

	it.each(
		booleans.flatMap( ( isChatLoaded ) =>
			booleans.flatMap( ( forceAIConversation ) =>
				booleans.flatMap( ( forceEmailSupport ) =>
					booleans.flatMap( ( hasReachedLimit ) =>
						booleans.map( ( hasSupportInteraction ) => ( {
							isChatLoaded,
							forceAIConversation,
							forceEmailSupport,
							hasReachedLimit,
							hasSupportInteraction,
						} ) )
					)
				)
			)
		)
	)( 'only ever escalates with a loaded chat SDK (%o)', async ( scenario ) => {
		const {
			isChatLoaded,
			forceAIConversation,
			forceEmailSupport,
			hasReachedLimit,
			hasSupportInteraction,
		} = scenario;

		mockHasReachedLimit = hasReachedLimit;
		mockSupportInteraction = hasSupportInteraction ? { uuid: 'int-1' } : null;
		setContext( { isChatLoaded, forceEmailSupport } );

		render( <GetSupport forceAIConversation={ forceAIConversation } /> );

		for ( const button of screen.queryAllByRole( 'button' ) ) {
			await userEvent.click( button );
		}

		// Escalation is offered only to a paid user with Zendesk access (both fixed here) whose
		// chat SDK has loaded, who isn't being forced to email or to the AI, and who hasn't hit
		// the open-conversation limit.
		const escalationOffered =
			isChatLoaded && ! forceEmailSupport && ! forceAIConversation && ! hasReachedLimit;

		expect( mockCreateZendeskConversation ).toHaveBeenCalledTimes( escalationOffered ? 1 : 0 );
	} );
} );
