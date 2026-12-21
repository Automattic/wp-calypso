import { wpcomGiftQuery } from '@automattic/api-queries';
import { localizeUrl } from '@automattic/i18n-utils';
import { formatCurrency } from '@automattic/number-formatters';
import { Step } from '@automattic/onboarding';
import { useQuery } from '@tanstack/react-query';
import {
	Button,
	__experimentalHStack as HStack,
	__experimentalText as Text,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useState } from 'react';
import giftBoxImage from 'calypso/assets/images/gifting/gift-box.webp';
import DocumentHead from 'calypso/components/data/document-head';
import Main from 'calypso/components/main';
import PageViewTracker from 'calypso/lib/analytics/page-view-tracker';
import { useCheckoutReceipt } from './receipt';
import type { ReceiptData } from './receipt';
import type { WpcomGift } from '@automattic/api-core';
import type { ReactNode } from 'react';

import './style.scss';
import './wpcom-gift-thank-you.scss';

function GiftLink( { claimUrl, recipientName }: { claimUrl: string; recipientName: string } ) {
	const translate = useTranslate();
	const [ hasCopied, setHasCopied ] = useState( false );
	const [ hasFailed, setHasFailed ] = useState( false );

	useEffect( () => {
		if ( ! hasCopied ) {
			return;
		}
		const timer = setTimeout( () => setHasCopied( false ), 4000 );
		return () => clearTimeout( timer );
	}, [ hasCopied ] );

	const copyLink = () => {
		if ( ! navigator.clipboard ) {
			setHasFailed( true );
			return;
		}
		navigator.clipboard.writeText( claimUrl ).then(
			() => {
				setHasCopied( true );
				setHasFailed( false );
			},
			() => setHasFailed( true )
		);
	};

	return (
		<VStack className="wpcom-gift-thank-you__link" spacing={ 3 }>
			<Text as="p" size={ 14 }>
				{ translate(
					'{{strong}}Want to tell %(recipientName)s yourself?{{/strong}} Share your gift link.',
					{ args: { recipientName }, components: { strong: <strong /> } }
				) }
			</Text>
			<VStack spacing={ 2 }>
				<HStack className="wpcom-gift-thank-you__link-box" spacing={ 3 }>
					<Text className="wpcom-gift-thank-you__link-url" size={ 13 }>
						{ claimUrl.replace( /^https?:\/\//, '' ) }
					</Text>
					<Button className="wpcom-gift-thank-you__copy-button" variant="link" onClick={ copyLink }>
						{ hasCopied ? translate( 'Copied!' ) : translate( 'Copy link' ) }
					</Button>
				</HStack>
				<Text as="p" size={ 12 } variant="muted">
					{ translate( 'Anyone with this link can claim the gift, and it works only once.' ) }
				</Text>
			</VStack>
			{ hasFailed && (
				<Text as="p" size={ 14 } role="alert">
					{ translate( 'We couldn’t copy the link. You can copy it from here: %(giftLink)s', {
						args: { giftLink: claimUrl },
					} ) }
				</Text>
			) }
		</VStack>
	);
}

function GiftSummaryRow( { label, children }: { label: ReactNode; children: ReactNode } ) {
	return (
		<HStack spacing={ 4 }>
			<Text className="wpcom-gift-thank-you__summary-label" size={ 14 } variant="muted">
				{ label }
			</Text>
			<Text size={ 14 } align="end">
				{ children }
			</Text>
		</HStack>
	);
}

function WpcomGiftThankYouContent( {
	receipt,
	gift,
}: {
	receipt?: ReceiptData;
	gift?: WpcomGift;
} ) {
	const translate = useTranslate();
	const purchase = receipt?.purchases[ 0 ];
	const strong = <strong />;

	let description: ReactNode = translate(
		'They can claim it whenever they’re ready, no payment details needed.'
	);
	let heading: ReactNode = translate( 'Your gift is on its way' );
	if ( gift?.is_claimed ) {
		heading = translate( '%(recipientName)s has claimed your gift', {
			args: { recipientName: gift.recipient_name },
		} );
		description = purchase
			? translate(
					'%(recipientName)s now has a year of %(productName)s and a place of their own on the web.',
					{
						args: { recipientName: gift.recipient_name, productName: purchase.productName },
						comment: '%(productName)s is a plan name, like "WordPress.com Premium".',
					}
				)
			: null;
	} else if ( gift ) {
		heading = translate( 'Your gift is on its way to %(recipientName)s', {
			args: { recipientName: gift.recipient_name },
		} );
		const args = { recipientEmail: gift.recipient_email, recipientName: gift.recipient_name };
		description = gift.has_message
			? translate(
					'We sent your gift and personal message to {{strong}}%(recipientEmail)s{{/strong}}. %(recipientName)s can claim it whenever they’re ready, no payment details needed.',
					{ args, components: { strong } }
				)
			: translate(
					'We sent your gift to {{strong}}%(recipientEmail)s{{/strong}}. %(recipientName)s can claim it whenever they’re ready, no payment details needed.',
					{ args, components: { strong } }
				);
	}

	return (
		<div className="wpcom-gift-thank-you">
			<img className="wpcom-gift-thank-you__image" alt="" src={ giftBoxImage } />
			<VStack className="wpcom-gift-thank-you__content" spacing={ 8 }>
				<Step.Heading text={ heading } subText={ description } align="left" />
				{ gift?.claim_url && ! gift.is_claimed && (
					<GiftLink claimUrl={ gift.claim_url } recipientName={ gift.recipient_name } />
				) }
				{ Boolean( gift || purchase || receipt ) && (
					<VStack spacing={ 6 }>
						<hr className="wpcom-gift-thank-you__divider" />
						<VStack spacing={ 2 }>
							{ gift && (
								<GiftSummaryRow label={ translate( 'To', { context: 'Recipient of a gift' } ) }>
									{ gift.recipient_name }
								</GiftSummaryRow>
							) }
							{ purchase && (
								<GiftSummaryRow label={ translate( 'Gift', { context: 'The product given' } ) }>
									{ translate( '%(productName)s, one year', {
										args: { productName: purchase.productName },
										comment: '%(productName)s is a plan name, like "WordPress.com Premium".',
									} ) }
								</GiftSummaryRow>
							) }
							{ receipt && (
								<GiftSummaryRow label={ translate( 'Paid', { context: 'Amount paid' } ) }>
									{ translate( '%(amount)s · no auto-renewal', {
										args: {
											amount: formatCurrency( receipt.amountInteger, receipt.currency, {
												isSmallestUnit: true,
												stripZeros: true,
											} ),
										},
										comment: '%(amount)s is a formatted price, like "$96".',
									} ) }
								</GiftSummaryRow>
							) }
						</VStack>
					</VStack>
				) }
				<div className="wpcom-gift-thank-you__actions">
					<Button
						__next40pxDefaultSize
						variant="secondary"
						href={ localizeUrl( 'https://wordpress.com/gift-a-website/' ) }
					>
						{ translate( 'Gift another site' ) }
					</Button>
					<Button __next40pxDefaultSize variant="link" href="/start">
						{ translate( 'Start a site of your own' ) }
					</Button>
				</div>
			</VStack>
		</div>
	);
}

export default function WpcomGiftThankYou( { receiptId }: { receiptId?: number } ) {
	const translate = useTranslate();
	const { data: receipt, isLoading: isLoadingReceipt } = useCheckoutReceipt( receiptId );
	const { data: gift, isLoading: isLoadingGift } = useQuery(
		wpcomGiftQuery( receipt?.purchases[ 0 ]?.blogId ?? 0 )
	);

	return (
		<>
			<DocumentHead title={ translate( 'Thank You' ) } />
			<PageViewTracker
				path="/checkout/thank-you/wpcom-gift/:receipt_id"
				properties={ { receipt_id: receiptId } }
				title="Checkout Thank You"
			/>
			{ isLoadingReceipt || isLoadingGift ? (
				<Step.Loading />
			) : (
				<>
					<Step.TopBar />
					<Main className="checkout-thank-you is-redesign-v2 is-wpcom-gift">
						<WpcomGiftThankYouContent receipt={ receipt } gift={ gift } />
					</Main>
				</>
			) }
		</>
	);
}
