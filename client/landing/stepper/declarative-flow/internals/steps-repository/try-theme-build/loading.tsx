import { Step } from '@automattic/onboarding';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import { Progress } from '@wordpress/ui';
import DocumentHead from 'calypso/components/data/document-head';
import './style.scss';

export type TryThemeStage = 'creating' | 'theme' | 'opening';

type Props = {
	stage: TryThemeStage;
	themeName?: string;
	screenshot?: string;
	isLoggedIn: boolean;
};

/**
 * Shows the theme being tried above what is happening to the new site while it is set up.
 */
export function TryThemeLoading( { stage, themeName, screenshot, isLoggedIn }: Props ) {
	const { __ } = useI18n();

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

	return (
		<>
			<DocumentHead title={ heading } />
			<Step.CenteredColumnLayout
				columnWidth={ 6 }
				topBar={ <Step.TopBar /> }
				verticalAlign="center"
				heading={
					<VStack spacing={ 6 } alignment="center" className="try-theme-loading">
						{ screenshot ? (
							<img className="try-theme-loading__screenshot" src={ screenshot } alt="" />
						) : (
							<div className="try-theme-loading__screenshot is-placeholder" />
						) }
						<div role="status" aria-atomic="true">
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
