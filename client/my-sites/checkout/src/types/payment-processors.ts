import type { CheckoutReturnUrls } from '../hooks/use-checkout-host';
import type { GetThankYouUrl } from '../hooks/use-get-thank-you-url';
import type { StripeConfiguration } from '@automattic/calypso-stripe';
import type { Visibility } from '@automattic/data-stores';
import type { ResponseCart } from '@automattic/shopping-cart';
import type { ManagedContactDetails } from '@automattic/wpcom-checkout';
import type { Stripe } from '@stripe/stripe-js';

/** How to set up the site created along with the account in a logged-out checkout. */
export interface NewSiteParams {
	blog_name: string;
	blog_title: string;
	public: Visibility;
	options: {
		site_creation_flow: string;
		wpcom_public_coming_soon: 1;
	};
	find_available_url: boolean;
	validate: boolean;
}

export interface PaymentProcessorOptions extends CheckoutReturnUrls {
	includeDomainDetails: boolean;
	includeGSuiteDetails: boolean;
	isAkismetSitelessCheckout: boolean;
	isJetpackNotAtomic: boolean;
	createUserAndSiteBeforeTransaction: boolean;
	stripe: Stripe | null;
	stripeConfiguration: StripeConfiguration | null;
	responseCart: ResponseCart;
	getThankYouUrl: GetThankYouUrl;
	siteSlug: string | undefined;
	siteId: number | undefined;
	/**
	 * Claim Preview ID is the blog ID of a preview site that isn't in the buyer's
	 * account yet. Checkout claims it (moves it there) before charging.
	 */
	claimPreviewId?: number;
	/**
	 * Called with the ID of the site created along with the account in a
	 * logged-out checkout, before the transaction is submitted.
	 */
	onSiteCreated?: ( siteId: number ) => void;
	/**
	 * Called when the logged-out checkout creates the buyer's account, before
	 * the transaction is submitted.
	 */
	onAccountCreated?: ( account: { userId: number; username: string; email: string } ) => void;
	/**
	 * The site to create along with the account when the flow before checkout
	 * saved none. Without either, the server sets up the site itself.
	 */
	defaultSiteParams?: NewSiteParams;
	/**
	 * Whether a logged-out checkout that creates the buyer's account also creates
	 * a site. Defaults to true. It's false when the buyer is only registering
	 * domains: they get an account and no site, and `defaultSiteParams` and any
	 * site details saved by an earlier flow are ignored.
	 */
	shouldCreateSite?: boolean;
	contactDetails: ManagedContactDetails | undefined;
	recaptchaClientId?: number;
	/**
	 * `fromSiteSlug` is the Jetpack site slug passed from the site via url query arg (into
	 * checkout), for use cases when the site slug cannot be retrieved from state, ie- when there
	 * is not a site in context, such as in siteless checkout. As opposed to `siteSlug` which is
	 * the site slug present when the site is in context (ie- when site is connected and user is
	 * logged in).
	 */
	fromSiteSlug?: string;
}
