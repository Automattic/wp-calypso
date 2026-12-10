import { MetadataItem } from '../../../../components/metadata-list';
import {
	getSubtitleForDisplay,
	getTitleForDisplay,
	isCentennialPurchase,
} from '../../../../utils/purchase';
import type { Purchase } from '@automattic/api-core';

export function PurchaseSubtitle( { purchase }: { purchase: Purchase } ) {
	if ( purchase.is_domain && isCentennialPurchase( purchase ) && purchase.meta ) {
		return <MetadataItem title={ getTitleForDisplay( purchase ) } />;
	}

	const subtitle = getSubtitleForDisplay( purchase );
	if ( ! subtitle ) {
		return null;
	}

	// For a partner-managed purchase the subtitle is just the product type ("Host
	// Managed Plan" / "Agency Managed Plan"); PartnerManagedNotice carries the
	// "contact the partner" guidance that used to be appended here, where it read
	// as a minor detail next to the action list.
	return <MetadataItem title={ subtitle } />;
}
