import { wpcomGiftClaimQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __experimentalHStack as HStack, __experimentalText as Text } from '@wordpress/components';
import { Icon, gift as giftIcon } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import type { ReactNode } from 'react';

import './style.scss';

export function GiftBanner( { children }: { children: ReactNode } ) {
	return (
		<HStack className="gift-claim__banner" justify="flex-start" spacing={ 3 }>
			<Icon icon={ giftIcon } />
			<Text size={ 14 }>{ children }</Text>
		</HStack>
	);
}

export default function GiftAttachedNotice( {
	blogId,
	claimKey,
}: {
	blogId: number;
	claimKey: string;
} ) {
	const translate = useTranslate();
	const { data: gift, isError } = useQuery( wpcomGiftClaimQuery( blogId, claimKey ) );

	if ( ! gift || isError || gift.is_claimed ) {
		return null;
	}

	return (
		<GiftBanner>
			{ translate(
				'{{strong}}Gift attached:{{/strong}} %(productName)s, 1 year from %(buyerName)s',
				{
					args: { productName: gift.product_name, buyerName: gift.buyer_name },
					components: { strong: <strong /> },
					comment:
						'%(productName)s is a plan name, like "WordPress.com Premium"; %(buyerName)s is who bought the gift.',
				}
			) }
		</GiftBanner>
	);
}
