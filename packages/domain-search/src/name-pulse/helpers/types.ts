import type { PolicyNotice } from '@automattic/api-core';

/**
 * Availability status of a Name Pulse row. UNKNOWN (check failed or timed out)
 * rows stay visible without a verdict and are re-requested on the next search
 * or "Show more".
 */
export enum NamePulseDomainStatus {
	WAITING = 0,
	AVAILABLE = 1,
	TAKEN = 2,
	UNKNOWN = 3,
}

export type NamePulseSource = 'exact' | 'keyword' | 'ai';

export interface NamePulseDomainResult {
	domain_name: string;
	/**
	 * TLD without the leading dot, multi-level aware ("co.uk").
	 */
	suffix: string;
	status: NamePulseDomainStatus;
	/** Formatted, e.g. "$22.00". */
	cost?: string;
	raw_price?: number;
	sale_cost?: number;
	/** Formatted, e.g. "$22.00". */
	renew_cost?: string;
	currency_code?: string;
	is_premium?: boolean;
	/** A premium name priced over what can be bought online; support sells it instead. */
	is_price_limit_exceeded?: boolean;
	policy_notices?: PolicyNotice[];
	/** Set once a real-time check has run; bulk zone-file results never overwrite it. */
	is_realtime?: boolean;
	/**
	 * Set by the check that runs when the reader adds the name to the cart, which is
	 * the one check they are waiting on. Rows carrying it hold their Top results slot.
	 */
	is_cart_check?: boolean;
	source: NamePulseSource;
}
