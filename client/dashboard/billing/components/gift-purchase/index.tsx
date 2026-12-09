import { wpcomGiftQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { calendar, envelope, info, link, payment } from '@wordpress/icons';
import { Badge } from '@wordpress/ui';
import Breadcrumbs from '../../../app/breadcrumbs';
import ClipboardInputControl from '../../../components/clipboard-input-control';
import { useFormattedTime } from '../../../components/formatted-time';
import Grid from '../../../components/grid';
import OverviewCard from '../../../components/overview-card';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';
import { getGiftTitleForDisplay, isReceivedGiftPurchase } from '../../../utils/purchase';
import type { Purchase } from '@automattic/api-core';

export function GiftPurchaseTitle( { purchase }: { purchase: Purchase } ) {
	const { data: gift } = useQuery( wpcomGiftQuery( purchase.blog_id ) );
	return getGiftTitleForDisplay( purchase, gift?.recipient_name );
}

export function GiftPurchaseRecipient( { purchase }: { purchase: Purchase } ) {
	const { data: gift } = useQuery( wpcomGiftQuery( purchase.blog_id ) );
	// translators: %s is the email address the gift was sent to
	return gift?.recipient_email ? sprintf( __( 'Sent to %s' ), gift.recipient_email ) : null;
}

function renderStatusBadge( isClaimed?: boolean ) {
	return isClaimed ? (
		<Badge intent="stable">{ __( 'Claimed' ) }</Badge>
	) : (
		<Badge>{ __( 'Not claimed yet' ) }</Badge>
	);
}

export function GiftPurchaseStatusBadge( { purchase }: { purchase: Purchase } ) {
	const { data: gift } = useQuery( wpcomGiftQuery( purchase.blog_id ) );
	return renderStatusBadge( gift?.is_claimed );
}

export function ReceivedGiftBadge( { purchase }: { purchase: Purchase } ) {
	if ( ! isReceivedGiftPurchase( purchase ) ) {
		return null;
	}
	// translators: %s is the name of the person who bought the plan as a gift
	return <Badge>{ sprintf( __( 'Gift from %s' ), purchase.wpcom_gift_buyer_name ) }</Badge>;
}

export default function GiftPurchaseSettings( { purchase }: { purchase: Purchase } ) {
	const { data: gift } = useQuery( wpcomGiftQuery( purchase.blog_id ) );
	const formattedSentDate = useFormattedTime( purchase.subscribed_date, { dateStyle: 'long' } );
	const isSmallViewport = useViewportMatch( 'medium', '<' );
	let status: string = gift?.is_claimed ? __( 'Claimed' ) : __( 'Waiting to be claimed' );
	if ( gift?.recipient_name ) {
		status = gift.is_claimed
			? // translators: %s is the name of the person who received the gift
				sprintf( __( 'Claimed by %s' ), gift.recipient_name )
			: // translators: %s is the name of the person receiving the gift
				sprintf( __( 'Waiting for %s to claim it' ), gift.recipient_name );
	}

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 3 } /> }
					title={
						<HStack as="span" spacing={ 2 } justify="flex-start" expanded={ false } wrap>
							<span>{ getGiftTitleForDisplay( purchase, gift?.recipient_name ) }</span>
							{ renderStatusBadge( gift?.is_claimed ) }
						</HStack>
					}
				/>
			}
		>
			<VStack spacing={ 6 }>
				<Grid columns={ isSmallViewport ? 1 : 2 } gap={ isSmallViewport ? 'lg' : 'xl' }>
					{ gift?.recipient_email && (
						<OverviewCard
							icon={ envelope }
							title={ __( 'Sent to' ) }
							heading={ gift.recipient_email }
						/>
					) }
					<OverviewCard icon={ calendar } title={ __( 'Sent on' ) } heading={ formattedSentDate } />
					<OverviewCard icon={ info } title={ __( 'Status' ) } heading={ status } />
					<OverviewCard
						icon={ payment }
						title={ __( 'Renewal' ) }
						heading={ __( 'No renewal' ) }
						description={ __( 'You won’t be charged again' ) }
					/>
				</Grid>
				{ gift?.claim_url && ! gift.is_claimed && (
					<OverviewCard
						icon={ link }
						title={ __( 'Share the gift link' ) }
						heading={
							<ClipboardInputControl
								label={ __( 'gift link' ) }
								hideLabelFromVision
								readOnly
								value={ gift.claim_url }
							/>
						}
						description={ __(
							'The gift email went out right after checkout. You can also send the link yourself.'
						) }
					/>
				) }
			</VStack>
		</PageLayout>
	);
}
