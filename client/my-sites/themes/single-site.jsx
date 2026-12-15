import { localize } from 'i18n-calypso';
import { connect } from 'react-redux';
import { isJetpackSite } from 'calypso/state/sites/selectors';
import { getActiveTheme } from 'calypso/state/themes/selectors/get-active-theme';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';
import { useTryThisThemeExperiment } from './hooks/use-try-this-theme-experiment';
import { useTryThisThemeImpression } from './hooks/use-try-this-theme-impression';
import SingleSiteThemeShowcaseJetpack from './single-site-jetpack';
import SingleSiteThemeShowcaseWpcom from './single-site-wpcom';

const SingleSiteThemeShowcaseWithOptions = ( props ) => {
	const { isJetpack, siteId, translate } = props;
	const { isTreatment: isTryThisThemeEnabled, arm } = useTryThisThemeExperiment();
	// A Jetpack site's showcase never offers Try this theme.
	useTryThisThemeImpression( { source: 'showcase', arm, isEnabled: ! isJetpack } );

	const getScreenshotOption = () => 'info';

	if ( isJetpack ) {
		return (
			<SingleSiteThemeShowcaseJetpack
				{ ...props }
				siteId={ siteId }
				defaultOption="activate"
				secondaryOption="tryandcustomize"
				source="showcase"
				getScreenshotOption={ getScreenshotOption }
				listLabel={ translate( 'Uploaded themes' ) }
				placeholderCount={ 5 }
			/>
		);
	}

	return (
		<SingleSiteThemeShowcaseWpcom
			{ ...props }
			origin="wpcom"
			siteId={ siteId }
			defaultOption={ siteId ? 'activate' : 'signup' }
			secondaryOption={ siteId ? 'tryandcustomize' : undefined }
			source="showcase"
			getScreenshotOption={ getScreenshotOption }
			showUploadButton={ !! siteId }
			isTryThisThemeEnabled={ isTryThisThemeEnabled }
		/>
	);
};

export default connect( ( state ) => {
	const selectedSiteId = getSelectedSiteId( state );
	return {
		siteId: selectedSiteId,
		isJetpack: isJetpackSite( state, selectedSiteId ),
		activeTheme: getActiveTheme( state, selectedSiteId ),
	};
} )( localize( SingleSiteThemeShowcaseWithOptions ) );
