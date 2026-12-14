import { usePaymentMethod } from '@automattic/composite-checkout';
import { localizeUrl } from '@automattic/i18n-utils';
import styled from '@emotion/styled';
import { Icon } from '@wordpress/components';
import { lock, reusableBlock } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useState } from 'react';
import {
	useCheckoutSitelessType,
	useCheckoutUser,
} from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import CheckoutProcessorNotice from './checkout-processor-notice';
import { useCheckoutRedesignIdeas } from './checkout-redesign/ideas-context';
import { MoneyBackLine } from './checkout-redesign/money-back-line';
import CheckoutTermsModal from './checkout-terms-modal';
import { getRefundWindowCopy } from './refund-policies';
import {
	getStudioCodeAiCreditsGuidelinesUrl,
	hasStudioCodeAiCredits,
} from './studio-code-ai-credits-guidelines';
import type { ResponseCart } from '@automattic/shopping-cart';

const Wrapper = styled.div`
	display: flex;
	flex-direction: column;
	gap: 8px;
	margin-block-start: 16px;
	font-size: 13px;
	color: ${ ( props ) => props.theme.colors.textColorLight };
`;

const TrustLine = styled.div`
	display: flex;
	align-items: center;
	gap: 8px;

	svg {
		flex-shrink: 0;
		fill: currentColor;
	}
`;

const Divider = styled.hr`
	/* Reset the global hr fill so only the border draws the 1px line. */
	height: 0;
	background: none;
	border: 0;
	border-block-start: 1px solid ${ ( props ) => props.theme.colors.borderColorLight };
	margin: 8px 0;
`;

const LegalNotice = styled.p`
	margin: 0;
	font-size: 12px;
	line-height: 1.5;
	color: ${ ( props ) => props.theme.colors.textColorLight };

	a,
	button {
		color: ${ ( props ) => props.theme.colors.highlight };
		text-decoration: underline;

		&:hover {
			color: ${ ( props ) => props.theme.colors.highlightOver };
		}
	}

	button {
		background: none;
		border: 0;
		padding: 0;
		font: inherit;
		cursor: pointer;
	}
`;

export default function CheckoutPayButtonFooter( {
	cart,
	part = 'all',
}: {
	cart: ResponseCart;
	/**
	 * Variant 2 on a phone splits the footer: the money-back line stays with
	 * Pay in the summary, the legal text follows the summary.
	 */
	part?: 'all' | 'assurance' | 'legal';
} ) {
	const translate = useTranslate();
	const paymentMethod = usePaymentMethod();
	const [ isTermsModalOpen, setIsTermsModalOpen ] = useState( false );
	const refundWindowCopy = getRefundWindowCopy( cart, translate );
	// Variant 1 says "Secure and encrypted" by the card fields instead.
	const { hasRedesignCopy } = useCheckoutRedesignIdeas();
	// The logged-out plan checkout creates the account when Pay is pressed.
	const isUnifiedCheckout = useCheckoutSitelessType() === 'unified';
	const createsAccount = ! useCheckoutUser() && isUnifiedCheckout;

	const components = {
		tos: (
			<a
				href={ localizeUrl( 'https://automattic.com/tos/' ) }
				target="_blank"
				rel="noopener noreferrer"
			/>
		),
		pp: (
			<a
				href={ localizeUrl( 'https://automattic.com/privacy/' ) }
				target="_blank"
				rel="noopener noreferrer"
			/>
		),
		readmore: <button type="button" onClick={ () => setIsTermsModalOpen( true ) } />,
	};

	const getLegalText = () => {
		if ( hasStudioCodeAiCredits( cart ) ) {
			return translate(
				'By checking out, you agree to our {{tos}}Terms of Service{{/tos}} and {{guidelines}}AI Credits Guidelines{{/guidelines}}, and have read our {{pp}}Privacy Policy{{/pp}}. {{readmore}}View billing and renewal details{{/readmore}}',
				{
					components: {
						...components,
						guidelines: (
							<a
								href={ getStudioCodeAiCreditsGuidelinesUrl() }
								target="_blank"
								rel="noopener noreferrer"
							/>
						),
					},
				}
			);
		}
		if ( hasRedesignCopy && createsAccount ) {
			return translate(
				'By purchasing, you create a WordPress.com account with your email address and accept the {{tos}}Terms of Service{{/tos}} and {{pp}}Privacy Policy{{/pp}}. {{br/}}{{readmore}}View billing and renewal details{{/readmore}}.',
				{ components: { ...components, br: <br /> } }
			);
		}
		// Variant 1 puts the billing details on their own line.
		if ( hasRedesignCopy ) {
			return translate(
				'By purchasing, you accept the {{tos}}Terms of Service{{/tos}} and {{pp}}Privacy Policy{{/pp}}. {{br/}}{{readmore}}View billing and renewal details{{/readmore}}.',
				{ components: { ...components, br: <br /> } }
			);
		}
		return translate(
			'By purchasing, you accept the {{tos}}Terms of Service{{/tos}} and {{pp}}Privacy Policy{{/pp}}. {{readmore}}View billing and renewal details{{/readmore}}',
			{ components }
		);
	};

	if ( part === 'assurance' ) {
		return (
			<Wrapper className="checkout-pay-button-footer">
				<MoneyBackLine cart={ cart } />
			</Wrapper>
		);
	}

	if ( part === 'legal' ) {
		return (
			<Wrapper className="checkout-pay-button-footer is-legal">
				<LegalNotice>{ getLegalText() }</LegalNotice>
				<CheckoutProcessorNotice />
				<CheckoutTermsModal
					cart={ cart }
					isOpen={ isTermsModalOpen }
					onClose={ () => setIsTermsModalOpen( false ) }
				/>
			</Wrapper>
		);
	}

	return (
		<Wrapper className="checkout-pay-button-footer">
			{ paymentMethod?.id !== 'free-purchase' && ! hasRedesignCopy && (
				<TrustLine>
					<Icon icon={ lock } size={ 18 } />
					<span>{ translate( 'SSL secure payment · 256-bit encryption' ) }</span>
				</TrustLine>
			) }

			{ hasRedesignCopy && <MoneyBackLine cart={ cart } /> }
			{ refundWindowCopy && ! hasRedesignCopy && (
				<TrustLine>
					<Icon icon={ reusableBlock } size={ 18 } />
					<span>{ refundWindowCopy }</span>
				</TrustLine>
			) }

			{ ! hasRedesignCopy && <Divider /> }

			<LegalNotice>{ getLegalText() }</LegalNotice>

			<CheckoutProcessorNotice />

			<CheckoutTermsModal
				cart={ cart }
				isOpen={ isTermsModalOpen }
				onClose={ () => setIsTermsModalOpen( false ) }
			/>
		</Wrapper>
	);
}
