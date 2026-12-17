import { Button } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { ButtonStack } from '../../../../components/button-stack';
import { MIGRATION_STEPS, StepProgress } from './running';
import { MigrationSplitLayout } from './split-layout';

/**
 * A migration that has finished, until the site unlocks and the page moves on to it.
 */
export function Finished( {
	sourceAddress,
	isOverdue,
	contactUs,
}: {
	sourceAddress: string;
	// The site is taking longer than it should to unlock.
	isOverdue: boolean;
	contactUs: React.ReactNode;
} ) {
	return (
		<MigrationSplitLayout
			title={ __( 'Your site is copied' ) }
			description={
				isOverdue
					? __( 'Loading your site is taking longer than it should.' )
					: createInterpolateElement(
							/* translators: <domain /> is the domain of the site being migrated, e.g. example.com. */
							__(
								'<domain /> is copied to WordPress.com. Your current site is still live and unchanged.'
							),
							{ domain: <code className="wordpress-migration__domain">{ sourceAddress }</code> }
						)
			}
			sourceAddress={ sourceAddress }
		>
			<StepProgress currentStep={ MIGRATION_STEPS.length } />
			<ButtonStack justify="flex-start" wrap>
				{ isOverdue ? (
					<>
						<Button
							__next40pxDefaultSize
							variant="primary"
							onClick={ () => window.location.reload() }
						>
							{ __( 'Reload' ) }
						</Button>
						{ contactUs }
					</>
				) : (
					<Button __next40pxDefaultSize variant="primary" isBusy disabled>
						{ __( 'Go to your dashboard' ) }
					</Button>
				) }
			</ButtonStack>
		</MigrationSplitLayout>
	);
}
