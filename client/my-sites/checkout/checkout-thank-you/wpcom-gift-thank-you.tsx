import { wpcomGiftQuery } from '@automattic/api-queries';
import { formatCurrency } from '@automattic/number-formatters';
import { Step } from '@automattic/onboarding';
import { useQuery } from '@tanstack/react-query';
import {
	Button,
	Card,
	CardBody,
	CardDivider,
	__experimentalHeading as Heading,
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
import MasterbarStyled from './redesign-v2/masterbar-styled';
import type { ReceiptData } from './receipt';
import type { ReactNode } from 'react';

import './style.scss';
import './wpcom-gift-thank-you.scss';

function CopyGiftLinkButton( { claimUrl }: { claimUrl: string } ) {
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
		<VStack spacing={ 3 }>
			<Button
				__next40pxDefaultSize
				className="wpcom-gift-thank-you__copy-button"
				variant="primary"
				onClick={ copyLink }
			>
				{ hasCopied ? translate( 'Copied!' ) : translate( 'Copy gift link' ) }
			</Button>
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

function GiftStatusRow( { label, children }: { label: ReactNode; children: ReactNode } ) {
	return (
		<>
			<CardDivider />
			<VStack className="wpcom-gift-thank-you__status-value" spacing={ 1 }>
				<Text size={ 13 } variant="muted">
					{ label }
				</Text>
				{ children }
			</VStack>
		</>
	);
}

function WpcomGiftThankYouContent( { receipt }: { receipt?: ReceiptData } ) {
	const translate = useTranslate();
	const purchase = receipt?.purchases[ 0 ];
	const { data: gift } = useQuery( wpcomGiftQuery( purchase?.blogId ?? 0 ) );
	const strong = <strong />;

	let description: ReactNode = translate(
		'They can claim it whenever they’re ready. No checkout, no payment details.'
	);
	let heading: ReactNode = translate( 'Your gift is on its way.' );
	if ( gift?.is_claimed ) {
		heading = translate( '%(recipientName)s has claimed your gift.', {
			args: { recipientName: gift.recipient_name },
		} );
		description = null;
	} else if ( gift ) {
		heading = translate( 'Your gift is on its way to %(recipientName)s.', {
			args: { recipientName: gift.recipient_name },
		} );
		const args = { recipientEmail: gift.recipient_email, recipientName: gift.recipient_name };
		description = gift.has_message
			? translate(
					'We sent it to {{strong}}%(recipientEmail)s{{/strong}} with your message. %(recipientName)s can claim it whenever they’re ready. No checkout, no payment details.',
					{ args, components: { strong } }
				)
			: translate(
					'We sent it to {{strong}}%(recipientEmail)s{{/strong}}. %(recipientName)s can claim it whenever they’re ready. No checkout, no payment details.',
					{ args, components: { strong } }
				);
	}

	return (
		<div className="wpcom-gift-thank-you">
			<img className="wpcom-gift-thank-you__image" alt="" src={ giftBoxImage } />
			<VStack spacing={ 12 }>
				<VStack spacing={ 8 }>
					<VStack spacing={ 5 }>
						<Heading className="wp-brand-font" level={ 1 } size={ 40 } weight={ 400 }>
							{ heading }
						</Heading>
						{ description && (
							<Text as="p" size={ 18 }>
								{ description }
							</Text>
						) }
					</VStack>
					{ gift?.claim_url && ! gift.is_claimed && (
						<CopyGiftLinkButton claimUrl={ gift.claim_url } />
					) }
				</VStack>
				{ ! gift?.is_claimed && (
					<Text as="p" size={ 14 } variant="muted">
						{ translate(
							'Want to hand it over yourself? Your confirmation email has the same gift link, so you can share it any time.'
						) }
					</Text>
				) }
			</VStack>
			<Card className="wpcom-gift-thank-you__status">
				<CardBody>
					<VStack spacing={ 4 }>
						<VStack spacing={ 2 }>
							<Heading level={ 2 } size={ 12 } weight={ 600 } upperCase variant="muted">
								{ translate( 'Gift status' ) }
							</Heading>
							<HStack justify="flex-start" spacing={ 2 }>
								<span className="wpcom-gift-thank-you__status-dot" />
								<Text size={ 20 } weight={ 600 }>
									{ gift?.is_claimed
										? translate( 'Claimed', { context: 'Status of a gift' } )
										: translate( 'Sent', { context: 'Status of a gift' } ) }
								</Text>
							</HStack>
						</VStack>
						{ gift && (
							<GiftStatusRow label={ translate( 'To', { context: 'Recipient of a gift' } ) }>
								<Text size={ 16 }>{ gift.recipient_name }</Text>
								<Text size={ 16 }>{ gift.recipient_email }</Text>
							</GiftStatusRow>
						) }
						{ purchase && (
							<GiftStatusRow label={ translate( 'Gift', { context: 'The product given' } ) }>
								<Text size={ 16 }>
									{ translate( '%(productName)s, one year', {
										args: { productName: purchase.productName },
										comment: '%(productName)s is a plan name, like "WordPress.com Premium".',
									} ) }
								</Text>
							</GiftStatusRow>
						) }
						{ receipt && (
							<GiftStatusRow label={ translate( 'Paid', { context: 'Amount paid' } ) }>
								<Text size={ 16 }>
									{ translate( '%(amount)s · no auto-renewal', {
										args: {
											amount: formatCurrency( receipt.amountInteger, receipt.currency, {
												isSmallestUnit: true,
												stripZeros: true,
											} ),
										},
										comment: '%(amount)s is a formatted price, like "$96".',
									} ) }
								</Text>
							</GiftStatusRow>
						) }
					</VStack>
				</CardBody>
			</Card>
		</div>
	);
}

export default function WpcomGiftThankYou( { receiptId }: { receiptId?: number } ) {
	const translate = useTranslate();
	const { data: receipt, isLoading } = useCheckoutReceipt( receiptId );

	return (
		<>
			<DocumentHead title={ translate( 'Thank You' ) } />
			<PageViewTracker
				path="/checkout/thank-you/wpcom-gift/:receipt_id"
				properties={ { receipt_id: receiptId } }
				title="Checkout Thank You"
			/>
			{ isLoading ? (
				<Step.Loading />
			) : (
				<Main className="checkout-thank-you is-redesign-v2 is-wpcom-gift">
					<MasterbarStyled showContact={ false } />
					<WpcomGiftThankYouContent receipt={ receipt } />
				</Main>
			) }
		</>
	);
}
