import { __ } from '@wordpress/i18n';
import CertificationDevToolsSection from '../../../agency/certification/dev-tools-section';
import DevToolsContent from '../../../agency/resources/dev-tools/dev-tools-content';
import SpacefastDevToolsSection from '../../../agency/resources/dev-tools/spacefast-section';
import { useAnalytics } from '../../../app/analytics';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';

export default function DevToolsScreen() {
	const { recordTracksEvent } = useAnalytics();

	return (
		<PageLayout
			header={
				<PageHeader
					title={ __( 'Developer tools' ) }
					description={ __(
						'Build and ship client work faster with local development and automated deploys. Test ideas and demo progress to clients with disposable environments.'
					) }
				/>
			}
		>
			<SpacefastDevToolsSection recordTracksEvent={ recordTracksEvent } />
			<CertificationDevToolsSection recordTracksEvent={ recordTracksEvent } />
			<DevToolsContent recordTracksEvent={ recordTracksEvent } />
		</PageLayout>
	);
}
