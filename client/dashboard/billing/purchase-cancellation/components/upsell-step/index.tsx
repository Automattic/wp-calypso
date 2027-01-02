import { localizeUrl, useHasEnTranslation } from '@automattic/i18n-utils';
import { formatCurrency, formatNumber } from '@automattic/number-formatters';
import { TZDate } from '@date-fns/tz';
import { Button } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Link, Stack } from '@wordpress/ui';
import { addMonths } from 'date-fns';
import * as React from 'react';
import { useEffect } from 'react';
import { useHelpCenter } from '../../../../app/help-center';
import { useIntlLocale } from '../../../../app/locale';
import { ButtonStack } from '../../../../components/button-stack';
import InlineSupportLink from '../../../../components/inline-support-link';
import { SectionHeader } from '../../../../components/section-header';
import { formatDate } from '../../../../utils/datetime';
import { redirectToDashboardLink, wpcomLink } from '../../../../utils/link';
import { getCancelFlowPlanChangeUrl } from '../../utils/get-cancel-flow-plan-change-url';
import type { PlanProduct, Purchase } from '@automattic/api-core';

type UpsellProps = {
	children?: React.ReactNode;
	intent?: string;
	title: string;
	acceptButtonText: string;
	acceptButtonUrl?: string;
	declineButtonText?: string;
	onAccept?: () => void;
	onAcceptClick?: () => void;
	onDecline?: () => void;
	isBusy?: boolean;
};

function Upsell( { ...props }: UpsellProps ) {
	const declineButtonText = props.declineButtonText ?? __( 'Cancel my current plan' );

	return (
		<Stack direction="column" gap="xl">
			<SectionHeader level={ 3 } title={ props.title } />
			<div className="cancel-purchase-form__upsell-text">{ props.children }</div>
			<ButtonStack justify="flex-start">
				<Button
					variant="primary"
					isDestructive={ props.intent === 'remove' }
					href={ props.acceptButtonUrl }
					onClick={ () => {
						props.onAcceptClick?.();
						props.onAccept?.();
					} }
					isBusy={ props.isBusy }
				>
					{ props.acceptButtonText }
				</Button>
				<Button
					variant={ props.intent ? 'tertiary' : 'secondary' }
					isDestructive={ props.intent === 'remove' }
					onClick={ props.onDecline }
					disabled={ props.isBusy }
				>
					{ declineButtonText }
				</Button>
			</ButtonStack>
		</Stack>
	);
}

export function getFreeMonthOfferTitle(): string {
	return __( 'How about a free month?' );
}

export function getFreeMonthOfferText( planName: string ): string {
	return sprintf(
		/* translators: %(currentPlan)s is the name of the plan to which the customer is subscribed */
		__(
			'We get it – building a site takes time. But we’d love to see you stick around to build on what you started. How about a free month of your %(currentPlan)s plan subscription to continue building your site?'
		),
		{ currentPlan: planName }
	);
}

export function FreeMonthConsent( { purchase, ctaText }: { purchase: Purchase; ctaText: string } ) {
	const locale = useIntlLocale();
	const price = formatCurrency( purchase.price_integer, purchase.currency_code, {
		isSmallestUnit: true,
	} );
	// Add the month in UTC, like the server, so Jan 31 becomes Feb 28 in every time zone.
	const date = formatDate( addMonths( new TZDate( purchase.expiry_date, 'UTC' ), 1 ), locale, {
		dateStyle: 'long',
		timeZone: 'UTC',
	} );

	return (
		<p>
			{ createInterpolateElement(
				sprintf(
					/* translators: %(cta)s is the text of the button that accepts the offer, %(price)s is the monthly price, %(date)s is the date of the first charge */
					__(
						'By clicking “%(cta)s”, you agree to our <tosLink>Terms of Service</tosLink> and authorize us to charge your payment method %(price)s per month, starting %(date)s, until you cancel. <autoRenewalSupportPage>How your subscription works</autoRenewalSupportPage>.'
					),
					{ cta: ctaText, price, date }
				),
				{
					tosLink: (
						<Link
							openInNewTab
							href={ localizeUrl( 'https://automattic.com/tos/' ) }
							rel="noopener noreferrer"
							children={ undefined }
						/>
					),
					autoRenewalSupportPage: <InlineSupportLink supportContext="autorenewal" />,
				}
			) }
		</p>
	);
}

function getLiveChatUrl( type: string, purchase: Purchase ) {
	switch ( type ) {
		case 'live-chat:plans':
			return wpcomLink( `/purchases/subscriptions/${ purchase.site_slug }/${ purchase.ID }` );
		case 'live-chat:plugins':
			return wpcomLink( `/plugins/${ purchase.site_slug }` );
		case 'live-chat:themes':
			return wpcomLink( `/themes/${ purchase.site_slug }` );
		case 'live-chat:domains':
			return wpcomLink( `/domains/manage/${ purchase.site_slug }` );
	}

	return '';
}

type UpsellStepProps = {
	cancelBundledDomain?: boolean;
	cancellationReason?: string;
	cancellationInProgress?: boolean;
	closeDialog?: () => void;
	currencyCode: string;
	declineButtonText?: string;
	downgradePlan?: PlanProduct | null;
	includedDomainPurchase?: object;
	intent?: string;
	onClickFreeMonthOffer?: () => void;
	onDeclineUpsell?: () => void;
	plans: PlanProduct[];
	purchase: Purchase;
	recordEvent?: ( name: string, properties?: Record< string, unknown > ) => void;
	refundAmount?: number;
	upsell: string;
	willReenableAutoRenew?: boolean;
};

export default function UpsellStep( {
	upsell,
	purchase,
	currencyCode,
	cancellationInProgress,
	plans,
	...props
}: UpsellStepProps ) {
	const hasEnTranslation = useHasEnTranslation();
	const numberOfPluginsThemes = formatNumber( 50000 );
	const discountRate = 25;
	const couponCode = 'BIZRENEW25';
	const builtByURL = 'https://wordpress.com/website-design-service/?ref=wpcom-cancel-flow';
	const { refundAmount } = props;
	const { setSubject, setShowHelpCenter } = useHelpCenter();
	const businessPlan = plans?.find( ( plan ) => 'business-bundle' === plan.product_slug );
	const businessPlanName = businessPlan?.product_name ?? '';
	const personalPlan = plans?.find( ( plan ) => 'personal-bundle' === plan.product_slug );
	const personalPlanName = personalPlan?.product_name ?? '';
	const thePlan = plans?.find( ( plan ) => purchase.product_slug === plan.product_slug );
	const planName = thePlan?.product_name ?? '';

	useEffect( () => {
		if ( upsell ) {
			props.recordEvent?.( 'calypso_cancellation_solution_cards_view', {
				solution_ids: upsell,
				cancellation_reason: props.cancellationReason,
			} );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	const recordAcceptClick = () => {
		props.recordEvent?.( 'calypso_cancellation_solution_card_click', {
			solution_id: upsell,
			cancellation_reason: props.cancellationReason,
		} );
	};

	const onDecline = () => {
		props.recordEvent?.( 'calypso_cancellation_solution_cards_decline', {
			solution_ids: upsell,
			cancellation_reason: props.cancellationReason,
		} );
		props.onDeclineUpsell?.();
	};

	switch ( upsell ) {
		case 'live-chat:plans':
		case 'live-chat:plugins':
		case 'live-chat:themes':
		case 'live-chat:domains':
			return (
				<Upsell
					title={
						hasEnTranslation( 'Connect with our Happiness Engineers' )
							? __( 'Connect with our Happiness Engineers' )
							: __( 'Chat with a real person right now' )
					}
					acceptButtonText={
						hasEnTranslation( 'Connect with a Happiness Engineer' )
							? __( 'Connect with a Happiness Engineer' )
							: __( 'Let’s have a chat' )
					}
					onAccept={ () => {
						props.recordEvent?.( 'calypso_cancellation_upsell_step_live_chat_click', {
							type: upsell,
						} );
						window.location.href = getLiveChatUrl( upsell, purchase );
						const initialMessage =
							"User is contacting us from pre-cancellation form. Cancellation reason they've given: " +
							props.cancellationReason;
						setSubject( initialMessage );
						setShowHelpCenter( true );

						props.closeDialog?.();
					} }
					intent={ props.intent }
					declineButtonText={ props.declineButtonText }
					onAcceptClick={ recordAcceptClick }
					onDecline={ onDecline }
					isBusy={ cancellationInProgress }
				>
					{ hasEnTranslation(
						'If you’re feeling a bit stuck with your site, our expert <b>Happiness Engineers</b> are always ready to help. ' +
							'Whatever you’re struggling with - from customizing your design to sorting out your domain - they’ll listen, guide you, and get you the advice you need to make it happen.'
					)
						? createInterpolateElement(
								__(
									'If you’re feeling a bit stuck with your site, our expert <b>Happiness Engineers</b> are always ready to help. ' +
										'Whatever you’re struggling with - from customizing your design to sorting out your domain - they’ll listen, guide you, and get you the advice you need to make it happen.'
								),
								{
									b: <strong />,
								}
							)
						: createInterpolateElement(
								__(
									'If you’re feeling a bit stuck with your site, our expert <b>Happiness Engineers</b> are always ready to chat. ' +
										'Whatever you’re struggling with - from customizing your design to sorting out your domain - they’ll listen, guide you, and get you the advice you need to make it happen.'
								),
								{
									b: <strong />,
								}
							) }
				</Upsell>
			);
		case 'built-by':
			return (
				<Upsell
					title={ __( 'Let us build your site for you' ) }
					acceptButtonText={ __( 'Get help building my site' ) }
					onAccept={ () => {
						props.recordEvent?.( 'calypso_cancellation_upsell_step_buily_by_click' );
						window.location.replace( builtByURL );
					} }
					intent={ props.intent }
					declineButtonText={ props.declineButtonText }
					onAcceptClick={ recordAcceptClick }
					onDecline={ onDecline }
					isBusy={ cancellationInProgress }
				>
					{ __(
						'Building a website from scratch can be a lot of work. ' +
							'Our professional website design service can help you skip to a beautiful, finished website without all the hassle. ' +
							'No matter what you need - whether it’s a custom design or just a redesign - our pro design team can make it happen.'
					) }
				</Upsell>
			);
		case 'upgrade-atomic':
			return (
				<Upsell
					/* translators: %(numberOfPluginsThemes)s is number representing the count of plugins and themes */
					title={ sprintf( __( 'Go further with %(numberOfPluginsThemes)s plugins and themes' ), {
						numberOfPluginsThemes,
					} ) }
					/* translators: %(businessPlanName)s is the name of the business plan */
					acceptButtonText={ sprintf( __( 'I want the %(businessPlanName)s plan' ), {
						businessPlanName,
					} ) }
					acceptButtonUrl={ wpcomLink(
						`/checkout/${
							purchase.site_slug
						}/business?coupon=${ couponCode }&cancel_to=${ redirectToDashboardLink( {
							supportBackport: true,
						} ).replace( '/cancel', '' ) }`
					) }
					onAccept={ () => {
						props.recordEvent?.( 'calypso_cancellation_upgrade_at_step_upgrade_click' );
					} }
					intent={ props.intent }
					declineButtonText={ props.declineButtonText }
					onAcceptClick={ recordAcceptClick }
					onDecline={ onDecline }
					isBusy={ cancellationInProgress }
				>
					{ createInterpolateElement(
						sprintf(
							/* translators: %(numberOfPluginsThemes)s is a count of plugins and themes, %(businessPlanName)s is the name of the WordPress.com Business plan, %(discountRate)d%% is a discount percentage like 20% or 25% followed by an escaped percentage sign %%, %(couponCode)s is a discount coupon code */
							__(
								'Did you know that you can now use over %(numberOfPluginsThemes)s third-party plugins and themes on the WordPress.com %(businessPlanName)s plan? Whatever feature or design you want to add to your site, you’ll find a plugin or theme to get you there. Claim a %(discountRate)d%% discount when you renew your %(businessPlanName)s plan today – <b>just enter the code %(couponCode)s at checkout.</b>'
							),
							{
								numberOfPluginsThemes,
								discountRate,
								couponCode,
								businessPlanName,
							}
						),
						{ b: <strong /> }
					) }
				</Upsell>
			);
		case 'downgrade-monthly':
			return (
				<Upsell
					title={ __( 'Switch to flexible monthly payments' ) }
					acceptButtonText={ __( 'Switch to monthly payments' ) }
					acceptButtonUrl={ getCancelFlowPlanChangeUrl( purchase, 'downgrade-monthly' ) }
					intent={ props.intent }
					declineButtonText={ props.declineButtonText }
					onAcceptClick={ recordAcceptClick }
					onDecline={ onDecline }
					isBusy={ cancellationInProgress }
				>
					<>
						{ sprintf(
							/* translators: %(planCost)s is a monetary amount in the form of a cost */
							__(
								'By switching to monthly payments, you will keep most of the features for %(planCost)s per month.'
							),
							{
								planCost: formatCurrency(
									props.downgradePlan?.raw_price_integer ?? 0,
									currencyCode,
									{
										isSmallestUnit: true,
									}
								),
							}
						) }{ ' ' }
						{ props.cancelBundledDomain &&
							props.includedDomainPurchase &&
							__(
								'You will lose your free domain registration since that feature is only included in annual/biannual plans.'
							) }
						{ refundAmount ? <br /> : null }
						{ refundAmount
							? sprintf(
									/* translators: %(refundAmount)s is a monetary amount in the form of a refund */
									__(
										'You can downgrade immediately and get a partial refund of %(refundAmount)s.'
									),
									{
										refundAmount: formatCurrency( refundAmount, currencyCode ),
									}
								)
							: null }
					</>
				</Upsell>
			);
		case 'downgrade-personal':
			return (
				<Upsell
					title={ __( 'Switch to a more affordable plan' ) }
					/* translators: %(plan)s is WordPress.com Personal or another plan */
					acceptButtonText={ sprintf( __( 'Switch to the %(plan)s plan' ), {
						plan: personalPlanName,
					} ) }
					acceptButtonUrl={ getCancelFlowPlanChangeUrl( purchase, 'downgrade-personal' ) }
					intent={ props.intent }
					declineButtonText={ props.declineButtonText }
					onAcceptClick={ recordAcceptClick }
					onDecline={ onDecline }
					isBusy={ cancellationInProgress }
				>
					<>
						{ sprintf(
							/* translators: %(plan)s is WordPress.com Personal or another plan */
							__(
								'%(plan)s still gives you access to fast support, removal of ads, and more — and for 50%% of the cost of your current plan.'
							),
							{ plan: personalPlanName }
						) }{ ' ' }
						{ refundAmount
							? sprintf(
									/* translators: %(amount)s is a monetary amount in the form of a refund */
									__(
										'You can downgrade and get a partial refund of %(amount)s or continue to the next step and cancel the plan.'
									),
									{
										amount: formatCurrency( refundAmount, currencyCode ),
									}
								)
							: null }
					</>
				</Upsell>
			);
		case 'free-month-offer':
			return (
				<Upsell
					title={ getFreeMonthOfferTitle() }
					acceptButtonText={ __( 'Get a free month' ) }
					onAccept={ () => props.onClickFreeMonthOffer?.() }
					intent={ props.intent }
					declineButtonText={ props.declineButtonText }
					onAcceptClick={ recordAcceptClick }
					onDecline={ onDecline }
					isBusy={ cancellationInProgress }
				>
					{ getFreeMonthOfferText( planName ) }
					{ props.willReenableAutoRenew && (
						<FreeMonthConsent purchase={ purchase } ctaText={ __( 'Get a free month' ) } />
					) }
				</Upsell>
			);
	}

	return null;
}
