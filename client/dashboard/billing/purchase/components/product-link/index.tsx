import { OFFSITE_REDIRECT } from '@automattic/api-core';
import { __ } from '@wordpress/i18n';
import { domainRoute } from '../../../../app/router/domains';
import { emailsRoute } from '../../../../app/router/emails';
import { MetadataItem } from '../../../../components/metadata-list';
import RouterLink from '../../../../components/router-link';
import { isJetpackCloud } from '../../../../utils/jetpack';
import { isGoogleWorkspace, isTitanMail } from '../../../../utils/purchase';
import type { Purchase } from '@automattic/api-core';

export function ProductLink( { purchase }: { purchase: Purchase } ) {
	// Jetpack Cloud has no domain or email management of its own.
	if ( isJetpackCloud() ) {
		return null;
	}

	if (
		( purchase.is_domain || purchase.product_slug === OFFSITE_REDIRECT ) &&
		purchase.site_slug &&
		purchase.meta
	) {
		const text = __( 'Domain settings' );
		return (
			<MetadataItem>
				<RouterLink to={ domainRoute.to } params={ { domainName: purchase.meta } }>
					{ text }
				</RouterLink>
			</MetadataItem>
		);
	}

	if ( isGoogleWorkspace( purchase ) || isTitanMail( purchase ) ) {
		const text = __( 'Email settings' );
		return (
			<MetadataItem>
				<RouterLink to={ emailsRoute.to }>{ text }</RouterLink>
			</MetadataItem>
		);
	}

	return null;
}
