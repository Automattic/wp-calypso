import { formatNumber } from '@automattic/number-formatters';
import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Text } from '../../../../components/text';

type PluginsHeaderActionsProps = {
	updateCount: number;
	onFilterUpdates: () => void;
	/**
	 * Whether the header is rendered in the "sites with this plugin" dataview.
	 * When true, we use a singular "Plugin up to date" message instead of
	 * the default plural wording.
	 */
	isSitesWithThisPluginView?: boolean;
};

export const PluginsHeaderActions = ( {
	updateCount,
	onFilterUpdates,
	isSitesWithThisPluginView = false,
}: PluginsHeaderActionsProps ) => {
	const hasUpdates = updateCount > 0;

	const renderText = () => {
		if ( hasUpdates ) {
			return sprintf(
				// translators: %s is the formatted number of plugins with an update available.
				__( 'Updates available (%s)' ),
				formatNumber( updateCount )
			);
		}

		return isSitesWithThisPluginView ? __( 'Plugin up to date' ) : __( 'Plugins up to date' );
	};

	return (
		<Button variant="tertiary" size="compact" disabled={ ! hasUpdates } onClick={ onFilterUpdates }>
			<Text>{ renderText() }</Text>
		</Button>
	);
};
