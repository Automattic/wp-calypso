import { productsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import {
	__experimentalHeading as Heading,
	__experimentalHStack as HStack,
	__experimentalText as Text,
	__experimentalVStack as VStack,
	Button,
	Dropdown,
} from '@wordpress/components';
import { useReducedMotion, useResizeObserver, useViewportMatch } from '@wordpress/compose';
import { useDispatch } from '@wordpress/data';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { share } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { useEffect, useState } from 'react';
import { getConnectAgents } from '../../../account/mcp/utils/connect-agents';
import { useAnalytics } from '../../../app/analytics';
import { useLocale } from '../../../app/locale';
import { Callout } from '../../../components/callout';
import { Card } from '../../../components/card';
import ClipboardInputControl from '../../../components/clipboard-input-control';
import Grid from '../../../components/grid';
import UpsellCTAButton from '../../../components/upsell-cta-button';
import { DomainUpsellIllustraction } from '../../../domains/domain-list/components/domain-upsell-card/upsell-illustration';
import { formatDate } from '../../../utils/datetime';
import { dashboardLink } from '../../../utils/link';
import { useSiteLaunch } from '../../site-launch/hooks/use-site-launch';
import { withJetpackSso } from '../../static-site-import/utils';
import SitePreview from '../site-preview';
import AskAiButton from './ask-ai-button';
import type { Site } from '@automattic/api-core';

import './style.scss';

const PREVIEW_WIDTH = 1200;
const PREVIEW_HEIGHT = 750;

type PreviewClickAction = 'view_site' | 'copy_share_link' | 'find_domain';

/** The share link in a dropdown, for feedback before launch. */
function ShareDropdown( { shareUrl, onCopy }: { shareUrl: string; onCopy: () => void } ) {
	return (
		<Dropdown
			popoverProps={ { placement: 'bottom-end' } }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<Button
					className="preview-site-overview__window-share"
					size="small"
					icon={ share }
					aria-expanded={ isOpen }
					onClick={ onToggle }
				>
					{ __( 'Share' ) }
				</Button>
			) }
			renderContent={ () => (
				<VStack className="preview-site-overview__share" spacing={ 3 }>
					<Text weight={ 500 }>{ __( 'Get feedback before you launch' ) }</Text>
					<Text variant="muted">
						{ __( 'Anyone with this link can see your site. Everyone else sees Coming Soon.' ) }
					</Text>
					<ClipboardInputControl
						label={ __( 'Share link' ) }
						hideLabelFromVision
						value={ shareUrl }
						readOnly
						onCopy={ onCopy }
					/>
				</VStack>
			) }
		/>
	);
}

/**
 * The preview site in a small window, scaled to fit, that scrolls under the pointer, under a line
 * saying who can see it, with Share beside it.
 */
function PreviewSiteWindow( {
	url,
	shareUrl,
	onCopyShareLink,
}: {
	url: string;
	shareUrl?: string;
	onCopyShareLink: () => void;
} ) {
	const [ resizeListener, { width } ] = useResizeObserver();
	const scale = width ? width / PREVIEW_WIDTH : 0;

	return (
		<VStack spacing={ 2 }>
			<HStack className="preview-site-overview__window-bar" spacing={ 2 }>
				<Text className="preview-site-overview__window-notice">
					{ shareUrl
						? __( 'Only you and people with the share link can see this preview' )
						: __( 'Only you can see this preview' ) }
				</Text>
				{ shareUrl && <ShareDropdown shareUrl={ shareUrl } onCopy={ onCopyShareLink } /> }
			</HStack>
			<div className="preview-site-overview__window">
				<div className="preview-site-overview__window-viewport">
					{ resizeListener }
					{ !! scale && (
						<SitePreview
							url={ url }
							scale={ scale }
							width={ PREVIEW_WIDTH }
							height={ PREVIEW_HEIGHT }
							interactive
						/>
					) }
				</div>
			</div>
		</VStack>
	);
}

/** A domain of the owner's own, free for a year with a plan: it starts the launch flow. */
function PreviewDomainCard( {
	launchHref,
	disabled,
	isBusy,
	onChoose,
}: {
	launchHref?: string;
	disabled: boolean;
	isBusy: boolean;
	onChoose: () => void;
} ) {
	// What a .com costs for a year, in the owner's currency: what the free year saves them.
	const { data: products } = useQuery( productsQuery() );
	const dotComCost = products?.domain_reg?.combined_cost_display;

	return (
		<Callout
			title={ __( 'Your domain is free for a year' ) }
			titleAs="h2"
			description={
				<Text variant="muted">
					{ __( 'Get a domain of your own, free for the first year with any annual plan.' ) }{ ' ' }
					{ /* Always mounted, so the text around it never changes shape when the price loads. */ }
					<strong className="preview-site-overview__saving">
						{ dotComCost &&
							sprintf(
								/* translators: %s: what a .com domain costs for a year, e.g. "$13" */
								__( 'You save %s.' ),
								dotComCost
							) }
					</strong>
				</Text>
			}
			image={
				<DomainUpsellIllustraction
					title={ __( 'Your site at its own domain' ) }
					search={ __( 'yourname.com' ) }
				/>
			}
			imageVariant="full-bleed"
			actions={
				<Button
					__next40pxDefaultSize
					variant="secondary"
					href={ launchHref }
					disabled={ disabled }
					isBusy={ isBusy }
					onClick={ onChoose }
				>
					{ __( 'Find a domain' ) }
				</Button>
			}
		/>
	);
}

const AGENT_SWAP_MS = 2500;

/** What working on the site with an AI tool looks like: one request and its answer, from each tool in turn. */
function AiChatExample( { siteName }: { siteName: string } ) {
	const agents = getConnectAgents().filter( ( agent ) => agent.key !== 'mcp' );
	const [ index, setIndex ] = useState( 0 );
	const isReducedMotion = useReducedMotion();
	const agent = agents[ index % agents.length ];

	useEffect( () => {
		if ( isReducedMotion ) {
			return;
		}
		const timer = window.setInterval( () => setIndex( ( i ) => i + 1 ), AGENT_SWAP_MS );
		return () => window.clearInterval( timer );
	}, [ isReducedMotion ] );

	return (
		<div className="preview-site-overview__chat" aria-hidden="true">
			<p className="preview-site-overview__bubble is-user">
				{ __( 'Add an About page that tells my story, and link it in the menu.' ) }
			</p>
			<div className="preview-site-overview__reply">
				<span className="preview-site-overview__avatar" key={ agent.key }>
					<img src={ agent.logo } alt="" />
				</span>
				<p className="preview-site-overview__bubble">
					{ createInterpolateElement(
						__( 'Done. <site /> has a new About page, and it’s in your menu.' ),
						{ site: <strong>{ siteName }</strong> }
					) }
				</p>
			</div>
		</div>
	);
}

/** The Overview of a preview site: launching it, when it ends, and what its owner can do until then. */
export default function PreviewSiteOverview( {
	site,
	expiresAt,
	endsAsFreeSite = false,
	shareUrl,
}: {
	site: Site;
	expiresAt: Date;
	/** Whether it becomes a free site when it ends unbought, rather than being deleted. */
	endsAsFreeSite?: boolean;
	shareUrl?: string;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const locale = useLocale();
	const { createSuccessNotice } = useDispatch( noticesStore );
	const isSmallViewport = useViewportMatch( 'medium', '<' );
	const isSingleColumn = useViewportMatch( 'large', '<' );
	const viewUrl = shareUrl ?? withJetpackSso( site.URL );

	const recordClick = ( action: PreviewClickAction ) =>
		recordTracksEvent( 'calypso_dashboard_site_overview_preview_click', {
			site_id: site.ID,
			action,
		} );

	const siteOverviewUrl = `/sites/${ site.slug }`;
	const launch = useSiteLaunch( site, {
		tracksContext: 'site-overview-preview',
		backTo: siteOverviewUrl,
		postLaunchUrl: dashboardLink( siteOverviewUrl ),
		hideFreePlan: true,
		recordTracksEvent,
	} );
	const isLaunchDisabled = launch.isLoading || launch.isExperimentLoading || launch.isDisabled;

	const onCopyShareLink = () => {
		recordClick( 'copy_share_link' );
		createSuccessNotice( __( 'Copied the share link to clipboard.' ), { type: 'snackbar' } );
	};

	return (
		<VStack alignment="stretch" spacing={ isSmallViewport ? 4 : 6 }>
			<Card className="preview-site-overview">
				<Grid columns={ isSingleColumn ? 1 : 2 } align="stretch">
					<VStack
						className="preview-site-overview__launch"
						alignment="flex-start"
						justify="center"
						spacing={ 6 }
					>
						<VStack alignment="flex-start" spacing={ 3 }>
							<Heading level={ 2 } size={ 28 } weight={ 500 } lineHeight="36px">
								{ __( 'Your site is ready to launch' ) }
							</Heading>
							<Text as="p" size={ 15 } lineHeight="24px">
								{ __(
									'Launching opens it to everyone at your own domain and lets search engines find it. Choose a domain and a plan, and it goes live.'
								) }
							</Text>
						</VStack>
						<VStack alignment="flex-start" spacing={ 3 }>
							<HStack justify="flex-start" wrap expanded={ false }>
								<UpsellCTAButton
									__next40pxDefaultSize
									size="default"
									variant="primary"
									href={ launch.href }
									disabled={ isLaunchDisabled }
									isBusy={ launch.isBusy }
									onClick={ launch.onClick }
									upsellId="site-overview-preview-launch"
									upsellFeatureId="plan"
								>
									{ __( 'Pick a plan & launch' ) }
								</UpsellCTAButton>
								<Button
									__next40pxDefaultSize
									variant="tertiary"
									href={ viewUrl }
									target="_blank"
									rel="noopener noreferrer"
									onClick={ () => recordClick( 'view_site' ) }
								>
									{ __( 'View site' ) }
								</Button>
								{ isSmallViewport && shareUrl && (
									<ShareDropdown shareUrl={ shareUrl } onCopy={ onCopyShareLink } />
								) }
							</HStack>
							<Text as="p" variant="muted">
								{ endsAsFreeSite
									? sprintf(
											/* translators: %s: the date the preview site becomes a free site, e.g. "January 13, 2027" */
											__(
												'Without a plan, it becomes a free site on %s, without its plugins. Every edit gives you more time.'
											),
											formatDate( expiresAt, locale, { dateStyle: 'long' } )
										)
									: sprintf(
											/* translators: %s: the date the preview site is deleted, e.g. "January 13, 2027" */
											__( 'We’ll keep it until %s, and every edit gives you more time.' ),
											formatDate( expiresAt, locale, { dateStyle: 'long' } )
										) }
							</Text>
						</VStack>
					</VStack>
					{ ! isSmallViewport && (
						<VStack className="preview-site-overview__media" spacing={ 3 }>
							<PreviewSiteWindow
								url={ shareUrl ?? site.URL }
								shareUrl={ shareUrl }
								onCopyShareLink={ onCopyShareLink }
							/>
						</VStack>
					) }
				</Grid>
			</Card>
			<Grid
				className="preview-site-overview__cards"
				columns={ isSingleColumn ? 1 : 2 }
				gap={ isSmallViewport ? 'lg' : 'xl' }
			>
				<PreviewDomainCard
					launchHref={ launch.href }
					disabled={ isLaunchDisabled }
					isBusy={ launch.isBusy }
					onChoose={ () => {
						recordClick( 'find_domain' );
						launch.onClick();
					} }
				/>
				<Callout
					title={ __( 'Work on it with AI' ) }
					titleAs="h2"
					description={
						<Text variant="muted">
							{ __(
								'Ask ChatGPT, Claude or another AI tool to make changes to your site for you.'
							) }
						</Text>
					}
					actions={
						<AskAiButton
							siteUrl={ site.URL }
							onChoose={ ( tool ) =>
								recordTracksEvent( 'calypso_dashboard_site_overview_preview_click', {
									site_id: site.ID,
									action: 'ask_ai',
									tool,
								} )
							}
						/>
					}
					image={ <AiChatExample siteName={ site.name || new URL( site.URL ).host } /> }
					imageVariant="full-bleed"
				/>
			</Grid>
			{ launch.modal }
		</VStack>
	);
}
