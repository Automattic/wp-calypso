import { localize } from 'i18n-calypso';
import { PureComponent } from 'react';
import importerConfig from 'calypso/lib/importer/importer-config';
import FileImporter from './file-importer';

class ImporterWordPress extends PureComponent {
	static displayName = 'ImporterWordPress';

	render() {
		const importerData = importerConfig( {
			siteTitle: this.props.siteTitle,
			isAtomic: this.props.isAtomic,
			isJetpack: this.props.isJetpack,
		} ).wordpress;

		return <FileImporter importerData={ importerData } { ...this.props } />;
	}
}

export default localize( ImporterWordPress );
