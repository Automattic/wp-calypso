import { siteLaunchpadQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { lock, published } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { launch } from '../../../../components/icons';
import OverviewCard from '../../../../components/overview-card';
import { wpcomLink } from '../../../../utils/link';
import { getSiteVisibilityURL } from '../../../../utils/site-url';
import JetpackConnectionWarningCard from '../../../components/jetpack-connection-warning-card';
import { useAiLaunchpad } from '../../../hooks/use-ai-launchpad';
import { useSiteIsPreview } from '../../../site-fields/plan-awaiting-checkout';
import type { Site } from '@automattic/api-core';
import type { MouseEvent } from 'react';

const CARD_PROPS = {
	icon: launch,
	title: __( 'Visibility' ),
	tracksId: 'site-overview-visibility',
};

function getLaunchpadChecklistSlug( site: Site ) {
	const intent = site.options?.site_intent;
	if ( ! intent ) {
		return 'legacy-site-setup';
	}

	const flow = site.options?.site_creation_flow ?? '';
	const isHostedSite = [ 'host-site', 'new-hosted-site', 'import-hosted-site' ].includes( flow );

	if ( isHostedSite && ! site?.is_wpcom_atomic ) {
		return 'legacy-site-setup';
	}

	return intent;
}

function VisibilityCardUnlaunched( { site }: { site: Site } ) {
	const {
		isActive: isAiLaunchpad,
		isNoGuidance,
		setupUrl,
		tasks: aiTasks,
	} = useAiLaunchpad( site.slug, {
		withTasks: true,
	} );

	const { data: launchpad } = useQuery( {
		...siteLaunchpadQuery( site.ID, getLaunchpadChecklistSlug( site ) ),
		enabled: ! isAiLaunchpad && ! isNoGuidance,
	} );

	// No-guidance sites get no setup guidance: a plain coming-soon card.
	if ( isNoGuidance ) {
		return <VisibilityCardComingSoon site={ site } />;
	}

	const tasks = ( isAiLaunchpad ? aiTasks : launchpad?.checklist ) ?? [];
	const numberOfTasks = tasks.length;
	const completedTasks = tasks.filter( ( task ) => task.completed ).length;
	const isLaunchpadCompleted = completedTasks && completedTasks === numberOfTasks;

	const setupLink = setupUrl ?? wpcomLink( `/home/${ site.slug }` );

	return (
		<OverviewCard
			{ ...CARD_PROPS }
			{ ...( isLaunchpadCompleted
				? {
						heading: __( 'Launch site' ),
						description: __( 'Ready to go public?' ),
						link: getSiteVisibilityURL( site ),
					}
				: {
						heading: __( 'Coming soon' ),
						description: __( 'Finish setting up your site.' ),
						externalLink: setupLink,
					} ) }
			progress={ {
				value: completedTasks,
				max: numberOfTasks,
				label: `${ completedTasks }/${ numberOfTasks }`,
				ariaValueText: sprintf(
					/* translators: %1$d: number of completed steps, %2$d: total number of steps. e.g. "2 of 5 steps complete" */
					__( '%1$d of %2$d steps complete' ),
					completedTasks,
					numberOfTasks
				),
				...( isLaunchpadCompleted && { variant: 'success' as const } ),
			} }
		/>
	);
}

function VisibilityCardComingSoon( { site }: { site: Site } ) {
	return (
		<OverviewCard
			{ ...CARD_PROPS }
			heading={ __( 'Coming soon' ) }
			description={
				site.is_wpcom_staging_site
					? __( 'Visitors will see a coming soon page.' )
					: __( 'Ready to go public?' )
			}
			link={ getSiteVisibilityURL( site ) }
		/>
	);
}

// A preview is shared, not set up: it stays Coming Soon until it is bought, and visitors reach it
// through the share link the server gives it once it is built.
function VisibilityCardPreview( { site, shareUrl }: { site: Site; shareUrl?: string } ) {
	const { createSuccessNotice } = useDispatch( noticesStore );

	return (
		<OverviewCard
			{ ...CARD_PROPS }
			heading={ __( 'Coming soon' ) }
			description={
				shareUrl
					? createInterpolateElement(
							__( 'Visitors see a Coming Soon page. <copyLink>Copy share link</copyLink>' ),
							{
								copyLink: (
									<Button
										style={ { fontSize: 'inherit' } }
										variant="link"
										onClick={ ( event: MouseEvent< HTMLButtonElement > ) => {
											// The button sits inside the card's link: don't follow it or count a card click.
											event.preventDefault();
											event.stopPropagation();
											navigator.clipboard.writeText( shareUrl );
											createSuccessNotice( __( 'Copied the share link to clipboard.' ), {
												type: 'snackbar',
											} );
										} }
									/>
								),
							}
						)
					: __( 'Visitors see a Coming Soon page.' )
			}
			link={ getSiteVisibilityURL( site ) }
		/>
	);
}

function VisibilityCardPrivate( { site }: { site: Site } ) {
	return (
		<OverviewCard
			{ ...CARD_PROPS }
			icon={ lock }
			heading={ __( 'Private' ) }
			description={ __( 'Only invited users can view your site.' ) }
			link={ getSiteVisibilityURL( site ) }
		/>
	);
}

function VisibilityCardPublic( { site }: { site: Site } ) {
	const description = site.is_wpcom_staging_site
		? __( 'Anyone can view your staging site.' )
		: __( 'Anyone can view your site.' );

	return (
		<OverviewCard
			{ ...CARD_PROPS }
			icon={ published }
			heading={ __( 'Public' ) }
			description={ description }
			link={ getSiteVisibilityURL( site ) }
			intent="success"
		/>
	);
}

export default function VisibilityCard( { site }: { site: Site } ) {
	const { isPreview, shareUrl } = useSiteIsPreview( site );

	if ( site.__inaccessible_jetpack_error ) {
		return <JetpackConnectionWarningCard { ...CARD_PROPS } />;
	}

	if ( isPreview ) {
		return <VisibilityCardPreview site={ site } shareUrl={ shareUrl } />;
	}

	if ( site.launch_status === 'unlaunched' ) {
		return <VisibilityCardUnlaunched site={ site } />;
	}

	if ( site.is_coming_soon ) {
		return <VisibilityCardComingSoon site={ site } />;
	}

	if ( site.is_private ) {
		return <VisibilityCardPrivate site={ site } />;
	}

	return <VisibilityCardPublic site={ site } />;
}
