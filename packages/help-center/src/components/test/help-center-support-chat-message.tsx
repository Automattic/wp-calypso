import { render, screen } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import { useFeatureConfig } from '../../contexts/HelpCenterContext';
import { PRODUCT_PRESETS } from '../../feature-config';
import { HelpCenterSupportChatMessage } from '../help-center-support-chat-message';
import type { OdieConversation, OdieMessage } from '@automattic/odie-client';
import type { ZendeskConversation, ZendeskMessage } from '@automattic/zendesk-client';

vi.mock( 'react-router-dom', () => ( {
	Link: ( { children }: { children: React.ReactNode } ) => <div>{ children }</div>,
} ) );

vi.mock( '@automattic/components', () => ( {
	Gravatar: () => <span data-testid="gravatar" />,
	TimeSince: () => null,
	WordPressLogo: () => <span data-testid="wordpress-logo" />,
} ) );

vi.mock( '@automattic/odie-client/src/assets', () => ( {
	WapuuAvatar: () => <span data-testid="wapuu" />,
} ) );

vi.mock( '../ai-chat-icon', () => ( {
	AiChatIcon: () => <span data-testid="ai-icon" />,
} ) );

vi.mock( '../happiness-chat-icon', () => ( {
	HappinessChatIcon: () => <span data-testid="woo-logo" />,
} ) );

vi.mock( '../../hooks', () => ( {
	useGetHistoryChats: () => ( { supportInteractions: [] } ),
} ) );

vi.mock( '../../hooks/use-help-center-tracks-event', () => ( {
	useHelpCenterTracksEvent: () => vi.fn(),
} ) );

vi.mock( '../../contexts/HelpCenterContext', () => ( {
	useHelpCenterContext: () => ( { sectionName: 'test', currentUser: {} } ),
	useFeatureConfig: vi.fn(),
} ) );

vi.mock( '../utils', () => ( {
	getChatLinkFromConversation: () => '/odie',
	getZendeskSurveyRating: () => null,
} ) );

const renderChat = (
	product: keyof typeof PRODUCT_PRESETS,
	kind: 'ai' | 'happiness',
	role: string
) => {
	( useFeatureConfig as Mock ).mockReturnValue( PRODUCT_PRESETS[ product ] );
	const message = {
		role,
		text: 'Hello',
		received: 1756000000,
		...( kind === 'happiness' && { id: 'zd-message-1' } ),
	};

	render(
		<HelpCenterSupportChatMessage
			message={ message as OdieMessage | ZendeskMessage }
			conversation={
				{ id: '1', messages: [ message ] } as unknown as OdieConversation | ZendeskConversation
			}
		/>
	);
};

const PICTURES = /^(gravatar|wordpress-logo|wapuu|ai-icon|woo-logo)$/;

describe( 'HelpCenterSupportChatMessage', () => {
	it.each( [
		[ 'ai', 'user', 'ai-icon' ],
		[ 'ai', 'bot', 'ai-icon' ],
		[ 'happiness', 'user', 'woo-logo' ],
		[ 'happiness', 'business', 'woo-logo' ],
	] as const )( 'shows the chat type on Woo: %s chat started by %s', ( kind, role, picture ) => {
		renderChat( 'woo', kind, role );

		expect( screen.getAllByTestId( PICTURES ) ).toEqual( [ screen.getByTestId( picture ) ] );
	} );

	it.each( [
		[ 'ai', 'user', 'gravatar' ],
		[ 'ai', 'bot', 'wapuu' ],
		[ 'happiness', 'user', 'gravatar' ],
		[ 'happiness', 'business', 'wordpress-logo' ],
	] as const )(
		'shows who wrote first on WordPress.com: %s chat started by %s',
		( kind, role, picture ) => {
			renderChat( 'wpcom', kind, role );

			expect( screen.getAllByTestId( PICTURES ) ).toEqual( [ screen.getByTestId( picture ) ] );
		}
	);
} );
