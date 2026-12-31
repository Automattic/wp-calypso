import { wpcomGiftQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useViewportMatch } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { calendar, envelope, gift, info, payment } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import Breadcrumbs from '../../../app/breadcrumbs';
import { Card, CardBody } from '../../../components/card';
import ClipboardInputControl from '../../../components/clipboard-input-control';
import { useFormattedTime } from '../../../components/formatted-time';
import Grid from '../../../components/grid';
import OverviewCard from '../../../components/overview-card';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';
import { SectionHeader } from '../../../components/section-header';
import { getGiftTitleForDisplay, isReceivedGiftPurchase } from '../../../utils/purchase';
import type { Purchase } from '@automattic/api-core';

export function GiftPurchaseTitle( { purchase }: { purchase: Purchase } ) {
	const { data: gift } = useQuery( wpcomGiftQuery( purchase.blog_id ) );
	return getGiftTitleForDisplay( purchase, gift?.recipient_name );
}

export function formatGiftSentTo( recipientEmail: string ) {
	// translators: %s is the email address the gift was sent to
	return sprintf( __( 'Sent to %s' ), recipientEmail );
}

export function GiftPurchaseRecipient( { purchase }: { purchase: Purchase } ) {
	const { data: gift } = useQuery( wpcomGiftQuery( purchase.blog_id ) );
	return gift?.recipient_email ? formatGiftSentTo( gift.recipient_email ) : null;
}

export function GiftStatusBadge( { isClaimed }: { isClaimed?: boolean } ) {
	if ( isClaimed === undefined ) {
		return null;
	}
	return isClaimed ? (
		<Badge intent="stable">{ __( 'Claimed' ) }</Badge>
	) : (
		<Badge>{ __( 'Not claimed yet' ) }</Badge>
	);
}

export function GiftPurchaseStatusBadge( { purchase }: { purchase: Purchase } ) {
	const { data: gift } = useQuery( wpcomGiftQuery( purchase.blog_id ) );
	return <GiftStatusBadge isClaimed={ gift?.is_claimed } />;
}

export function ReceivedGiftBadge( { purchase }: { purchase: Purchase } ) {
	if ( ! isReceivedGiftPurchase( purchase ) ) {
		return null;
	}
	// translators: %s is the name of the person who bought the plan as a gift
	return <Badge>{ sprintf( __( 'Gift from %s' ), purchase.wpcom_gift_buyer_name ) }</Badge>;
}

export function ReceivedGiftPurchasedByCard( { purchase }: { purchase: Purchase } ) {
	if ( ! isReceivedGiftPurchase( purchase ) ) {
		return null;
	}
	return (
		<OverviewCard
			icon={ gift }
			title={ __( 'Purchased by' ) }
			// OverviewCard truncates a string heading to one line; a node lets a long name wrap.
			heading={ <span>{ purchase.wpcom_gift_buyer_name }</span> }
		/>
	);
}

export default function GiftPurchaseSettings( { purchase }: { purchase: Purchase } ) {
	const { data: gift } = useQuery( wpcomGiftQuery( purchase.blog_id ) );
	const formattedSentDate = useFormattedTime( purchase.subscribed_date, { dateStyle: 'long' } );
	const isSmallViewport = useViewportMatch( 'medium', '<' );
	const status = gift?.is_claimed ? __( 'Claimed' ) : __( 'Pending' );
	let statusDetail: string | undefined = gift?.is_claimed
		? undefined
		: __( 'Waiting to be claimed' );
	if ( gift?.recipient_name ) {
		statusDetail = gift.is_claimed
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
						<Stack gap="sm" align="center" justify="flex-start" wrap="wrap" render={ <span /> }>
							<span>{ getGiftTitleForDisplay( purchase, gift?.recipient_name ) }</span>
							<GiftStatusBadge isClaimed={ gift?.is_claimed } />
						</Stack>
					}
				/>
			}
		>
			<Stack direction="column" gap="xl">
				<Grid columns={ isSmallViewport ? 1 : 2 } gap={ isSmallViewport ? 'lg' : 'xl' }>
					{ gift?.recipient_email && (
						<OverviewCard
							icon={ envelope }
							title={ __( 'Sent to' ) }
							heading={ <span>{ gift.recipient_email }</span> }
						/>
					) }
					<OverviewCard icon={ calendar } title={ __( 'Sent on' ) } heading={ formattedSentDate } />
					{ gift && (
						<OverviewCard
							icon={ info }
							title={ __( 'Status' ) }
							heading={ status }
							description={ statusDetail }
						/>
					) }
					<OverviewCard
						icon={ payment }
						title={ __( 'Renewal' ) }
						heading={ __( 'No renewal' ) }
						description={ __( 'You won’t be charged again' ) }
					/>
				</Grid>
				{ gift?.claim_url && ! gift.is_claimed && (
					<Card>
						<CardBody>
							<Stack direction="column" gap="lg">
								<SectionHeader
									level={ 3 }
									title={ __( 'Share the gift link' ) }
									description={ __(
										'The gift email went out right after checkout. You can also send the link yourself.'
									) }
								/>
								<ClipboardInputControl
									label={ __( 'gift link' ) }
									hideLabelFromVision
									readOnly
									value={ gift.claim_url }
									help={ sprintf(
										// translators: %s is the name of the person receiving the gift
										__(
											'Didn’t arrive? Ask %s to check the spam folder, or share the link above.'
										),
										gift.recipient_name
									) }
								/>
							</Stack>
						</CardBody>
					</Card>
				) }
			</Stack>
		</PageLayout>
	);
}
