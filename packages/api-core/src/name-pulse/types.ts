import type { PolicyNotice } from '../domain-suggestions/types';

/**
 * Parameters for `GET /wpcom/v2/domains/name-pulse/suggestions`.
 */
export interface NamePulseSuggestionsQuery {
	query: string;

	/** AI-generated ("creative") suggestions. */
	use_ai?: boolean;

	/** Endings without the dot, e.g. `com`. AI suggestions ignore it. */
	tlds?: string[];

	/** Defaults to true. Premium names can still come back when false, flagged `is_premium`. */
	allow_premium?: boolean;
}

export interface NamePulseSuggestion {
	domain_name: string;

	/** Between 0 and 1. */
	relevance: number;

	/** Formatted, e.g. "€13.00". */
	cost?: string;

	/** In the currency's main unit. */
	raw_price?: number;

	/** In the currency's main unit. */
	sale_cost?: number;

	/** Formatted, e.g. "€13.00". */
	renew_cost?: string;

	currency_code?: string;
	is_premium?: boolean;
	policy_notices?: PolicyNotice[];
}

export interface NamePulseProviderError {
	provider: string;
	code: string;
	message: string;
}

export interface NamePulseSuggestionsResponse {
	suggestions: NamePulseSuggestion[];
	/** Partial results are still usable when this is non-empty. */
	errors: NamePulseProviderError[];
}

/**
 * Unavailable domains only carry `{ is_available: false }`.
 */
export interface NamePulseAvailabilityEntry {
	is_available: boolean;
	is_premium?: boolean;

	/** Formatted, e.g. "$10.00". */
	cost?: string;
	raw_price?: number;
	sale_cost?: number;

	/** Formatted, e.g. "$10.00". */
	renew_cost?: string;
	currency_code?: string;
	policy_notices?: PolicyNotice[];
}

/**
 * Response keyed by domain name.
 */
export type NamePulseAvailabilityResponse = Record< string, NamePulseAvailabilityEntry >;
