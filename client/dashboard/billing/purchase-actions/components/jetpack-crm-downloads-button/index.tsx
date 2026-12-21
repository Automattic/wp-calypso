import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useAnalytics } from '../../../../app/analytics';
import { ActionList } from '../../../../components/action-list';
import { wpcomLink } from '../../../../utils/link';
import { isJetpackCrmProduct } from '../../../../utils/purchase';
import type { Purchase } from '@automattic/api-core';

export function JetpackCRMDownloadsButton( { purchase }: { purchase: Purchase } ) {
	const { recordTracksEvent } = useAnalytics();

	// Only show for Jetpack CRM Products
	if ( ! isJetpackCrmProduct( purchase.product_slug ) ) {
		return null;
	}

	// We'll pass the purchase ID in the URL, and the CRM Downloads component will fetch the actual license key
	const path = wpcomLink( `/purchases/crm-downloads/${ purchase.ID }` );

	return (
		<ActionList.ActionItem
			title={ __( 'CRM Downloads' ) }
			actions={
				<Button
					variant="secondary"
					size="compact"
					onClick={ () => {
						recordTracksEvent( 'calypso_purchases_crm_downloads_click', {
							product_slug: purchase.product_slug,
						} );
						window.location.href = path;
					} }
				>
					{ __( 'CRM Downloads' ) }
				</Button>
			}
		/>
	);
}
