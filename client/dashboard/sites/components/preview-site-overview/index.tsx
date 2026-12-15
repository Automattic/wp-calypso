import {
	__experimentalHeading as Heading,
	__experimentalHStack as HStack,
	__experimentalText as Text,
	__experimentalVStack as VStack,
	Button,
	ExternalLink,
	Icon,
} from '@wordpress/components';
import { useResizeObserver, useViewportMatch } from '@wordpress/compose';
import { useDispatch } from '@wordpress/data';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { check, lock } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { Badge } from '@wordpress/ui';
import { useAnalytics } from '../../../app/analytics';
import { useLocale } from '../../../app/locale';
import { Card } from '../../../components/card';
import Grid from '../../../components/grid';
import UpsellCTAButton from '../../../components/upsell-cta-button';
import { formatDate } from '../../../utils/datetime';
import { withJetpackSso } from '../../static-site-import/utils';
import { getPreviewBuyUrl } from '../../utils/wow-funnel';
import SitePreview from '../site-preview';
import ConnectAiCard, { useShouldShowConnectAiCard } from './connect-ai-card';
import type { Site } from '@automattic/api-core';

import './style.scss';

const PREVIEW_WIDTH = 1200;
const PREVIEW_HEIGHT = 750;

/** Shows the preview site itself, scaled to the width of the hero's window. */
function PreviewSiteScreenshot( { url }: { url: string } ) {
	const [ resizeListener, { width } ] = useResizeObserver();

	return (
		<div className="preview-site-overview__screenshot">
			{ resizeListener }
			{ !! width && (
				<SitePreview
					url={ url }
					scale={ width / PREVIEW_WIDTH }
					width={ PREVIEW_WIDTH }
					height={ PREVIEW_HEIGHT }
				/>
			) }
		</div>
	);
}

/** The Overview of a preview site: what its owner can do with it, what launches it, and when it is deleted. */
export default function PreviewSiteOverview( {
	site,
	expiresAt,
	shareUrl,
	launchUrl,
}: {
	site: Site;
	expiresAt: Date;
	shareUrl?: string;
	launchUrl?: string;
} ) {
	const locale = useLocale();
	const { recordTracksEvent } = useAnalytics();
	const { createSuccessNotice } = useDispatch( noticesStore );
	const isSmallViewport = useViewportMatch( 'medium', '<' );
	const isSingleColumn = useViewportMatch( 'large', '<' );
	const viewUrl = shareUrl ?? withJetpackSso( site.URL );
	const shouldShowConnectAiCard = useShouldShowConnectAiCard();

	const recordClick = ( action: 'view_site' | 'copy_share_link' ) =>
		recordTracksEvent( 'calypso_dashboard_site_overview_preview_click', {
			site_id: site.ID,
			action,
		} );

	return (
		<VStack alignment="stretch" spacing={ isSmallViewport ? 4 : 6 }>
			<Card className="preview-site-overview__hero">
				<Grid columns={ isSingleColumn ? 1 : 2 } align="stretch">
					<VStack
						className="preview-site-overview__hero-content"
						alignment="flex-start"
						justify="center"
						spacing={ 6 }
					>
						<VStack alignment="flex-start" spacing={ 3 }>
							<Badge intent="draft">{ __( 'Preview' ) }</Badge>
							<Heading level={ 2 } size={ 28 } weight={ 500 } lineHeight="36px">
								{ __( 'Your site is ready when you are' ) }
							</Heading>
						</VStack>
						<VStack as="ul" className="preview-site-overview__checklist" spacing={ 3 }>
							<HStack as="li" justify="flex-start" spacing={ 3 }>
								<Icon
									className="preview-site-overview__checklist-icon"
									icon={ check }
									size={ 16 }
								/>
								<Text size={ 14 }>
									{ createInterpolateElement( __( 'Keep working on it in <link>WP Admin</link>' ), {
										link: <ExternalLink href={ site.options?.admin_url ?? '' } children={ null } />,
									} ) }
								</Text>
							</HStack>
							<HStack as="li" justify="flex-start" spacing={ 3 }>
								<Icon
									className="preview-site-overview__checklist-icon"
									icon={ check }
									size={ 16 }
								/>
								<Text size={ 14 }>{ __( 'Share it for feedback' ) }</Text>
								{ shareUrl && (
									<Button
										variant="link"
										onClick={ () => {
											recordClick( 'copy_share_link' );
											navigator.clipboard.writeText( shareUrl );
											createSuccessNotice( __( 'Copied the share link to clipboard.' ), {
												type: 'snackbar',
											} );
										} }
									>
										{ __( 'Copy share link' ) }
									</Button>
								) }
							</HStack>
							<HStack as="li" justify="flex-start" spacing={ 3 }>
								<Icon className="preview-site-overview__checklist-icon" icon={ lock } size={ 16 } />
								<Text size={ 14 }>{ __( 'Choose a plan to launch it' ) }</Text>
							</HStack>
						</VStack>
						<HStack justify="flex-start" wrap expanded={ false }>
							<UpsellCTAButton
								__next40pxDefaultSize
								size="default"
								variant="primary"
								href={ getPreviewBuyUrl( site, launchUrl ) }
								upsellId="site-overview-preview-choose-plan"
								upsellFeatureId="plan"
							>
								{ __( 'Choose a plan' ) }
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
						</HStack>
						<Text as="p" variant="muted">
							{ sprintf(
								/* translators: %s: the date the preview site is deleted, e.g. "December 16, 2026" */
								__( 'If you stop working on it, it is deleted on %s.' ),
								formatDate( expiresAt, locale, { dateStyle: 'long' } )
							) }
						</Text>
					</VStack>
					{ ! isSmallViewport && (
						<div className="preview-site-overview__hero-media">
							<PreviewSiteScreenshot url={ shareUrl ?? site.URL } />
						</div>
					) }
				</Grid>
			</Card>
			{ shouldShowConnectAiCard && <ConnectAiCard site={ site } /> }
		</VStack>
	);
}
