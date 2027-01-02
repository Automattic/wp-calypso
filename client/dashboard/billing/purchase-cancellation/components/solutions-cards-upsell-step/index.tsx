import { PersonalPlans, SubscriptionBillPeriod } from '@automattic/api-core';
import { browserLocation } from '@automattic/calypso-url';
import { englishLocales, localizeUrl, useHasEnTranslation } from '@automattic/i18n-utils';
// eslint-disable-next-line no-restricted-imports -- Zendesk eligibility gate for speak-with-support intervention
import { useCanConnectToZendeskMessaging } from '@automattic/zendesk-client';
import { Button, Icon, Spinner, type IconType } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import {
	brush,
	calendar,
	comment,
	commentAuthorAvatar,
	commentContent,
	globe,
	people,
	percent,
	postList,
	reusableBlock,
	search,
	shipping,
	trendingUp,
	upload,
} from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { addQueryArgs } from '@wordpress/url';
import clsx from 'clsx';
import * as React from 'react';
import { useEffect, useState } from 'react';
import { useHelpCenter } from '../../../../app/help-center';
import { useLocaleSlug } from '../../../../app/locale';
import { ButtonStack } from '../../../../components/button-stack';
import DashboardSummaryButton from '../../../../components/summary-button';
import { SummaryButtonList } from '../../../../components/summary-button-list';
import { dashboardLink, wpcomLink } from '../../../../utils/link';
import { CANCEL_FLOW_TYPE, type CancelFlowType } from '../../../../utils/purchase';
import { getPurchaseSettingsUrl, getPurchasesListUrl } from '../../../../utils/site-url';
import { getCancelFlowPlanChangeUrl } from '../../utils/get-cancel-flow-plan-change-url';
import {
	getSolutionsForReason,
	PRICE_MOTIVATED_REASONS,
} from '../../utils/get-solutions-for-reason';
import { FreeMonthConsent, getFreeMonthOfferText, getFreeMonthOfferTitle } from '../upsell-step';
import type { PlanProduct, Purchase } from '@automattic/api-core';

import './style.scss';

const BUILT_BY_URL = wpcomLink( '/website-design-service/?ref=wpcom-cancel-flow' );
const BOOK_EXPERT_SESSION_URL = 'https://savvycal.com/CustomerExperience/WordPress-Onboarding';
const RENEW_COUPON = 'CANRENEW25OFF';

const CARD_ICONS: Record< string, IconType > = {
	'change-plan': reusableBlock,
	'switch-to-monthly': calendar,
	'switch-to-yearly': calendar,
	'speak-with-support': comment,
	'renew-now-pay-less': percent,
	'built-by': people,
	'ask-ai-assistant': commentContent,
	'upgrade-for-full-access': upload,
	'get-theme-addon': brush,
	'find-guides': postList,
	'make-site-faster': trendingUp,
	'use-migration-tools': shipping,
	'use-domain-guide': globe,
	'explore-domain-options': search,
	'book-expert-session': commentAuthorAvatar,
	'connect-ai-assistant': commentAuthorAvatar,
	'free-month-offer': calendar,
};

function getDecorationForCard( cardId: string ) {
	const icon = CARD_ICONS[ cardId ];
	if ( ! icon ) {
		return undefined;
	}
	return <Icon icon={ icon } size={ 24 } />;
}

function FreeMonthConfirm( {
	id,
	purchase,
	onConfirm,
	isBusy,
}: {
	id: string;
	purchase: Purchase;
	onConfirm?: () => void;
	isBusy?: boolean;
} ) {
	return (
		<Stack
			id={ id }
			direction="column"
			gap="lg"
			className="cancel-purchase-form__free-month-confirm"
		>
			<FreeMonthConsent purchase={ purchase } ctaText={ __( 'Get a free month' ) } />
			<ButtonStack justify="flex-start">
				<Button
					__next40pxDefaultSize
					variant="primary"
					onClick={ onConfirm }
					disabled={ isBusy }
					isBusy={ isBusy }
				>
					{ __( 'Get a free month' ) }
				</Button>
			</ButtonStack>
		</Stack>
	);
}

function isAnnualOrLongerPlan( purchase: Purchase ): boolean {
	return (
		purchase.bill_period_days === SubscriptionBillPeriod.PLAN_ANNUAL_PERIOD ||
		purchase.bill_period_days === SubscriptionBillPeriod.PLAN_BIENNIAL_PERIOD ||
		purchase.bill_period_days === SubscriptionBillPeriod.PLAN_TRIENNIAL_PERIOD
	);
}

const SUPPORT_GUIDES_URL = localizeUrl( wpcomLink( '/support/' ) );
const SITE_SPEED_URL = localizeUrl( wpcomLink( '/support/site-speed/' ) );
const SITE_MIGRATION_URL = localizeUrl( wpcomLink( '/support/site-migration/' ) );
const DOMAIN_GUIDE_URL = localizeUrl( wpcomLink( '/support/domains/' ) );

function getCardHref(
	cardId: string,
	changePlanUrl: string,
	changePlanCardUrl: string,
	switchToMonthlyUrl: string,
	renewNowUrl: string,
	subscriptionsUrl: string | undefined,
	siteSlug: string,
	yearlyPlanUrl?: string
): string | undefined {
	if ( cardId === 'change-plan' ) {
		return changePlanCardUrl;
	}
	if ( cardId === 'switch-to-monthly' ) {
		return switchToMonthlyUrl;
	}
	if ( cardId === 'upgrade-for-full-access' ) {
		return changePlanUrl;
	}
	if ( cardId === 'renew-now-pay-less' ) {
		return renewNowUrl;
	}
	if ( cardId === 'built-by' ) {
		return BUILT_BY_URL;
	}
	if ( cardId === 'get-theme-addon' ) {
		return changePlanUrl;
	}
	if ( cardId === 'find-guides' ) {
		return SUPPORT_GUIDES_URL;
	}
	if ( cardId === 'book-expert-session' ) {
		return BOOK_EXPERT_SESSION_URL;
	}
	if ( cardId === 'connect-ai-assistant' ) {
		return dashboardLink( `/sites/${ siteSlug }/settings/ai-tools` );
	}
	if ( cardId === 'make-site-faster' ) {
		return SITE_SPEED_URL;
	}
	if ( cardId === 'use-migration-tools' ) {
		return SITE_MIGRATION_URL;
	}
	if ( cardId === 'use-domain-guide' ) {
		return DOMAIN_GUIDE_URL;
	}
	if ( cardId === 'explore-domain-options' ) {
		return dashboardLink( `/sites/${ siteSlug }/domains` );
	}
	if ( cardId === 'switch-to-yearly' ) {
		return yearlyPlanUrl;
	}
	return undefined;
}

function getCardOnClick(
	cardId: string,
	hasAction: boolean,
	handleCardAction: ( id: string ) => void
): ( ( e: React.MouseEvent ) => void ) | ( () => void ) | undefined {
	const navCardIds = [
		'built-by',
		'change-plan',
		'renew-now-pay-less',
		'switch-to-monthly',
		'switch-to-yearly',
		'upgrade-for-full-access',
		'get-theme-addon',
		'find-guides',
		'make-site-faster',
		'use-migration-tools',
		'use-domain-guide',
		'explore-domain-options',
		'book-expert-session',
		'connect-ai-assistant',
	];
	if ( navCardIds.includes( cardId ) ) {
		return ( e: React.MouseEvent ) => {
			e.preventDefault();
			handleCardAction( cardId );
		};
	}
	if ( hasAction ) {
		return () => handleCardAction( cardId );
	}
	return undefined;
}

function getCardTitle( cardId: string ): string {
	switch ( cardId ) {
		case 'change-plan':
			return __( 'Switch to a different plan' );
		case 'renew-now-pay-less':
			return __( 'Renew now and pay less' );
		case 'switch-to-monthly':
			return __( 'Switch to monthly payments' );
		case 'switch-to-yearly':
			return __( 'Switch to yearly billing' );
		case 'speak-with-support':
			return __( 'Speak with our support team' );
		case 'built-by':
			return __( 'Let us build for you' );
		case 'ask-ai-assistant':
			return __( 'Ask WordPress Agent' );
		case 'upgrade-for-full-access':
			return __( 'Pick another paid plan for access to more features' );
		case 'get-theme-addon':
			return __( 'Change your plan' );
		case 'find-guides':
			return __( 'Find easy step-by-step guides' );
		case 'book-expert-session':
			return __( 'Book a 1:1 session' );
		case 'connect-ai-assistant':
			return __( 'Connect your AI tool to this site' );
		case 'make-site-faster':
			return __( 'Make your site faster' );
		case 'use-migration-tools':
			return __( 'Use our migration tools' );
		case 'use-domain-guide':
			return __( 'Use our domain guide' );
		case 'explore-domain-options':
			return __( 'Explore more domain options' );
		case 'free-month-offer':
			return getFreeMonthOfferTitle();
		default:
			return '';
	}
}

function getCardsListTitle(
	intent: string | undefined,
	flowType: CancelFlowType | undefined,
	isSingleCard: boolean,
	hasEnTranslation: ( single: string ) => boolean
): string {
	// Intent wins over flowType, as in getDisplayVariant().
	const isRemoval = intent === 'remove' || ( ! intent && flowType === CANCEL_FLOW_TYPE.REMOVE );
	const isCancelled = intent === 'cancel' || intent === 'auto-renew';

	if ( isSingleCard ) {
		if ( isRemoval && hasEnTranslation( 'Before you remove your plan, here’s an idea:' ) ) {
			return __( 'Before you remove your plan, here’s an idea:' );
		}
		if ( isCancelled && hasEnTranslation( 'Not ready to let your plan go? Here’s an idea:' ) ) {
			return __( 'Not ready to let your plan go? Here’s an idea:' );
		}
		return __( "Before you cancel, here's an idea:" );
	}
	if (
		isRemoval &&
		hasEnTranslation( 'Before you remove your plan, here are a few ways to keep building:' )
	) {
		return __( 'Before you remove your plan, here are a few ways to keep building:' );
	}
	if ( isCancelled && hasEnTranslation( 'Not ready to let your plan go? A few options:' ) ) {
		return __( 'Not ready to let your plan go? A few options:' );
	}
	return __( 'Before canceling, you can consider these options:' );
}

function getCardDescription( cardId: string, planName: string ): string {
	switch ( cardId ) {
		case 'change-plan':
			return __( 'You can change to a plan with the features and pricing that work for you.' );
		case 'renew-now-pay-less':
			// eslint-disable-next-line @wordpress/i18n-translator-comments -- "% d" is a literal percent, not a sprintf placeholder.
			return __( 'Get an exclusive 25% discount automatically applied at checkout.' );
		case 'switch-to-monthly':
			return __( 'Keep things flexible with monthly billing.' );
		case 'switch-to-yearly':
			return __( 'Pay less over time by switching to an annual plan.' );
		case 'speak-with-support':
			return __( "We're here to answer any of your questions." );
		case 'built-by':
			return __( 'Our team can build your site so you can focus on what matters.' );
		case 'ask-ai-assistant':
			return __( 'Use WordPress Agent to quickly find solutions.' );
		case 'upgrade-for-full-access':
			return __( 'Get the business plan to access all available plugins and themes.' );
		case 'get-theme-addon':
			return __( 'Unlock premium themes on another plan.' );
		case 'find-guides':
			return __( 'Browse our guides and get back on track quickly.' );
		case 'book-expert-session':
			return __( 'Get hands-on help from a WordPress.com expert.' );
		case 'connect-ai-assistant':
			return __(
				'Connect ChatGPT, Claude, or another AI tool with our MCP, then ask it to edit, design, and handle everyday site tasks.'
			);
		case 'make-site-faster':
			return __( 'Run our free speed test and get personalized recommendations.' );
		case 'use-migration-tools':
			return __( 'Expert assistance or seamless importers for quick moves.' );
		case 'use-domain-guide':
			return __( 'Follow our simple guide to get connected quickly.' );
		case 'explore-domain-options':
			return __( "Our search tool finds great alternatives you'll love." );
		case 'free-month-offer':
			return getFreeMonthOfferText( planName );
		default:
			return '';
	}
}

type SolutionsCardsUpsellStepProps = {
	cancellationReason?: string;
	cancellationInProgress?: boolean;
	closeDialog?: () => void;
	flowType?: CancelFlowType;
	intent?: string;
	onClickFreeMonthOffer?: () => void;
	onDeclineUpsell?: () => void;
	plans?: PlanProduct[];
	purchase: Purchase;
	recordEvent?: ( name: string, properties?: Record< string, unknown > ) => void;
	showFreeMonthOffer?: boolean;
	willReenableAutoRenew?: boolean;
	yearlyPlanSlug?: string;
};

export default function SolutionsCardsUpsellStep( {
	cancellationReason = '',
	cancellationInProgress,
	closeDialog,
	flowType,
	intent,
	onClickFreeMonthOffer,
	onDeclineUpsell,
	plans,
	purchase,
	recordEvent,
	showFreeMonthOffer,
	willReenableAutoRenew,
	yearlyPlanSlug,
}: SolutionsCardsUpsellStepProps ) {
	const [ isFreeMonthConfirmOpen, setIsFreeMonthConfirmOpen ] = useState( false );
	const freeMonthConfirmId = useInstanceId( SolutionsCardsUpsellStep, 'free-month-confirm' );
	const reasonSolutions = getSolutionsForReason( cancellationReason );
	const solutions =
		showFreeMonthOffer && reasonSolutions
			? [ { id: 'free-month-offer' }, ...reasonSolutions ]
			: reasonSolutions;
	const planName =
		plans?.find( ( plan ) => purchase.product_slug === plan.product_slug )?.product_name ?? '';
	const { setNewMessagingChat, setOpenOdieWithContext } = useHelpCenter();
	const { data: canConnectToZendeskMessaging } = useCanConnectToZendeskMessaging();
	const localeSlug = useLocaleSlug();
	const hasEnTranslation = useHasEnTranslation();

	const showSwitchToMonthly = isAnnualOrLongerPlan( purchase );

	const hideChangePlan =
		( PersonalPlans as readonly string[] ).includes( purchase.product_slug ) &&
		PRICE_MOTIVATED_REASONS.has( cancellationReason );

	const showSwitchToYearly = ! isAnnualOrLongerPlan( purchase ) && !! yearlyPlanSlug;

	const isEnglish = englishLocales.includes( localeSlug );

	const filteredSolutions = solutions?.filter( ( card ) => {
		if ( card.id === 'switch-to-monthly' && ! showSwitchToMonthly ) {
			return false;
		}
		if ( card.id === 'switch-to-yearly' && ! showSwitchToYearly ) {
			return false;
		}
		if ( card.id === 'change-plan' && hideChangePlan ) {
			return false;
		}
		if ( card.id === 'book-expert-session' && ! isEnglish ) {
			return false;
		}
		return true;
	} );

	useEffect( () => {
		if ( filteredSolutions?.length ) {
			recordEvent?.( 'calypso_cancellation_solution_cards_view', {
				solution_ids: filteredSolutions.map( ( card ) => card.id ).join( ',' ),
				cancellation_reason: cancellationReason,
			} );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	if ( ! filteredSolutions?.length ) {
		return null;
	}

	const changePlanUrl = wpcomLink( `/plans/${ purchase.site_slug }` );
	const changePlanCardUrl = getCancelFlowPlanChangeUrl( purchase, 'change-plan' );
	const switchToMonthlyUrl = getCancelFlowPlanChangeUrl( purchase, 'switch-to-monthly' );
	const purchaseSettingsUrl = getPurchaseSettingsUrl( purchase );
	const renewNowUrl = addQueryArgs(
		wpcomLink(
			`/checkout/${ purchase.site_slug }/${ purchase.product_slug }?coupon=${ RENEW_COUPON }`
		),
		{ redirect_to: purchaseSettingsUrl, cancel_to: purchaseSettingsUrl }
	);
	const subscriptionsUrl = wpcomLink(
		`/purchases/subscriptions/${ purchase.site_slug }/${ purchase.ID }`
	);
	const yearlyPlanUrl = yearlyPlanSlug
		? addQueryArgs( wpcomLink( `/checkout/${ purchase.site_slug }/${ yearlyPlanSlug }` ), {
				redirect_to: getPurchasesListUrl( purchase ),
				cancel_to: purchaseSettingsUrl,
			} )
		: undefined;

	const handleCardAction = ( solutionId: string ) => {
		recordEvent?.( 'calypso_cancellation_solution_card_click', {
			solution_id: solutionId,
			cancellation_reason: cancellationReason,
		} );

		switch ( solutionId ) {
			case 'change-plan':
				browserLocation.assign( changePlanCardUrl );
				break;
			case 'upgrade-for-full-access':
				browserLocation.assign( changePlanUrl );
				break;
			case 'renew-now-pay-less':
				browserLocation.assign( renewNowUrl );
				break;
			case 'switch-to-monthly':
				browserLocation.assign( switchToMonthlyUrl );
				break;
			case 'switch-to-yearly':
				if ( yearlyPlanUrl ) {
					browserLocation.assign( yearlyPlanUrl );
				}
				break;
			case 'speak-with-support': {
				const initialMessage =
					"User is contacting us from pre-cancellation form. Cancellation reason they've given: " +
					cancellationReason;
				if ( canConnectToZendeskMessaging ) {
					setNewMessagingChat( {
						initialMessage,
						siteUrl: purchase.site_slug,
						siteId: String( purchase.blog_id ),
					} );
				} else {
					setOpenOdieWithContext( {
						initialMessage,
						siteUrl: purchase.site_slug,
						siteId: String( purchase.blog_id ),
					} );
				}
				break;
			}
			case 'built-by':
				browserLocation.replace( BUILT_BY_URL );
				break;
			case 'get-theme-addon':
				browserLocation.assign( changePlanUrl );
				break;
			case 'find-guides':
				window.open( SUPPORT_GUIDES_URL, '_blank' );
				break;
			case 'book-expert-session':
				window.open( BOOK_EXPERT_SESSION_URL, '_blank' );
				break;
			case 'connect-ai-assistant':
				window.open(
					dashboardLink( `/sites/${ purchase.site_slug }/settings/ai-tools` ),
					'_blank'
				);
				break;
			case 'make-site-faster':
				window.open( SITE_SPEED_URL, '_blank' );
				break;
			case 'use-migration-tools':
				window.open( SITE_MIGRATION_URL, '_blank' );
				break;
			case 'use-domain-guide':
				window.open( DOMAIN_GUIDE_URL, '_blank' );
				break;
			case 'explore-domain-options':
				browserLocation.assign( dashboardLink( `/sites/${ purchase.site_slug }/domains` ) );
				break;
			case 'free-month-offer':
				if ( willReenableAutoRenew ) {
					setIsFreeMonthConfirmOpen( ( isOpen ) => ! isOpen );
				} else {
					onClickFreeMonthOffer?.();
				}
				break;
			case 'ask-ai-assistant': {
				const initialMessage =
					"User is contacting from pre-cancellation form. Cancellation reason they've given: " +
					cancellationReason;
				setOpenOdieWithContext( {
					initialMessage,
					section: 'pre-cancellation-upsell',
					siteId: purchase.blog_id,
				} );
				closeDialog?.();
				break;
			}
			default:
				break;
		}
	};

	return (
		<Stack direction="column" gap="xl">
			<SummaryButtonList
				title={ getCardsListTitle(
					intent,
					flowType,
					filteredSolutions.length === 1,
					hasEnTranslation
				) }
				density="medium-low"
				actions={ cancellationInProgress ? <Spinner /> : undefined }
			>
				{ filteredSolutions.flatMap( ( card ) => {
					const hasAction = Boolean(
						card.id === 'speak-with-support' ||
						card.id === 'ask-ai-assistant' ||
						card.id === 'built-by' ||
						card.id === 'change-plan' ||
						card.id === 'renew-now-pay-less' ||
						card.id === 'switch-to-monthly' ||
						card.id === 'switch-to-yearly' ||
						card.id === 'upgrade-for-full-access' ||
						card.id === 'get-theme-addon' ||
						card.id === 'find-guides' ||
						card.id === 'make-site-faster' ||
						card.id === 'use-migration-tools' ||
						card.id === 'use-domain-guide' ||
						card.id === 'explore-domain-options' ||
						card.id === 'book-expert-session' ||
						card.id === 'connect-ai-assistant' ||
						card.id === 'free-month-offer'
					);
					const href = getCardHref(
						card.id,
						changePlanUrl,
						changePlanCardUrl,
						switchToMonthlyUrl,
						renewNowUrl,
						subscriptionsUrl,
						purchase.site_slug,
						yearlyPlanUrl
					);
					const onClick = getCardOnClick( card.id, hasAction, handleCardAction );
					const title = getCardTitle( card.id );
					const hasConfirm = card.id === 'free-month-offer' && willReenableAutoRenew;
					const isConfirmOpen = hasConfirm && isFreeMonthConfirmOpen;

					return [
						<DashboardSummaryButton
							key={ card.id }
							className={ clsx( 'cancel-purchase-form__solution-card', {
								'is-confirm-open': isConfirmOpen,
							} ) }
							title={ title }
							description={ getCardDescription( card.id, planName ) }
							decoration={ getDecorationForCard( card.id ) }
							href={ href }
							onClick={ onClick }
							showArrow={ hasAction }
							disabled={ cancellationInProgress }
							aria-expanded={ hasConfirm ? isConfirmOpen : undefined }
							aria-controls={ hasConfirm ? freeMonthConfirmId : undefined }
						/>,
						isConfirmOpen ? (
							<FreeMonthConfirm
								key={ `${ card.id }-confirm` }
								id={ freeMonthConfirmId }
								purchase={ purchase }
								onConfirm={ onClickFreeMonthOffer }
								isBusy={ cancellationInProgress }
							/>
						) : null,
					];
				} ) }
			</SummaryButtonList>
			<ButtonStack justify="flex-start">
				<Button
					variant="tertiary"
					isDestructive={ intent === 'remove' }
					onClick={ () => {
						recordEvent?.( 'calypso_cancellation_solution_cards_decline', {
							solution_ids: filteredSolutions.map( ( card ) => card.id ).join( ',' ),
							cancellation_reason: cancellationReason,
						} );
						onDeclineUpsell?.();
					} }
					disabled={ cancellationInProgress }
				>
					{ intent === 'remove' ? __( 'No thanks, continue removal' ) : __( 'No, thanks' ) }
				</Button>
			</ButtonStack>
		</Stack>
	);
}
