import './style.scss';

import { mcpConnectionsQuery } from '@automattic/api-queries';
import { formatNumber } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { speak } from '@wordpress/a11y';
import { Button, Icon, TextareaControl, VisuallyHidden } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { arrowUpRight, connection, copy } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import { useEffect, useId, useRef, useState } from 'react';
import { useMcpTracksAudienceProps } from '../../../../../me/mcp/tracks';
import { useAnalytics } from '../../../../app/analytics';
import { Card, CardBody, CardFooter } from '../../../../components/card';
import { Notice } from '../../../../components/notice';
import RouterLinkButton from '../../../../components/router-link-button';
import { SectionHeader } from '../../../../components/section-header';
import { getConnectAgents, HELPER_PROMPT } from '../../utils/connect-agents';
import AgentLogo from '../agent-logo';
import type { ConnectAgent } from '../../utils/connect-agents';

const COPIED_DURATION_MS = 1600;

function AgentTile( {
	agent,
	isConnected,
	isCopied,
	onOpen,
	onCopy,
}: {
	agent: ConnectAgent;
	isConnected: boolean;
	isCopied: boolean;
	onOpen: () => void;
	onCopy: () => void;
} ) {
	const id = useId();
	const actionLabel =
		isConnected && agent.connectedActionLabel ? agent.connectedActionLabel : agent.actionLabel;
	// The link or button holds only the name, so its markup stays valid, and the CSS
	// stretches it over the whole Card. The description and the action describe it.
	const targetProps = {
		className: 'mcp-connect__tile-target',
		'aria-describedby': `${ isConnected ? `${ id }-status ` : '' }${ id }-description ${ id }-action`,
	};

	return (
		<Card size="small" className="mcp-connect__tile">
			<CardBody className="mcp-connect__tile-body">
				<AgentLogo agent={ agent } />
				{ isConnected && (
					<Badge className="mcp-connect__status" intent="stable">
						<Icon icon={ connection } size={ 20 } />
						<VisuallyHidden id={ `${ id }-status` } as="span">
							{ __( 'Connected' ) }
						</VisuallyHidden>
					</Badge>
				) }
				<span className="mcp-connect__text">
					{ agent.href !== undefined ? (
						<a
							{ ...targetProps }
							href={ agent.href }
							target="_blank"
							rel="noreferrer"
							onClick={ onOpen }
						>
							{ agent.name }
						</a>
					) : (
						<button { ...targetProps } type="button" onClick={ onCopy }>
							{ agent.name }
						</button>
					) }
					<span id={ `${ id }-description` } className="mcp-connect__description">
						{ agent.description }
					</span>
				</span>
				<span id={ `${ id }-action` } className="mcp-connect__action">
					<span>{ isCopied ? __( 'Copied' ) : actionLabel }</span>
					<Icon icon={ agent.href ? arrowUpRight : copy } size={ 12 } />
					{ agent.href && (
						<>
							{ ' ' }
							<VisuallyHidden as="span">
								{
									/* translators: accessibility text */
									__( '(opens in a new tab)' )
								}
							</VisuallyHidden>
						</>
					) }
				</span>
			</CardBody>
		</Card>
	);
}

function AccessOffNotice( {
	isSite,
	addedSiteCount,
	onTurnOn,
	isTurningOn,
}: {
	isSite: boolean;
	addedSiteCount: number;
	onTurnOn: () => void;
	isTurningOn: boolean;
} ) {
	if ( addedSiteCount > 0 ) {
		return (
			<Notice
				variant="info"
				title={ sprintf(
					/* translators: %s is the formatted number of sites with MCP access */
					_n(
						'MCP access is read-only on %s site',
						'MCP access is read-only on %s sites',
						addedSiteCount
					),
					formatNumber( addedSiteCount )
				) }
			>
				{ __( 'Account access is off, so agents can only read the sites you added.' ) }
			</Notice>
		);
	}

	return (
		<Notice
			variant="warning"
			title={ isSite ? __( 'MCP access is off for this site' ) : __( 'MCP access is off' ) }
			actions={
				<Button
					__next40pxDefaultSize
					variant="secondary"
					size="compact"
					onClick={ onTurnOn }
					isBusy={ isTurningOn }
					disabled={ isTurningOn }
				>
					{ __( 'Turn on MCP access' ) }
				</Button>
			}
		>
			{ isSite
				? __( 'Turn it on so your AI tool can start building and updating this site.' )
				: __( 'Turn it on so your AI tool can start building and updating your sites.' ) }
		</Notice>
	);
}

function CopyFallback( { failure }: { failure: { text: string } } ) {
	const { text } = failure;
	const fieldRef = useRef< HTMLTextAreaElement >( null );

	// Select the text so people only need to press the copy shortcut.
	useEffect( () => {
		fieldRef.current?.focus();
		fieldRef.current?.select();
	}, [ failure ] );

	return (
		<Notice variant="warning" title={ __( 'Your browser blocked copying' ) }>
			<TextareaControl
				__nextHasNoMarginBottom
				ref={ fieldRef }
				className="mcp-connect__copy-fallback"
				label={ __( 'Your browser blocked copying' ) }
				hideLabelFromVision
				help={ __( 'Press Ctrl+C or ⌘C to copy this text.' ) }
				value={ text }
				onChange={ () => {} }
				readOnly
				rows={ text.length > 100 ? 3 : 2 }
			/>
		</Notice>
	);
}

export default function McpConnectCard( {
	mcpEnabled,
	addedSiteCount = 0,
	onTurnOn,
	isTurningOn,
	siteSlug,
}: {
	mcpEnabled: boolean;
	addedSiteCount?: number;
	onTurnOn: () => void;
	isTurningOn: boolean;
	/** Shows the card on a site's settings, where the toggle covers only that site. */
	siteSlug?: string;
} ) {
	const isSite = siteSlug !== undefined;
	const { recordTracksEvent } = useAnalytics();
	const tracksAudienceProps = useMcpTracksAudienceProps();
	const { data: mcpConnections } = useQuery( { ...mcpConnectionsQuery(), enabled: ! isSite } );
	const connectedAgents = Array.isArray( mcpConnections?.connections )
		? mcpConnections.connections
		: [];
	const [ copiedKey, setCopiedKey ] = useState< string | null >( null );
	const [ failedCopy, setFailedCopy ] = useState< { text: string } | null >( null );
	const copiedTimeout = useRef< ReturnType< typeof setTimeout > >( undefined );
	const gridRef = useRef< HTMLUListElement >( null );
	const wasEnabled = useRef( mcpEnabled );
	const turnedOnFromNotice = useRef( false );

	useEffect( () => () => clearTimeout( copiedTimeout.current ), [] );

	const handleTurnOn = () => {
		turnedOnFromNotice.current = true;
		onTurnOn();
	};

	// Turning access on from the notice removes its button, so move focus to the first tile.
	// The toggle also disables while saving, so only do this after the notice button.
	useEffect( () => {
		if (
			! wasEnabled.current &&
			mcpEnabled &&
			turnedOnFromNotice.current &&
			document.activeElement === document.body
		) {
			gridRef.current?.querySelector< HTMLElement >( 'a, button' )?.focus();
		}
		wasEnabled.current = mcpEnabled;
		if ( mcpEnabled || ! isTurningOn ) {
			turnedOnFromNotice.current = false;
		}
	}, [ mcpEnabled, isTurningOn ] );

	const copyText = async ( key: string, text: string ) => {
		try {
			await navigator.clipboard.writeText( text );
		} catch {
			// A new object each time, so a repeat failure selects the text again.
			setFailedCopy( { text } );
			return false;
		}
		setFailedCopy( null );
		setCopiedKey( key );
		speak( __( 'Copied' ) );
		clearTimeout( copiedTimeout.current );
		copiedTimeout.current = setTimeout( () => setCopiedKey( null ), COPIED_DURATION_MS );
		return true;
	};

	const trackAgentClick = ( agent: ConnectAgent ) => {
		recordTracksEvent( 'calypso_dashboard_mcp_connect_click', {
			...tracksAudienceProps,
			agent: agent.key,
			action: agent.href ? 'open' : 'copy',
		} );
	};

	return (
		<Card>
			<CardBody>
				<Stack direction="column" gap="lg">
					<SectionHeader
						level={ 3 }
						title={ isSite ? __( 'Connect your AI tool to this site' ) : __( 'Connections' ) }
						description={
							isSite
								? __(
										'Connect ChatGPT, Claude, or another AI tool with our MCP, then ask it to edit, design, and handle everyday site tasks.'
									)
								: undefined
						}
					/>
					{ ! mcpEnabled && (
						<AccessOffNotice
							isSite={ isSite }
							addedSiteCount={ addedSiteCount }
							onTurnOn={ handleTurnOn }
							isTurningOn={ isTurningOn }
						/>
					) }
					<ul ref={ gridRef } className="mcp-connect__grid">
						{ getConnectAgents().map( ( agent ) => (
							<li key={ agent.key }>
								<AgentTile
									agent={ agent }
									isConnected={ connectedAgents.includes( agent.key ) }
									isCopied={ copiedKey === agent.key }
									onOpen={ () => trackAgentClick( agent ) }
									onCopy={ async () => {
										if ( agent.code !== undefined && ( await copyText( agent.key, agent.code ) ) ) {
											trackAgentClick( agent );
										}
									} }
								/>
							</li>
						) ) }
					</ul>
					{ failedCopy && <CopyFallback failure={ failedCopy } /> }
				</Stack>
			</CardBody>
			<CardFooter className="mcp-connect__footer">
				<span>{ __( 'Not sure where to start? Have the agent connect itself.' ) }</span>
				<div className="mcp-connect__footer-actions">
					<Button
						__next40pxDefaultSize
						className="mcp-connect__helper-button"
						variant="tertiary"
						size="small"
						icon={ copy }
						iconSize={ 16 }
						onClick={ async () => {
							if ( await copyText( 'helper', HELPER_PROMPT ) ) {
								recordTracksEvent( 'calypso_dashboard_mcp_connect_helper_copy', {
									...tracksAudienceProps,
								} );
							}
						} }
					>
						{ copiedKey === 'helper' ? __( 'Copied' ) : __( 'Copy prompt' ) }
					</Button>
					{ /* The setup page needs MCP access, so offer it only while access is on. */ }
					{ mcpEnabled && (
						<RouterLinkButton
							__next40pxDefaultSize
							className="mcp-connect__helper-button"
							variant="tertiary"
							size="small"
							to={
								isSite ? `/sites/${ siteSlug }/settings/ai-tools/setup` : '/me/agents/connect/setup'
							}
						>
							{ __( 'Manual setup' ) }
						</RouterLinkButton>
					) }
				</div>
			</CardFooter>
		</Card>
	);
}
