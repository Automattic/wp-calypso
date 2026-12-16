import page from '@automattic/calypso-router';
import { redirectToMultiSiteDashboard } from 'calypso/controller';

export default function () {
	// The older Telegram bot connection links. The Dashboard reads their `telegram_id`, `token`,
	// `ts` and `bot` query args.
	page( '/telegram-connect*', redirectToMultiSiteDashboard( '/me/agent', 'me-agent' ) );
}
