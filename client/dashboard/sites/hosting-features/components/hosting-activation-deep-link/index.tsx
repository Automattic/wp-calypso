import { DotcomFeatures, HostingFeatures } from '@automattic/api-core';
import { useEffect, useState } from 'react';
import { useConsumeSearchParams } from '../../../../app/hooks/use-consume-search-params';
import { hasHostingFeature, hasPlanFeature } from '../../../../utils/site-features';
import { useHostingFeatureActivation } from '../../hooks/use-hosting-feature-activation';
import type { Site } from '@automattic/api-core';

const ACTIVATE_HOSTING_PARAM = 'activate-hosting';

function canActivateHosting( site: Site ) {
	return (
		hasPlanFeature( site, DotcomFeatures.ATOMIC ) &&
		! hasHostingFeature( site, HostingFeatures.CACHING )
	);
}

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
		onConsume: () => setIsRequested( canActivateHosting( site ) ),
	} );

	if ( ! isRequested ) {
		return null;
	}

	return <DeepLinkedActivationModal site={ site } onClose={ () => setIsRequested( false ) } />;
}
