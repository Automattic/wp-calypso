import { DataViews as WPDataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { DataViews } from '../../../../components/dataviews';
import { DataViewsCard } from '../../../../components/dataviews-card';
import { DataViewsEmptyStateLayout } from '../../../../components/dataviews-empty-state-layout';
import { useTeamFields } from '../../dataviews/fields';
import { DEFAULT_LAYOUTS } from '../../dataviews/views';
import type { TeamMember } from '@automattic/api-core';
import type { Action, View } from '@wordpress/dataviews';

import './style.scss';

export function getTeamMemberId( item: TeamMember ): string {
	return `${ item.status === 'active' ? 'member' : 'invite' }-${ item.id }`;
}

interface TeamMembersContentProps {
	members: TeamMember[];
	actions: Action< TeamMember >[];
	view: View;
	onChangeView: ( view: View ) => void;
	onReset?: () => void;
	isLoading?: boolean;
}

export default function TeamMembersContent( {
	members,
	actions,
	view,
	onChangeView,
	onReset,
	isLoading,
}: TeamMembersContentProps ) {
	const fields = useTeamFields();
	const { data: filteredData, paginationInfo } = filterSortAndPaginate( members, view, fields );
	const isFiltered =
		!! view.search || !! view.filters?.some( ( filter ) => filter.value !== undefined );

	return (
		<DataViewsCard>
			<DataViews< TeamMember >
				data={ filteredData }
				fields={ fields }
				view={ view }
				actions={ actions }
				onChangeView={ onChangeView }
				onReset={ onReset }
				isLoading={ isLoading }
				paginationInfo={ paginationInfo }
				getItemId={ getTeamMemberId }
				defaultLayouts={ DEFAULT_LAYOUTS }
				empty={
					<DataViewsEmptyStateLayout
						title={ isFiltered ? __( 'No team members found' ) : __( 'No team members' ) }
						description={
							isFiltered
								? __( 'Try adjusting your search or filters.' )
								: __( 'Invite a team member to get started.' )
						}
						isBorderless
					/>
				}
			>
				{ /* Padding mirrors the default `.dataviews__view-actions` so this custom
				   toolbar aligns with the table below it. Kept as free composition for
				   reuse in a8c-for-agencies.
				   TODO: remove after we sunset a8c-for-agencies. */ }
				<Stack
					gap="sm"
					align="flex-start"
					justify="space-between"
					style={ {
						boxSizing: 'border-box',
						// eslint-disable-next-line @wordpress/no-ds-tokens -- TODO: Move to the stylesheet.
						padding: 'var(--wpds-dimension-padding-lg) var(--wpds-dimension-padding-2xl)',
					} }
				>
					<Stack gap="md" align="center" justify="flex-start">
						<WPDataViews.Search />
						<WPDataViews.FiltersToggle />
					</Stack>
					<WPDataViews.ViewConfig />
				</Stack>
				<WPDataViews.FiltersToggled className="dataviews-filters__container" />
				<WPDataViews.Layout />
				<WPDataViews.Footer />
			</DataViews>
		</DataViewsCard>
	);
}
