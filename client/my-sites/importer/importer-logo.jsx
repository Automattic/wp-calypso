import PropTypes from 'prop-types';
import SocialLogo from 'calypso/components/social-logo';
import MediumLogo from './logos/medium';
import SubstackLogo from './logos/substack';
import TumblrLogo from './logos/tumblr';
import WixLogo from './logos/wix';

import './importer-logo.scss';

const SOCIAL_LOGOS = [ 'wordpress', 'blogger-alt', 'squarespace' ];
const OWN_LOGOS = [ 'wix', 'medium', 'substack', 'tumblr' ];

/**
 * Whether the importer icon has a logo to show, rather than an empty tile.
 * @param {string} [icon]
 */
export const hasImporterLogo = ( icon ) =>
	SOCIAL_LOGOS.includes( icon ) || OWN_LOGOS.includes( icon );

const ImporterLogo = ( { icon } ) => {
	if ( SOCIAL_LOGOS.includes( icon ) ) {
		return <SocialLogo className="importer__service-icon" icon={ icon } size={ 48 } />;
	}

	if ( 'wix' === icon ) {
		return <WixLogo />;
	}

	if ( 'medium' === icon ) {
		return <MediumLogo />;
	}

	if ( 'substack' === icon ) {
		return <SubstackLogo />;
	}

	if ( 'tumblr' === icon ) {
		return <TumblrLogo />;
	}

	return (
		<svg
			className="importer__service-icon"
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 24 24"
		/>
	);
};

ImporterLogo.propTypes = {
	icon: PropTypes.string,
};

export default ImporterLogo;
