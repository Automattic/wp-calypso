import { MShotsImage, Step } from '@automattic/onboarding';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import { Progress } from '@wordpress/ui';
import { useId } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import './style.scss';

export type TryThemeStage = 'creating' | 'theme' | 'opening';

type Props = {
	stage: TryThemeStage;
	themeName?: string;
	screenshot?: string;
	variationPreviewUrl?: string;
	isLoggedIn: boolean;
};

const VARIATION_SHOT_OPTIONS = {
	vpw: 1600,
	vph: 1200,
	w: 600,
	screen_height: 1200,
	oldHighResImageLoading: true,
};

/**
 * Shows the theme being tried above what is happening to the new site while it is set up.
 */
export function TryThemeLoading( {
	stage,
	themeName,
	screenshot,
	variationPreviewUrl,
	isLoggedIn,
}: Props ) {
	const { __ } = useI18n();
	const statusId = useId();

	const heading = __( 'Creating your site' );
	let status: string;
	switch ( stage ) {
		case 'theme':
			status = themeName
				? /* translators: %s: the theme's name, such as Assembler. */
					sprintf( __( 'Applying %s…' ), themeName )
				: __( 'Applying your theme…' );
			break;
		case 'opening':
			status = __( 'Opening the editor…' );
			break;
		default:
			status = isLoggedIn
				? __( 'We’ll open the editor when it’s ready.' )
				: __( 'We’ll show you your site when it’s ready.' );
	}

	let image = <div className="try-theme-loading__screenshot is-placeholder" />;
	if ( variationPreviewUrl ) {
		image = (
			<div className="try-theme-loading__screenshot">
				<MShotsImage
					url={ variationPreviewUrl }
					alt=""
					aria-labelledby={ statusId }
					options={ VARIATION_SHOT_OPTIONS }
					loading="eager"
				/>
			</div>
		);
	} else if ( screenshot ) {
		image = <img className="try-theme-loading__screenshot" src={ screenshot } alt="" />;
	}

	return (
		<>
			<DocumentHead title={ heading } />
			<Step.CenteredColumnLayout
				columnWidth={ 6 }
				topBar={ <Step.TopBar /> }
				verticalAlign="center"
				heading={
					<VStack spacing={ 6 } alignment="center" className="try-theme-loading">
						{ image }
						<div id={ statusId } role="status" aria-atomic="true">
							<Step.Heading text={ heading } subText={ status } align="center" />
						</div>
					</VStack>
				}
			>
				<Progress.Root
					className="try-theme-loading__progress"
					aria-label={ __( 'Loading…' ) }
					value={ null }
				>
					<Progress.Track>
						<Progress.Indicator />
					</Progress.Track>
				</Progress.Root>
			</Step.CenteredColumnLayout>
		</>
	);
}
