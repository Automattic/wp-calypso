import { isEnabled } from '@automattic/calypso-config';
import type { AppConfig } from '../app/context';

export const dotcomConfig: AppConfig = {
	name: 'WordPress.com',
	unifiedAdminPageViewApp: 'msd',
	basePath: '/',
	mainRoute: '/sites',
	Logo: null,
	supports: {
		agency: false,
		agencyClient: false,
		sites: true,
		domains: true,
		emails: true,
		help: true,
		notifications: true,
		resurrectedWelcomeModal: true,
		agentDiscovery: true,
		me: true,
		plugins: true,
		commandPalette: true,
		colorScheme: isEnabled( 'dark-mode' ),
		backupDetailsLinks: true,
	},
	components: {},
};
