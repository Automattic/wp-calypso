import { productsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Button, Dropdown } from '@wordpress/components';
import { useReducedMotion, useResizeObserver, useViewportMatch } from '@wordpress/compose';
import { createInterpolateElement } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { share } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useEffect, useState } from 'react';
import { getConnectAgents } from '../../../account/mcp/utils/connect-agents';
import { useAnalytics } from '../../../app/analytics';
import { useLocale } from '../../../app/locale';
import { Callout } from '../../../components/callout';
import ClipboardInputControl from '../../../components/clipboard-input-control';
import Grid from '../../../components/grid';
import { Text } from '../../../components/text';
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
const DAY_IN_MS = 24 * 60 * 60 * 1000;

type PreviewClickAction = 'view_site' | 'copy_share_link' | 'find_domain';

/** The share link in a dropdown, for feedback before launch. */
function ShareDropdown( { shareUrl, onCopy }: { shareUrl: string; onCopy: () => void } ) {
	return (
		<Dropdown
			popoverProps={ { placement: 'bottom-start' } }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<Button
					__next40pxDefaultSize
					variant="tertiary"
					icon={ share }
					aria-expanded={ isOpen }
					onClick={ onToggle }
				>
					{ __( 'Share preview' ) }
				</Button>
			) }
			renderContent={ () => (
				<Stack direction="column" gap="md" className="preview-site-overview__share">
					<Text variant="heading-md">{ __( 'Get feedback before you launch' ) }</Text>
					<Text tone="muted">
						{ __( 'Anyone with this link can see your site. Everyone else sees Coming Soon.' ) }
					</Text>
					<ClipboardInputControl
						label={ __( 'Share link' ) }
						hideLabelFromVision
						value={ shareUrl }
						readOnly
						onCopy={ onCopy }
					/>
				</Stack>
			) }
		/>
	);
}

/** A picture of the preview site, scaled to fit, that opens the site when clicked. */
function PreviewSiteWindow( {
	url,
	viewUrl,
	onView,
}: {
	url: string;
	viewUrl: string;
	onView: () => void;
} ) {
	const [ resizeListener, { width } ] = useResizeObserver();
	const scale = width ? width / PREVIEW_WIDTH : 0;

	return (
		<div className="preview-site-overview__window">
			<div className="preview-site-overview__window-viewport">
				{ resizeListener }
				{ !! scale && (
					<SitePreview
						url={ url }
						scale={ scale }
						width={ PREVIEW_WIDTH }
						height={ PREVIEW_HEIGHT }
					/>
				) }
				<a
					className="preview-site-overview__window-link"
					href={ viewUrl }
					target="_blank"
					rel="noopener noreferrer"
					aria-hidden="true"
					tabIndex={ -1 }
					onClick={ onView }
				/>
			</div>
		</div>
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
			title={ __( 'The perfect domain awaits' ) }
			titleAs="h2"
			description={
				<Text tone="muted">
					{ __( 'Get a domain of your own, free for the first year with any annual plan.' ) }{ ' ' }
					{ /* Always mounted, so the text around it never changes shape when the price loads. */ }
					<span>
						{ dotComCost &&
							sprintf(
								/* translators: %s: what a .com domain costs for a year, e.g. "$13" */
								__( 'You save %s.' ),
								dotComCost
							) }
					</span>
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
					accessibleWhenDisabled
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
			<p className="preview-site-overview__bubble">
				{ __( 'Add an About page that tells my story, and link it in the menu.' ) }
			</p>
			<div className="preview-site-overview__reply">
				<span className="preview-site-overview__avatar" key={ agent.key }>
					<img src={ agent.logo } alt="" />
				</span>
				<p className="preview-site-overview__reply-text">
					{ createInterpolateElement(
						__( 'Done. <site /> has a new About page, and it’s in your menu.' ),
						{ site: <strong>{ siteName }</strong> }
					) }
				</p>
			</div>
		</div>
	);
}

/** The Overview of a preview site: launching it, when it is deleted, and what its owner can do until then. */
export default function PreviewSiteOverview( {
	site,
	expiresAt,
	shareUrl,
}: {
	site: Site;
	expiresAt: Date;
	shareUrl?: string;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const locale = useLocale();
	const isSmallViewport = useViewportMatch( 'medium', '<' );
	const isSingleColumn = useViewportMatch( 'large', '<' );
	const viewUrl = shareUrl ?? withJetpackSso( site.URL );
	const daysLeft = Math.max( 1, Math.ceil( ( expiresAt.getTime() - Date.now() ) / DAY_IN_MS ) );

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
	};

	return (
		<Stack direction="column" align="stretch" gap={ isSmallViewport ? 'lg' : 'xl' }>
			<div className="preview-site-overview">
				<Callout
					title={ __( 'Your site is ready to launch' ) }
					titleAs="h2"
					description={
						<Text tone="muted" className="preview-site-overview__description">
							<span>
								{ shareUrl
									? __(
											'This is a private preview: only you and people with the share link can see it.'
										)
									: __( 'This is a private preview: only you can see it for now.' ) }
							</span>{ ' ' }
							<span>
								{ createInterpolateElement(
									sprintf(
										/* translators: 1: days left before the preview site is deleted, 2: the date it is deleted, e.g. "January 16, 2027". Keep <date></date> around the date. */
										_n(
											'You have %1$d day, until <date>%2$s</date>, to pick a plan before it’s deleted.',
											'You have %1$d days, until <date>%2$s</date>, to pick a plan before it’s deleted.',
											daysLeft
										),
										daysLeft,
										formatDate( expiresAt, locale, { dateStyle: 'long' } )
									),
									{ date: <strong className="preview-site-overview__date" /> }
								) }
							</span>
						</Text>
					}
					actions={
						<Stack gap="md" align="center" wrap="wrap">
							<UpsellCTAButton
								__next40pxDefaultSize
								size="default"
								variant="primary"
								href={ launch.href }
								disabled={ isLaunchDisabled }
								accessibleWhenDisabled
								isBusy={ launch.isBusy }
								onClick={ launch.onClick }
								upsellId="site-overview-preview-launch"
								upsellFeatureId="plan"
							>
								{ __( 'Pick a plan & launch' ) }
							</UpsellCTAButton>
							<Button
								__next40pxDefaultSize
								variant="secondary"
								href={ viewUrl }
								target="_blank"
								rel="noopener noreferrer"
								onClick={ () => recordClick( 'view_site' ) }
							>
								{ __( 'View site' ) }
							</Button>
							{ shareUrl && <ShareDropdown shareUrl={ shareUrl } onCopy={ onCopyShareLink } /> }
						</Stack>
					}
					image={
						! isSmallViewport && (
							<Stack direction="column" justify="center" className="preview-site-overview__media">
								<PreviewSiteWindow
									url={ shareUrl ?? site.URL }
									viewUrl={ viewUrl }
									onView={ () => recordClick( 'view_site' ) }
								/>
							</Stack>
						)
					}
					imageVariant="full-bleed"
				/>
			</div>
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
						<Text tone="muted">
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
		</Stack>
	);
}
