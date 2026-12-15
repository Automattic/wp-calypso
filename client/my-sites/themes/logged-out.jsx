import Main from 'calypso/components/main';
import { useTryThisThemeExperiment } from './hooks/use-try-this-theme-experiment';
import { useTryThisThemeImpression } from './hooks/use-try-this-theme-impression';
import { connectOptions } from './theme-options';
import ThemeShowcase from './theme-showcase';

const ConnectedThemeShowcase = connectOptions( ThemeShowcase );

export default function LoggedOutShowcase( props ) {
	const { isTreatment, arm } = useTryThisThemeExperiment();
	useTryThisThemeImpression( { source: 'showcase', arm } );

	return (
		<Main fullWidthLayout isLoggedOut className="themes">
			<ConnectedThemeShowcase
				{ ...props }
				origin="wpcom"
				defaultOption={ isTreatment ? 'tryTheme' : 'signup' }
				getScreenshotOption={ function () {
					return 'info';
				} }
				source="showcase"
				showUploadButton={ false }
				loggedOutComponent
				isTryThisThemeEnabled={ isTreatment }
			/>
		</Main>
	);
}
