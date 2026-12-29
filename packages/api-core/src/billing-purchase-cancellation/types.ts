export interface PurchaseDowngradeOptions {
	type: 'downgrade';
	to_product_id: number;
}

export interface PurchaseCancelOptions {
	/**
	 * If this is a legacy premium theme the product_id is necessary to find
	 * the subscription.
	 */
	product_id: number;

	/**
	 * If true, when cancelling a plan that has a bundled domain, the domain
	 * will also be cancelled.
	 */
	cancel_bundled_domain: boolean;

	/**
	 * The experiment variation name for the refund email A/B test.
	 * When 'treatment', the backend sends the wpcom-2022 themed email.
	 */
	email_variant?: 'treatment' | 'control';
}

/**
 * A feature that would be lost if the subscription is cancelled
 */
export interface CancellationFeature {
	/**
	 * Unique identifier for the feature (e.g., "feature-ad-free-experience")
	 */
	feature_id: string;

	/**
	 * Display title for the feature
	 */
	title: string;

	/**
	 * Description of what the feature provides
	 * May be empty string for some features
	 */
	description: string;

	/**
	 * What losing the feature changes, for cancellation screens only (e.g. the
	 * site address a custom primary domain falls back to). Empty or absent
	 * when there is nothing to add.
	 */
	loss_description?: string;
}

/**
 * Response from the upgrades cancel features endpoint
 * GET /wpcom/v2/upgrades/{subscription_id}/cancel-features
 */
export interface UpgradesCancelFeaturesResponse {
	/**
	 * The subscription ID that was requested
	 */
	subscription_id: number;

	/**
	 * The product ID associated with this subscription
	 */
	product_id: number;

	/**
	 * The product slug (e.g., "personal-bundle", "business-bundle")
	 */
	product_slug: string;

	/**
	 * Array of features that would be lost if this subscription is cancelled
	 */
	features: CancellationFeature[];

	/**
	 * When `target_product_slug` is passed, whether the change moves from an
	 * annual-or-longer term to a monthly one. Always false without a target.
	 */
	is_change_to_monthly?: boolean;
}
