import { reinstallMarketplacePluginsQuery } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ActionList } from '../../../../components/action-list';
import { isMarketplaceHoldingSitePurchase, isMarketplacePlugin } from '../../../../utils/purchase';
import type { Purchase } from '@automattic/api-core';

export function ReinstallButton( { purchase }: { purchase: Purchase } ) {
	const { mutate: reinstallPlugins, isPending: isMutationPending } = useMutation(
		withSnackbar( reinstallMarketplacePluginsQuery( purchase.blog_id ), {
			success: __( 'Plugins reinstalled.' ),
			error: __( 'Failed to reinstall plugins.' ),
		} )
	);
	if ( ! isMarketplacePlugin( purchase ) ) {
		return null;
	}
	if ( isMarketplaceHoldingSitePurchase( purchase ) ) {
		return null;
	}

	return (
		<ActionList.ActionItem
			title={ __( 'Reinstall plugins' ) }
			actions={
				<Button
					variant="secondary"
					size="compact"
					disabled={ isMutationPending }
					onClick={ () => {
						reinstallPlugins();
					} }
				>
					{ __( 'Reinstall plugins' ) }
				</Button>
			}
		/>
	);
}
