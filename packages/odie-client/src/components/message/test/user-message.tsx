import { render, screen } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import {
	getOdieEmailFallbackMessage,
	getOdieZendeskConnectionErrorMessage,
} from '../../../constants';
import { useOdieAssistantContext } from '../../../context';
import { MarkdownOrChildren } from '../mardown-or-children';
import { UserMessage } from '../user-message';
import type { Message } from '../../../types';

let mockHasReachedLimit = false;

vi.mock( '@automattic/zendesk-client', () => ( {
	isTestModeEnvironment: () => false,
} ) );

vi.mock( '@automattic/data-stores', () => ( {
	HelpCenter: { PLANS_PRESALES_LAUNCHER_CONTEXT: 'plans-presales' },
} ) );

vi.mock( '@automattic/i18n-utils', () => ( {
	localizeUrl: ( url: string ) => url,
	translationExists: () => true,
} ) );

vi.mock( '@wordpress/icons', () => ( {
	Icon: () => null,
	chevronRight: 'chevron-right',
} ) );

vi.mock( 'react-router-dom', () => ( {
	useLocation: () => ( { search: '', pathname: '/' } ),
	useNavigate: () => vi.fn(),
} ) );

vi.mock( '../../../context', () => ( {
	useOdieAssistantContext: vi.fn(),
} ) );

vi.mock( '../../../data', () => ( {
	useGetSupportInteractionById: () => ( { data: null } ),
} ) );

vi.mock( '../../../data/use-current-support-interaction', () => ( {
	useCurrentSupportInteraction: () => ( { data: undefined } ),
} ) );

vi.mock( '../../../hooks', () => ( {
	useCreateZendeskConversation: () => vi.fn(),
	useRequestHumanSupport: () => vi.fn(),
} ) );

vi.mock( '../../../hooks/use-open-interaction-status-map', () => ( {
	useOpenLiveInteractions: () => ( {
		mostRecentSupportInteractionId: null,
		hasReachedLimit: mockHasReachedLimit,
	} ),
} ) );

vi.mock( '../bot-message-actions', () => ( { default: () => null } ) );
vi.mock( '../sources', () => ( { default: () => null } ) );

const LIMIT_TEXT = 'We noticed you have other open conversations. Would you like to see them?';

const renderMessage = (
	message: Message,
	{
		isUserEligibleForPaidSupport = true,
		forceEmailSupport = false,
		isChatLoaded = true,
		canConnectToZendesk = true,
		humanSupportRouting = null as { Step: () => null } | null,
		trackEvent = vi.fn(),
	} = {}
) => {
	const shownMessage = { ...message, message_id: 1 };
	( useOdieAssistantContext as Mock ).mockReturnValue( {
		chat: { provider: 'odie', status: 'loaded', messages: [ shownMessage ] },
		isUserEligibleForPaidSupport,
		canConnectToZendesk,
		forceEmailSupport,
		isChatRestricted: false,
		isChatLoaded,
		humanSupportRouting,
		trackEvent,
	} );

	render( <UserMessage message={ shownMessage } isMessageWithEscalationOption /> );
};

describe( 'UserMessage support options', () => {
	beforeEach( () => {
		mockHasReachedLimit = false;
	} );

	it( 'records the options it shows', () => {
		const trackEvent = vi.fn();

		renderMessage( getOdieEmailFallbackMessage(), {
			isUserEligibleForPaidSupport: false,
			trackEvent,
		} );

		expect( trackEvent ).toHaveBeenCalledWith( 'chat_get_support_shown', {
			location: 'user-message',
			destinations: 'forum',
		} );
	} );
} );

describe( 'UserMessage with a routing step', () => {
	beforeEach( () => {
		mockHasReachedLimit = false;
	} );

	/** The button opens the routing step, so text about email or cookies would send users astray. */
	it( 'offers a person when third-party cookies keep the chat from loading', () => {
		renderMessage( getOdieZendeskConnectionErrorMessage(), {
			canConnectToZendesk: false,
			isChatLoaded: false,
			humanSupportRouting: { Step: () => null },
		} );

		expect(
			screen.getByText( 'Would you like to continue your conversation with a support agent?' )
		).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Get support' } ) ).toBeVisible();
	} );
} );

describe( 'UserMessage when the user has reached the open conversation limit', () => {
	beforeEach( () => {
		mockHasReachedLimit = true;
	} );

	it( 'offers the open conversations when a chat can start', () => {
		renderMessage( getOdieEmailFallbackMessage() );

		expect( screen.getByText( LIMIT_TEXT ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'View my conversations' } ) ).toBeVisible();
	} );

	it( 'explains email-only support, next to its email button', () => {
		renderMessage( getOdieEmailFallbackMessage(), { forceEmailSupport: true } );

		expect( screen.getByText( /our human chat support is down for maintenance/ ) ).toBeVisible();
		expect( screen.queryByText( LIMIT_TEXT ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Send an email' } ) ).toBeVisible();
	} );

	it( 'explains the connection error when the chat client has not loaded, next to its email button', () => {
		renderMessage( getOdieZendeskConnectionErrorMessage(), { isChatLoaded: false } );

		expect( screen.getByText( /couldn't connect you to our support team/ ) ).toBeVisible();
		expect( screen.queryByText( LIMIT_TEXT ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Send an email' } ) ).toBeVisible();
	} );

	it( 'points users without paid support to the forums, next to the forums button', () => {
		renderMessage( getOdieEmailFallbackMessage(), { isUserEligibleForPaidSupport: false } );

		expect( screen.queryByText( LIMIT_TEXT ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Ask in our forums' } ) ).toBeVisible();
	} );
} );

describe( 'Images in messages', () => {
	const IMAGE_URL = 'https://example.org/a.png';
	const PAGE_URL = 'https://example.org/page/';

	it.each( [
		[ 'a link to the image', `Here: ![x](${ IMAGE_URL })`, IMAGE_URL ],
		[ 'the link it was inside', `[![x](${ IMAGE_URL })](${ PAGE_URL })`, PAGE_URL ],
	] )( 'shows an image written in a bot reply as %s', ( _name, content, href ) => {
		renderMessage( { content, role: 'bot', type: 'message' } );

		expect( screen.getAllByRole( 'link' ) ).toHaveLength( 1 );
		const link = screen.getByRole( 'link', { name: '[Image: x]' } );
		expect( link ).toHaveAttribute( 'href', href );
		expect( link ).toHaveAttribute( 'target', '_blank' );
		expect( screen.queryByRole( 'img' ) ).not.toBeInTheDocument();
	} );

	it( 'shows an image attachment inside a link to it', () => {
		renderMessage( {
			content: `[![Image](${ IMAGE_URL })](${ IMAGE_URL })`,
			role: 'business',
			type: 'image',
		} );

		const image = screen.getByRole( 'img', { name: 'Image' } );
		expect( image ).toHaveAttribute( 'src', IMAGE_URL );
		expect( image.closest( 'a' ) ).toHaveAttribute( 'href', IMAGE_URL );
	} );

	it( 'opens the image link in a new tab, whatever image component the caller passes', () => {
		render(
			<MarkdownOrChildren
				messageContent={ `![x](${ IMAGE_URL })` }
				components={ { img: ( { src, alt } ) => <img src={ src } alt={ alt } /> } }
			/>
		);

		expect( screen.getByRole( 'link', { name: '[Image: x]' } ) ).toHaveAttribute(
			'target',
			'_blank'
		);
		expect( screen.queryByRole( 'img' ) ).not.toBeInTheDocument();
	} );
} );
