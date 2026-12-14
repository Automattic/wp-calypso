import page from '@automattic/calypso-router';
import clsx from 'clsx';
import PropTypes from 'prop-types';
import { Component } from 'react';
import { connect } from 'react-redux';
import ExpandableSidebarMenu from 'calypso/layout/sidebar/expandable';
import ReaderUnreadCount from 'calypso/layout/sidebar/reader-unread-count';
import { useSeenPostsPreferenceEnabled } from 'calypso/reader/data/seen-posts';
import {
	useOrganizationFeedsInfo,
	useOrganizationSiteSubscriptions,
} from 'calypso/reader/data/site-subscriptions';
import { AUTOMATTIC_ORG_ID, P2_ORG_ID } from 'calypso/state/reader/organizations/constants';
import { toggleReaderSidebarOrganization } from 'calypso/state/reader-ui/sidebar/actions';
import { isOrganizationOpen } from 'calypso/state/reader-ui/sidebar/selectors';
import MoreMenuActions from '../more-menu-actions';
import { useSidebarSiteSort, useSortedSidebarSites } from '../site-sort';
import ReaderSidebarOrganizationsListItem from './list-item';

function identifierForOrganizationId( organizationId ) {
	if ( organizationId === AUTOMATTIC_ORG_ID ) {
		return 'a8c';
	}

	if ( organizationId === P2_ORG_ID ) {
		return 'p2';
	}

	return `organization-${ organizationId }`;
}

export class ReaderSidebarOrganizationsList extends Component {
	static propTypes = {
		path: PropTypes.string.isRequired,
		organization: PropTypes.object,
		sites: PropTypes.array,
		teams: PropTypes.array,
		feedsInfo: PropTypes.shape( {
			unseenCount: PropTypes.number,
			feedIds: PropTypes.array,
			feedUrls: PropTypes.array,
		} ),
		showUnseenCounts: PropTypes.bool,
		sortOrder: PropTypes.oneOf( [ 'recent', 'alphabetical' ] ),
		onSortChange: PropTypes.func,
	};

	toggleMenu = () => {
		this.props.toggleReaderSidebarOrganization( { organizationId: this.props.organization.id } );
	};

	selectMenu = () => {
		const { organization, path } = this.props;
		const defaultSelection = organization.slug && `/reader/${ organization.slug }`;
		if ( defaultSelection && path !== defaultSelection ) {
			page( defaultSelection );
		}
	};

	renderSites() {
		const { sites, path, organization, showUnseenCounts } = this.props;
		const fallbackPath = organization.slug ? `/reader/${ organization.slug }` : '/reader';

		return sites.map(
			( site ) =>
				site && (
					<ReaderSidebarOrganizationsListItem
						key={ site.ID }
						path={ path }
						site={ site }
						fallbackPath={ fallbackPath }
						showUnseenCounts={ showUnseenCounts }
					/>
				)
		);
	}

	render() {
		const { organization, path, sites, feedsInfo, showUnseenCounts, sortOrder, onSortChange } =
			this.props;

		if ( ! organization.sites_count ) {
			return null;
		}

		const isChildSelected = sites.some( ( site ) => path === `/reader/feeds/${ site.feed_ID }` );

		return (
			<ExpandableSidebarMenu
				expanded={ this.props.isOrganizationOpen }
				title={ organization.title }
				customCount={
					showUnseenCounts ? <ReaderUnreadCount count={ feedsInfo.unseenCount } /> : undefined
				}
				onClick={ this.selectMenu }
				expandableIconClick={ this.toggleMenu }
				disableFlyout
				className={ clsx( 'has-counts', {
					'sidebar__menu--selected':
						'/reader/' + organization.slug === path ||
						( ! this.props.isOrganizationOpen && isChildSelected ),
				} ) }
				moreMenuActions={
					<MoreMenuActions
						identifier={ identifierForOrganizationId( organization.id ) }
						isSingleFeed={ false }
						feedIds={ feedsInfo.feedIds }
						feedUrls={ feedsInfo.feedUrls }
						source="reader-organization-header"
						unseenCount={ feedsInfo.unseenCount }
						sortOrder={ sortOrder }
						onSortChange={ onSortChange }
					/>
				}
			>
				{ this.renderSites() }
			</ExpandableSidebarMenu>
		);
	}
}

function OrganizationsListWithFollows( props ) {
	const identifier = identifierForOrganizationId( props.organization.id );
	const sites = useOrganizationSiteSubscriptions( props.organization.id );
	const [ sortOrder, setSortOrder ] = useSidebarSiteSort( identifier );
	const sortedSites = useSortedSidebarSites( sites, sortOrder );
	const feedsInfo = useOrganizationFeedsInfo( props.organization.id );
	const showUnseenCounts = useSeenPostsPreferenceEnabled();

	return (
		<ReaderSidebarOrganizationsList
			{ ...props }
			sites={ sortedSites }
			feedsInfo={ feedsInfo }
			showUnseenCounts={ showUnseenCounts }
			sortOrder={ sortOrder }
			onSortChange={ setSortOrder }
		/>
	);
}

export default connect(
	( state, ownProps ) => {
		return {
			isOrganizationOpen: isOrganizationOpen( state, ownProps.organization.id ),
		};
	},
	{
		toggleReaderSidebarOrganization,
	}
)( OrganizationsListWithFollows );
