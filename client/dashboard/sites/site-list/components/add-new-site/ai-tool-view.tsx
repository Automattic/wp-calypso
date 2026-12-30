import { speak } from '@wordpress/a11y';
import { Button, Icon, VisuallyHidden } from '@wordpress/components';
import { useCopyToClipboard, useViewportMatch } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { comment, copy, external } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import { addQueryArgs } from '@wordpress/url';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useMcpTracksAudienceProps } from '../../../../../me/mcp/tracks';
import AgentLogo from '../../../../account/mcp/components/agent-logo';
import { useAiToolConnections } from '../../../../account/mcp/hooks/use-ai-tool-connections';
import { getConnectAgents, HELPER_PROMPT } from '../../../../account/mcp/utils/connect-agents';
import { useAnalytics } from '../../../../app/analytics';
import { ActionList } from '../../../../components/action-list';
import { Text } from '../../../../components/text';
import { dashboardLink } from '../../../../utils/link';
import type {
	AiTool,
	AiToolRowStatus,
} from '../../../../account/mcp/hooks/use-ai-tool-connections';
import type { ConnectAgent } from '../../../../account/mcp/utils/connect-agents';
import type { ComponentProps, ReactNode } from 'react';

import './ai-tool-view.scss';

// Where each AI tool starts a new chat, once it's connected.
const CHAT_URLS: Record< AiTool, string > = {
	chatgpt: 'https://chatgpt.com/',
	claude: 'https://claude.ai/new',
};

/**
 * Where a connected tool's Open link leads. ChatGPT starts the chat with a first message that names WordPress.com, so
 * it uses its connection, and asks for a new site, since most people here already have one. ChatGPT sends a `q`
 * message as soon as the page loads. Claude only types it in, under a warning about running a prompt from a link,
 * so Claude opens an empty chat.
 */
function getChatUrl( tool: AiTool ) {
	if ( tool !== 'chatgpt' ) {
		return CHAT_URLS[ tool ];
	}
	return addQueryArgs( CHAT_URLS[ tool ], {
		q: __(
			'Build me a new website with WordPress.com. Ask me a few questions about it before you start.'
		),
	} );
}

const MCP_WRITE_SETTINGS_PATH = '/me/preferences/mcp/write';

const COPIED_DURATION_MS = 1600;

type AiToolAgent = ConnectAgent & { key: AiTool };

type BadgeStatus = Exclude< AiToolRowStatus, 'stuck' | null >;

const STATUS_BADGES: Record<
	BadgeStatus,
	{ label: () => string; intent: ComponentProps< typeof Badge >[ 'intent' ] }
> = {
	connected: { label: () => __( 'Connected' ), intent: 'stable' },
	read_only: { label: () => __( 'Read only' ), intent: 'medium' },
	waiting: {
		/* translators: Status of an AI tool whose connection the user is still finishing in another tab. */
		label: () => __( 'Waiting' ),
		intent: 'low',
	},
};

const toolName = ( tool: AiTool ) => ( tool === 'chatgpt' ? 'ChatGPT' : 'Claude' );

const readOnlyAnnouncement = ( tool: AiTool ) =>
	sprintf(
		/* translators: %s: the AI tool's name, ChatGPT or Claude. Read out by screen readers. */
		__( '%s can view your sites, but not change them. Allow full access so it can build one.' ),
		toolName( tool )
	);

const connectedAnnouncement = ( tool: AiTool ) =>
	sprintf(
		/* translators: %s: the AI tool's name, ChatGPT or Claude. Read out by screen readers. */
		__( '%s is connected' ),
		toolName( tool )
	);

// Read after the text of a link that opens a new tab, as on the MCP settings page.
function NewTabHint() {
	return (
		<>
			{ ' ' }
			<VisuallyHidden as="span">
				{
					/* translators: accessibility text */
					__( '(opens in a new tab)' )
				}
			</VisuallyHidden>
		</>
	);
}

/**
 * A row's status badge, in a live region that stays mounted so a change is announced, or else its action.
 * One element, so the row's action stack adds no gap before the action when the live region is empty.
 */
function RowActions( { status, action }: { status: BadgeStatus | null; action: ReactNode } ) {
	const badge = status ? STATUS_BADGES[ status ] : null;

	return (
		<span>
			<span role="status">
				{ badge && <Badge intent={ badge.intent }>{ badge.label() }</Badge> }
			</span>
			{ ! badge && action }
		</span>
	);
}

/**
 * The "Which AI do you use?" step of Add new site: the user connects ChatGPT, Claude or another AI tool to
 * WordPress.com, then asks it to build the site. The same flow as wp-admin Site Setup's step, for someone who
 * has no new site yet, so the AI tool creates it.
 */
export default function AiToolView( { onBack, width }: { onBack: () => void; width?: number } ) {
	const id = useId();
	const { recordTracksEvent } = useAnalytics();
	const tracksAudienceProps = useMcpTracksAudienceProps();
	const {
		connected,
		alreadyConnected,
		clicked,
		readOnly,
		stuck,
		otherConnected,
		getRowStatus,
		startWaiting,
		startWaitingForOther,
	} = useAiToolConnections();
	const [ isCopied, setIsCopied ] = useState( false );
	const introRef = useRef< HTMLParagraphElement >( null );
	const trackedConnections = useRef( new Set< string >() );
	const trackedReadOnly = useRef( false );
	const wasReadOnly = useRef( false );

	// The ChatGPT and Claude listings from the MCP settings page, in its order.
	const agents = useMemo(
		() =>
			getConnectAgents().filter(
				( agent ): agent is AiToolAgent => agent.key === 'chatgpt' || agent.key === 'claude'
			),
		[]
	);
	// Below the breakpoint where the menu stacks its columns, each row's action goes under its text.
	const rowLayout = useViewportMatch( 'medium' ) ? 'inline' : 'stacked';
	const rowStatuses = agents.map( ( agent ) => getRowStatus( agent.key ) ).join();

	const copyRef = useCopyToClipboard< HTMLButtonElement >( HELPER_PROMPT, () => {
		setIsCopied( true );
		speak( __( 'Copied' ) );
		recordTracksEvent(
			'calypso_dashboard_sites_new_site_ai_tool_prompt_copy',
			tracksAudienceProps
		);
		startWaitingForOther();
	} );

	useEffect( () => {
		introRef.current?.focus();
	}, [] );

	// A row's button gives way to its status, such as Waiting after Connect, so focus doesn't fall to the page.
	useEffect( () => {
		if ( ! document.activeElement || document.activeElement === document.body ) {
			introRef.current?.focus();
		}
	}, [ rowStatuses, otherConnected ] );

	useEffect( () => {
		if ( isCopied ) {
			const timeout = setTimeout( () => setIsCopied( false ), COPIED_DURATION_MS );
			return () => clearTimeout( timeout );
		}
	}, [ isCopied ] );

	// The row's description isn't a live region, so a row turning to Try again is announced here.
	useEffect( () => {
		if ( stuck ) {
			speak(
				sprintf(
					/* translators: %s: the AI tool's name, ChatGPT or Claude. Read out by screen readers. */
					__( '%s isn’t connected. Try again whenever you’re ready.' ),
					toolName( stuck )
				)
			);
		}
	}, [ stuck ] );

	// Once per tool, when it first shows as connected after this step's own check, whatever its access.
	useEffect( () => {
		if ( alreadyConnected === null ) {
			return;
		}
		connected.forEach( ( tool ) => {
			if ( trackedConnections.current.has( tool ) ) {
				return;
			}
			trackedConnections.current.add( tool );
			const isExisting = alreadyConnected.includes( tool );
			recordTracksEvent( 'calypso_dashboard_sites_new_site_ai_tool_connected', {
				...tracksAudienceProps,
				integration: tool,
				already_connected: isExisting,
				after_connect_click: clicked.includes( tool ),
				read_only: readOnly,
			} );
			// Its button replaces Waiting, which no live region reads out.
			if ( ! isExisting ) {
				speak( readOnly ? readOnlyAnnouncement( tool ) : connectedAnnouncement( tool ) );
			}
		} );
	}, [ connected, readOnly, alreadyConnected, clicked, recordTracksEvent, tracksAudienceProps ] );

	// Its row's status badge announces it.
	useEffect( () => {
		if ( otherConnected && ! trackedConnections.current.has( 'other' ) ) {
			trackedConnections.current.add( 'other' );
			recordTracksEvent( 'calypso_dashboard_sites_new_site_ai_tool_connected', {
				...tracksAudienceProps,
				integration: 'other',
				already_connected: false,
				// Its Copy prompt is its Connect, and it's only noticed connecting after one.
				after_connect_click: true,
				read_only: readOnly,
			} );
		}
	}, [ otherConnected, readOnly, recordTracksEvent, tracksAudienceProps ] );

	useEffect( () => {
		if ( readOnly && alreadyConnected !== null && ! trackedReadOnly.current ) {
			trackedReadOnly.current = true;
			recordTracksEvent( 'calypso_dashboard_sites_new_site_ai_tool_read_only_view', {
				...tracksAudienceProps,
				integration: connected[ 0 ],
			} );
		}
	}, [ readOnly, alreadyConnected, connected, recordTracksEvent, tracksAudienceProps ] );

	// Allowing full access in the other tab turns Allow full access into Open, which no live region reads out.
	useEffect( () => {
		if ( alreadyConnected === null ) {
			return;
		}
		if ( wasReadOnly.current && ! readOnly && connected.length ) {
			speak( connectedAnnouncement( connected[ 0 ] ) );
		}
		wasReadOnly.current = readOnly;
	}, [ readOnly, alreadyConnected, connected ] );

	// A connected tool's row opens it; a read-only one's allows full access, account-wide; any other connects it.
	const getToolAction = ( agent: AiToolAgent, status: AiToolRowStatus, titleId: string ) => {
		if ( status === 'connected' ) {
			return (
				<Button
					__next40pxDefaultSize
					className="dashboard-add-new-site-ai-tool__action"
					variant={ connected.length === 1 ? 'primary' : 'secondary' }
					href={ getChatUrl( agent.key ) }
					target="_blank"
					rel="noopener noreferrer"
					icon={ external }
					iconPosition="right"
					onClick={ () =>
						recordTracksEvent( 'calypso_dashboard_sites_new_site_ai_tool_open_click', {
							...tracksAudienceProps,
							integration: agent.key,
						} )
					}
				>
					{ sprintf(
						/* translators: %s: the AI tool's name, ChatGPT or Claude. */
						__( 'Open %s' ),
						agent.name
					) }
					<NewTabHint />
				</Button>
			);
		}
		if ( status === 'read_only' ) {
			return (
				<Button
					__next40pxDefaultSize
					className="dashboard-add-new-site-ai-tool__action"
					variant="primary"
					href={ dashboardLink( MCP_WRITE_SETTINGS_PATH ) }
					target="_blank"
					rel="noopener noreferrer"
					icon={ external }
					iconPosition="right"
					aria-describedby={ titleId }
					onClick={ () =>
						recordTracksEvent( 'calypso_dashboard_sites_new_site_ai_tool_allow_full_access_click', {
							...tracksAudienceProps,
							integration: agent.key,
						} )
					}
				>
					{ __( 'Allow full access' ) }
					<NewTabHint />
				</Button>
			);
		}
		return (
			<Button
				__next40pxDefaultSize
				className="dashboard-add-new-site-ai-tool__action"
				variant="secondary"
				href={ agent.href }
				target="_blank"
				rel="noopener noreferrer"
				icon={ external }
				iconPosition="right"
				aria-describedby={ titleId }
				onClick={ () => {
					recordTracksEvent( 'calypso_dashboard_sites_new_site_ai_tool_connect_click', {
						...tracksAudienceProps,
						integration: agent.key,
						try_again: status === 'stuck',
					} );
					startWaiting( agent.key );
				} }
			>
				{ /* The span dodges a Google Translate DOM crash when the label changes (react/react#11538). */ }
				<span>
					{ status === 'stuck'
						? /* translators: Opens ChatGPT or Claude again in a new tab, to finish connecting it. */
							__( 'Try again' )
						: __( 'Connect' ) }
				</span>
				<NewTabHint />
			</Button>
		);
	};

	const getToolDescription = ( tool: AiTool, status: AiToolRowStatus ) => {
		switch ( status ) {
			case 'read_only':
				return __( 'Can view your sites, but not change them' );
			case 'connected':
				return alreadyConnected?.includes( tool )
					? __( 'Already connected to your WordPress.com account' )
					: __( 'Connected to your WordPress.com account' );
			case 'stuck':
				return __( 'Not connected yet' );
			case 'waiting':
				return __( 'Finish in the new tab. This updates once you’re connected.' );
			default:
				return __( 'Opens in a new tab' );
		}
	};

	let otherDescription: string = __( 'Copy a prompt and paste it into your AI' );
	let otherStatus: BadgeStatus | null = null;
	if ( otherConnected ) {
		otherDescription = readOnly
			? __( 'Can view your sites, but not change them' )
			: __( 'Connected to your WordPress.com account' );
		otherStatus = readOnly ? 'read_only' : 'connected';
	}

	return (
		<Stack
			direction="column"
			gap="xl"
			className="dashboard-add-new-site-ai-tool"
			style={ width ? { width } : undefined }
		>
			{ /* Under the modal's own title, one line says what this step is for. It takes focus as the step opens. */ }
			<Text render={ <p /> } ref={ introRef } tabIndex={ -1 }>
				{ __(
					'Connect your AI tool to WordPress.com and allow full access. Then build your site by chatting.'
				) }
			</Text>
			<ActionList>
				{ agents.map( ( agent ) => {
					const status = getRowStatus( agent.key );
					const titleId = `${ id }-${ agent.key }`;
					return (
						<ActionList.ActionItem
							key={ agent.key }
							layout={ rowLayout }
							decoration={ <AgentLogo agent={ agent } /> }
							title={ <span id={ titleId }>{ agent.name }</span> }
							description={ getToolDescription( agent.key, status ) }
							actions={
								<RowActions
									status={ status === 'waiting' ? status : null }
									action={ getToolAction( agent, status, titleId ) }
								/>
							}
						/>
					);
				} ) }
				<ActionList.ActionItem
					layout={ rowLayout }
					decoration={ <Icon icon={ comment } className="dashboard-add-new-site-ai-tool__icon" /> }
					title={ <span id={ `${ id }-other` }>{ __( 'Another AI tool' ) }</span> }
					description={ otherDescription }
					actions={
						<RowActions
							status={ otherStatus }
							action={
								<Button
									ref={ copyRef }
									__next40pxDefaultSize
									className="dashboard-add-new-site-ai-tool__action"
									variant="secondary"
									icon={ copy }
									iconPosition="right"
									aria-describedby={ `${ id }-other` }
								>
									{ isCopied ? __( 'Copied' ) : __( 'Copy prompt' ) }
								</Button>
							}
						/>
					}
				/>
			</ActionList>
			<div>
				<Button __next40pxDefaultSize variant="tertiary" onClick={ onBack }>
					{ __( 'Back' ) }
				</Button>
			</div>
		</Stack>
	);
}
