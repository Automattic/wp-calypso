import { __ } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { MetadataItem } from '../../../../components/metadata-list';
import type { Purchase } from '@automattic/api-core';

export function DomainRegistrationAgreement( { purchase }: { purchase: Purchase } ) {
	if ( ! purchase.domain_registration_agreement_url ) {
		return null;
	}
	return (
		<MetadataItem>
			<Link openInNewTab rel="noreferrer" href={ purchase.domain_registration_agreement_url }>
				{ __( 'Domain Registration Agreement' ) }
			</Link>
		</MetadataItem>
	);
}
