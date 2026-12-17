import { __experimentalHeading as Heading } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Progress, Stack } from '@wordpress/ui';
import { MigrationLogo } from './split-layout';
import './split-layout.scss';

/**
 * The first step of a WordPress migration while its new site is still being set up: a full page that waits, until
 * the site reads as a migration and the real step takes its place.
 */
export function PreparingMigration() {
	return (
		<div className="wordpress-migration-page">
			<Stack className="wordpress-migration-page__top-bar">
				<MigrationLogo />
			</Stack>
			<Stack
				direction="column"
				gap="xl"
				align="center"
				justify="center"
				className="wordpress-migration-page__loader"
			>
				<Heading level={ 1 } className="wordpress-migration-split__title">
					{ __( 'Setting up your new site' ) }
				</Heading>
				<Progress.Root
					className="wordpress-migration-page__loader-bar"
					aria-label={ __( 'Setting up your new site' ) }
					value={ null }
				>
					<Progress.Track>
						<Progress.Indicator color="var( --wp-admin-theme-color )" />
					</Progress.Track>
				</Progress.Root>
			</Stack>
		</div>
	);
}
