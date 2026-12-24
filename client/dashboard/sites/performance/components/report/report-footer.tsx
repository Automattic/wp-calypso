import { __ } from '@wordpress/i18n';
import { Link, Stack } from '@wordpress/ui';
import { Text } from '../../../../components/text';

export default function ReportFooter() {
	return (
		<Stack direction="column" gap="lg">
			<Text render={ <p /> }>
				{ __(
					'The historical performance data and metrics presented in this site are sourced from the Google Chrome User Experience Report (CrUX) dataset, which reflects real-world user experiences and interactions with your site. Realtime data is provided by PageSpeed Insights. This data helps us provide actionable recommendations to improve your site‘s performance.'
				) }
			</Text>
			<Text render={ <p /> }>
				{ __(
					'While we strive to provide accurate and helpful insights, please note that performance improvements are dependent on various factors, including your current setup and specific use case. Our recommendations aim to guide you towards potential enhancements, but results may vary.'
				) }
			</Text>
			<Text render={ <p /> }>
				<Link openInNewTab href="https://developer.chrome.com/docs/crux">
					{ __( 'Learn more about the Chrome UX Report' ) }
				</Link>
			</Text>
		</Stack>
	);
}
