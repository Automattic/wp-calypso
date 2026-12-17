import { WordPressLogo } from '@automattic/components/src/logos/wordpress-logo';
import { __experimentalHeading as Heading } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Progress, Stack } from '@wordpress/ui';

import './split-layout.scss';

/**
 * The first step of a WordPress migration while its new site is still being set up: a full page that waits, until
 * the site reads as a migration and the real step takes its place.
 */
export function PreparingMigration() {
	return (
		<div className="wordpress-migration-split">
			<Stack
				gap="xs"
				align="center"
				justify="flex-start"
				className="wordpress-migration-split__top-bar"
			>
				<WordPressLogo size={ 24 } />
				<span className="wordpress-migration-split__wordmark">{ __( 'WordPress.com' ) }</span>
			</Stack>
			<Stack
				direction="column"
				gap="xl"
				align="center"
				justify="center"
				className="wordpress-migration-split__loader"
			>
				<Heading level={ 1 } className="wordpress-migration-split__title">
					{ __( 'Setting up your new site' ) }
				</Heading>
				<Progress.Root
					className="wordpress-migration-split__loader-bar"
					aria-label={ __( 'Setting up your new site' ) }
					value={ null }
				>
					<Progress.Track>
						<Progress.Indicator />
					</Progress.Track>
				</Progress.Root>
			</Stack>
		</div>
	);
}
