import '@automattic/calypso-color-schemes';
import '@wordpress/components/build-style/style.css';
import './styles.scss';
import { QueryClientProvider, QueryClient } from '@tanstack/react-query';

window.__i18n_text_domain__ = 'default';

const queryClient = new QueryClient();

const config = {
	decorators: [
		( Story ) => (
			<QueryClientProvider client={ queryClient }>
				<Story />
			</QueryClientProvider>
		),
	],
};

export default config;
