import { MARKETPLACE_REFERRAL_CHECKOUT_ROUTE } from '../agency/marketplace/paths';
import { getSiteLaunchCheckoutUrl } from '../agency/marketplace/products/lib/checkout-url';
import boot from '../app/boot';
import A4AHelpCenter from './help-center';
import { A4ALoadingLogo } from './loading-logo';
import A4AOmnibar from './omnibar';
import './style.scss';

boot( {
	name: 'Automattic for Agencies',
	unifiedAdminPageViewApp: 'a4a',
	basePath: '/',
	mainRoute: '/overview',
	Logo: null,
	LoadingLogo: A4ALoadingLogo,
	supports: {
		agency: {
			overview: true,
			tiers: true,
			partnerDirectory: true,
			marketplace: true,
			exclusiveOffers: true,
			learn: true,
			mcp: true,
			amplify: true,
			devTools: true,
			sites: true,
			plugins: true,
			team: true,
			earn: true,
			billing: true,
		},
		agencyClient: { subscriptions: true },
		sites: false,
		domains: false,
		emails: false,
		reader: false,
		help: true,
		notifications: false,
		resurrectedWelcomeModal: false,
		agentDiscovery: false,
		me: false,
		plugins: false,
		commandPalette: false,
		domainOnlySites: false,
		colorScheme: false,
		darkMode: false,
		backupDetailsLinks: false,
	},
	components: {
		omnibar: A4AOmnibar,
		helpCenter: A4AHelpCenter,
	},
	agencyCheckouts: {
		getSiteLaunchUrl: getSiteLaunchCheckoutUrl,
		referralRoute: MARKETPLACE_REFERRAL_CHECKOUT_ROUTE,
	},
} );
