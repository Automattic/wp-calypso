/**
 * Answer options for signup-v3. Role and service values match signup-v2's, so
 * the agency API and HubSpot read them the same way.
 */
import { sparkles } from '@automattic/components/src/icons';
import { currencyDollar, dashboard, globe, megaphone, tip } from '@wordpress/icons';
import { translate } from 'i18n-calypso';

export type ChoiceOption = {
	value: string;
	label: string;
	description?: string;
	// Expands into a free-text field when selected.
	isOther?: boolean;
	// Animates in at the row's end once picked (the goals list).
	icon?: JSX.Element;
};

export const getUserTypeOptions = (): ChoiceOption[] => [
	{ value: 'agency_owner', label: translate( 'Agency owner' ) },
	{ value: 'developer_at_agency', label: translate( 'Developer at an agency' ) },
	{
		value: 'sales_marketing_operations_at_agency',
		label: translate( 'Sales, marketing, or operations at an agency' ),
	},
	{ value: 'freelancer', label: translate( 'Freelancer' ) },
];

export const AGENCY_SIZE_OPTIONS = [ '1-5', '6-10', '11-25', '26-50', '51-100', '101-250', '251+' ];

export const MANAGED_SITES_OPTIONS = [ '1-5', '6-20', '21-50', '51-100', '101-500', '500+' ];

export const getServicesOfferedOptions = (): ChoiceOption[] => [
	{ value: 'strategy_consulting', label: translate( 'Strategy consulting' ) },
	{ value: 'website_design_development', label: translate( 'Design & development' ) },
	{ value: 'performance_optimization', label: translate( 'Performance optimization' ) },
	{ value: 'digital_strategy_marketing', label: translate( 'Digital marketing' ) },
	{ value: 'ecommerce_development', label: translate( 'Ecommerce' ) },
	{ value: 'maintenance_support_plans', label: translate( 'Maintenance & support' ) },
	{ value: 'other', label: translate( 'Other' ), isOther: true },
];

// Values match signup-v2's products question, so the agency API and HubSpot
// read them the same way. Leaving them all unticked means none.

export const getProductsOfferedOptions = (): ChoiceOption[] => [
	{ value: 'WordPress.com', label: translate( 'WordPress.com' ) },
	{ value: 'WooCommerce', label: translate( 'WooCommerce' ) },
	{ value: 'Jetpack', label: translate( 'Jetpack' ) },
	{ value: 'Pressable', label: translate( 'Pressable' ) },
	{ value: 'WordPress VIP', label: translate( 'WordPress VIP' ) },
];

export const getAiUsageOptions = (): ChoiceOption[] => [
	{ value: 'not_yet', label: translate( 'Not using it yet' ) },
	{ value: 'exploring', label: translate( 'Trying it out' ) },
	{ value: 'some_client_work', label: translate( 'Using it in some client work' ) },
	{ value: 'core_to_work', label: translate( 'It’s part of how we work' ) },
];

// The goals step: what the agency wants from the program. Labels only, so the
// list stays short enough to scan.
export const MAX_GOALS = 3;

export const getChallengeOptions = (): ChoiceOption[] => [
	{ value: 'more_leads', label: translate( 'I need more leads for my business' ), icon: megaphone },
	{
		value: 'passive_income',
		label: translate( 'I want to earn recurring revenue' ),
		icon: currencyDollar,
	},
	{ value: 'better_hosting', label: translate( 'I need better hosting' ), icon: globe },
	{
		value: 'optimize_operations',
		label: translate( 'I want to optimize my operations and tooling' ),
		icon: dashboard,
	},
	{
		value: 'ai_client_work',
		label: translate( 'I want to get ahead of AI in my client work' ),
		icon: sparkles,
	},
	{
		value: 'adapt_services',
		label: translate( 'I want to adapt my services as AI changes what clients expect' ),
		icon: tip,
	},
	{ value: 'other', label: translate( 'Other' ), isOther: true },
];
