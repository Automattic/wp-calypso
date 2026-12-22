import { isEnabled } from '@automattic/calypso-config';
import {
	isYearly,
	isJetpackPurchasableItem,
	isMonthlyProduct,
	isBiennially,
	isTriennially,
} from '@automattic/calypso-products';
import { useStripe } from '@automattic/calypso-stripe';
import colorStudio from '@automattic/color-studio';
import { Gridicon, MaterialIcon } from '@automattic/components';
import {
	Button,
	CheckoutStep,
	CheckoutStepGroup,
	CheckoutStepBody,
	createCheckoutStepGroupStore,
	useFormStatus,
	useIsStepActive,
	useIsStepComplete,
	CheckoutErrorBoundary,
	CheckoutFormSubmit,
	PaymentMethodStep,
	PAYMENT_METHOD_STEP_ID,
	FormStatus,
	usePaymentMethod,
	useTransactionStatus,
	TransactionStatus,
} from '@automattic/composite-checkout';
import { formatCurrency } from '@automattic/number-formatters';
import { ONBOARDING_FLOW, Step } from '@automattic/onboarding';
import { useShoppingCart } from '@automattic/shopping-cart';
import {
	styled,
	joinClasses,
	getContactDetailsType,
	ContactDetailsType,
	RestorableProductsProvider,
	translateCheckoutPaymentMethodToWpcomPaymentMethod,
} from '@automattic/wpcom-checkout';
import { css, keyframes } from '@emotion/react';
import { useViewportMatch } from '@wordpress/compose';
import clsx from 'clsx';
import debugFactory from 'debug';
import { useTranslate } from 'i18n-calypso';
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	type JSX,
	type PropsWithChildren,
	type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useBlackboxProtection } from 'calypso/blocks/login/use-blackbox-protection';
import InlineSupportLink from 'calypso/components/inline-support-link';
import Loading from 'calypso/components/loading';
import { ONBOARDING_STEPPER_TOTAL } from 'calypso/landing/stepper/declarative-flow/flows/onboarding/step-counter-config';
import { OnboardingProgress } from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/components/onboarding-progress';
import { useShowOnboardingProgress } from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/components/onboarding-progress/use-show-onboarding-progress';
import BodySectionCssClass from 'calypso/layout/body-section-css-class';
import { useInitialIsInStepContainerV2FlowContext } from 'calypso/layout/utils';
import isAkismetCheckout from 'calypso/lib/akismet/is-akismet-checkout';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import {
	hasGoogleApps,
	hasDomainRegistration,
	hasTransferProduct,
	hasDIFMProduct,
	hasDIFMOfferPlan,
	has100YearPlan as cartHas100YearPlan,
	ObjectWithProducts,
	hasPlan,
} from 'calypso/lib/cart-values/cart-items';
import { getGoogleMailServiceFamily } from 'calypso/lib/gsuite';
import isJetpackCheckout from 'calypso/lib/jetpack/is-jetpack-checkout';
import { isWcMobileApp } from 'calypso/lib/mobile-app';
import { PerformanceTrackerStop } from 'calypso/lib/performance-tracking';
import { usePresalesChat } from 'calypso/lib/presales-chat';
import { areVatDetailsSame } from 'calypso/me/purchases/vat-info/are-vat-details-same';
import useVatDetails from 'calypso/me/purchases/vat-info/use-vat-details';
import { CheckoutOrderBanner } from 'calypso/my-sites/checkout/src/components/checkout-order-banner';
import {
	useCheckoutCartKey,
	useCheckoutLeave,
	useCheckoutNotices,
	useCheckoutReturnUrls,
	useCheckoutSignupFlow,
	useCheckoutSiteId,
} from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import {
	SubmitButtonSlotContext,
	useSubmitButtonSlot,
} from 'calypso/my-sites/checkout/src/lib/submit-button-slot';
import { prepareDomainContactValidationRequest } from 'calypso/my-sites/checkout/src/types/wpcom-store-state';
import SitePreview from 'calypso/my-sites/customer-home/cards/features/site-preview';
import useOneDollarOfferTrack from 'calypso/my-sites/plans/hooks/use-onedollar-offer-track';
import { useUpdateCachedContactDetails } from '../hooks/use-cached-contact-details';
import { useCheckoutHelpCenter } from '../hooks/use-checkout-help-center';
import { siteHasPaidPlan, useCheckoutSite } from '../hooks/use-checkout-site';
import useCouponFieldState from '../hooks/use-coupon-field-state';
import useRecordApplePayOffered from '../hooks/use-record-apple-pay-offered';
import useSiteDomains from '../hooks/use-site-domains';
import {
	contactDetailsActions,
	contactStepCompletingStore,
	termPickPendingStore,
	useContactDetails,
	vatDetailsInFormStore,
	wpcomGiftDetailsStore,
} from '../lib/checkout-stores';
import { validateContactDetails } from '../lib/contact-validation';
import { hasWpcomGiftProduct } from '../lib/has-wpcom-gift-product';
import {
	getCartLocationFromContactDetails,
	updateCartContactDetailsForCheckout,
} from '../lib/update-cart-contact-details-for-checkout';
import { useValueStore } from '../lib/value-store';
import { getWpcomGiftDetailsErrors } from '../lib/wpcom-gift-details';
import { CheckoutMoneyBackGuarantee } from './CheckoutMoneyBackGuarantee';
import AcceptTermsOfServiceCheckbox from './accept-terms-of-service-checkbox';
import ApplePayBillingFirst from './apple-pay-billing-first';
import badge14Src from './assets/icons/badge-14.svg';
import badge7Src from './assets/icons/badge-7.svg';
import badgeGenericSrc from './assets/icons/badge-generic.svg';
import badgeSecurity from './assets/icons/security.svg';
import CheckoutNextSteps from './checkout-next-steps';
import CheckoutPayButtonFooter from './checkout-pay-button-footer';
import {
	CartCards,
	getCheckoutRedesignClassName,
	getCheckoutRedesignIdeas,
	PaymentErrorRecovery,
	OrderOneLine,
	PayBarTotal,
	PayInSummary,
	PaymentTabs,
	OrderReceipt,
	ORDER_STEP_ID,
	PinnedTotals,
	StepScreenAction,
	StepTracker,
	SummaryCoupon,
	SummaryPay,
	SummaryRows,
	SignupLoadingForm,
	SignupLoadingSummary,
	SummaryTotals,
	useCheckoutRedesignIdeas,
	useStepScreens,
	WalletDetailsFirst,
	Reveal,
	useCartLocationFromForm,
	TotalChangedNotice,
	totalChangedStore,
	didPayChangeTotal,
	recordCartTaxSource,
} from './checkout-redesign';
import { CheckoutSidebarPlanUpsell } from './checkout-sidebar-plan-upsell';
import DIFMOfferRequestNotice from './difm-offer-request-notice';
import { EmptyCart, shouldShowEmptyCartPage } from './empty-cart';
import JetpackAkismetCheckoutSidebarPlanUpsell from './jetpack-akismet-checkout-sidebar-plan-upsell';
import { LeaveCheckoutModal, useCheckoutLeaveModal } from './leave-checkout-modal';
import { ManualRenewalAutoRenewCheckbox } from './manual-renewal-auto-renew-checkbox';
import { NonRenewableDomain, SearchForNewDomainButton } from './non-renewable-domain';
import BeforeSubmitCheckoutHeader from './payment-method-step';
import { PaymentMethodFilter } from './payment-methods-filter';
import SecondaryCartPromotions from './secondary-cart-promotions';
import WPCheckoutOrderReview, { CouponFieldArea } from './wp-checkout-order-review';
import {
	LoadingCheckoutSummaryFeaturesList,
	WPCheckoutOrderSummary,
} from './wp-checkout-order-summary';
import WPContactForm from './wp-contact-form';
import WPContactFormSummary from './wp-contact-form-summary';
import { WpcomGiftDetailsForm, WpcomGiftDetailsSummary } from './wpcom-gift-details-form';
import WpcomGiftNextSteps from './wpcom-gift-next-steps';
import { LogInToCorrectAccountButton, WrongAccountRenewal } from './wrong-account-renewal';
import type { StepScreens, CheckoutRedesignVariant, ContactTotalChange } from './checkout-redesign';
import type { RemoveCheckoutItem } from '../hooks/use-remove-from-cart-and-redirect';
import type { PreviewSite } from './claim-preview/use-preview-site';
import type { OnChangeItemVariant } from './item-variation-picker';
import type {
	CheckoutPageErrorCallback,
	StepChangedCallback,
	PaymentMethod,
} from '@automattic/composite-checkout';
import type { MinimalRequestCartProduct, ResponseCart } from '@automattic/shopping-cart';
import type { CountryListItem } from '@automattic/wpcom-checkout';
import type { TranslateResult } from 'i18n-calypso';

const debug = debugFactory( 'calypso:wp-checkout' );

// This will make converting to TS less noisy. The order of components can be reorganized later
/* eslint-disable @typescript-eslint/no-use-before-define */
const LoadingSidebar = styled.div`
	display: none;
	width: 100%;

	@media ( ${ ( props ) => props.theme.breakpoints.desktopUp } ) {
		display: block;
		box-sizing: border-box;
		max-width: 288px;
		margin-top: 46px;
	}
`;

const pulse = keyframes`
	0% { opacity: 1; }

	70% { opacity: 0.25; }

	100% { opacity: 1; }
`;

const LoadingFooter = styled.div`
	margin-top: 20px;
	padding-top: 20px;
	display: flex;
	justify-content: space-between;
	border-top: 1px solid ${ ( props ) => props.theme.colors.borderColorLight };
`;

interface LoadingContainerProps {
	width?: string;
	height?: string;
}

const SideBarLoadingCopy = styled.div< LoadingContainerProps >`
	font-size: 14px;
	content: '';
	background: ${ ( props ) => props.theme.colors.borderColorLight };
	color: ${ ( props ) => props.theme.colors.borderColorLight };
	padding: 0;
	animation: ${ pulse } 1.5s ease-in-out infinite;
	width: ${ ( props ) => props.width ?? 'inherit' };
	height: ${ ( props ) => props.height ?? '16px' };
`;

const ContactDetailsFormDescription = styled.p`
	font-size: 14px;
	color: ${ ( props ) => props.theme.colors.textColor };
	margin: 0 0 16px;
`;

function ConditionalContactDetailsMessage( {
	contactDetailsType,
}: {
	contactDetailsType: ContactDetailsType;
} ) {
	const translate = useTranslate();
	const { hasRedesignCopy } = useCheckoutRedesignIdeas();
	if ( contactDetailsType !== 'domain' ) {
		return null;
	}
	if ( hasRedesignCopy ) {
		return (
			<ContactDetailsFormDescription className="checkout-redesign-contact-note">
				{ translate(
					'Needed to register your domain. Privacy protection keeps it out of the public record.'
				) }
			</ContactDetailsFormDescription>
		);
	}
	return (
		<ContactDetailsFormDescription>
			{ translate(
				'Registering a domain name requires valid contact information. Privacy Protection is included for all eligible domains to protect your personal information.'
			) }{ ' ' }
			<InlineSupportLink
				supportContext="domain-contact-information-requirements"
				showText={ false }
				linkTitle={ translate( 'Learn more' ) }
			/>
		</ContactDetailsFormDescription>
	);
}

function LoadingSidebarContent() {
	return (
		<LoadingSidebar className="checkout-loading-sidebar">
			<SideBarLoadingCopy />
			<LoadingCheckoutSummaryFeaturesList />
			<LoadingFooter>
				<SideBarLoadingCopy width="50px" />
				<SideBarLoadingCopy width="75px" />
			</LoadingFooter>
			<LoadingFooter>
				<SideBarLoadingCopy height="30px" width="75px" />
				<SideBarLoadingCopy height="30px" width="125px" />
			</LoadingFooter>
		</LoadingSidebar>
	);
}

const ContactFormTitle = () => {
	const translate = useTranslate();
	const isActive = useIsStepActive();
	const isComplete = useIsStepComplete();
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const contactDetailsType = getContactDetailsType( responseCart );
	const { hasRedesignCopy } = useCheckoutRedesignIdeas();

	if ( contactDetailsType === 'domain' ) {
		const titleText =
			hasRedesignCopy || ( ! isActive && isComplete )
				? translate( 'Contact information' )
				: translate( 'Enter your contact information' );

		return <>{ titleText }</>;
	}

	if ( contactDetailsType === 'gsuite' ) {
		return (
			<>
				{ ! isActive && isComplete
					? String(
							translate( '%(googleMailService)s account information', {
								args: {
									googleMailService: getGoogleMailServiceFamily(),
								},
								comment: '%(googleMailService)s can be either "G Suite" or "Google Workspace"',
							} )
						)
					: String(
							translate( 'Enter your %(googleMailService)s account information', {
								args: {
									googleMailService: getGoogleMailServiceFamily(),
								},
								comment: '%(googleMailService)s can be either "G Suite" or "Google Workspace"',
							} )
						) }
			</>
		);
	}

	if ( hasWpcomGiftProduct( responseCart ) ) {
		return <>{ String( translate( 'Billing information' ) ) }</>;
	}

	return (
		<>
			{ ! isActive && isComplete
				? String( translate( 'Billing information' ) )
				: String( translate( 'Enter your billing information' ) ) }
		</>
	);
};

const OrderReviewTitle = () => {
	const translate = useTranslate();
	return <>{ String( translate( 'Your order' ) ) }</>;
};

const getPresalesChatKey = ( responseCart: ObjectWithProducts ) => {
	const hasCartJetpackProductsOnly =
		responseCart?.products?.length > 0 &&
		responseCart?.products?.every( ( product ) =>
			isJetpackPurchasableItem( product.product_slug )
		);

	if ( isAkismetCheckout() ) {
		return 'akismet';
	} else if ( isJetpackCheckout() || hasCartJetpackProductsOnly ) {
		return 'jpCheckout';
	}

	return 'wpcom';
};

/* Include a condition for your use case here if you want to show a specific nudge in the checkout sidebar */
function CheckoutSidebarNudge( {
	addItemToCart,
	areThereDomainProductsInCart,
}: {
	addItemToCart: ( item: MinimalRequestCartProduct ) => void;
	areThereDomainProductsInCart: boolean;
} ) {
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const isWcMobile = isWcMobileApp();
	const isDIFMInCart = hasDIFMProduct( responseCart );
	const hasMonthlyProduct = responseCart?.products?.some( isMonthlyProduct );
	const isPurchaseRenewal = responseCart?.products?.some?.( ( product ) => product.is_renewal );
	const selectedSiteId = useCheckoutSiteId();
	const { data: site } = useCheckoutSite( selectedSiteId );

	const domainWithoutPlanInCartOrSite =
		areThereDomainProductsInCart && ! hasPlan( responseCart ) && ! siteHasPaidPlan( site );

	const productsWithVariants = responseCart?.products?.filter(
		( product ) => product.product_variants?.length > 1 && product.is_domain_registration === false
	);

	if ( isWcMobile ) {
		return null;
	}

	if ( isDIFMInCart || hasDIFMOfferPlan( responseCart ) ) {
		return (
			<CheckoutSidebarNudgeWrapper>
				<CheckoutNextSteps responseCart={ responseCart } />
			</CheckoutSidebarNudgeWrapper>
		);
	}

	if ( hasWpcomGiftProduct( responseCart ) ) {
		return (
			<CheckoutSidebarNudgeWrapper>
				<WpcomGiftNextSteps />
			</CheckoutSidebarNudgeWrapper>
		);
	}

	/**
	 * TODO !hasMonthlyProduct can likely be removed after Jetpack refactors their sidebar nudge
	 * to account for monthly products like CheckoutSidebarPlanUpsell does
	 */

	return (
		<CheckoutSidebarNudgeWrapper>
			{ ! ( productsWithVariants.length > 1 ) && (
				<>
					<CheckoutSidebarPlanUpsell />
					{ ! hasMonthlyProduct && <JetpackAkismetCheckoutSidebarPlanUpsell /> }
				</>
			) }
			{ ( isPurchaseRenewal || domainWithoutPlanInCartOrSite ) && (
				<SecondaryCartPromotions
					responseCart={ responseCart }
					addItemToCart={ addItemToCart }
					isPurchaseRenewal={ isPurchaseRenewal }
				/>
			) }
		</CheckoutSidebarNudgeWrapper>
	);
}

// Renders CheckoutFormSubmit inside CheckoutStepGroup (so it keeps full step-state
// awareness) while portaling its output into the sidebar slot registered via
// SubmitButtonSlotContext. The sidebar button IS the active payment-method submit
// button — no hidden main-column button, no querySelector click proxy.
function PortaledCheckoutFormSubmit( {
	validateForm,
	submitButtonHeader,
	disableSubmitButton,
	disableContinueButton,
	stepScreens,
}: {
	validateForm?: () => Promise< boolean >;
	submitButtonHeader?: ReactNode;
	disableSubmitButton?: boolean;
	disableContinueButton?: boolean;
	/** Variant 2: the button names the step it goes to, and Pay waits for the payment step. */
	stepScreens?: { steps: StepScreens; contactLabel: string; submitButtonFooter: ReactNode };
} ) {
	const { slotEl } = useSubmitButtonSlot();
	if ( ! slotEl ) {
		return null;
	}
	if ( stepScreens ) {
		return createPortal(
			<StepScreenAction
				steps={ stepScreens.steps }
				contactLabel={ stepScreens.contactLabel }
				submit={
					<CheckoutFormSubmit
						validateForm={ validateForm }
						submitButtonHeader={ submitButtonHeader }
						submitButtonFooter={ stepScreens.submitButtonFooter }
						disableSubmitButton={ disableSubmitButton }
					/>
				}
			/>,
			slotEl
		);
	}
	return createPortal(
		<CheckoutFormSubmit
			validateForm={ validateForm }
			continueToNextIncompleteStep
			submitButtonHeader={ submitButtonHeader }
			disableSubmitButton={ disableSubmitButton }
			disableContinueButton={ disableContinueButton }
		/>,
		slotEl
	);
}

/**
 * Marks the contact step as completing while `run` validates its details and
 * sends them to the cart, so the redesign's contact fields lock for exactly
 * that long (see `stayEditableWhileCartUpdates`).
 */
async function whileContactCompletes< T >( run: () => Promise< T > ): Promise< T > {
	contactStepCompletingStore.set( true );
	try {
		return await run();
	} finally {
		contactStepCompletingStore.set( false );
	}
}

export default function CheckoutMainContent( {
	addItemToCart,
	changeSelection,
	countriesList,
	createUserAndSiteBeforeTransaction,
	infoMessage,
	isLoggedOutCart,
	onPageLoadError,
	paymentMethods,
	areStoredCardsFiltered,
	isBusinessCardsFilterEmpty,
	removeProductFromCart,
	showErrorMessageBriefly,
	siteId,
	siteUrl,
	isRemovingProductFromCart,
	areThereErrors,
	isWrongAccountRenewal,
	isNonRenewableDomain,
	isInitialCartLoading,
	hasNoDomainsToBuy,
	checkoutRedesignVariant,
	loadingHeader,
	onStepChanged,
	onFormSubmittingChange,
	showSitePreview = false,
	previewSite,
	previewDomain,
}: {
	addItemToCart: ( item: MinimalRequestCartProduct ) => void;
	changeSelection: OnChangeItemVariant;
	onStepChanged?: StepChangedCallback;
	onFormSubmittingChange?: ( isFormSubmitting: boolean ) => void;
	countriesList: CountryListItem[];
	createUserAndSiteBeforeTransaction: boolean;
	infoMessage?: JSX.Element;
	isLoggedOutCart: boolean;
	onPageLoadError: CheckoutPageErrorCallback;
	paymentMethods: PaymentMethod[];
	areStoredCardsFiltered?: boolean;
	isBusinessCardsFilterEmpty?: boolean;
	removeProductFromCart: RemoveCheckoutItem;
	showErrorMessageBriefly: ( error: TranslateResult ) => void;
	siteId: number | undefined;
	siteUrl: string | undefined;
	isRemovingProductFromCart: boolean;
	areThereErrors: boolean;
	isWrongAccountRenewal: boolean;
	isNonRenewableDomain: boolean;
	isInitialCartLoading: boolean;
	/**
	 * Domain signup opened without the search's domains. The signed-out cart can
	 * still hold older items, which aren't what the buyer came for.
	 */
	hasNoDomainsToBuy: boolean;
	checkoutRedesignVariant: CheckoutRedesignVariant;
	loadingHeader?: ReactNode;
	showSitePreview?: boolean;
	/** The preview site this purchase keeps. */
	previewSite?: PreviewSite;
	/** The domain picked for it, if any. */
	previewDomain?: string;
} ) {
	const translate = useTranslate();
	const preview = previewSite && { site: previewSite, domain: previewDomain };
	const cartKey = useCheckoutCartKey();
	const {
		responseCart,
		applyCoupon,
		updateLocation,
		replaceProductInCart,
		addProductsToCart,
		isPendingUpdate: isCartPendingUpdate,
		removeCoupon,
		couponStatus,
	} = useShoppingCart( cartKey );

	const leaveModalProps = useCheckoutLeaveModal();
	const blackbox = useBlackboxProtection( {
		feature: 'blackbox-userless-checkout',
		flow: 'signup',
		suspended: ! isLoggedOutCart,
	} );

	// Shared sidebar slot for the active payment-method submit button. We render
	// <CheckoutFormSubmit> inside <CheckoutStepGroup> so it keeps full step-state
	// awareness, but createPortal its output into this slot in the sidebar — the
	// sidebar Pay button IS the real submit button (including native Apple Pay /
	// Google Pay buttons that require a genuine user click).
	const [ submitButtonSlotEl, setSubmitButtonSlotEl ] = useState< HTMLElement | null >( null );
	const submitButtonSlotValue = useMemo(
		() => ( { slotEl: submitButtonSlotEl, setSlotEl: setSubmitButtonSlotEl } ),
		[ submitButtonSlotEl ]
	);

	const signupFlow = useCheckoutSignupFlow();
	const isOnboardingFlowCheckout = signupFlow?.name === ONBOARDING_FLOW;
	const showProgress = useShowOnboardingProgress( isOnboardingFlowCheckout );
	const { getCheckoutUrl } = useCheckoutReturnUrls();
	const isDIFMInCart = hasDIFMProduct( responseCart );
	const isSignupCheckout = signupFlow?.isSignup ?? false;
	// The flow that sent the buyer to checkout may say which of its steps this is.
	// Checkout has no per-flow knowledge: any flow can opt in. Mobile-only.
	const isMobileViewport = useViewportMatch( 'small', '<' );
	const flowSteps = signupFlow?.steps ?? null;
	const stepCounter = isMobileViewport ? flowSteps : null;
	// The flow reports how many steps its visit had. Onboarding sends one fewer when the plan
	// arrived preselected, so the grid was never among them.
	const shouldHidePlansStep =
		( isOnboardingFlowCheckout || showProgress ) &&
		!! flowSteps &&
		flowSteps.total < ONBOARDING_STEPPER_TOTAL;
	const selectedSiteId = useCheckoutSiteId();
	const wpcomDomain = useSiteDomains( selectedSiteId ?? undefined ).find(
		( domain ) => domain.wpcom_domain || domain.is_wpcom_staging_domain
	);

	// Only show the site preview for WPCOM domains that have a site connected to the site id
	const shouldShowSitePreview =
		showSitePreview && selectedSiteId && wpcomDomain && ! isSignupCheckout && ! isDIFMInCart;

	const couponFieldStateProps = useCouponFieldState( applyCoupon );
	const { showNotice, removeNotice } = useCheckoutNotices();

	const presalesChatKey = getPresalesChatKey( responseCart );
	const isPresalesChatEnabled =
		signupFlow?.affiliateFlow !== 'onboarding-affiliate' &&
		responseCart?.products?.length > 0 &&
		presalesChatKey !== 'wpcom';
	usePresalesChat( presalesChatKey, isPresalesChatEnabled );

	const hasCartJetpackProductsOnly = responseCart?.products?.every( ( product ) =>
		isJetpackPurchasableItem( product.product_slug )
	);
	const areThereDomainProductsInCart =
		hasDomainRegistration( responseCart ) || hasTransferProduct( responseCart );
	const isGSuiteInCart = hasGoogleApps( responseCart );
	const isWpcomGiftCheckout = hasWpcomGiftProduct( responseCart );
	const giftSubtitle =
		isWpcomGiftCheckout && ! isInitialCartLoading
			? translate( 'You’re giving a year of %(planName)s. One payment, no renewals.', {
					args: {
						planName:
							responseCart.products.find( ( product ) => product.extra.isWpcomGiftSitelessCheckout )
								?.product_name ?? '',
					},
				} )
			: undefined;

	const contactDetailsType = getContactDetailsType( responseCart );
	const { stripe, stripeConfiguration } = useStripe();

	const contactInfo = useContactDetails();

	const vatDetailsInForm = useValueStore( vatDetailsInFormStore );
	const { setVatDetails, vatDetails: vatDetailsFromServer } = useVatDetails();

	const [
		shouldShowContactDetailsValidationErrors,
		setShouldShowContactDetailsValidationErrorsState,
	] = useState( true );
	// Mirror the flag in a ref so the step-completion validation — which runs
	// synchronously right after the contact-form autocomplete sets this to
	// `false` — reads the current value instead of a stale render closure. Under
	// React 19's update timing the state setter hasn't propagated to the
	// `isCompleteCallback` closure yet, which would otherwise surface validation
	// errors for cached details the user never entered.
	// See `use-prefill-checkout-contact-form`.
	const shouldShowContactDetailsValidationErrorsRef = useRef(
		shouldShowContactDetailsValidationErrors
	);
	const setShouldShowContactDetailsValidationErrors = useCallback( ( value: boolean ) => {
		shouldShowContactDetailsValidationErrorsRef.current = value;
		setShouldShowContactDetailsValidationErrorsState( value );
	}, [] );

	// While the contact form waits for cached contact details it is hidden, so the
	// portaled Continue must not validate it: that would flag errors on fields the
	// shopper has not seen. This is not form status, because `LOADING` replaces the
	// whole step group (unmounting the contact form doing the prefill).
	const [ isContactPrefillPending, setIsContactPrefillPending ] = useState( false );

	const [ shouldShowGiftDetailsErrors, setShouldShowGiftDetailsErrors ] = useState( false );

	// The "Summary" view is displayed in the sidebar at desktop (wide) widths
	// and before the first step at mobile (smaller) widths. At smaller widths it
	// starts collapsed and can be expanded; at wider widths (as a sidebar) it is
	// always visible. It is not a step and its visibility is managed manually.
	const [ isSummaryVisible, setIsSummaryVisible ] = useState( false );
	const { formStatus } = useFormStatus();
	const isLoading = formStatus === FormStatus.LOADING;

	useEffect( () => {
		// Preserve the last status if cart clearing unmounts checkout before navigation.
		onFormSubmittingChange?.( formStatus === FormStatus.SUBMITTING );
	}, [ formStatus, onFormSubmittingChange ] );

	const onReviewError = useCallback(
		( error: Error ) =>
			onPageLoadError( 'step_load', error, {
				step_id: 'review',
			} ),
		[ onPageLoadError ]
	);

	const onSummaryError = useCallback(
		( error: Error ) =>
			onPageLoadError( 'step_load', error, {
				step_id: 'summary',
			} ),
		[ onPageLoadError ]
	);

	const validatingButtonText = isCartPendingUpdate
		? String( translate( 'Updating cart…' ) )
		: String( translate( 'Please wait…' ) );

	const onLeave = useCheckoutLeave();
	const goToPreviousPage = () => {
		recordTracksEvent( 'calypso_checkout_composite_empty_cart_clicked' );
		onLeave( { hasClearedCart: false } );
	};

	const { transactionStatus } = useTransactionStatus();
	const paymentMethod = usePaymentMethod();
	// A ref so the contact step's async callback reads the current method, not a stale one.
	const paymentMethodIdRef = useRef( paymentMethod?.id );
	paymentMethodIdRef.current = paymentMethod?.id;
	const [ stepGroupStore ] = useState( createCheckoutStepGroupStore );
	const redesignIdeas = getCheckoutRedesignIdeas( checkoutRedesignVariant );
	const stepScreens = useStepScreens( stepGroupStore, redesignIdeas.hasStepScreens );

	const hasMarketplaceProduct =
		useDoesCartHaveMarketplaceProductRequiringConfirmation( responseCart );

	const has100YearPlan = cartHas100YearPlan( responseCart );

	const [ is3PDAccountConsentAccepted, setIs3PDAccountConsentAccepted ] = useState( false );
	const [ is100YearPlanTermsAccepted, setIs100YearPlanTermsAccepted ] = useState( false );
	const [ isSubmitted, setIsSubmitted ] = useState( false );
	const [ isCouponFieldVisible, setCouponFieldVisible ] = useState( false );

	const isPurchaseFree = responseCart.total_cost_integer === 0;

	const removeCouponAndClearField = () => {
		couponFieldStateProps.setCouponFieldValue( '' );
		setCouponFieldVisible( false );
		return removeCoupon();
	};

	const updateCachedContactDetails = useUpdateCachedContactDetails();

	// On one page, Pay checks the details just before paying: the totals the
	// cart had before and after that, to stop if the shopper hasn't seen it.
	const contactTotalChangeRef = useRef< ContactTotalChange | null >( null );

	const validateForm = async () => {
		setIsSubmitted( true );
		const contactTotalChange = contactTotalChangeRef.current;
		contactTotalChangeRef.current = null;
		totalChangedStore.set( false );
		if (
			redesignIdeas.isOnePage &&
			didPayChangeTotal( contactTotalChange, responseCart.total_cost_integer )
		) {
			totalChangedStore.set( true );
			return false;
		}
		if ( hasMarketplaceProduct && ! is3PDAccountConsentAccepted ) {
			return false;
		}

		if ( has100YearPlan && ! is100YearPlanTermsAccepted ) {
			return false;
		}
		return true;
	};

	useOneDollarOfferTrack( siteId, 'checkout' );
	useRecordApplePayOffered();

	const isStepContainerV2 = useInitialIsInStepContainerV2FlowContext();
	const isLargeViewport = useViewportMatch( 'large', '>=' );
	// Variant 1 on a phone: "Checkout" above the folded summary. Onboarding's
	// layout keeps its own heading.
	const isPhoneTitleInSummary =
		! isStepContainerV2 &&
		redesignIdeas.hasRedesignCopy &&
		! redesignIdeas.hasStepScreens &&
		! isLargeViewport;
	// Single-page signup has no page title: its first section's heading is enough.
	const hasPageTitle = ! redesignIdeas.isSignup;
	// Variant 2 names its second step as the form in it is named.
	const contactStepLabel = String(
		contactDetailsType === 'domain'
			? translate( 'Contact information' )
			: translate( 'Billing information' )
	);
	// Phones, Variant 1: a slim summary card under the title, the cart cards in
	// the page, and the totals just before Pay (order summary at the top).
	const isPhoneSummaryCard = redesignIdeas.hasPhoneSummaryCard && ! isLargeViewport;
	const isWideSignup = redesignIdeas.isSignup && isLargeViewport;
	// Phones, single-page signup: Pay in a bar fixed to the window's foot
	// (single-page-signup.scss), its money-back and legal lines in the page above it.
	const isPhoneSignup = redesignIdeas.isSignup && ! isLargeViewport;
	const isTermPickPending = useValueStore( termPickPendingStore );
	const isContactStepCompleting = useValueStore( contactStepCompletingStore );
	useCartLocationFromForm( redesignIdeas.isOnePage );
	// One page (Variant 1): wallets wait for the details first, and Pay says when
	// checking them changed the total. Elsewhere Pay is as it is.
	const wrapPay = ( submit: ReactNode ) => {
		if ( ! redesignIdeas.isOnePage ) {
			return submit;
		}
		const pay = (
			<>
				<TotalChangedNotice />
				<WalletDetailsFirst store={ stepGroupStore }>{ submit }</WalletDetailsFirst>
			</>
		);
		return isWideSignup ? <PayInSummary slotEl={ submitButtonSlotEl }>{ pay }</PayInSummary> : pay;
	};

	const { helpCenterButtonCopy, helpCenterButtonLink, toggleHelpCenter } = useCheckoutHelpCenter( {
		isCheckout: true,
	} );

	const {
		touchContactFields,
		applyDomainContactValidationResults,
		clearDomainContactErrorMessages,
	} = contactDetailsActions;

	if ( transactionStatus === TransactionStatus.COMPLETE ) {
		if ( isStepContainerV2 ) {
			return (
				<>
					<PerformanceTrackerStop />
					<Step.Loading />
				</>
			);
		}

		const headingText = translate( 'Almost there—we’re currently finalizing your order.' );

		return (
			<WPCheckoutCompletedWrapper>
				<WPCheckoutCompletedMainContent>
					<PerformanceTrackerStop />
					<Loading className="checkout__pending-content" title={ headingText } />
				</WPCheckoutCompletedMainContent>
			</WPCheckoutCompletedWrapper>
		);
	}

	// This must be checked before the empty cart page below: the renewal was
	// rejected by the cart, so the cart is also empty, but "you have no items in
	// your cart" tells the customer nothing they can act on.
	if ( isWrongAccountRenewal ) {
		debug( 'rendering wrong account renewal page' );
		return (
			<WPCheckoutWrapper>
				<WPCheckoutSidebarContent></WPCheckoutSidebarContent>
				<WPCheckoutMainContent>
					<PerformanceTrackerStop />
					<WPCheckoutTitle className="checkout__main-title">
						{ translate( 'Checkout' ) }
					</WPCheckoutTitle>
					<WrongAccountRenewal />
					<CheckoutFormSubmit submitButton={ <LogInToCorrectAccountButton /> } />
				</WPCheckoutMainContent>
			</WPCheckoutWrapper>
		);
	}

	// Same reasoning as above: the domain renewal was rejected, so the cart is
	// empty, and "you have no items in your cart" explains none of it.
	if ( isNonRenewableDomain ) {
		debug( 'rendering non-renewable domain page' );
		return (
			<WPCheckoutWrapper>
				<WPCheckoutSidebarContent></WPCheckoutSidebarContent>
				<WPCheckoutMainContent>
					<PerformanceTrackerStop />
					<WPCheckoutTitle className="checkout__main-title">
						{ translate( 'Checkout' ) }
					</WPCheckoutTitle>
					<NonRenewableDomain />
					<CheckoutFormSubmit submitButton={ <SearchForNewDomainButton /> } />
				</WPCheckoutMainContent>
			</WPCheckoutWrapper>
		);
	}

	if (
		hasNoDomainsToBuy ||
		shouldShowEmptyCartPage( {
			responseCart,
			areWeRedirecting: isRemovingProductFromCart,
			areThereErrors,
			isCartPendingUpdate,
			isInitialCartLoading,
		} )
	) {
		debug( 'rendering empty cart page' );
		return (
			<WPCheckoutWrapper>
				<WPCheckoutSidebarContent></WPCheckoutSidebarContent>
				<WPCheckoutMainContent>
					<PerformanceTrackerStop />
					<WPCheckoutTitle className="checkout__main-title">
						{ translate( 'Checkout' ) }
					</WPCheckoutTitle>
					<EmptyCart />
					<CheckoutFormSubmit
						submitButton={
							<Button buttonType="primary" fullWidth onClick={ goToPreviousPage }>
								{ translate( 'Go back' ) }
							</Button>
						}
					/>
				</WPCheckoutMainContent>
			</WPCheckoutWrapper>
		);
	}

	const nextStepButtonText = translate( 'Continue to payment', { textOnly: true } );
	const canEditPaymentStep = () => {
		if ( ! paymentMethods ) {
			return false;
		}
		const containsFreeOrCreditMethod = paymentMethods.some(
			( method ) => method.id === 'free-purchase'
		);
		if ( paymentMethods.length < 2 && containsFreeOrCreditMethod ) {
			return false;
		}
		return true;
	};

	const checkoutSummary = (
		<WPCheckoutSidebarContent className="checkout-sidebar-content">
			{ isLoading &&
				( redesignIdeas.isSignup ? (
					<SignupLoadingSummary
						isLargeViewport={ isLargeViewport }
						hasPlan={ ! redesignIdeas.isDomainSignup }
					/>
				) : (
					<LoadingSidebarContent />
				) ) }
			{ ! isLoading && (
				<>
					{ preview && isPhoneSignup && (
						<CartCards
							show="preview"
							preview={ preview }
							removeProductFromCart={ removeProductFromCart }
							onChangeSelection={ changeSelection }
						/>
					) }
					{ isPhoneTitleInSummary && hasPageTitle && (
						<WPCheckoutTitle className="checkout__main-title checkout-redesign-phone-title">
							{ translate( 'Checkout' ) }
						</WPCheckoutTitle>
					) }
					<CheckoutSummaryArea
						className={ clsx(
							// Variant 2 on a phone: the summary stays open under the step.
							( isSummaryVisible || ( redesignIdeas.hasStepScreens && ! isLargeViewport ) ) &&
								'is-visible',
							isPhoneSummaryCard && 'checkout-redesign-phone-summary'
						) }
					>
						<CheckoutErrorBoundary
							errorMessage={ translate( 'Sorry, there was an error loading this information.' ) }
							onError={ onSummaryError }
						>
							<CheckoutSummaryTitleLink
								className="checkout__summary-button"
								aria-expanded={ isPhoneSummaryCard ? isSummaryVisible : undefined }
								onClick={ () => {
									const isOpen = ! isSummaryVisible;
									recordTracksEvent( 'calypso_checkout_summary_toggle', { is_open: isOpen } );
									setIsSummaryVisible( isOpen );
								} }
							>
								<CheckoutSummaryTitleContent className="checkout__summary-title">
									<CheckoutSummaryTitle>
										{ ! isStepContainerV2 && ! redesignIdeas.hasRedesignCopy && (
											<CheckoutSummaryTitleIcon icon="info-outline" size={ 20 } />
										) }
										{ redesignIdeas.hasRedesignCopy
											? translate( 'Order summary' )
											: translate( 'Purchase Details' ) }
										<CheckoutSummaryTitleToggle icon="keyboard_arrow_down" />
									</CheckoutSummaryTitle>
									<CheckoutSummaryTitlePrice className="wp-checkout__total-price">
										{ formatCurrency( responseCart.total_cost_integer, responseCart.currency, {
											isSmallestUnit: true,
											stripZeros: true,
										} ) }
									</CheckoutSummaryTitlePrice>
								</CheckoutSummaryTitleContent>
							</CheckoutSummaryTitleLink>
							{ redesignIdeas.hasRedesignCopy &&
								! redesignIdeas.hasStepScreens &&
								! isSummaryVisible &&
								! isPhoneSummaryCard && <OrderOneLine /> }

							<CheckoutSummaryBody className="checkout__summary-body">
								{ shouldShowSitePreview && (
									<div className="checkout-site-preview">
										<SitePreviewWrapper>
											<SitePreview showEditSite={ false } showSiteDetails={ false } />
										</SitePreviewWrapper>
									</div>
								) }

								{ isPhoneSummaryCard && (
									// Grows open and folds shut.
									<Reveal show={ isSummaryVisible }>
										<OrderReceipt />
									</Reveal>
								) }
								{ redesignIdeas.hasSummaryRows && ! isPhoneSummaryCard && (
									<SummaryRows
										setSlotEl={ isWideSignup ? undefined : setSubmitButtonSlotEl }
										// On a phone the order step's cards are right above, so its summary is the totals alone.
										hasItems={ isLargeViewport || stepScreens.activeStepId !== ORDER_STEP_ID }
										hasIcons={ ! isLargeViewport }
										plan={
											isWideSignup && (
												<CartCards
													show="plans-in-summary"
													removeProductFromCart={ removeProductFromCart }
													onChangeSelection={ changeSelection }
												/>
											)
										}
										coupon={
											<SummaryCoupon
												isCouponFieldVisible={ isCouponFieldVisible }
												setCouponFieldVisible={ setCouponFieldVisible }
												isPurchaseFree={ isPurchaseFree }
												couponStatus={ couponStatus }
												couponFieldStateProps={ couponFieldStateProps }
											/>
										}
									/>
								) }
								{ redesignIdeas.hasStepScreens &&
									! isLargeViewport &&
									stepScreens.activeStepId === PAYMENT_METHOD_STEP_ID && (
										<CheckoutPayButtonFooter cart={ responseCart } part="legal" />
									) }
								{ redesignIdeas.hasCartCards &&
									! redesignIdeas.hasStepScreens &&
									! redesignIdeas.isSignup &&
									! isPhoneSummaryCard && (
										<CartCards
											removeProductFromCart={ removeProductFromCart }
											onChangeSelection={ changeSelection }
										/>
									) }
								{ ! isPhoneSummaryCard &&
									! redesignIdeas.hasSummaryRows &&
									( redesignIdeas.hasPayInForm ? <SummaryTotals /> : <WPCheckoutOrderSummary /> ) }
								{ redesignIdeas.hasCouponInSummary &&
									! redesignIdeas.hasSummaryRows &&
									! isPhoneSummaryCard && (
										<SummaryCoupon
											isCouponFieldVisible={ isCouponFieldVisible }
											setCouponFieldVisible={ setCouponFieldVisible }
											isPurchaseFree={ isPurchaseFree }
											couponStatus={ couponStatus }
											couponFieldStateProps={ couponFieldStateProps }
										/>
									) }
								{ isWideSignup && (
									<SummaryPay setSlotEl={ setSubmitButtonSlotEl }>
										<CheckoutPayButtonFooter cart={ responseCart } />
									</SummaryPay>
								) }
								{ redesignIdeas.hasPinnedTotals && isLargeViewport && <PinnedTotals /> }
								{ ! redesignIdeas.hasCartCards && (
									<CheckoutSidebarNudge
										addItemToCart={ addItemToCart }
										areThereDomainProductsInCart={ areThereDomainProductsInCart }
									/>
								) }
							</CheckoutSummaryBody>
						</CheckoutErrorBoundary>
					</CheckoutSummaryArea>
					{ isPhoneSummaryCard && (
						<div className="checkout-redesign-phone-cards">
							<CartCards
								preview={ preview }
								removeProductFromCart={ removeProductFromCart }
								onChangeSelection={ changeSelection }
							/>
						</div>
					) }
				</>
			) }
		</WPCheckoutSidebarContent>
	);

	// Control (and the non-portaled mobile fallback below) shows the money-back
	// guarantee under the submit button.
	const mobileSubmitButtonFooter = hasCartJetpackProductsOnly ? (
		<JetpackCheckoutSeals />
	) : (
		<CheckoutMoneyBackGuarantee cart={ responseCart } />
	);
	// In the sticky bar the terms line rides above the CTA (header slot). The
	// money-back guarantee is surfaced up in the payment step instead (see
	// paymentStepRefundCopy) — reassurance at the moment of entering card
	// details — so the footer slot below the CTA stays empty.
	const blackboxChallengeHeader =
		isLoggedOutCart && blackbox.challenge ? (
			<BlackboxChallengeWrapper>{ blackbox.challenge }</BlackboxChallengeWrapper>
		) : null;
	const portaledSubmitButtonHeader = (
		<>
			{ isLargeViewport ? <ManualRenewalAutoRenewCheckbox /> : <SubmitButtonHeader /> }
			{ blackboxChallengeHeader }
		</>
	);
	const mobileSubmitButtonHeader = (
		<>
			<SubmitButtonHeader />
			{ blackboxChallengeHeader }
		</>
	);
	const checkoutMainContent = (
		<RestorableProductsProvider>
			<WPCheckoutMainContent
				className={ clsx(
					'checkout-main-content',
					stepScreens.hasMoved && 'checkout-redesign-has-moved'
				) }
			>
				<CheckoutOrderBanner />
				<DIFMOfferRequestNotice responseCart={ responseCart } />
				{ isStepContainerV2 ? (
					<Step.Heading
						text={
							redesignIdeas.hasStepScreens ? translate( 'Your cart' ) : translate( 'Checkout' )
						}
						subText={ giftSubtitle }
						align="left"
						size={ ! isLargeViewport ? 'small' : undefined }
					/>
				) : (
					! isPhoneTitleInSummary &&
					hasPageTitle && (
						<>
							<WPCheckoutTitle className="checkout__main-title">
								{ redesignIdeas.hasStepScreens
									? translate( 'Your cart' )
									: translate( 'Checkout' ) }
							</WPCheckoutTitle>
							{ giftSubtitle && (
								<WPCheckoutSubtitle className="checkout__main-subtitle">
									{ giftSubtitle }
								</WPCheckoutSubtitle>
							) }
						</>
					)
				) }
				{ redesignIdeas.hasStepScreens && (
					<StepTracker
						steps={ stepScreens }
						contactLabel={ contactStepLabel }
						isCompact={ ! isLargeViewport }
					/>
				) }
				<CheckoutStepGroup
					isOnePage={ redesignIdeas.isOnePage }
					store={ stepGroupStore }
					loadingHeader={ loadingHeader }
					loadingContent={
						redesignIdeas.isSignup && <SignupLoadingForm isLargeViewport={ isLargeViewport } />
					}
					onStepChanged={ onStepChanged }
					scrollToStepOnForwardNavigation={
						! isLargeViewport && ! redesignIdeas.isOnePage && ! redesignIdeas.hasStepScreens
					}
				>
					<PerformanceTrackerStop />
					{ infoMessage }

					{ preview && isWideSignup && (
						<CartCards
							show="preview"
							preview={ preview }
							removeProductFromCart={ removeProductFromCart }
							onChangeSelection={ changeSelection }
						/>
					) }

					{ /* On a phone the cards are already above the form, under the summary card. */ }
					{ isWideSignup && (
						<div className="checkout-redesign-form-cards">
							<CartCards
								show="all-but-plans"
								preview={ preview }
								removeProductFromCart={ removeProductFromCart }
								onChangeSelection={ changeSelection }
							/>
						</div>
					) }

					{ redesignIdeas.hasStepScreens && (
						<CheckoutStep
							className="checkout-redesign-order-step"
							stepId={ ORDER_STEP_ID }
							isCompleteCallback={ () => true }
							titleContent={ translate( 'Your order' ) }
							activeStepContent={
								<CartCards
									removeProductFromCart={ removeProductFromCart }
									onChangeSelection={ changeSelection }
								/>
							}
							onPageLoadError={ onPageLoadError }
						/>
					) }

					{ ! redesignIdeas.hasCartCards && ! isWpcomGiftCheckout && (
						<CheckoutStepBody
							onError={ onReviewError }
							className="wp-checkout__review-order-step"
							stepId="review-order-step"
							isStepActive={ false }
							isStepComplete
							titleContent={ <OrderReviewTitle /> }
							completeStepContent={
								<WPCheckoutOrderReview
									removeProductFromCart={ removeProductFromCart }
									replaceProductInCart={ replaceProductInCart }
									addProductsToCart={ addProductsToCart }
									couponFieldStateProps={ couponFieldStateProps }
									removeCouponAndClearField={ removeCouponAndClearField }
									isCouponFieldVisible={ isCouponFieldVisible }
									setCouponFieldVisible={ setCouponFieldVisible }
									onChangeSelection={ changeSelection }
									siteUrl={ siteUrl }
									createUserAndSiteBeforeTransaction={ createUserAndSiteBeforeTransaction }
								/>
							}
							formStatus={ formStatus }
						/>
					) }

					{ isWpcomGiftCheckout && (
						<CheckoutStep
							className="checkout-gift-details-step"
							stepId="gift-details"
							onPageLoadError={ onPageLoadError }
							isCompleteCallback={ () => {
								const details = wpcomGiftDetailsStore.get();
								const errors = getWpcomGiftDetailsErrors( details, translate );
								const isValid = Object.keys( errors ).length === 0;
								if ( ! isValid && shouldShowContactDetailsValidationErrorsRef.current ) {
									setShouldShowGiftDetailsErrors( true );
								}
								if ( isValid && isLoggedOutCart ) {
									contactDetailsActions.prefillEmail( details.buyerEmail.trim() );
								}
								return isValid;
							} }
							activeStepContent={
								<WpcomGiftDetailsForm shouldShowErrors={ shouldShowGiftDetailsErrors } />
							}
							completeStepContent={ <WpcomGiftDetailsSummary /> }
							titleContent={ String( translate( 'Gift details' ) ) }
							editButtonText={ String( translate( 'Edit' ) ) }
							editButtonAriaLabel={ String( translate( 'Edit the gift details' ) ) }
							nextStepButtonText={ String( translate( 'Continue' ) ) }
							nextStepButtonAriaLabel={ String(
								translate( 'Continue with the entered gift details' )
							) }
							validatingButtonText={ validatingButtonText }
							validatingButtonAriaLabel={ validatingButtonText }
						/>
					) }

					{ isEnabled( 'checkout/apple-pay-billing-first' ) &&
						contactDetailsType === 'tax' &&
						! isLoggedOutCart &&
						! isWpcomGiftCheckout &&
						! hasMarketplaceProduct &&
						! has100YearPlan &&
						stripe &&
						stripeConfiguration && (
							<ApplePayBillingFirst
								stripe={ stripe }
								stripeConfiguration={ stripeConfiguration }
								countriesList={ countriesList }
							/>
						) }

					{ contactDetailsType !== 'none' && (
						<CheckoutStep
							className="checkout-contact-form-step"
							stepId="contact-form"
							onPageLoadError={ onPageLoadError }
							isCompleteCallback={ () =>
								whileContactCompletes( async () => {
									// Read from the ref: autocomplete suppresses errors by setting the
									// flag to `false` immediately before invoking this callback, and the
									// state update would not yet be visible in this closure.
									const shouldDisplayValidationErrors =
										shouldShowContactDetailsValidationErrorsRef.current;
									// Touch the fields so they display validation errors
									if ( shouldDisplayValidationErrors ) {
										touchContactFields();
									}
									const validationResponse = await validateContactDetails(
										contactInfo,
										isLoggedOutCart,
										responseCart,
										showErrorMessageBriefly,
										applyDomainContactValidationResults,
										clearDomainContactErrorMessages,
										translate,
										shouldDisplayValidationErrors,
										getCheckoutUrl,
										redesignIdeas.isDomainSignup
									);
									if ( validationResponse ) {
										// When the contact details change, update the VAT details on the server.
										try {
											if (
												! isLoggedOutCart &&
												vatDetailsInForm.id &&
												! areVatDetailsSame( vatDetailsInForm, vatDetailsFromServer )
											) {
												await setVatDetails( vatDetailsInForm );
											}
										} catch ( error ) {
											removeNotice( 'vat_info_notice' );
											if ( shouldDisplayValidationErrors ) {
												const vatError = error as { error?: string; message: string };
												// `invalid_vat` means the VAT ID could not be validated right now
												// (service down/busy), so the shopper can still finish without one.
												const vatErrorMessage =
													vatError.error === 'invalid_vat'
														? `${ vatError.message } ${ translate(
																'You can uncheck “Add VAT details” to finish your purchase now without a VAT ID.',
																{ textOnly: true }
															) }`
														: vatError.message;
												showNotice( {
													id: 'vat_info_notice',
													status: 'error',
													content: vatErrorMessage,
												} );
											}
											return false;
										}
										removeNotice( 'vat_info_notice' );

										// When the contact details change, update the cart's tax location to match.
										try {
											const updatedCart = await updateCartContactDetailsForCheckout(
												countriesList,
												responseCart,
												updateLocation,
												contactInfo,
												vatDetailsInForm
											);
											const sentLocation = getCartLocationFromContactDetails(
												countriesList,
												responseCart,
												contactInfo,
												vatDetailsInForm
											);
											if ( updatedCart && sentLocation ) {
												recordCartTaxSource( sentLocation, updatedCart );
											}
											contactTotalChangeRef.current = updatedCart
												? {
														before: responseCart.total_cost_integer,
														after: updatedCart.total_cost_integer,
													}
												: null;
										} catch {
											// If updating the cart fails, we should not continue. No need
											// to do anything else, though, because CartMessages will
											// display the error.
											return false;
										}

										// When the contact details change, update the cached contact details on
										// the server. This can fail if validation fails but we will silently
										// ignore failures here because the validation call will handle them better
										// than this will.
										updateCachedContactDetails(
											prepareDomainContactValidationRequest( contactInfo )
										);

										// This callback also runs when the contact step isn't active: clicking
										// Edit on a later step after every step is complete re-validates this
										// one first. To avoid recording an extra "first step complete" event
										// when the user didn't actually go back and touch the first step, we
										// skip recording calypso_checkout_composite_first_step_complete unless
										// the contact step is actually active. (It might make sense to do that
										// for calypso_checkout_composite_step_complete too, but for backwards
										// compatibility reasons we currently aren't.)
										const isContactStepActive =
											stepGroupStore.state.activeStepNumber ===
											stepGroupStore.actions.getStepNumberFromId( 'contact-form' );
										recordTracksEvent( 'calypso_checkout_composite_step_complete', {
											step: 1,
											step_name: 'contact-form',
										} );
										if ( isContactStepActive ) {
											recordTracksEvent( 'calypso_checkout_composite_first_step_complete', {
												payment_method:
													translateCheckoutPaymentMethodToWpcomPaymentMethod(
														paymentMethodIdRef.current ?? ''
													) || '',
											} );
										}
									}
									return validationResponse;
								} )
							}
							activeStepContent={
								<>
									<ConditionalContactDetailsMessage contactDetailsType={ contactDetailsType } />
									<WPContactForm
										countriesList={ countriesList }
										shouldShowContactDetailsValidationErrors={
											shouldShowContactDetailsValidationErrors
										}
										contactDetailsType={ contactDetailsType }
										isLoggedOutCart={ isLoggedOutCart }
										setShouldShowContactDetailsValidationErrors={
											setShouldShowContactDetailsValidationErrors
										}
										setIsPrefillPending={ setIsContactPrefillPending }
										stayEditableWhileCartUpdates={
											checkoutRedesignVariant !== 'control' && ! isContactStepCompleting
										}
									/>
								</>
							}
							completeStepContent={
								<>
									<ConditionalContactDetailsMessage contactDetailsType={ contactDetailsType } />
									<WPContactFormSummary
										areThereDomainProductsInCart={ areThereDomainProductsInCart }
										isGSuiteInCart={ isGSuiteInCart }
										isLoggedOutCart={ isLoggedOutCart }
									/>
								</>
							}
							titleContent={ <ContactFormTitle /> }
							editButtonText={ String( translate( 'Edit' ) ) }
							editButtonAriaLabel={ String( translate( 'Edit the contact details' ) ) }
							nextStepButtonText={ nextStepButtonText }
							nextStepButtonAriaLabel={ String(
								translate( 'Continue with the entered contact details' )
							) }
							validatingButtonText={ validatingButtonText }
							validatingButtonAriaLabel={ validatingButtonText }
						/>
					) }
					<PaymentMethodStep
						{ ...( isWpcomGiftCheckout && { titleContent: String( translate( 'Payment' ) ) } ) }
						activeStepHeader={
							<>
								{ redesignIdeas.hasPaymentErrorRecovery && <PaymentErrorRecovery /> }
								<PaymentMethodFilter
									areStoredCardsFiltered={ areStoredCardsFiltered }
									isBusinessCardsFilterEmpty={ isBusinessCardsFilterEmpty }
								/>
							</>
						}
						{ ...( redesignIdeas.hasPaymentTabs && {
							titleContent: translate( 'Payment method' ),
							activeStepContent: (
								<PaymentTabs
									isList={ redesignIdeas.hasPaymentList && ! isLargeViewport }
									onPageLoadError={ onPageLoadError }
									waitForPaymentMethodIds={ [ 'apple-pay', 'google-pay', 'stripe-wallet' ] }
								/>
							),
						} ) }
						canEditStep={ canEditPaymentStep() }
						editButtonText={ String( translate( 'Edit' ) ) }
						editButtonAriaLabel={ String( translate( 'Edit the payment method' ) ) }
						nextStepButtonText={ String( translate( 'Continue' ) ) }
						nextStepButtonAriaLabel={ String(
							translate( 'Continue with the selected payment method' )
						) }
						validatingButtonText={ validatingButtonText }
						validatingButtonAriaLabel={ validatingButtonText }
						onPageLoadError={ onPageLoadError }
						waitForPaymentMethodIds={ [ 'apple-pay', 'google-pay', 'stripe-wallet' ] }
						isCompleteCallback={ () => {
							// We want to consider this step complete only if there is a
							// payment method selected and it does not have required fields.
							// This will not prevent the form from being submitted because
							// the submit button will be active as long as the last step is
							// shown, but it will prevent the payment method step from
							// automatically collapsing when checkout loads.
							return Boolean( paymentMethod ) && ! paymentMethod?.hasRequiredFields;
						} }
					/>

					{ ! redesignIdeas.hasCouponInSummary && (
						<CouponFieldArea
							isCouponFieldVisible={ isCouponFieldVisible }
							setCouponFieldVisible={ setCouponFieldVisible }
							isPurchaseFree={ isPurchaseFree }
							couponStatus={ couponStatus }
							couponFieldStateProps={ couponFieldStateProps }
						/>
					) }

					{ isPhoneSummaryCard && (
						<div className="checkout-redesign-phone-totals">
							<SummaryTotals />
							<SummaryCoupon
								isCouponFieldVisible={ isCouponFieldVisible }
								setCouponFieldVisible={ setCouponFieldVisible }
								isPurchaseFree={ isPurchaseFree }
								couponStatus={ couponStatus }
								couponFieldStateProps={ couponFieldStateProps }
							/>
						</div>
					) }

					<CheckoutTermsAndCheckboxes
						is3PDAccountConsentAccepted={ is3PDAccountConsentAccepted }
						setIs3PDAccountConsentAccepted={ setIs3PDAccountConsentAccepted }
						is100YearPlanTermsAccepted={ is100YearPlanTermsAccepted }
						setIs100YearPlanTermsAccepted={ setIs100YearPlanTermsAccepted }
						isSubmitted={ isSubmitted }
						isLargeViewport={ isLargeViewport }
						hasTermsUnderPay={ redesignIdeas.hasPayInForm || redesignIdeas.hasStepScreens }
					/>
					{ redesignIdeas.hasPayInForm &&
						! isLargeViewport &&
						( ! isPhoneSummaryCard || isPhoneSignup ) && (
							<CheckoutPayButtonFooter cart={ responseCart } />
						) }
					{ ( isLargeViewport || redesignIdeas.hasStepScreens ) && ! redesignIdeas.hasPayInForm ? (
						<PortaledCheckoutFormSubmit
							validateForm={ validateForm }
							submitButtonHeader={
								redesignIdeas.hasStepScreens ? blackboxChallengeHeader : portaledSubmitButtonHeader
							}
							disableSubmitButton={ blackbox.isSubmitBlocked || isTermPickPending }
							disableContinueButton={ isContactPrefillPending }
							stepScreens={
								redesignIdeas.hasStepScreens
									? {
											steps: stepScreens,
											contactLabel: contactStepLabel,
											submitButtonFooter: (
												<CheckoutPayButtonFooter
													cart={ responseCart }
													part={ isLargeViewport ? 'all' : 'assurance' }
												/>
											),
										}
									: undefined
							}
						/>
					) : (
						wrapPay(
							<CheckoutFormSubmit
								validateForm={ validateForm }
								submitButtonHeader={
									redesignIdeas.hasPayInForm && ! isLargeViewport ? (
										<>
											{ ! isPhoneSummaryCard && <PayBarTotal /> }
											{ /* Pay waits for the challenge to report in, so it must always render. */ }
											{ blackboxChallengeHeader }
										</>
									) : (
										mobileSubmitButtonHeader
									)
								}
								submitButtonFooter={
									redesignIdeas.hasPayInForm
										? ( isLargeViewport || isPhoneSummaryCard ) &&
											! redesignIdeas.isSignup && <CheckoutPayButtonFooter cart={ responseCart } />
										: mobileSubmitButtonFooter
								}
								disableSubmitButton={ blackbox.isSubmitBlocked || isTermPickPending }
							/>
						)
					) }
				</CheckoutStepGroup>
			</WPCheckoutMainContent>
		</RestorableProductsProvider>
	);

	if ( ! isStepContainerV2 ) {
		return (
			<SubmitButtonSlotContext.Provider value={ submitButtonSlotValue }>
				<WPCheckoutWrapper
					className={ clsx(
						'checkout-wrapper',
						getCheckoutRedesignClassName( checkoutRedesignVariant )
					) }
					isLargeViewport={ isLargeViewport }
				>
					{ getCheckoutRedesignClassName( checkoutRedesignVariant ) && (
						// Lets the redesign's stylesheet reach the header, which sits outside the wrapper.
						<BodySectionCssClass bodyClass={ [ 'is-checkout-redesign' ] } />
					) }
					{ checkoutSummary }
					{ checkoutMainContent }
				</WPCheckoutWrapper>
			</SubmitButtonSlotContext.Provider>
		);
	}

	return (
		<SubmitButtonSlotContext.Provider value={ submitButtonSlotValue }>
			<StepContainerV2CheckoutFixer
				className={ clsx(
					getCheckoutRedesignClassName( checkoutRedesignVariant ) && [
						'checkout-wrapper',
						'is-step-container-v2',
						getCheckoutRedesignClassName( checkoutRedesignVariant ),
					]
				) }
				isLargeViewport={ isLargeViewport }
			>
				<Step.TwoColumnLayout
					firstColumnWidth={ 8 }
					secondColumnWidth={ 4 }
					heading={
						showProgress ? (
							<OnboardingProgress
								currentStep="checkout"
								shouldHidePlansStep={ shouldHidePlansStep }
								isStepSelectDisabled={ leaveModalProps.isLeaveDisabled }
								onStepSelect={ leaveModalProps.clickStepBack }
							/>
						) : undefined
					}
					topBar={ ( { isLargeViewport } ) => {
						const topBar = (
							<Step.TopBar
								leftElement={
									showProgress ? undefined : (
										<Step.BackButton
											onClick={ leaveModalProps.clickClose }
											disabled={ leaveModalProps.isLeaveDisabled }
											accessibleWhenDisabled
										/>
									)
								}
								rightElement={
									<>
										{ stepCounter && (
											<Step.StepCounter
												current={ stepCounter.current }
												total={ stepCounter.total }
											/>
										) }
										<span className="checkout-skip-button">
											{ helpCenterButtonCopy && <label>{ helpCenterButtonCopy }</label> }
											<Step.LinkButton onClick={ toggleHelpCenter }>
												{ helpCenterButtonLink }
											</Step.LinkButton>
										</span>
									</>
								}
							/>
						);

						if ( isLargeViewport ) {
							return <div className="checkout-top-bar-wrapper">{ topBar }</div>;
						}

						// Variant 2's summary carries the step's button, so it follows the step.
						return (
							<>
								{ topBar }
								{ ! redesignIdeas.hasStepScreens && checkoutSummary }
							</>
						);
					} }
				>
					{ ( { isLargeViewport } ) => {
						if ( isLargeViewport ) {
							return (
								<>
									<div className="checkout-main-column">{ checkoutMainContent }</div>
									{ checkoutSummary }
								</>
							);
						}

						return (
							<>
								{ checkoutMainContent }
								{ redesignIdeas.hasStepScreens && checkoutSummary }
							</>
						);
					} }
				</Step.TwoColumnLayout>
				<LeaveCheckoutModal { ...leaveModalProps } />
			</StepContainerV2CheckoutFixer>
		</SubmitButtonSlotContext.Provider>
	);
}

const StepContainerV2CheckoutFixer = styled.div< {
	isLargeViewport: boolean;
} >`
	background: ${ colorStudio.colors[ 'White' ] };

	// This shouldn't exist. It's a hack to make the top bar appear on top of the checkout sidebar, which extends from the top of the page.
	.checkout-top-bar-wrapper {
		position: relative;
		z-index: 1;
	}

	.checkout-skip-button {
		label {
			display: none;

			@media ( ${ ( props ) => props.theme.breakpoints.bigPhoneUp } ) {
				display: inline;
			}
		}
	}

	.checkout-sidebar-plan-upsell {
		margin-inline: 0;
		max-width: 100%;
	}

	${ ( props ) =>
		! props.isLargeViewport &&
		css`
			.checkout-sidebar-content {
				margin-top: 0;
			}

			.checkout__summary-button {
				border-bottom: none;
			}

			.checkout__summary-body {
				padding: var( --step-container-v2-content-block-padding )
					var( --step-container-v2-content-inline-padding );
				max-width: 100%;
			}

			.checkout__summary-features {
				padding: 0;
				padding-bottom: 24px;
				width: 100%;
			}

			.checkout__summary-title {
				margin: 0;
				padding: 1rem var( --step-container-v2-content-inline-padding );
				max-width: 100%;
			}

			.checkout-sidebar-plan-upsell.promo-card {
				margin: 0;
				max-width: 100%;
			}

			.checkout-main-content {
				margin: 0;
				padding: 0;
				max-width: 100%;
			}

			.wp-checkout__review-order-step,
			.checkout-contact-form-step,
			.checkout__payment-method-step,
			.checkout-terms-and-checkboxes,
			.checkout-steps__step-complete-content,
			.checkout-steps__step-content {
				padding-inline: 0;
			}

			.wp-checkout__review-order-step {
				padding-block: 2rem;
			}

			.checkout-steps__submit-button-wrapper {
				max-width: 100%;
				padding-inline: var( --step-container-v2-content-inline-padding );

				@media ( ${ props.theme.breakpoints.tabletUp } ) {
					padding-inline: 0;
				}
			}
		` }

	${ ( props ) =>
		props.isLargeViewport &&
		css`
			.checkout-main-content {
				padding: 0;
				margin-top: 1rem;
				max-width: 100%;
			}

			.checkout-sidebar-content {
				--left-padding: 4rem;
				padding: 0 0 0 var( --left-padding );
				background: none;
				position: relative;
				height: 100%;
			}

			.checkout__summary-area,
			.checkout__summary-body {
				max-width: 100%;
			}

			.checkout__summary-area,
			.checkout-loading-sidebar {
				min-width: 300px;
			}

			.checkout__summary-body {
				margin: 0;
			}

			.checkout__summary-features {
				padding-top: 32px;
			}
		` }
	${ ( props ) =>
		props.isLargeViewport &&
		css`
			/*
			 * Stick the inner summary area, not the sidebar wrapper.
			 *
			 * Earlier versions targeted div:has( .checkout-sidebar-content )
			 * which matched multiple ancestors; making each sticky with no
			 * positioned containing block let the upsell paint over the trust
			 * cards row at scroll-bottom. Targeting .checkout-sidebar-content
			 * directly didn't help either: when the sidebar is the sticky
			 * element it equals its containing block's height (the column
			 * stretches it), leaving no room to actually stick — so the
			 * sticky degenerated to static and the Pay CTA scrolled away.
			 *
			 * .checkout__summary-area is shorter than the sidebar (just the
			 * order card + upsell), so it has room to slide within the
			 * stretched sidebar's bounds and pin to top: 32px.
			 */
			.checkout__summary-area {
				position: sticky;
				top: 32px;
			}
			.checkout__summary-area,
			.checkout-loading-sidebar {
				min-width: 384px;
			}
			/*
			 * Give the sticky .checkout__summary-area room to slide.
			 *
			 * TwoColumnLayout's row uses align-items: flex-start at break-large
			 * (packages/onboarding/.../TwoColumnLayout/style.scss), so its
			 * column wrappers size to content instead of stretching to row
			 * height. With the right column collapsed, .checkout-sidebar-content
			 * inside it is just as short as the .checkout__summary-area it
			 * contains — so the sticky rule above has zero distance to travel.
			 *
			 * Override the row's align-items to stretch (so both column wrappers
			 * match row height), then promote the sidebar's column wrapper to a
			 * flex column so .checkout-sidebar-content fills it. The legacy
			 * WPCheckoutWrapper path gets this for free via grid-area stretching.
			 */
			.step-container-v2__content-row--two-column-layout {
				align-items: stretch;
			}
			.step-container-v2__content-row--two-column-layout > div:has( > .checkout-sidebar-content ) {
				display: flex;
				flex-direction: column;
			}
			.checkout-sidebar-content {
				flex: 1;
			}
			/*
			 * Keep the totals + Pay CTA + terms always visible regardless of
			 * cart length. Cap the summary card itself (not the whole area)
			 * at viewport height, scroll the line items list inside, and
			 * lock the bottom block (subtotal/total/CTA/terms) at full size.
			 *
			 * The Save 19% upsell below the card sits at its natural size;
			 * if it doesn't fit alongside the card in a short viewport,
			 * it scrolls past the bottom — the Pay CTA is the priority.
			 */
			.checkout__summary-card {
				max-height: calc( 100vh - 64px );
				display: flex;
				flex-direction: column;
			}
			.checkout__summary-card > .wp-checkout-order-summary__products-list {
				flex: 1 1 auto;
				min-height: 0;
				overflow-y: auto;
			}
			.checkout__summary-card > .wp-checkout-order-summary__section-title,
			.checkout__summary-card > .wp-checkout-order-summary__amount-wrapper {
				flex-shrink: 0;
			}
			/*
			 * Lock intrinsic child sizing so the 24px gap between the sticky order
			 * card and the two-year upsell isn't collapsed when the sticky area
			 * reaches the bottom of its grid cell.
			 */
			.checkout__summary-area > * {
				flex-shrink: 0;
			}
		` }
`;

const CheckoutSummary = styled.div`
	box-sizing: border-box;
	margin: 0 auto;
	width: 100%;
	display: flex;
	flex-direction: column;

	@media ( ${ ( props ) => props.theme.breakpoints.desktopUp } ) {
		padding-left: 24px;
		padding-right: 24px;
	}
`;

export const CheckoutSummaryAreaUnstyled = ( {
	children,
	className,
}: PropsWithChildren< {
	className?: string;
} > ) => {
	return (
		<CheckoutSummary className={ joinClasses( [ className, 'checkout__summary-area' ] ) }>
			{ children }
		</CheckoutSummary>
	);
};

const CheckoutSummaryArea = styled( CheckoutSummaryAreaUnstyled )`
	@media ( ${ ( props ) => props.theme.breakpoints.desktopUp } ) {
		margin: 0;
		max-width: 288px;
		position: relative;
		padding: 0;
	}
`;

const CheckoutSummaryTitleLink = styled.button`
	background: ${ ( props ) => props.theme.colors.background };
	border-bottom: 1px solid ${ ( props ) => props.theme.colors.borderColorLight };
	width: 100%;

	@media ( ${ ( props ) => props.theme.breakpoints.desktopUp } ) {
		display: none;
	}
`;

const CheckoutSummaryTitleContent = styled.span`
	color: ${ ( props ) => props.theme.colors.textColor };
	display: flex;
	font-size: 16px;
	font-weight: ${ ( props ) => props.theme.weights.bold };
	justify-content: space-between;
	align-items: center;
	margin: 0 auto;
	padding: 24px;
	max-width: 600px;

	@media ( ${ ( props ) => props.theme.breakpoints.tabletUp } ) {
		padding: 24px 0;
	}
`;

const CheckoutSummaryTitle = styled.span`
	display: flex;
	align-items: center;
`;

const CheckoutSummaryTitleIcon = styled( Gridicon )`
	margin-right: 4px;

	.rtl & {
		margin-right: 0;
		margin-left: 4px;
	}
`;

const CheckoutSummaryTitleToggle = styled( MaterialIcon )`
	fill: ${ ( props ) => props.theme.colors.textColor };
	margin-left: 4px;
	transition: transform 0.1s linear;
	width: 18px;
	height: 18px;
	vertical-align: bottom;

	.rtl & {
		margin-right: 0;
		margin-left: 4px;
	}

	.is-visible & {
		transform: rotate( 180deg );
	}
`;

const CheckoutSummaryTitlePrice = styled.span`
	.is-visible & {
		display: none;
	}
`;

const CheckoutSummaryBody = styled.div`
	box-sizing: border-box;
	margin: 0 auto;
	max-width: 600px;
	width: 100%;
	display: none;
	padding: 24px;

	.is-visible & {
		display: block;
	}

	& .checkout-site-preview {
		grid-area: preview;
		display: none;
	}

	& .checkout-review-order {
		grid-area: review;
	}

	@media ( ${ ( props ) => props.theme.breakpoints.tabletUp } ) {
		padding: 24px;
	}

	@media ( ${ ( props ) => props.theme.breakpoints.desktopUp } ) {
		max-width: 328px;
		padding: 0;

		.is-visible &,
		& {
			display: block;
		}

		& .card {
			box-shadow: none;
		}

		& .checkout-site-preview {
			display: block;
		}
	}
`;

const CheckoutSidebarNudgeWrapper = styled.div`
	display: flex;
	flex-direction: column;
	grid-area: nudge;
	row-gap: 16px;

	& > * {
		max-width: 384px;
	}

	@media ( ${ ( props ) => props.theme.breakpoints.desktopUp } ) {
		row-gap: 16px;
	}
`;

const CheckoutTermsAndCheckboxesWrapper = styled.div`
	box-sizing: border-box;
	display: flex;
	flex-direction: column;
	padding: 24px;
	width: 100%;

	@media ( ${ ( props ) => props.theme.breakpoints.tabletUp } ) {
		padding-top: 50px;
		padding-bottom: 0;
		padding-inline-start: 40px;
		padding-inline-end: 0;
	}

	/* On desktop without a consent checkbox the terms live in the sidebar and nothing renders here. */
	&:empty {
		display: none;
	}
`;

function CheckoutTermsAndCheckboxes( {
	is3PDAccountConsentAccepted,
	setIs3PDAccountConsentAccepted,
	is100YearPlanTermsAccepted,
	setIs100YearPlanTermsAccepted,
	isSubmitted,
	isLargeViewport,
	hasTermsUnderPay = false,
}: {
	is3PDAccountConsentAccepted: boolean;
	setIs3PDAccountConsentAccepted: ( isAccepted: boolean ) => void;
	is100YearPlanTermsAccepted: boolean;
	setIs100YearPlanTermsAccepted: ( isAccepted: boolean ) => void;
	isSubmitted: boolean;
	isLargeViewport: boolean;
	/** The line under Pay opens the terms in a modal (Variant 1), so they needn't repeat here. */
	hasTermsUnderPay?: boolean;
} ) {
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const has100YearPlan = cartHas100YearPlan( responseCart );
	const hasMarketplaceProduct =
		useDoesCartHaveMarketplaceProductRequiringConfirmation( responseCart );

	const translate = useTranslate();

	const needsConsentCheckbox = hasMarketplaceProduct || has100YearPlan;

	return (
		<CheckoutTermsAndCheckboxesWrapper className="checkout-terms-and-checkboxes">
			{ ! isLargeViewport && <ManualRenewalAutoRenewCheckbox /> }
			{
				// Keep the inline legal block above the consent checkbox so
				// "I have read and agree to all of the above" still refers to
				// something visible. On desktop without a consent checkbox the
				// same text is reachable via the sidebar's Read more modal;
				// mobile has no sidebar modal, so always render it inline.
				( ( ! isLargeViewport && ! hasTermsUnderPay ) || needsConsentCheckbox ) && (
					<BeforeSubmitCheckoutHeader />
				)
			}

			{ hasMarketplaceProduct && (
				<AcceptTermsOfServiceCheckbox
					isAccepted={ is3PDAccountConsentAccepted }
					onChange={ setIs3PDAccountConsentAccepted }
					isSubmitted={ isSubmitted }
					message={ translate(
						"You agree that an account may be created on a third party developer's site related to the products you have purchased."
					) }
				/>
			) }
			{ has100YearPlan && (
				<AcceptTermsOfServiceCheckbox
					isAccepted={ is100YearPlanTermsAccepted }
					onChange={ setIs100YearPlanTermsAccepted }
					isSubmitted={ isSubmitted }
					message={ translate( 'I have read and agree to all of the above.' ) }
				/>
			) }
		</CheckoutTermsAndCheckboxesWrapper>
	);
}

const BlackboxChallengeWrapper = styled.div`
	.login__form-blackbox-challenge.has-visible-challenge {
		margin-block-end: 8px;
	}
`;

function SubmitButtonHeader() {
	const translate = useTranslate();

	const scrollToTOS = () => document?.getElementById( 'checkout-terms' )?.scrollIntoView();

	return (
		<SubmitButtonHeaderWrapper className="checkout-steps__submit-button-header">
			{ translate( 'By continuing, you agree to our {{button}}Terms of Service{{/button}}.', {
				components: {
					button: <button onClick={ scrollToTOS } />,
				},
			} ) }
		</SubmitButtonHeaderWrapper>
	);
}

function useDoesCartHaveMarketplaceProductRequiringConfirmation(
	responseCart: ResponseCart
): boolean {
	const excluded3PDAccountProductSlugs = [ 'sensei_pro_monthly', 'sensei_pro_yearly' ];
	return responseCart.products
		.filter(
			( product ) =>
				! (
					product.product_slug && excluded3PDAccountProductSlugs.includes( product.product_slug )
				)
		)
		.some( ( product ) => product.extra.is_marketplace_product );
}

const JetpackCheckoutSeals = () => {
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const translate = useTranslate();
	const show7DayGuarantee = responseCart?.products?.every( isMonthlyProduct );
	const show14DayGuarantee = responseCart?.products?.every(
		( product ) => isYearly( product ) || isBiennially( product ) || isTriennially( product )
	);
	const moneybackGuaranteeHeader =
		show7DayGuarantee || show14DayGuarantee ? (
			translate( '%(dayCount)s-day money back guarantee', {
				args: {
					dayCount: show7DayGuarantee ? 7 : 14,
				},
			} )
		) : (
			<>
				{ translate( '14-day money back guarantee on yearly subscriptions' ) }
				<br />
				{ translate( '7-day money back guarantee on monthly subscriptions' ) }
			</>
		);
	let moneybackGuaranteeIcon = badgeGenericSrc;

	if ( show7DayGuarantee ) {
		moneybackGuaranteeIcon = badge7Src;
	} else if ( show14DayGuarantee ) {
		moneybackGuaranteeIcon = badge14Src;
	}

	return (
		<JetpackCheckoutSealsWrapper>
			<JetpackCheckoutSealsSection>
				<img src={ moneybackGuaranteeIcon } alt="" />

				<JetpackSealText>{ moneybackGuaranteeHeader }</JetpackSealText>
			</JetpackCheckoutSealsSection>

			<JetpackCheckoutSealsSection>
				<img src={ badgeSecurity } alt="" />

				<JetpackSealText>{ translate( 'SSL Secure checkout' ) }</JetpackSealText>
			</JetpackCheckoutSealsSection>
		</JetpackCheckoutSealsWrapper>
	);
};

const JetpackCheckoutSealsWrapper = styled.div< React.HTMLAttributes< HTMLDivElement > >`
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 0.5rem;
	padding: 1.5rem 4rem 0 1.5rem;

	@media ( ${ ( props ) => props.theme.breakpoints.tabletUp } ) {
		padding: 1.5rem 1.5rem 0;
	}

	img {
		margin-right: 0.75rem;
	}

	span {
		font-weight: 700;

		line-height: 1.12;
	}
`;

const JetpackCheckoutSealsSection = styled.div< React.HTMLAttributes< HTMLDivElement > >`
	display: flex;
	align-items: center;

	color: ${ ( props ) => props.theme.colors.textColor };
`;

const JetpackSealText = styled.span`
	padding: 0.1875rem 0 0 0;
`;

const SubmitButtonHeaderWrapper = styled.div`
	display: none;
	font-size: 13px;
	margin-top: -5px;
	margin-bottom: 10px;
	text-align: center;

	.checkout__step-wrapper--last-step & {
		display: block;

		@media ( ${ ( props ) => props.theme.breakpoints.tabletUp } ) {
			display: none;
		}
	}

	button {
		color: ${ ( props ) => props.theme.colors.highlight };
		display: inline;
		font-size: 13px;
		text-decoration: underline;
		width: auto;

		&:hover {
			color: ${ ( props ) => props.theme.colors.highlightOver };
		}
	}
`;

const WPCheckoutWrapper = styled.div< {
	isLargeViewport?: boolean;
} >`
	background: ${ colorStudio.colors[ 'White' ] };
	display: grid;
	grid-template-columns: 1fr;
	grid-template-areas:
		'sidebar-content'
		'main-content';
	align-content: start;
	justify-content: center;
	justify-items: center;
	min-height: 100vh;

	@media ( ${ ( props ) => props.theme.breakpoints.desktopUp } ) {
		grid-template-columns: 1fr minmax( 500px, 688px ) 475px 1fr;
		grid-template-areas: 'main-content main-content sidebar-content sidebar-content';
		justify-items: end;
	}

	& > * {
		box-sizing: border-box;
		width: 100%;
	}

	& *:focus {
		outline: ${ ( props ) => props.theme.colors.outline } solid 2px;
	}

	/* Flat sidebar cards: a hairline one step lighter than the plan
	   option borders (Gray 10), with the same 3px radius. */
	.checkout__summary-card,
	.checkout-sidebar-plan-upsell.card {
		box-shadow: none;
		border: 1px solid var( --studio-gray-5 );
		border-radius: 3px;
	}

	.checkout__summary-area {
		position: sticky;
		top: 32px;
	}
	${ ( props ) =>
		props.isLargeViewport &&
		css`
			.checkout__summary-body,
			.checkout-loading-sidebar,
			.checkout-sidebar-plan-upsell {
				min-width: 384px;
			}
			/*
			 * Keep the totals + Pay CTA + terms always visible regardless of
			 * cart length. Cap the summary card itself (not the whole area)
			 * at viewport height, scroll the line items list inside, and
			 * lock the bottom block (subtotal/total/CTA/terms) at full size.
			 *
			 * The Save 19% upsell below the card sits at its natural size;
			 * if it doesn't fit alongside the card in a short viewport,
			 * it scrolls past the bottom — the Pay CTA is the priority.
			 */
			.checkout__summary-card {
				max-height: calc( 100vh - 64px );
				display: flex;
				flex-direction: column;
			}
			.checkout__summary-card > .wp-checkout-order-summary__products-list {
				flex: 1 1 auto;
				min-height: 0;
				overflow-y: auto;
			}
			.checkout__summary-card > .wp-checkout-order-summary__section-title,
			.checkout__summary-card > .wp-checkout-order-summary__amount-wrapper {
				flex-shrink: 0;
			}
			/*
			 * Lock intrinsic child sizing so the 24px gap between the sticky
			 * order card and the two-year upsell isn't collapsed when the
			 * sticky area reaches the bottom of its grid cell.
			 */
			.checkout__summary-area > * {
				flex-shrink: 0;
			}
		` }
`;

const WPCheckoutCompletedWrapper = styled.div`
	background: ${ colorStudio.colors[ 'White' ] };
	display: flex;
	justify-content: center;
	justify-items: center;
	min-height: 100vh;
	& > * {
		box-sizing: border-box;
		width: 100%;
		@media ( ${ ( props ) => props.theme.breakpoints.desktopUp } ) {
			min-height: 100vh;
		}
	}
	& *:focus {
		outline: ${ ( props ) => props.theme.colors.outline } solid 2px;
	}
`;

const WPCheckoutMainContent = styled.div`
	grid-area: main-content;
	margin-top: 48px;

	@media ( ${ ( props ) => props.theme.breakpoints.tabletUp } ) {
		padding: 0 24px;
		max-width: 648px;
	}

	@media ( ${ ( props ) => props.theme.breakpoints.desktopUp } ) {
		margin-top: calc( var( --masterbar-checkout-height ) + 24px );
		max-width: 688px;
		padding-block: 0;
		padding-inline-start: 24px;
		padding-inline-end: 64px;
		margin-bottom: 48px;
	}

	/* On narrower desktops the 64px between form and sidebar is too tight
	   when stacked with the sidebar's own 64px left padding. Drop the form's
	   right padding so its content reaches col-2's right edge, matching the
	   trust cards row beneath. Restored above 1024px where the layout has
	   room to breathe. */
	@media ( ${ ( props ) => props.theme.breakpoints.desktopUp } ) and ( max-width: 1024px ) {
		padding-inline-end: 0;
	}
	${ ( props ) => css`
		.checkout-line-item .checkout-line-item__remove-product {
			font-size: 14px;
		}
		.form-fieldset.contact-details-form-fields .form__hidden-input a {
			font-weight: 500;
			text-decoration: none;
			color: ${ props.theme.colors.textColorDark };
			font-size: 14px;
		}
		.form-fieldset.contact-details-form-fields .contact-details-form-fields__row,
		.form-fieldset.contact-details-form-fields .custom-form-fieldsets__address-fields {
			gap: 10px;
		}
		.form-fieldset.contact-details-form-fields .contact-details-form-fields__field {
			margin-bottom: 10px;
		}
		.checkout-terms-and-checkboxes a {
			color: ${ props.theme.colors.textColorDark };
		}
	` }
`;

const WPCheckoutCompletedMainContent = styled.div`
	margin-top: 60px;
	min-height: 100vh;
	@media ( ${ ( props ) => props.theme.breakpoints.tabletUp } ) {
		padding: 0 24px;
		max-width: 648px;
	}
`;

const WPCheckoutSidebarContent = styled.div`
	background: ${ ( props ) => props.theme.colors.background };
	grid-area: sidebar-content;
	margin-top: var( --masterbar-checkout-height );

	@media ( ${ ( props ) => props.theme.breakpoints.bigPhoneUp } ) {
		margin-top: var( --masterbar-checkout-height );
	}

	@media ( ${ ( props ) => props.theme.breakpoints.desktopUp } ) {
		margin-top: 0;
		background: ${ colorStudio.colors[ 'White' ] };
		padding: 144px 24px 24px 64px;

		.rtl & {
			padding: 144px 64px 24px 24px;
		}
	}
`;
const SitePreviewWrapper = styled.div`
	.home-site-preview {
		margin-bottom: 1.5em;
		padding: 0.5em;
		box-shadow:
			0 0 0 1px var( --color-border-subtle ),
			rgba( 0, 0, 0, 0.2 ) 0 7px 30px -10px;
		border-radius: 6px;
		& .home-site-preview__thumbnail-wrapper {
			aspect-ratio: 16 / 9;
			border-radius: 6px;
			box-shadow: none;
			min-width: 100%;
			&:hover {
				box-shadow: unset;
				& .home-site-preview__thumbnail {
					opacity: unset;
				}
			}
		}
		& home-site-preview__thumbnail {
			opacity: 1;
		}
	}
`;

const WPCheckoutTitle = styled.div`
	font-size: 44px;
	font-family: 'Recoleta', serif;
	font-weight: ${ ( props ) => props.theme.weights.bold };
	line-height: 1em;
	padding: 0 24px;

	@media ( ${ ( props ) => props.theme.breakpoints.tabletUp } ) {
		padding: 0;
	}
`;

const WPCheckoutSubtitle = styled.p`
	color: ${ ( props ) => props.theme.colors.textColorLight };
	font-size: 16px;
	margin: 12px 0 0;
	padding: 0 24px;

	@media ( ${ ( props ) => props.theme.breakpoints.tabletUp } ) {
		padding: 0;
	}
`;
