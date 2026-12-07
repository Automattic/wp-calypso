import { DotcomFeatures, HostingFeatures } from '@automattic/api-core';
import {
	Button,
	Modal,
	__experimentalText as Text,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { useEffect, useState } from 'react';
import { useConsumeSearchParams } from '../../../../app/hooks/use-consume-search-params';
import { dashboardLink, wpcomLink } from '../../../../utils/link';
import { hasHostingFeature, hasPlanFeature } from '../../../../utils/site-features';
import { useHostingFeatureActivation } from '../../hooks/use-hosting-feature-activation';
import type { Site } from '@automattic/api-core';

const ACTIVATE_HOSTING_PARAM = 'activate-hosting';

function DeepLinkedActivationModal( { site, onClose }: { site: Site; onClose: () => void } ) {
	const { isEligibilityPending, openModal, activationModal } = useHostingFeatureActivation( {
		site,
		// Plans that allow the transfer without SFTP would leave the flow waiting for it forever.
		feature: hasPlanFeature( site, HostingFeatures.SFTP ) ? HostingFeatures.SFTP : undefined,
		tracksFeatureId: 'activate-hosting-deep-link',
		onClose,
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

	useConsumeSearchParams( [ ACTIVATE_HOSTING_PARAM ], {
		onConsume: () =>
			setIsRequested(
				! site.is_wpcom_atomic &&
					! site.jetpack &&
					! hasHostingFeature( site, HostingFeatures.CACHING )
			),
	} );

	if ( ! isRequested ) {
		return null;
	}

	if ( site.plan?.expired || ! hasPlanFeature( site, DotcomFeatures.ATOMIC ) ) {
		return (
			<Modal
				title={ __( 'Unlock all hosting features' ) }
				onRequestClose={ () => setIsRequested( false ) }
				size="medium"
			>
				<VStack spacing={ 4 }>
					<Text>
						{ __( 'Upgrade to the Business plan to unlock a range of powerful hosting features.' ) }
					</Text>
					<Button
						__next40pxDefaultSize
						variant="primary"
						href={ addQueryArgs( wpcomLink( `/checkout/${ site.slug }/business` ), {
							redirect_to: dashboardLink( `/sites/${ site.slug }?activate-hosting=true` ),
						} ) }
					>
						{ __( 'Upgrade plan' ) }
					</Button>
				</VStack>
			</Modal>
		);
	}

	return <DeepLinkedActivationModal site={ site } onClose={ () => setIsRequested( false ) } />;
}
