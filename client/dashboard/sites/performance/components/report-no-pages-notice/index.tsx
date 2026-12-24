import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { Notice } from '../../../../components/notice';
import { Text } from '../../../../components/text';

export default function ReportNoPagesNotice() {
	return (
		<Notice variant="error" title={ __( 'No pages found' ) }>
			<Stack direction="column" gap="sm">
				<Text render={ <p /> }>
					{ __(
						'We couldn’t find any pages to test yet. If you just activated hosting features, they should appear soon.'
					) }
				</Text>

				<Text render={ <p /> }>{ __( 'If the issue persists, please contact support.' ) }</Text>
			</Stack>
		</Notice>
	);
}
