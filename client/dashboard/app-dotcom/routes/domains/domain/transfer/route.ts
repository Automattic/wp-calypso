import { DomainSubtype, DomainTransferStatus } from '@automattic/api-core';
import { domainQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import { domainTransferSetupRoute } from '../domain-transfer-setup/route';
import { domainRoute, domainOverviewRoute } from '../route';

export const domainTransferRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Transfer' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'transfer',
} );

export const domainTransferIndexRoute = createRoute( {
	getParentRoute: () => domainTransferRoute,
	path: '/',
	loader: async ( { params: { domainName }, location } ) => {
		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );

		const isInboundTransfer = domain.subtype.id === DomainSubtype.DOMAIN_TRANSFER;

		if ( ! isInboundTransfer ) {
			return;
		}

		if ( domain.transfer_status === DomainTransferStatus.PENDING_START ) {
			if ( ! domain.last_transfer_error ) {
				throw dashboardRedirect( {
					to: domainTransferSetupRoute.fullPath,
					params: { domainName },
					search: location.search,
				} );
			}
			// If there was a transfer error, the user should see the transfer failed page
			return domain;
		}

		if (
			DomainTransferStatus.PENDING_REGISTRY !== domain.transfer_status &&
			DomainTransferStatus.CANCELLED !== domain.transfer_status
		) {
			throw dashboardRedirect( {
				to: domainOverviewRoute.fullPath,
				params: { domainName },
				search: location.search,
			} );
		}

		return domain;
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'domain-transfer-index' )( {
			component: d.default,
		} )
	)
);
