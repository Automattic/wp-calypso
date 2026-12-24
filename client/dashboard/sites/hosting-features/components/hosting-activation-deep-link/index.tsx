import { DotcomFeatures, HostingFeatures } from '@automattic/api-core';
import { Button, Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { check, Icon } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { addQueryArgs } from '@wordpress/url';
import { useEffect, useState } from 'react';
import { useConsumeSearchParams } from '../../../../app/hooks/use-consume-search-params';
import { getCurrentDashboard } from '../../../../app/routing';
import { ButtonStack } from '../../../../components/button-stack';
import { Text } from '../../../../components/text';
import { dashboardLink, dashboardOrigins, wpcomLink } from '../../../../utils/link';
import { hasHostingFeature, hasPlanFeature } from '../../../../utils/site-features';
import { getUrlOnOrigins } from '../../../../utils/url';
import { useHostingFeatureActivation } from '../../hooks/use-hosting-feature-activation';
import type { Site } from '@automattic/api-core';

const ACTIVATE_HOSTING_PARAM = 'activate-hosting';

function DeepLinkedActivationModal( {
	site,
	onClose,
	redirectTo,
}: {
	site: Site;
	onClose: () => void;
	redirectTo?: string;
} ) {
	const { isEligibilityPending, openModal, activationModal } = useHostingFeatureActivation( {
		site,
		// Plans that allow the transfer without SFTP would leave the flow waiting for it forever.
		feature: hasPlanFeature( site, HostingFeatures.SFTP ) ? HostingFeatures.SFTP : undefined,
		tracksFeatureId: 'activate-hosting-deep-link',
		onClose,
		redirectTo,
	} );

	// Open once eligibility is known, so the modal shows its final title and content right away.
	useEffect( () => {
		if ( ! isEligibilityPending ) {
			openModal();
		}
	}, [ isEligibilityPending, openModal ] );

	return activationModal;
}

/**
 * Opens the hosting activation modal for links from outside the dashboard, like
 * `/sites/:siteSlug?activate-hosting=true`. Unlike the activation callout, it always asks
 * before starting the transfer, because the user hasn't confirmed anything on our side yet.
 */
export default function HostingActivationDeepLink( { site }: { site: Site } ) {
	const [ isRequested, setIsRequested ] = useState( false );

	const { redirect_to: requestedRedirect } = useConsumeSearchParams(
		[ ACTIVATE_HOSTING_PARAM, 'redirect_to' ],
		{
			when: ( params ) => params[ ACTIVATE_HOSTING_PARAM ] !== undefined,
			onConsume: () =>
				setIsRequested(
					! site.is_wpcom_atomic &&
						! site.jetpack &&
						! hasHostingFeature( site, HostingFeatures.CACHING )
				),
		}
	);

	const redirectTo = requestedRedirect
		? getUrlOnOrigins(
				requestedRedirect,
				[
					window.location.origin,
					wpcomLink( '/' ),
					...dashboardOrigins(),
					...( site.URL ? [ site.URL ] : [] ),
				],
				wpcomLink( '/' )
			)
		: undefined;

	if ( ! isRequested ) {
		return null;
	}

	if ( site.plan?.expired || ! hasPlanFeature( site, DotcomFeatures.ATOMIC ) ) {
		return (
			<Modal
				title={ __( 'Upgrade your plan' ) }
				onRequestClose={ () => setIsRequested( false ) }
				size="medium"
			>
				<Stack direction="column" gap="xl">
					<Text tone="muted" render={ <p /> }>
						{ __( 'Upgrade to a paid plan to access these tools for your site.' ) }
					</Text>
					<Stack
						direction="column"
						gap="md"
						render={ <ul /> }
						role="list"
						style={ { margin: 0, padding: 0, listStyle: 'none' } }
					>
						{ /* Only tools every plan offered by `feature=sftp` includes. */ }
						{ [
							__( 'Install plugins and themes' ),
							__( 'Secure access via SFTP/SSH' ),
							__( 'Access detailed logs' ),
							__( 'Deploy from GitHub' ),
							__( 'Advanced settings' ),
						].map( ( feature ) => (
							<Stack gap="md" align="center" justify="flex-start" render={ <li /> } key={ feature }>
								<Icon icon={ check } size={ 24 } style={ { flexShrink: 0 } } />
								<Text>{ feature }</Text>
							</Stack>
						) ) }
					</Stack>
					<ButtonStack justify="flex-end">
						<Button
							__next40pxDefaultSize
							variant="tertiary"
							onClick={ () => setIsRequested( false ) }
						>
							{ __( 'Cancel' ) }
						</Button>
						<Button
							__next40pxDefaultSize
							variant="primary"
							href={ addQueryArgs( wpcomLink( '/setup/plan-upgrade' ), {
								siteSlug: site.slug,
								// Only plans that include hosting features, not just Business.
								feature: HostingFeatures.SFTP,
								dashboard: getCurrentDashboard(),
								cancel_to: dashboardLink( `/sites/${ site.slug }` ),
								redirect_to: addQueryArgs(
									dashboardLink( `/sites/${ site.slug }?activate-hosting=true` ),
									{
										...( redirectTo && { redirect_to: redirectTo } ),
									}
								),
							} ) }
						>
							{ __( 'Upgrade plan' ) }
						</Button>
					</ButtonStack>
				</Stack>
			</Modal>
		);
	}

	return (
		<DeepLinkedActivationModal
			site={ site }
			redirectTo={ redirectTo }
			onClose={ () => setIsRequested( false ) }
		/>
	);
}
