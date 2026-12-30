import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Notice } from '../../../../components/notice';
import { MigrationCard, StatusIcon } from './migration-card';

/**
 * The first step of a WordPress migration while its new site is still being set up: the same card, with the
 * start held back until the site reads as a migration and the real step takes its place.
 */
export function PreparingMigration() {
	return (
		<MigrationCard
			title={ __( 'Getting ready to migrate' ) }
			decoration={ <StatusIcon status="pending" /> }
			actions={
				<Button __next40pxDefaultSize variant="primary" disabled isBusy>
					{ __( 'Start the migration' ) }
				</Button>
			}
		>
			<Notice variant="info" title={ __( 'Setting up your new site' ) }>
				{ __( 'We’re getting this site ready for your migration. This only takes a moment.' ) }
			</Notice>
		</MigrationCard>
	);
}
