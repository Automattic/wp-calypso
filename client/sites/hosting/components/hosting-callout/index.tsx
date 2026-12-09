import { DotcomFeatures, Site } from '@automattic/api-core';
import { siteLatestAtomicTransferQuery, siteByIdQuery } from '@automattic/api-queries';
import page from '@automattic/calypso-router';
import { useQuery } from '@tanstack/react-query';
import { Button, __experimentalText as Text } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { useEffect } from 'react';
import { Callout } from 'calypso/dashboard/components/callout';
import HostingFeatureList from 'calypso/dashboard/sites/hosting-features/components/hosting-feature-list';
import {
	isAtomicTransferInProgress,
	isAtomicTransferredSite,
} from 'calypso/dashboard/sites/utils/atomic-transfers';
import { useDispatch } from 'calypso/state';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import { requestSite } from 'calypso/state/sites/actions';
import { useActivationDeadline } from '../activation-wait';
import HostingActivationButton from '../hosting-activation-button';
import illustrationUrl from './hosting-callout-illustration.svg';

export function HostingActivationCallout( {
	site,
	path,
	redirectUrl,
}: {
	site: Site;
	path: string;
	redirectUrl?: string;
} ) {
	const dispatch = useDispatch();

	const { data: latestAtomicTransfer } = useQuery( {
		...siteLatestAtomicTransferQuery( site.ID ),
		refetchInterval: ( query ) =>
			query.state.data && isAtomicTransferInProgress( query.state.data.status ) ? 5000 : false,
		refetchIntervalInBackground: true,
	} );

	const isTransferCompleted = latestAtomicTransfer?.status === 'completed';

	// The transfer says `completed` before the site answers as Atomic, so this is the wait that
	// needs the deadline — without one it polls for the life of the tab.
	const deadlinePassed = useActivationDeadline( site.ID, isTransferCompleted );

	const { data: atomicSite } = useQuery( {
		...siteByIdQuery( site.ID ),
		refetchInterval: ( query ) =>
			query.state.data && isAtomicTransferredSite( query.state.data ) ? false : 2000,
		enabled: isTransferCompleted && ! deadlinePassed,
	} );

	const isActivated = isTransferCompleted && atomicSite && isAtomicTransferredSite( atomicSite );

	const activationStalled = deadlinePassed && ! isActivated;

	const isActivating =
		! activationStalled &&
		latestAtomicTransfer &&
		// Keep displaying “Activating…” until the page redirects.
		( isAtomicTransferInProgress( latestAtomicTransfer.status ) || isTransferCompleted );

	useEffect( () => {
		const handleActivated = async () => {
			await dispatch( requestSite( site.ID ) );
			if ( redirectUrl ) {
				page.replace( redirectUrl );
			} else {
				page.show(
					addQueryArgs( window.location.href.replace( window.location.origin, '' ), {
						activated: true,
					} )
				);
			}
		};

		if ( isActivated ) {
			handleActivated();
		}
	}, [ isActivated, site.ID, redirectUrl, dispatch ] );

	// Additional event to align analysis across dashboards.
	// See: https://wp.me/pgz0xU-qp
	useEffect( () => {
		dispatch(
			recordTracksEvent( 'calypso_dashboard_hosting_feature_activation_impression', {
				path,
			} )
		);
	}, [ dispatch, path ] );

	return (
		<Callout
			title={ __( 'Activate hosting features' ) }
			titleAs="h3"
			image={ illustrationUrl }
			description={
				<>
					<Text as="p" variant="muted">
						{ __(
							'Your plan includes a range of powerful hosting features. Activate them to get started.'
						) }
					</Text>
					<HostingFeatureList site={ site } />
				</>
			}
			actions={
				<HostingActivationButton
					text={ isActivating ? __( 'Activating…' ) : __( 'Activate' ) }
					size="compact"
					path={ path }
					redirectUrl={ redirectUrl ?? window.location.href.replace( window.location.origin, '' ) }
				/>
			}
		/>
	);
}

export function HostingUpsellCallout( { siteSlug }: { siteSlug: string } ) {
	return (
		<Callout
			title={ __( 'Unlock all hosting features' ) }
			titleAs="h3"
			image={ illustrationUrl }
			description={
				<>
					<Text as="p" variant="muted">
						{ __( 'Upgrade your plan to unlock a range of powerful hosting features.' ) }
					</Text>
					<ul style={ { listStyle: 'none', margin: 0 } }>
						<Text as="li" variant="muted">
							{ __( 'Git-based deployments' ) }
						</Text>
						<Text as="li" variant="muted">
							{ __( 'Server monitoring' ) }
						</Text>
						<Text as="li" variant="muted">
							{ __( 'Access and error logs' ) }
						</Text>
						<Text as="li" variant="muted">
							{ __( 'Secure access via SFTP/SSH' ) }
						</Text>
						<Text as="li" variant="muted">
							{ __( 'Advanced server settings' ) }
						</Text>
					</ul>
				</>
			}
			actions={
				<Button
					text={ __( 'Upgrade plan' ) }
					variant="primary"
					size="compact"
					href={ addQueryArgs( '/setup/plan-upgrade', {
						siteSlug,
						feature: DotcomFeatures.SFTP,
						redirect_to: window.location.pathname,
						cancel_to: window.location.pathname,
					} ) }
				/>
			}
		/>
	);
}
