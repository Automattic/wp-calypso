/**
 * Stripe payment processor configuration
 */
export interface StripeConfiguration {
	js_url: string;
	public_key: string;
	processor_id: string;
}

export interface CreateSetupIntentParams {
	country?: string;
	cartKey?: string;
}
