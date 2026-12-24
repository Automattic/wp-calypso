import { localize } from 'i18n-calypso';
import { PureComponent } from 'react';
import importerConfig from 'calypso/lib/importer/importer-config';
import FileImporter from './file-importer';

class ImporterSquarespace extends PureComponent {
	static displayName = 'ImporterSquarespace';

	render() {
		const importerData = importerConfig( {
			siteTitle: this.props.siteTitle,
		} ).squarespace;

		return <FileImporter importerData={ importerData } { ...this.props } />;
	}
}

export default localize( ImporterSquarespace );
