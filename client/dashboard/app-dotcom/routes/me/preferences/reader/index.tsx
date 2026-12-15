import { userPreferenceMutation, userPreferenceQuery } from '@automattic/api-queries';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { ToggleControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { withSnackbar } from '../../../../../app/snackbars/with-snackbar';
import { Card, CardBody } from '../../../../../components/card';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import { SectionHeader } from '../../../../../components/section-header';

export default function PreferencesReaderScreen() {
	const { data: isSeenPostsEnabled } = useSuspenseQuery(
		userPreferenceQuery( 'reader-seen-posts' )
	);
	const { mutate: saveSeenPostsPreference, isPending } = useMutation(
		withSnackbar( userPreferenceMutation( 'reader-seen-posts' ), {
			success: ( _data, enabled ) =>
				enabled ? __( 'Read status enabled.' ) : __( 'Read status disabled.' ),
			error: ( _error, enabled ) =>
				enabled ? __( 'Failed to enable read status.' ) : __( 'Failed to disable read status.' ),
		} )
	);

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Reader' ) }
					description={ __( 'Manage how the Reader shows posts you have already read.' ) }
				/>
			}
		>
			<Card>
				<CardBody>
					<Stack direction="column" gap="lg">
						<SectionHeader
							level={ 3 }
							title={ __( 'Read status' ) }
							description={ __(
								'Marks unread posts with a dot, shows unread counts in the sidebar, and surfaces Mark as read actions.'
							) }
						/>
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __( 'Show read status' ) }
							checked={ isSeenPostsEnabled }
							disabled={ isPending }
							onChange={ ( enabled ) => saveSeenPostsPreference( enabled ) }
						/>
					</Stack>
				</CardBody>
			</Card>
		</PageLayout>
	);
}
