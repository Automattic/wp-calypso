import { recordTracksEvent } from '@automattic/calypso-analytics';
import { act, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { type Mock, vi } from 'vitest';
import { OdieAssistantProvider, useOdieAssistantContext } from '../index';
import type { CheckoutSupportVariation } from '@automattic/data-stores';

let mockCheckoutSupportVariation: CheckoutSupportVariation | undefined;
let mockOdieBotNameSlug: string | undefined;
let mockSupportInteraction: { bot_slug: string } | undefined;

vi.mock( '@automattic/data-stores', () => ( {
	HelpCenter: { register: () => 'automattic/help-center' },
} ) );

vi.mock( '@automattic/zendesk-client', () => ( {
	isTestModeEnvironment: () => false,
} ) );

vi.mock( '@automattic/calypso-analytics', () => ( {
	recordTracksEvent: vi.fn(),
	withSiteContext: ( properties: Record< string, unknown > ) => properties,
} ) );

vi.mock( '@wordpress/data', () => ( {
	useSelect: ( selector: ( select: unknown ) => unknown ) =>
		selector( () => ( {
			getOdieBotNameSlug: () => mockOdieBotNameSlug,
			getIsMinimized: () => false,
			getIsChatLoaded: () => true,
			getCheckoutSupportVariation: () => mockCheckoutSupportVariation,
		} ) ),
} ) );

vi.mock( 'react-router-dom', () => ( {
	useNavigate: () => vi.fn(),
} ) );

vi.mock( '../../data/use-current-support-interaction', () => ( {
	useCurrentSupportInteraction: () => ( { data: mockSupportInteraction } ),
} ) );

// Arguments: whether Zendesk chats can be loaded, and whether that is still being checked.
const mockUseGetCombinedChat = vi.fn< ( ...args: [ boolean, boolean ] ) => object >( () => ( {
	mainChatState: { messages: [] },
	setMainChatState: vi.fn(),
	isLoadingZendeskHistory: false,
} ) );

vi.mock( '../../hooks', () => ( {
	useGetCombinedChat: ( canConnectToZendesk: boolean, isLoadingCanConnectToZendesk: boolean ) =>
		mockUseGetCombinedChat( canConnectToZendesk, isLoadingCanConnectToZendesk ),
} ) );

const VariationReader = () => {
	const { checkoutSupportVariation } = useOdieAssistantContext();
	return <span data-testid="variation">{ checkoutSupportVariation ?? 'none' }</span>;
};

const renderProvider = () =>
	render(
		<OdieAssistantProvider
			newInteractionsBotSlug="wpcom-workflow-support_chat"
			newLoggedOutInteractionsBotSlug="wpcom-workflow-chat_loggedout"
			currentUser={ { display_name: 'Me' } }
		>
			<VariationReader />
		</OdieAssistantProvider>
	);

describe( 'OdieAssistantProvider – checkout support variation', () => {
	afterEach( () => {
		mockCheckoutSupportVariation = undefined;
	} );

	it( 'exposes the variation from the Help Center store', () => {
		mockCheckoutSupportVariation = 'human_only';

		renderProvider();

		expect( screen.getByTestId( 'variation' ).textContent ).toBe( 'human_only' );
	} );

	it( 'exposes no variation when support was not opened from checkout', () => {
		renderProvider();

		expect( screen.getByTestId( 'variation' ).textContent ).toBe( 'none' );
	} );
} );

describe( 'OdieAssistantProvider – Odie events', () => {
	const EventSender = () => {
		const { trackEvent } = useOdieAssistantContext();
		useEffect( () => {
			trackEvent( 'test_event', { foo: 'bar' } );
		}, [ trackEvent ] );
		return null;
	};

	const renderAndSendEvent = () =>
		render(
			<OdieAssistantProvider
				newInteractionsBotSlug="wpcom-workflow-support_chat"
				newLoggedOutInteractionsBotSlug="wpcom-workflow-chat_loggedout"
				currentUser={ { display_name: 'Me' } }
			>
				<EventSender />
			</OdieAssistantProvider>
		);

	beforeEach( () => {
		vi.clearAllMocks();
	} );

	afterEach( () => {
		mockCheckoutSupportVariation = undefined;
		mockOdieBotNameSlug = undefined;
		mockSupportInteraction = undefined;
	} );

	it( 'adds the checkout support variation to events from a checkout support chat', () => {
		mockCheckoutSupportVariation = 'hybrid';

		renderAndSendEvent();

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_odie_test_event',
			expect.objectContaining( { foo: 'bar', checkout_support_variation: 'hybrid' } )
		);
	} );

	it( 'leaves the variation out of other events', () => {
		renderAndSendEvent();

		expect( ( recordTracksEvent as Mock ).mock.calls[ 0 ][ 1 ] ).not.toHaveProperty(
			'checkout_support_variation'
		);
	} );

	it( 'records the bot in use when the Help Center overrides it', () => {
		mockOdieBotNameSlug = 'automattic-chat-support_a4a';

		renderAndSendEvent();

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_odie_test_event',
			expect.objectContaining( { bot_name_slug: 'automattic-chat-support_a4a' } )
		);
	} );

	it( "records the chat's own bot, not the one new chats would get", () => {
		mockSupportInteraction = { bot_slug: 'wpcom-workflow-support_chat' };

		render(
			<OdieAssistantProvider
				newInteractionsBotSlug="wpcom-workflow-support_chat"
				newLoggedOutInteractionsBotSlug="wpcom-workflow-chat_loggedout"
				currentUser={ { display_name: 'Me', ID: 20 } }
			>
				<EventSender />
			</OdieAssistantProvider>
		);

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_odie_test_event',
			expect.objectContaining( { bot_name_slug: 'wpcom-workflow-support_chat' } )
		);
	} );

	it( 'records the legacy bot for an interaction without a slug', () => {
		mockSupportInteraction = { bot_slug: '' };

		renderAndSendEvent();

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_odie_test_event',
			expect.objectContaining( { bot_name_slug: 'wpcom-support-chat' } )
		);
	} );
} );

describe( 'OdieAssistantProvider – bot for new chats', () => {
	const SlugReader = () => {
		const { newInteractionsBotSlug } = useOdieAssistantContext();
		return <span data-testid="slug">{ newInteractionsBotSlug }</span>;
	};

	const renderFor = (
		currentUser: { display_name: string; ID?: number; email?: string },
		sectionName?: string
	) =>
		render(
			<OdieAssistantProvider
				newInteractionsBotSlug="wpcom-workflow-support_chat"
				newLoggedOutInteractionsBotSlug="wpcom-workflow-chat_loggedout"
				currentUser={ currentUser }
				sectionName={ sectionName }
			>
				<SlugReader />
			</OdieAssistantProvider>
		);

	const slugInUse = () => screen.getByTestId( 'slug' ).textContent;

	afterEach( () => {
		mockOdieBotNameSlug = undefined;
	} );

	it( 'sends a sampled user to the Call an HE bot', () => {
		renderFor( { display_name: 'Me', ID: 20 } );

		expect( slugInUse() ).toBe( 'wpcom-workflow-support_chat_call_an_he' );
	} );

	it( 'sends an Automattician to the Call an HE bot', () => {
		renderFor( { display_name: 'Me', ID: 21, email: 'someone@automattic.com' } );

		expect( slugInUse() ).toBe( 'wpcom-workflow-support_chat_call_an_he' );
	} );

	it( 'keeps a sampled user on the normal bot on checkout', () => {
		renderFor( { display_name: 'Me', ID: 20 }, 'checkout' );

		expect( slugInUse() ).toBe( 'wpcom-workflow-support_chat' );
	} );

	it( 'keeps an Automattician on the normal bot on checkout', () => {
		renderFor( { display_name: 'Me', ID: 21, email: 'someone@automattic.com' }, 'checkout' );

		expect( slugInUse() ).toBe( 'wpcom-workflow-support_chat' );
	} );

	it( 'sends a sampled user to the Call an HE bot on any other section', () => {
		renderFor( { display_name: 'Me', ID: 20 }, 'home' );

		expect( slugInUse() ).toBe( 'wpcom-workflow-support_chat_call_an_he' );
	} );

	it( 'keeps everyone else on the normal bot', () => {
		renderFor( { display_name: 'Me', ID: 21, email: 'someone@example.com' } );

		expect( slugInUse() ).toBe( 'wpcom-workflow-support_chat' );
	} );

	it( 'keeps a logged-out user on the normal bot', () => {
		renderFor( { display_name: 'Me' } );

		expect( slugInUse() ).toBe( 'wpcom-workflow-support_chat' );
	} );

	it( 'leaves a bot the Help Center chose alone, even for a sampled user', () => {
		mockOdieBotNameSlug = 'automattic-chat-support_a4a';

		renderFor( { display_name: 'Me', ID: 20 } );

		expect( slugInUse() ).toBe( 'automattic-chat-support_a4a' );
	} );
} );

describe( 'OdieAssistantProvider – loading human chats from Zendesk', () => {
	const renderWith = ( props: {
		isUserEligibleForPaidSupport: boolean;
		hasOpenZendeskChat: boolean;
		canConnectToZendesk: boolean;
	} ) =>
		render(
			<OdieAssistantProvider
				newInteractionsBotSlug="wpcom-workflow-support_chat"
				newLoggedOutInteractionsBotSlug="wpcom-workflow-chat_loggedout"
				currentUser={ { display_name: 'Me' } }
				{ ...props }
			/>
		);

	const canLoadZendeskChats = () => mockUseGetCombinedChat.mock.calls.at( -1 )?.[ 0 ];

	beforeEach( () => {
		mockUseGetCombinedChat.mockClear();
	} );

	it( 'loads them for a user without paid support who has an open human chat', () => {
		renderWith( {
			isUserEligibleForPaidSupport: false,
			hasOpenZendeskChat: true,
			canConnectToZendesk: true,
		} );

		expect( canLoadZendeskChats() ).toBe( true );
	} );

	it( 'does not load them for a user without paid support or an open human chat', () => {
		renderWith( {
			isUserEligibleForPaidSupport: false,
			hasOpenZendeskChat: false,
			canConnectToZendesk: true,
		} );

		expect( canLoadZendeskChats() ).toBe( false );
	} );

	it( 'does not load them when Zendesk cannot be reached', () => {
		renderWith( {
			isUserEligibleForPaidSupport: false,
			hasOpenZendeskChat: true,
			canConnectToZendesk: false,
		} );

		expect( canLoadZendeskChats() ).toBe( false );
	} );
} );

describe( 'OdieAssistantProvider – pending request for a human', () => {
	const request = {
		createdFrom: 'automatic_escalation',
		flags: { isEmergency: false, emergencyType: null, routeToEmail: false, isUnknownCharge: false },
	};

	let setPending: ( value: typeof request | null ) => void = () => {};
	let setHint: ( hint: string | null ) => void = () => {};

	const PendingReader = () => {
		const {
			pendingHumanSupportRequest,
			setPendingHumanSupportRequest,
			humanSupportInputHint,
			setHumanSupportInputHint,
		} = useOdieAssistantContext();
		setPending = setPendingHumanSupportRequest;
		setHint = setHumanSupportInputHint;
		return (
			<>
				<span data-testid="pending">{ pendingHumanSupportRequest?.createdFrom ?? 'none' }</span>
				<span data-testid="hint">{ humanSupportInputHint ?? 'none' }</span>
			</>
		);
	};

	const provider = () => (
		<OdieAssistantProvider
			newInteractionsBotSlug="wpcom-workflow-support_chat"
			newLoggedOutInteractionsBotSlug="wpcom-workflow-chat_loggedout"
			currentUser={ { display_name: 'Me' } }
		>
			<PendingReader />
		</OdieAssistantProvider>
	);

	const mockChat = ( odieId: number ) =>
		mockUseGetCombinedChat.mockReturnValue( {
			mainChatState: { messages: [], odieId },
			setMainChatState: vi.fn(),
			isLoadingZendeskHistory: false,
		} );

	afterEach( () => {
		mockUseGetCombinedChat.mockReset();
		mockUseGetCombinedChat.mockReturnValue( {
			mainChatState: { messages: [] },
			setMainChatState: vi.fn(),
			isLoadingZendeskHistory: false,
		} );
	} );

	it( 'keeps the request for the chat it was made in', () => {
		mockChat( 1 );
		render( provider() );

		act( () => setPending( request ) );

		expect( screen.getByTestId( 'pending' ).textContent ).toBe( 'automatic_escalation' );
	} );

	/** Otherwise the message box would keep pointing to a step that's gone once the user writes. */
	it( "drops the routing step's hint for the message box with the request", () => {
		mockChat( 1 );
		render( provider() );
		act( () => {
			setPending( request );
			setHint( 'Answer the questions above' );
		} );

		act( () => setPending( null ) );

		expect( screen.getByTestId( 'hint' ).textContent ).toBe( 'none' );
	} );

	it( "doesn't carry the request into another chat", () => {
		mockChat( 1 );
		const { rerender } = render( provider() );
		act( () => setPending( request ) );

		mockChat( 2 );
		rerender( provider() );

		expect( screen.getByTestId( 'pending' ).textContent ).toBe( 'none' );
	} );
} );
