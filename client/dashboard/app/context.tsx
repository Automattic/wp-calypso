import { createContext, useContext } from 'react';
import type { User } from '@automattic/api-core';

export type AgencySupports = {
	overview: boolean;
	tiers: boolean;
	partnerDirectory: boolean;
	marketplace: boolean;
	exclusiveOffers: boolean;
	learn: boolean;
	mcp: boolean;
	amplify: boolean;
	devTools: boolean;
	sites: boolean;
	plugins: boolean;
	team: boolean;
	earn: boolean;
	billing: boolean;
};

export type AgencyClientSupports = {
	subscriptions: boolean;
};

export type MeBillingSupports = {
	monetizeSubscriptions: boolean;
};

export type MeSecuritySupports = {
	sshKey: boolean;
};

export type MeSupports = {
	billing: MeBillingSupports | false;
	security: MeSecuritySupports | false;
	apps: boolean;
};

export type AppConfig = {
	name: string;
	unifiedAdminPageViewApp?: 'msd' | 'a4a';
	basePath: string;
	mainRoute: string;
	Logo: React.FC | null;
	LoadingLogo?: React.FC;
	supports: {
		agency: AgencySupports | false;
		agencyClient: AgencyClientSupports | false;
		sites: boolean;
		plugins: boolean;
		domains: boolean;
		emails: boolean;
		reader: boolean;
		help: boolean;
		notifications: boolean;
		resurrectedWelcomeModal: boolean;
		/**
		 * Runs the agent discovery experiment: assigns the users of eligible sites to it, tags the
		 * AI tools upgrade in the treatment, and adds AI tools to the site menu where there is one.
		 */
		agentDiscovery: boolean;
		me: MeSupports | false;
		commandPalette: boolean;
		domainOnlySites: boolean;
		colorScheme: boolean;
		darkMode: boolean;
		/** Opens a backup's details at `/sites/$siteSlug/backups/$rewindId` from an Activity Log backup range. */
		backupDetailsLinks: boolean;
	};
	components: {
		/** Replaces the WordPress.com omnibar, whose nodes come from the admin bar endpoint. */
		omnibar?: React.FC< { user?: User } >;
		/** Replaces the WordPress.com Help Center panel, which the omnibar's help node toggles. */
		helpCenter?: React.FC;
	};
	/**
	 * The checkouts for an agency's development sites, when the app serves them
	 * itself. Without them, shared screens open the checkouts on agencies.automattic.com.
	 */
	agencyCheckouts?: {
		/** The URL of the checkout that buys the plan that launches the site. */
		getSiteLaunchUrl: ( siteSlug: string ) => string;
		/** The route of the checkout that refers the site to a client. */
		referralRoute: string;
	};
};

export const APP_CONTEXT_DEFAULT_CONFIG: AppConfig = {
	name: '',
	basePath: '',
	mainRoute: '',
	Logo: null,
	LoadingLogo: undefined,
	supports: {
		agency: false,
		agencyClient: false,
		sites: false,
		plugins: false,
		domains: false,
		emails: false,
		reader: false,
		help: false,
		notifications: false,
		resurrectedWelcomeModal: false,
		agentDiscovery: false,
		me: false,
		commandPalette: false,
		domainOnlySites: false,
		colorScheme: false,
		darkMode: false,
		backupDetailsLinks: false,
	},
	components: {},
};

const AppContext = createContext< AppConfig >( APP_CONTEXT_DEFAULT_CONFIG );

interface AppProviderProps {
	children: React.ReactNode;
	config: AppConfig;
}

export function AppProvider( { children, config }: AppProviderProps ) {
	return <AppContext.Provider value={ { ...config } }>{ children }</AppContext.Provider>;
}

export function useAppContext() {
	return useContext( AppContext );
}
