import { isEnabled } from '@automattic/calypso-config';
import boot from '../app/boot';
import './style.scss';

boot( {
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
		me: true,
		plugins: true,
		commandPalette: true,
		colorScheme: isEnabled( 'dark-mode' ),
		backupDetailsLinks: true,
	},
	components: {},
} );
